import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { io } from 'socket.io-client';

const INDEX = fileURLToPath(new URL('../server/index.js', import.meta.url));

function iniciar(porta) {
  return spawn(process.execPath, [INDEX], { env: { ...process.env, PUBLIC_URL: '', PORT: String(porta) } });
}

let processo;
let base;

before(async () => {
  processo = iniciar(0); // porta 0: o sistema escolhe uma livre
  const [saida] = await once(processo.stdout, 'data');
  base = String(saida).match(/http:\/\/\S+/)[0];
}, { timeout: 10_000 });

const clientes = [];
after(() => {
  for (const cliente of clientes) cliente.close();
  processo.kill();
});

/** Liga uma tela de verdade ao servidor, guardando os estados que chegam. */
async function ligar() {
  const cliente = io(base, { forceNew: true });
  clientes.push(cliente);
  cliente.on('estado', (estado) => { cliente.estado = estado; });
  await once(cliente, 'connect');
  cliente.pedir = (evento, dados) => cliente.timeout(3000).emitWithAck(evento, dados);
  cliente.esperar = async (condicao) => {
    while (!cliente.estado || !condicao(cliente.estado)) await once(cliente, 'estado');
    return cliente.estado;
  };
  return cliente;
}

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

test('dois celulares entram na sala e aparecem na TV', { timeout: 10_000 }, async () => {
  const tv = await ligar();
  const sala = await tv.pedir('tv:abrir', {});
  assert.match(sala.endereco, /^http:\/\/.+\/jogar$/);
  assert.match(sala.qr, /^data:image\/png;base64,/);

  const [ana, beto] = [await ligar(), await ligar()];
  assert.equal((await ana.pedir('jogador:entrar', { codigo: sala.codigo, apelido: 'Ana' })).ok, true);
  assert.equal((await beto.pedir('jogador:entrar', { codigo: sala.codigo, apelido: 'Beto' })).ok, true);
  const { pessoas } = await tv.esperar((e) => e.pessoas.length === 2);
  assert.deepEqual(pessoas.map((p) => p.apelido), ['Ana', 'Beto']);
});

test('pedidos malformados são recusados sem derrubar o servidor', { timeout: 10_000 }, async () => {
  const intruso = await ligar();
  for (const dados of [null, undefined, 7, 'x', [], { codigo: {} }, { codigo: 'BBBB', apelido: {} }]) {
    for (const evento of ['jogador:entrar', 'jogador:voltar']) {
      const resposta = await intruso.pedir(evento, dados);
      assert.equal(resposta.ok, false);
      assert.doesNotMatch(resposta.erro, /Algo deu errado/);
    }
  }
  intruso.emit('jogador:entrar'); // sem dados e sem resposta
  assert.equal((await fetch(base)).status, 200);
});

test('celular não comanda a partida e TV não joga', { timeout: 10_000 }, async () => {
  const tv = await ligar();
  const { codigo } = await tv.pedir('tv:abrir', {});
  const ana = await ligar();
  await ana.pedir('jogador:entrar', { codigo, apelido: 'Ana' });
  assert.match((await ana.pedir('tv:comecar', {})).erro, /Só a TV/);
  assert.match((await tv.pedir('tv:comecar', {})).erro, /pelo menos 3/);
  assert.match((await tv.pedir('jogador:votar', { duelo: '1.1.1', opcao: 0 })).erro, /não está nesta sala/);
  assert.match((await ana.pedir('jogador:responder', null)).erro, /Não dá para fazer isso agora/);
});

/** TV e `total` celulares com a partida começada. */
async function partida(total) {
  const tv = await ligar();
  const { codigo } = await tv.pedir('tv:abrir', {});
  const celulares = [];
  for (let i = 0; i < total; i += 1) {
    const celular = await ligar();
    const { token } = await celular.pedir('jogador:entrar', { codigo, apelido: `Pessoa ${i}` });
    Object.assign(celular, { token, apelido: `Pessoa ${i}` });
    celulares.push(celular);
  }
  assert.equal((await tv.pedir('tv:comecar', {})).ok, true);
  await Promise.all(celulares.map((c) => c.esperar((e) => e.fase === 'RESPONDER')));
  return { tv, codigo, celulares };
}

test('cair e voltar no meio da partida não perde nada', { timeout: 10_000 }, async () => {
  const { tv, codigo, celulares: [ana] } = await partida(3);
  const primeira = ana.estado.pergunta;
  await ana.pedir('jogador:responder', { duelo: primeira.id, texto: 'respondi antes de cair' });
  await ana.esperar((e) => e.pergunta?.id !== primeira.id);
  const segunda = ana.estado.pergunta;
  ana.close();
  await tv.esperar((e) => e.pessoas.some((p) => !p.conectado));

  const volta = await ligar();
  assert.equal((await volta.pedir('jogador:voltar', { codigo, token: ana.token })).ok, true);
  await volta.esperar(() => true);
  assert.equal(volta.estado.eu.apelido, 'Pessoa 0');
  assert.deepEqual(volta.estado.pergunta, segunda);
  const { pessoas } = await tv.esperar((e) => e.pessoas.every((p) => p.conectado));
  assert.equal(pessoas.length, 3);
});

test('controles da TV: pausar, continuar, pular e expulsar', { timeout: 10_000 }, async () => {
  const { tv, codigo, celulares } = await partida(4);
  const [ana] = celulares;

  await tv.pedir('tv:pausar');
  await ana.esperar((e) => e.pausado);
  const parado = ana.estado.restante;
  const recusa = await ana.pedir('jogador:responder', { duelo: ana.estado.pergunta.id, texto: 'oi' });
  assert.match(recusa.erro, /em pausa/);
  await tv.pedir('tv:continuar');
  await ana.esperar((e) => !e.pausado);
  assert.ok(Math.abs(ana.estado.restante - parado) < 100);

  const alvo = tv.estado.pessoas.find((p) => p.apelido === 'Pessoa 3');
  const avisado = once(celulares[3], 'expulso');
  assert.equal((await tv.pedir('tv:expulsar', { id: alvo.id })).ok, true);
  await avisado;
  await tv.esperar((e) => e.pessoas.length === 3);
  assert.match((await celulares[3].pedir('jogador:voltar', { codigo, token: celulares[3].token })).erro, /Entre de novo/);
  assert.equal((await tv.pedir('tv:expulsar', { id: alvo.id })).ok, false);
  assert.equal((await tv.pedir('tv:expulsar', null)).ok, false);

  // Ninguém respondeu: pular leva direto ao placar.
  await tv.pedir('tv:pular', { passo: tv.estado.passo });
  await tv.esperar((e) => e.fase === 'PLACAR');
  for (const comando of ['tv:pausar', 'tv:pular', 'tv:expulsar', 'tv:denovo']) {
    assert.match((await ana.pedir(comando, { id: alvo.id })).erro, /Só a TV/);
  }
  while (tv.estado.fase !== 'PODIO') {
    const { passo } = tv.estado;
    await tv.pedir('tv:pular', { passo });
    await tv.esperar((e) => e.passo !== passo);
  }
  assert.equal((await tv.pedir('tv:denovo')).ok, true);
  await tv.esperar((e) => e.fase === 'LOBBY');
});
