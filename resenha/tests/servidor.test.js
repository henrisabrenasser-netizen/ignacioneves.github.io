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
    for (const evento of ['jogador:entrar', 'jogador:voltar', 'jogador:agir', 'jogador:reagir', 'comandar', 'desenho']) {
      const resposta = await intruso.pedir(evento, dados);
      assert.equal(resposta.ok, false);
      assert.doesNotMatch(resposta.erro, /Algo deu errado/);
    }
  }
  intruso.emit('jogador:entrar'); // sem dados e sem resposta
  assert.equal((await fetch(base)).status, 200);
});

/** Uma TV e `total` celulares ligados de verdade, com o jogo escolhido e as regras na tela. */
async function partida(id, total) {
  const tv = await ligar();
  const { codigo } = await tv.pedir('tv:abrir', {});
  const celulares = await Promise.all(Array.from({ length: total }, ligar));
  for (const [i, celular] of celulares.entries()) {
    const { token } = await celular.pedir('jogador:entrar', { codigo, apelido: `Pessoa ${i}`, cara: [1, 1, 1] });
    celular.token = token;
  }
  assert.equal((await tv.pedir('comandar', { comando: 'escolher', jogo: id })).ok, true);
  assert.equal((await tv.pedir('comandar', { comando: 'comecar' })).ok, true);
  await tv.esperar((e) => e.fase === 'INTRO');
  await tv.pedir('comandar', { comando: 'pular' });
  await Promise.all(celulares.map((c) => c.esperar((e) => e.fase !== 'LOBBY' && e.fase !== 'INTRO')));
  return { tv, codigo, celulares };
}

test('quem pode mandar o quê', { timeout: 10_000 }, async () => {
  const intruso = await ligar();
  assert.match((await intruso.pedir('comandar', { comando: 'comecar' })).erro, /não está nesta sala/);
  const { tv, celulares: [ana, beto] } = await partida('na-lata', 3);
  assert.match((await beto.pedir('comandar', { comando: 'pular' })).erro, /Só o anfitrião/);
  assert.match((await tv.pedir('jogador:agir', { acao: 'responder' })).erro, /não está nesta sala/);
  assert.match((await ana.pedir('jogador:agir', { acao: 'votar' })).erro, /Não dá para fazer isso agora/);
  assert.equal((await ana.pedir('comandar', { comando: 'pausar' })).ok, true);
  await beto.esperar((e) => e.pausado);
});

test('cair e voltar no meio da partida não perde nada', { timeout: 10_000 }, async () => {
  const { tv, codigo, celulares: [ana] } = await partida('na-lata', 3);
  const primeira = ana.estado.modo.pergunta;
  await ana.pedir('jogador:agir', { acao: 'responder', duelo: primeira.id, texto: 'respondi antes de cair' });
  await ana.esperar((e) => e.modo.pergunta?.id !== primeira.id);
  const segunda = ana.estado.modo.pergunta;
  ana.close();
  await tv.esperar((e) => e.pessoas.some((p) => !p.conectado));

  const volta = await ligar();
  assert.equal((await volta.pedir('jogador:voltar', { codigo, token: ana.token })).ok, true);
  await volta.esperar(() => true);
  assert.equal(volta.estado.eu.apelido, 'Pessoa 0');
  assert.deepEqual(volta.estado.modo.pergunta, segunda);
  const { pessoas } = await tv.esperar((e) => e.pessoas.every((p) => p.conectado));
  assert.equal(pessoas.length, 3);
});

test('um desenho grande vai do celular ao vizinho e à TV', { timeout: 10_000 }, async () => {
  const { tv, celulares } = await partida('telefone', 3);
  const pular = () => tv.pedir('comandar', { comando: 'pular', passo: tv.estado.passo });
  await pular();
  await Promise.all(celulares.map((c) => c.esperar((e) => e.fase === 'DESENHAR')));
  const tracos = Array.from({ length: 100 }, () => [3, 2, ...Array.from({ length: 116 }, () => 1000)]);
  for (const c of celulares) assert.equal((await c.pedir('jogador:agir', { acao: 'desenhar', tracos })).ok, true);
  const { modo } = await celulares[0].esperar((e) => e.fase === 'DESCREVER');
  assert.deepEqual((await celulares[0].pedir('desenho', { chave: modo.desenho })).tracos, tracos);
  assert.equal((await tv.pedir('desenho', { chave: modo.desenho })).ok, false);
  assert.equal(JSON.stringify(celulares[0].estado).includes('tracos'), false);
});

test('reação aparece na TV e expulsão chega ao celular', { timeout: 10_000 }, async () => {
  const { tv, codigo, celulares } = await partida('sua-cara', 4);
  const subiu = once(tv, 'reacao');
  assert.equal((await celulares[1].pedir('jogador:reagir', { qual: 2 })).ok, true);
  assert.deepEqual((await subiu)[0], { qual: 2 });

  const alvo = tv.estado.pessoas.find((p) => p.apelido === 'Pessoa 3');
  const avisado = once(celulares[3], 'expulso');
  assert.equal((await tv.pedir('comandar', { comando: 'expulsar', id: alvo.id })).ok, true);
  await avisado;
  await tv.esperar((e) => e.pessoas.length === 3);
  assert.match((await celulares[3].pedir('jogador:voltar', { codigo, token: celulares[3].token })).erro, /Entre de novo/);
  assert.equal((await tv.pedir('comandar', { comando: 'expulsar', id: alvo.id })).ok, false);
  assert.equal((await tv.pedir('comandar', { comando: 'expulsar' })).ok, false);
});
