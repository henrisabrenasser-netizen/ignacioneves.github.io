import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { normais, finais } = JSON.parse(readFileSync(new URL('../data/prompts.json', import.meta.url), 'utf8'));
const todos = [...normais, ...finais];

test('há pelo menos 150 prompts normais e 20 finais', () => {
  assert.ok(normais.length >= 150, `${normais.length} normais`);
  assert.ok(finais.length >= 20, `${finais.length} finais`);
});

test('nenhum prompt repetido', () => {
  const chave = (p) => p.normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  const vistos = new Map();
  for (const prompt of todos) {
    assert.ok(!vistos.has(chave(prompt)), `"${prompt}" repete "${vistos.get(chave(prompt))}"`);
    vistos.set(chave(prompt), prompt);
  }
});

test('prompts curtos, sem sobras de espaço e só com o marcador {jogador}', () => {
  for (const prompt of todos) {
    assert.equal(prompt, prompt.trim());
    assert.ok(prompt.length <= 70, `${prompt.length} caracteres: ${prompt}`);
    assert.doesNotMatch(prompt.replaceAll('{jogador}', ''), /[{}]/, prompt);
  }
  assert.ok(normais.some((p) => p.includes('{jogador}')));
});
