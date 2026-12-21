import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const INDEX = fileURLToPath(new URL('../server/index.js', import.meta.url));

function iniciar(porta) {
  return spawn(process.execPath, [INDEX], { env: { ...process.env, PORT: String(porta) } });
}

let processo;
let base;

before(async () => {
  processo = iniciar(0); // porta 0: o sistema escolhe uma livre
  const [saida] = await once(processo.stdout, 'data');
  base = String(saida).match(/http:\/\/\S+/)[0];
}, { timeout: 10_000 });

after(() => processo.kill());

test('a TV abre em /', async () => {
  const resposta = await fetch(`${base}/`);
  assert.equal(resposta.status, 200);
  assert.match(await resposta.text(), /class="tv"/);
});

test('o celular abre em /jogar', async () => {
  const resposta = await fetch(`${base}/jogar`);
  assert.equal(resposta.status, 200);
  assert.match(await resposta.text(), /class="celular"/);
});

test('o CSS é servido', async () => {
  const resposta = await fetch(`${base}/css/base.css`);
  assert.equal(resposta.status, 200);
  assert.match(resposta.headers.get('content-type'), /text\/css/);
});

test('o código do servidor não fica acessível pelo navegador', async () => {
  for (const caminho of ['/server/index.js', '/package.json', '/..%2fpackage.json']) {
    const resposta = await fetch(base + caminho);
    assert.ok(resposta.status >= 400, `${caminho} respondeu ${resposta.status}`);
  }
});

test('porta ocupada dá uma mensagem clara', { timeout: 10_000 }, async () => {
  const segundo = iniciar(new URL(base).port);
  let erro = '';
  segundo.stderr.on('data', (parte) => { erro += parte; });
  const [codigo] = await once(segundo, 'close');
  assert.equal(codigo, 1);
  assert.match(erro, /já está em uso/);
});
