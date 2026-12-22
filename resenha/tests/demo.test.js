import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { semEnfeite } from '../server/texto.js';

const ler = (arquivo) => JSON.parse(readFileSync(new URL(`../${arquivo}`, import.meta.url), 'utf8'));

test('os bots da demonstração têm o que dizer sobre toda palavra do Infiltrado, sem entregar', () => {
  const dicas = ler('demo/dicas.json');
  for (const palavra of Object.values(ler('data/palavras.json')).flat()) {
    assert.ok(dicas[palavra]?.length >= 2, `faltam dicas para ${palavra}`);
    for (const dica of dicas[palavra]) {
      assert.ok(!semEnfeite(palavra).includes(semEnfeite(dica)), `"${dica}" entrega ${palavra}`);
    }
  }
});
