import { fileURLToPath } from 'node:url';
import express from 'express';

const PORTA = Number(process.env.PORT ?? 3000);
const PUBLICO = fileURLToPath(new URL('../public', import.meta.url));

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
  console.log(`Resenha no ar. Abra na TV: http://localhost:${port}`);
});
