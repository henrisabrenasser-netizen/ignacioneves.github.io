import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Baralho } from '../server/baralho.js';

test('não repete enquanto houver prompt novo, e recomeça quando acaba', () => {
  const normais = Array.from({ length: 30 }, (_, i) => `n${i}`);
  const baralho = new Baralho({ normais, finais: ['f1', 'f2'] });
  for (let volta = 0; volta < 2; volta += 1) {
    const saiu = normais.map(() => baralho.sortear('normais'));
    assert.deepEqual([...saiu].sort(), [...normais].sort());
  }
  assert.notEqual(baralho.sortear('finais'), baralho.sortear('finais'));
});
