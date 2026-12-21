import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pontuarDuelo, pontuarFinal, pontuarWo } from '../server/pontuacao.js';

test('duelo divide 1000 pontos conforme os votos', () => {
  assert.deepEqual(pontuarDuelo([6, 3], 1), { pontos: [667, 333], unanimidade: false });
  assert.deepEqual(pontuarDuelo([1, 1], 1), { pontos: [500, 500], unanimidade: false });
});

test('unanimidade vale +500 só com 3 votos ou mais', () => {
  assert.deepEqual(pontuarDuelo([3, 0], 1), { pontos: [1500, 0], unanimidade: true });
  assert.deepEqual(pontuarDuelo([0, 9], 1), { pontos: [0, 1500], unanimidade: true });
  assert.deepEqual(pontuarDuelo([2, 0], 1), { pontos: [1000, 0], unanimidade: false });
  assert.deepEqual(pontuarDuelo([1, 0], 1), { pontos: [1000, 0], unanimidade: false });
});

test('rodada 2 vale o dobro', () => {
  assert.deepEqual(pontuarDuelo([6, 3], 2).pontos, [1333, 667]);
  assert.deepEqual(pontuarDuelo([9, 0], 2).pontos, [3000, 0]);
});

test('duelo sem nenhum voto não dá pontos', () => {
  assert.deepEqual(pontuarDuelo([0, 0], 1), { pontos: [0, 0], unanimidade: false });
});

test('quem enfrenta alguém sem resposta ganha 500 fixos', () => {
  assert.deepEqual(pontuarWo([true, false]), [500, 0]);
  assert.deepEqual(pontuarWo([false, true]), [0, 500]);
});

test('final vale 500 por voto', () => {
  assert.equal(pontuarFinal(0), 0);
  assert.equal(pontuarFinal(7), 3500);
});
