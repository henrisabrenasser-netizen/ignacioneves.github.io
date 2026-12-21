import { fileURLToPath } from 'node:url';
import express from 'express';
import QRCode from 'qrcode';
import { Server } from 'socket.io';
import { Baralho } from './baralho.js';
import { carregarMontes } from './conteudo.js';
import { enderecoPublico, ipsLocais } from './endereco.js';
import { ErroDeJogo } from './jogo.js';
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

io.on('connection', (socket) => {
  let sala = null;
  let meuId = null; // null enquanto for uma TV

  /** Liga um evento a uma ação e devolve o resultado (ou o erro) a quem pediu. */
  function ao(evento, acao) {
    socket.on(evento, async (dados, responder) => {
      const devolver = typeof responder === 'function' ? responder : () => {};
      try {
        const pedido = dados !== null && typeof dados === 'object' ? dados : {};
        devolver({ ok: true, ...await acao(pedido) });
      } catch (erro) {
        const conhecido = erro instanceof ErroDeJogo;
        if (!conhecido) console.error(`Erro em ${evento}:`, erro);
        devolver({ ok: false, erro: conhecido ? erro.message : 'Algo deu errado. Tente de novo.' });
      }
    });
  }

  function sairDaSala() {
    const anterior = sala;
    sala = null;
    meuId = null;
    if (!anterior) return;
    anterior.desconectar(socket);
    salas.apagarSeAbandonada(anterior);
  }

  ao('tv:abrir', async ({ codigo, chave }) => {
    sairDaSala();
    sala = salas.abrirNaTv({ codigo, chave });
    sala.conectarTv(socket);
    const base = enderecoPublico({ porta: servidor.address().port });
    return {
      codigo: sala.codigo,
      chave: sala.chave,
      endereco: `${base}/jogar`,
      qr: await QRCode.toDataURL(`${base}/jogar?sala=${sala.codigo}`, { margin: 2, width: 600 }),
    };
  });

  ao('jogador:entrar', ({ codigo, apelido, cara }) => {
    const destino = salas.achar(codigo);
    sairDaSala();
    const entrada = destino.entrar(apelido, socket, cara);
    sala = destino;
    meuId = entrada.id;
    return { codigo: sala.codigo, token: entrada.token };
  });

  ao('jogador:voltar', ({ codigo, token }) => {
    const destino = salas.achar(codigo);
    sairDaSala();
    meuId = destino.voltar(token, socket).id;
    sala = destino;
    return { codigo: sala.codigo };
  });

  /** Ação de quem está jogando pelo celular. */
  function aoJogar(evento, acao) {
    ao(evento, (dados) => {
      if (!sala || !meuId) throw new ErroDeJogo('Você não está nesta sala.');
      acao(dados);
    });
  }

  aoJogar('jogador:cara', ({ cara }) => sala.agir((jogo) => jogo.mudarCara(meuId, cara)));
  aoJogar('jogador:agir', ({ acao, ...dados }) => {
    sala.agir((jogo, agora) => jogo.agir(meuId, acao, dados, agora));
  });
  aoJogar('jogador:reagir', ({ qual }) => sala.reagir(meuId, qual));

  ao('comandar', ({ comando, ...dados }) => {
    if (!sala) throw new ErroDeJogo('Você não está nesta sala.');
    sala.comandar(meuId, comando, dados);
  });

  ao('desenho', ({ chave }) => {
    if (!sala) throw new ErroDeJogo('Você não está nesta sala.');
    return { tracos: sala.desenho(meuId, chave) };
  });

  socket.on('disconnect', sairDaSala);
});
