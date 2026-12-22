import { fileURLToPath } from 'node:url';
import express from 'express';
import QRCode from 'qrcode';
import { Server } from 'socket.io';
import { Baralho } from './baralho.js';
import { atender } from './conexao.js';
import { carregarMontes } from './conteudo.js';
import { enderecoPublico, ipsLocais } from './endereco.js';
import { Salas } from './sala.js';

const PORTA = Number(process.env.PORT ?? 3000);
// VELOCIDADE=20 faz tudo durar 20 vezes menos. Serve para testes.
const VELOCIDADE = Number(process.env.VELOCIDADE) || 1;
const PUBLICO = fileURLToPath(new URL('../public', import.meta.url));

// --- Páginas ---

const app = express();
app.get('/', (req, res) => res.sendFile('tv.html', { root: PUBLICO }));
app.get('/jogar', (req, res) => res.sendFile('jogar.html', { root: PUBLICO }));
app.use(express.static(PUBLICO, { index: false }));

const servidor = app.listen(PORTA, (erro) => {
  if (erro) {
    if (erro.code === 'EADDRINUSE') {
      console.error(`A porta ${PORTA} já está em uso. O Resenha já está aberto em outra janela?`);
    } else {
      console.error('Não consegui iniciar o servidor:', erro.message);
    }
    process.exit(1);
  }
  const { port } = servidor.address();
  const outros = process.env.PUBLIC_URL ? [] : ipsLocais().slice(1);
  console.log([
    `Resenha no ar. Abra na TV: http://localhost:${port}`,
    `Celulares entram por:      ${enderecoPublico({ porta: port })}/jogar`,
    ...(outros.length > 0 ? [`Se o QR não abrir, este PC também atende em: ${outros.join(', ')}`] : []),
  ].join('\n'));
});

// --- Partida ---

const io = new Server(servidor, {
  maxHttpBufferSize: 100_000, // o maior pedido é um desenho do Telefone Rabiscado
  pingInterval: 10_000,
  pingTimeout: 8_000,
});
const salas = new Salas(new Baralho(carregarMontes()), VELOCIDADE);

/** O que a TV mostra para as pessoas entrarem. */
async function convidar(codigo) {
  const base = enderecoPublico({ porta: servidor.address().port });
  return {
    endereco: `${base}/jogar`,
    qr: await QRCode.toDataURL(`${base}/jogar?sala=${codigo}`, { margin: 2, width: 600 }),
  };
}

io.on('connection', (socket) => atender(socket, salas, convidar));
