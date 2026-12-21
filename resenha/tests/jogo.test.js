// O núcleo: pessoas, relógio, pausa e troca de jogos. As regras de cada jogo têm teste próprio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JOGOS, PARTES_DA_CARA } from '../public/js/catalogo.js';
import { PRESSA } from '../server/jogo.js';
import { MODOS } from '../server/jogos/index.js';
import { agir, criar, iniciado, pularAte } from './apoio.js';

test('todo jogo do catálogo existe no servidor, com 3 passos de regras', () => {
  assert.deepEqual(JOGOS.map((j) => j.id).sort(), Object.keys(MODOS).sort());
  for (const { passos, minimo, minutos } of JOGOS) {
    assert.equal(passos.length, 3);
    assert.ok(minimo >= 3 && minutos > 0);
  }
});

for (const { id, minimo, nome } of JOGOS) {
  test(`${nome}: chega ao pódio sozinho, só com o relógio, e volta ao menu`, () => {
    for (const total of [minimo, 11, 14]) {
      const jogo = criar(id, total);
      jogo.comecar(0);
      let agora = 0;
      for (let i = 0; jogo.fase !== 'PODIO'; i += 1) {
        assert.ok(i < 300, `travou em ${jogo.fase}`);
        assert.equal(jogo.conferirRelogio(jogo.prazo - 1), false);
        agora = jogo.prazo;
        assert.equal(jogo.conferirRelogio(agora), true);
      }
      assert.equal(jogo.prazo, null);
      assert.ok(agora <= 25 * 60_000, `${agora / 60_000} minutos`);
      // Zero a zero não coroa ninguém.
      for (const pessoa of jogo.pessoas) if (pessoa.pontos === 0) assert.equal(pessoa.coroas, 0);
      jogo.abrirMenu(agora);
      assert.equal(jogo.fase, 'LOBBY');
      assert.equal(jogo.modo, null);
    }
  });

  test(`${nome}: com gente de menos não começa`, () => {
    const jogo = criar(id, minimo - 1);
    assert.throws(() => jogo.comecar(0), new RegExp(`pelo menos ${minimo}`));
    assert.equal(jogo.fase, 'LOBBY');
  });
}

test('só dá para escolher um jogo que existe, e no menu', () => {
  const jogo = criar('cao', 3);
  for (const ruim of ['truco', '__proto__', 'constructor', null, 3]) {
    assert.throws(() => jogo.escolher(ruim), /não existe/);
  }
  jogo.comecar(0);
  assert.throws(() => jogo.escolher('na-lata'), /agora/);
});

test('as regras saem da tela quando todos os jogadores entendem', () => {
  const jogo = criar('na-lata', 3);
  jogo.comecar(0);
  assert.equal(jogo.fase, 'INTRO');
  agir(jogo, 'p1', 'entendi');
  agir(jogo, 'p1', 'entendi');
  agir(jogo, 'p2', 'entendi');
  assert.equal(jogo.fase, 'INTRO');
  agir(jogo, 'p3', 'entendi');
  assert.equal(jogo.fase, 'RESPONDER');
});

test('ação desconhecida, fora de hora ou de quem não está na sala é recusada', () => {
  const jogo = iniciado('na-lata', 3);
  for (const ruim of ['iniciar', 'avancar', 'remover', 'tv', 'constructor', '__proto__', 'toString', 'votar', null, undefined, {}]) {
    assert.throws(() => agir(jogo, 'p1', ruim), /Não dá para fazer isso agora/);
  }
  assert.throws(() => agir(jogo, 'fantasma', 'responder'), /não está nesta sala/);
  assert.throws(() => jogo.agir('p1', 'responder', undefined, 0), /não é sua/);
});

test('quem entra no meio vira plateia e joga na partida seguinte', () => {
  const jogo = iniciado('na-lata', 3);
  jogo.entrar('novo', 'Atrasado');
  assert.equal(jogo.pessoa('novo').plateia, true);
  pularAte(jogo, 'PODIO');
  jogo.comecar(0); // direto do pódio, sem passar pelo menu
  assert.equal(jogo.fase, 'INTRO');
  assert.equal(jogo.pessoa('novo').plateia, false);
  assert.ok(jogo.pessoas.every((p) => p.pontos === 0));
});

test('quem vence ganha uma coroa, que continua na sala', () => {
  const jogo = iniciado('sua-cara', 3);
  for (let i = 0; i < 8; i += 1) {
    if (jogo.fase === 'PLACAR') jogo.pular(0);
    agir(jogo, 'p1', 'apontar', { quem: 'p1' });
    agir(jogo, 'p2', 'apontar', { quem: 'p1' });
    agir(jogo, 'p3', 'apontar', { quem: 'p2' });
    jogo.pular(0);
  }
  assert.equal(jogo.fase, 'PODIO');
  assert.deepEqual(jogo.pessoas.map((p) => p.coroas), [1, 0, 0]);
  jogo.abrirMenu(0);
  assert.deepEqual(jogo.pessoas.map((p) => [p.coroas, p.pontos]), [[1, 0], [0, 0], [0, 0]]);
});

