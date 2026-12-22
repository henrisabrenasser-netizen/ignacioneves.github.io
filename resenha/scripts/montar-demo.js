// Monta em `demo/pronta/` a versão que roda inteira no navegador, contra bots:
//   npm run demo
// São os mesmos arquivos do jogo; só muda quem faz o papel do Socket.IO.
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';

const RAIZ = new URL('../', import.meta.url);
const SAIDA = new URL('demo/pronta/', RAIZ);
const mudar = async (arquivo, trocar) => {
  const url = new URL(arquivo, SAIDA);
  await writeFile(url, trocar(await readFile(url, 'utf8')));
};

await rm(SAIDA, { recursive: true, force: true });
await mkdir(new URL('demo/', SAIDA), { recursive: true });
for (const pasta of ['public', 'server', 'data']) await cp(new URL(pasta, RAIZ), new URL(pasta, SAIDA), { recursive: true });
await cp(new URL('scripts/cerebro.js', RAIZ), new URL('scripts/cerebro.js', SAIDA));
await cp(new URL('demo/index.html', RAIZ), new URL('index.html', SAIDA));
for (const nome of ['motor.js', 'bots.js', 'ponte.js', 'crypto.js', 'fs.js', 'demo.css', 'dicas.json']) {
  await cp(new URL(`demo/${nome}`, RAIZ), new URL(`demo/${nome}`, SAIDA));
}
// Só servem para o servidor de verdade.
for (const nome of ['index.js', 'endereco.js']) await rm(new URL(`server/${nome}`, SAIDA));

// Sem servidor não há raiz do site: os endereços passam a ser relativos.
for (const nome of ['tv.html', 'jogar.html']) {
  await mudar(`public/${nome}`, (html) => html
    .replace('/socket.io/socket.io.js', '../demo/ponte.js')
    .replace(/(src|href)="\//g, '$1="'));
}
for (const nome of await readdir(new URL('public/css/', SAIDA))) {
  await mudar(`public/css/${nome}`, (css) => css.replaceAll("url('/", "url('../"));
}
console.log('Pronta em demo/pronta/. Precisa ser aberta por um servidor de arquivos, não direto do disco.');
