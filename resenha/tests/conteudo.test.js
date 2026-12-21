import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarMontes } from '../server/conteudo.js';
import { MAX_MENTIRA } from '../server/jogos/cao.js';
import { MAX_FRASE } from '../server/jogos/telefone.js';
import { essencia } from '../server/texto.js';

const { normais, finais, fatos, palavras, quem, frases } = carregarMontes();

function semRepetir(textos) {
  const vistos = new Map();
  for (const texto of textos) {
    assert.equal(texto, texto.trim());
    assert.ok(!vistos.has(essencia(texto)), `"${texto}" repete "${vistos.get(essencia(texto))}"`);
    vistos.set(essencia(texto), texto);
  }
}

test('há conteúdo para várias partidas sem repetir', () => {
  assert.ok(normais.length >= 150, `${normais.length} normais`);
  assert.ok(finais.length >= 20, `${finais.length} finais`);
  assert.ok(fatos.length >= 40, `${fatos.length} fatos`);
  assert.ok(quem.length >= 80, `${quem.length} perguntas`);
  assert.ok(frases.length >= 60, `${frases.length} frases`);
  assert.ok(palavras.length >= 150, `${palavras.length} palavras`);
});

test('prompts curtos e só com o marcador {jogador}', () => {
  semRepetir([...normais, ...finais]);
  for (const prompt of [...normais, ...finais]) {
    assert.ok(prompt.length <= 70, `${prompt.length} caracteres: ${prompt}`);
    assert.doesNotMatch(prompt.replaceAll('{jogador}', ''), /[{}]/, prompt);
  }
  assert.ok(normais.some((p) => p.includes('{jogador}')));
});

test('todo fato tem uma lacuna, 3 iscas diferentes da verdade e uma fonte', () => {
  semRepetir(fatos.map((f) => f.texto));
  for (const { texto, verdade, tambem, iscas, fonte } of fatos) {
    assert.equal(texto.split('____').length, 2, texto);
    assert.ok(texto.length <= 120, `${texto.length} caracteres: ${texto}`);
    assert.equal(iscas.length, 3);
    for (const opcao of [verdade, ...iscas]) {
      assert.ok(opcao.length <= MAX_MENTIRA, opcao);
      assert.doesNotMatch(opcao, /\.$/, opcao);
    }
    const certas = new Set([verdade, ...tambem].map(essencia));
    assert.equal(new Set(iscas.map(essencia)).size, 3);
    for (const isca of iscas) assert.ok(!certas.has(essencia(isca)), isca);
    assert.equal(new URL(fonte).protocol, 'https:');
  }
});

test('cada palavra do Infiltrado tem vizinhas de sobra para o chute', () => {
  for (const { palavra, vizinhas } of palavras) {
    assert.ok(vizinhas.length >= 5);
    assert.ok(!vizinhas.includes(palavra));
    assert.ok(palavra.length <= 24, palavra);
  }
});

test('perguntas e frases cabem na tela', () => {
  semRepetir(quem);
  semRepetir(frases);
  for (const pergunta of quem) assert.match(pergunta, /^Quem daqui .{5,60}\?$/);
  for (const frase of frases) assert.ok(frase.length <= MAX_FRASE, frase);
});