test('a cara é validada, e uma inválida vira sorteada', () => {
  const jogo = criar('na-lata', 0);
  assert.deepEqual(jogo.entrar('a', 'Ana', [1, 2, 3]).cara, [1, 2, 3]);
  const limites = Object.values(PARTES_DA_CARA);
  for (const ruim of [undefined, null, 'x', [99, -1, 1.5], ['1', {}, null], { length: 3 }]) {
    jogo.mudarCara('a', ruim);
    jogo.pessoa('a').cara.forEach((n, i) => assert.ok(Number.isInteger(n) && n >= 0 && n < limites[i]));
  }
});

test('o anfitrião é a primeira pessoa conectada', () => {
  const jogo = criar('na-lata', 3);
  assert.equal(jogo.anfitriao.id, 'p1');
  jogo.ausentar('p1', true, 0);
  assert.equal(jogo.anfitriao.id, 'p2');
  jogo.ausentar('p1', false, 0);
  assert.equal(jogo.anfitriao.id, 'p1');
  jogo.remover('p1', 0);
  assert.equal(jogo.anfitriao.id, 'p2');
});

test('se só falta quem está sem conexão, o relógio encurta em vez de travar todo mundo', () => {
  const jogo = iniciado('sua-cara', 4);
  jogo.ausentar('p4', true, 1000);
  assert.equal(jogo.restante(1000), 19_000); // ainda faltam os outros
  for (const quem of ['p1', 'p2', 'p3']) agir(jogo, quem, 'apontar', { quem: 'p1' });
  assert.equal(jogo.fase, 'APONTAR');
  assert.equal(jogo.restante(0), PRESSA);
  jogo.ausentar('p4', false, 5000); // voltou a tempo
  jogo.agir('p4', 'apontar', { quem: 'p1' }, 5000);
  assert.equal(jogo.fase, 'REVELAR');
});

test('se todo mundo cair, o jogo segue no ritmo normal', () => {
  const jogo = iniciado('sua-cara', 3);
  for (const { id } of jogo.pessoas) jogo.ausentar(id, true, 0);
  assert.equal(jogo.fase, 'APONTAR');
  assert.equal(jogo.restante(0), 20_000);
});

test('pausa congela o relógio e as ações', () => {
  const jogo = iniciado('sua-cara', 4);
  jogo.pausar(5_000);
  assert.equal(jogo.restante(999_999), 15_000);
  assert.equal(jogo.conferirRelogio(999_999), false);
  assert.throws(() => agir(jogo, 'p1', 'apontar', { quem: 'p2' }), /em pausa/);
  assert.throws(() => jogo.pausar(6_000), /Não há relógio/);
  jogo.continuar(100_000);
  assert.equal(jogo.prazo, 115_000);
  assert.throws(() => jogo.continuar(100_000), /não está em pausa/);
});

test('pular funciona em pausa e a fase seguinte começa com o relógio andando', () => {
  const jogo = iniciado('sua-cara', 4);
  jogo.pausar(0);
  jogo.pular(1_000);
  assert.equal(jogo.fase, 'REVELAR');
  assert.equal(jogo.pausado, false);
  assert.equal(jogo.prazo, 1_000 + MODOS['sua-cara'].tempos.REVELAR);
});

test('pular com clique atrasado não pula a fase seguinte', () => {
  const jogo = iniciado('sua-cara', 3);
  const visto = jogo.passo;
  for (const quem of ['p1', 'p2', 'p3']) agir(jogo, quem, 'apontar', { quem: 'p1' });
  jogo.pular(0, visto);
  assert.equal(jogo.fase, 'REVELAR');
  jogo.pular(0, jogo.passo);
  assert.equal(jogo.fase, 'APONTAR');
});

test('expulsar quem faltava destrava a fase, e durante a pausa só ao continuar', () => {
  for (const emPausa of [false, true]) {
    const jogo = iniciado('sua-cara', 4);
    for (const quem of ['p1', 'p2', 'p3']) agir(jogo, quem, 'apontar', { quem: 'p1' });
    if (emPausa) jogo.pausar(0);
    jogo.remover('p4', 0);
    if (emPausa) {
      assert.equal(jogo.fase, 'APONTAR');
      jogo.continuar(0);
    }
    assert.equal(jogo.fase, 'REVELAR');
  }
});

test('se sobrar gente de menos, volta ao menu', () => {
  const jogo = iniciado('na-lata', 3);
  jogo.remover('p1', 0);
  assert.equal(jogo.fase, 'RESPONDER');
  jogo.remover('p2', 0);
  assert.equal(jogo.fase, 'LOBBY');
});

test('dá para abandonar a partida no meio e escolher outro jogo', () => {
  const jogo = iniciado('na-lata', 4);
  jogo.abrirMenu(0);
  assert.equal(jogo.fase, 'LOBBY');
  assert.throws(() => jogo.abrirMenu(0), /já está aberto/);
  jogo.escolher('infiltrado');
  jogo.comecar(0);
  jogo.pular(0);
  assert.equal(jogo.fase, 'PALAVRA');
});
