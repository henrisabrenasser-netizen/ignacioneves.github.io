import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cao, PERGUNTAS } from '../server/jogos/cao.js';
import { agir, campos, iniciado } from './apoio.js';

const FATO = {
  texto: 'O animal nacional da Escócia é ____.',
  verdade: 'o unicórnio',
  tambem: ['cavalo com chifre'],
  iscas: ['o texugo', 'a ovelha', 'o corvo'],
  fonte: 'https://www.exemplo.org/x',
};
const novo = (pessoas, opcoes) => iniciado('cao', pessoas, { fixo: { fatos: FATO }, ...opcoes });
const inventar = (jogo, quem, texto) => agir(jogo, quem, 'inventar', { texto });
const qual = (jogo, texto) => jogo.modo.opcoes.findIndex((o) => o.texto === texto);
const apostar = (jogo, quem, texto) => agir(jogo, quem, 'apostar', { opcao: qual(jogo, texto) });

test('acertar vale 1000 e cada pessoa enganada vale 500', () => {
  const jogo = novo(4);
  ['um pato', 'um galo', 'uma vaca', 'um bode'].forEach((t, i) => inventar(jogo, `p${i + 1}`, t));
  assert.equal(jogo.fase, 'ESCOLHER');
  assert.equal(jogo.modo.opcoes.length, 5); // 4 mentiras e a verdade
  apostar(jogo, 'p1', 'o unicórnio');
  apostar(jogo, 'p2', 'um pato');
  apostar(jogo, 'p3', 'um pato');
  apostar(jogo, 'p4', 'um galo');
  assert.equal(jogo.fase, 'REVELAR');
  assert.deepEqual(jogo.pessoas.map((p) => p.pontos), [2000, 500, 0, 0]);
  // Da mentira que menos enganou para a que mais enganou, e a verdade no fim.
  assert.deepEqual(jogo.modo.tv().ordem.map((i) => jogo.modo.opcoes[i].texto), ['um galo', 'um pato', 'o unicórnio']);
  assert.equal(jogo.duracao, 1_500 + 2 * 4_000 + 9_000);
});

test('a verdade digitada de outro jeito é recusada, sem encerrar a vez', () => {
  const jogo = novo(3);
  for (const quase of ['O Unicórnio', 'unicornio', 'um unicórnio.', ' UNICÓRNIO! ', 'cavalo com chifre']) {
    assert.throws(() => inventar(jogo, 'p1', quase), /é a verdade/, quase);
  }
  assert.throws(() => inventar(jogo, 'p1', 'x'.repeat(46)), /até 45/);
  assert.throws(() => inventar(jogo, 'p1', '  '), /Escreva/);
  inventar(jogo, 'p1', 'o texugo.');
  assert.equal(jogo.modo.mentiras.get(jogo.pessoa('p1')), 'o texugo');
  assert.throws(() => inventar(jogo, 'p1', 'outra'), /já mandou/);
});

test('mentiras iguais viram uma opção só, e os dois autores pontuam', () => {
  const jogo = novo(4);
  inventar(jogo, 'p1', 'um dragão');
  inventar(jogo, 'p2', 'Dragão');
  inventar(jogo, 'p3', 'uma foca');
  inventar(jogo, 'p4', 'um rato');
  assert.equal(jogo.modo.opcoes.length, 4);
  assert.throws(() => apostar(jogo, 'p2', 'um dragão'), /é seu/);
  apostar(jogo, 'p3', 'um dragão');
  apostar(jogo, 'p4', 'um dragão');
  apostar(jogo, 'p1', 'uma foca');
  apostar(jogo, 'p2', 'uma foca');
  assert.deepEqual(jogo.pessoas.map((p) => p.pontos), [1000, 1000, 1000, 0]);
});

test('sem mentiras suficientes, o jogo completa até 4 opções sem repetir a de alguém', () => {
  const jogo = novo(3);
  inventar(jogo, 'p1', 'texugo');
  jogo.pular(0);
  assert.deepEqual(jogo.modo.opcoes.map((o) => o.texto).sort(), ['a ovelha', 'o corvo', 'o unicórnio', 'texugo']);
  apostar(jogo, 'p2', 'a ovelha'); // cair na mentira do jogo não dá ponto a ninguém
  jogo.pular(0);
  assert.ok(jogo.pessoas.every((p) => p.pontos === 0));
});

test('apostas inválidas são recusadas', () => {
  const jogo = novo(3);
  jogo.pular(0);
  for (const opcao of [-1, 4, '0', null, undefined, 1.5]) {
    assert.throws(() => agir(jogo, 'p1', 'apostar', { opcao }), /inválida/);
  }
  agir(jogo, 'p1', 'apostar', { opcao: 0 });
  assert.throws(() => agir(jogo, 'p1', 'apostar', { opcao: 1 }), /já apostou/);
});

test('são 5 perguntas, placar depois da 2ª e da 4ª, e a última vale o dobro', () => {
  const jogo = iniciado('cao', 3);
  const fases = [];
  while (jogo.fase !== 'PODIO') {
    fases.push(jogo.fase === 'ESCREVER' ? jogo.modo.numero : jogo.fase);
    if (jogo.fase === 'ESCOLHER') agir(jogo, 'p1', 'apostar', { opcao: jogo.modo.opcoes.findIndex((o) => o.verdade) });
    jogo.pular(0);
  }
  const pergunta = (n) => [n, 'ESCOLHER', 'REVELAR'];
  assert.deepEqual(fases, [...pergunta(1), ...pergunta(2), 'PLACAR', ...pergunta(3), ...pergunta(4), 'PLACAR', ...pergunta(5)]);
  assert.equal(PERGUNTAS, 5);
  assert.equal(jogo.pessoa('p1').pontos, 6000);
  assert.equal(jogo.modo.premios().find((p) => p.titulo === 'Detector de caô').donos[0].id, 'p1');
});

test('nem a verdade nem os autores aparecem antes da revelação', () => {
  const jogo = novo(3);
  const vista = () => JSON.stringify([jogo.modo.tv(), ...jogo.pessoas.map((p) => jogo.modo.celular(p))]);
  assert.ok(!vista().includes('unicórnio'));
  assert.ok(!vista().includes('exemplo.org'));
  ['um pato', 'um galo', 'uma vaca'].forEach((t, i) => inventar(jogo, `p${i + 1}`, t));
  const nomes = new Set([...campos(jogo.modo.tv()), ...jogo.pessoas.flatMap((p) => campos(jogo.modo.celular(p)))]);
  for (const segredo of ['autores', 'verdade', 'vitimas', 'autor', 'fonte']) assert.ok(!nomes.has(segredo), segredo);
  jogo.pular(0);
  assert.equal(jogo.modo.tv().fonte, 'exemplo.org');
  assert.ok(Cao.suspense.includes('REVELAR'));
});
