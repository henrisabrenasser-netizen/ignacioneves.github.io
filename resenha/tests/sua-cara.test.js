import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERGUNTAS } from '../server/jogos/sua-cara.js';
import { agir, iniciado } from './apoio.js';

const novo = (pessoas) => iniciado('sua-cara', pessoas);
/** votos('p2', 'p2', 'p1'): p1 aponta p2, p2 aponta p2, p3 aponta p1. */
const votos = (jogo, ...alvos) => alvos.forEach((quem, i) => agir(jogo, `p${i + 1}`, 'apontar', { quem }));

test('ganha 500 quem vai com a maioria, e 250 quem foi apontado', () => {
  const jogo = novo(4);
  votos(jogo, 'p2', 'p2', 'p2', 'p1'); // p2 aponta a si, e pode
  assert.equal(jogo.fase, 'REVELAR');
  assert.deepEqual(jogo.pessoas.map((p) => p.pontos), [500, 750, 500, 0]);
  const { eleitos, outros } = jogo.modo.tv();
  assert.deepEqual(eleitos.map((e) => [e.pessoa.id, e.eleitores.map((x) => x.id)]), [['p2', ['p1', 'p2', 'p3']]]);
  assert.deepEqual(outros.map((e) => e.pessoa.id), ['p1']);
});

test('empate premia os dois lados, e um voto para cada não premia ninguém', () => {
  const empate = novo(4);
  votos(empate, 'p2', 'p1', 'p2', 'p1');
  assert.deepEqual(empate.pessoas.map((p) => p.pontos), [750, 750, 500, 500]);

  const cadaUm = novo(3);
  votos(cadaUm, 'p2', 'p3', 'p1');
  assert.ok(cadaUm.pessoas.every((p) => p.pontos === 0));
  assert.equal(cadaUm.modo.tv().eleitos.length, 0);
  assert.equal(cadaUm.modo.tv().outros.length, 3);
});

test('a última pergunta vale o dobro e há placar no meio', () => {
  const jogo = novo(3);
  let placares = 0;
  while (jogo.fase !== 'PODIO') {
    if (jogo.fase === 'PLACAR') { placares += 1; assert.equal(jogo.modo.numero, PERGUNTAS / 2); }
    if (jogo.fase === 'APONTAR' && jogo.modo.numero === PERGUNTAS) votos(jogo, 'p1', 'p1', 'p1');
    else jogo.pular(0);
  }
  assert.equal(placares, 1);
  assert.deepEqual(jogo.pessoas.map((p) => p.pontos), [1500, 1000, 1000]);
});

test('votos inválidos são recusados e ninguém vê os votos antes da hora', () => {
  const jogo = novo(3);
  jogo.entrar('fora', 'Plateia');
  for (const quem of ['zz', null, undefined, 0, {}, 'fora']) {
    assert.throws(() => agir(jogo, 'p1', 'apontar', { quem }), /Escolha alguém/);
  }
  agir(jogo, 'p1', 'apontar', { quem: 'p2' });
  assert.throws(() => agir(jogo, 'p1', 'apontar', { quem: 'p3' }), /já apontou/);
  assert.deepEqual(Object.keys(jogo.modo.tv()).sort(), ['numero', 'pergunta', 'peso', 'total', 'votantes', 'votaram']);
  agir(jogo, 'fora', 'apontar', { quem: 'p2' }); // a plateia aponta, mas não pode ser apontada
});
