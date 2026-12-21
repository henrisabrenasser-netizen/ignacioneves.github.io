import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agir, iniciado, pularAte } from './apoio.js';

const novo = (pessoas, opcoes) => iniciado('infiltrado', pessoas, opcoes);
const inocentes = (jogo) => jogo.jogadores.filter((p) => !jogo.modo.infiltrados.includes(p));
const acusar = (jogo, quem, ...alvos) => agir(jogo, quem, 'acusar', { suspeitos: alvos.map((a) => a.id) });

test('um infiltrado até 7 pessoas, dois a partir de 8', () => {
  for (const [total, quantos] of [[4, 1], [7, 1], [8, 2], [12, 2]]) {
    assert.equal(novo(total).modo.infiltrados.length, quantos);
  }
});

test('com até 5 pessoas são duas voltas de pistas', () => {
  for (const [total, falas] of [[4, 8], [5, 10], [6, 6], [11, 11]]) {
    assert.equal(novo(total).modo.falas.length, falas);
  }
});

test('só quem está na vez pode dizer que já falou', () => {
  const jogo = novo(6);
  for (const p of jogo.jogadores) agir(jogo, p, 'decorei');
  assert.equal(jogo.fase, 'DICAS');
  const [primeiro, segundo] = jogo.modo.falas;
  assert.throws(() => agir(jogo, segundo, 'falei'), /não é a sua vez/);
  assert.equal(jogo.modo.celular(primeiro).minhaVez, true);
  assert.equal(jogo.modo.celular(segundo).faltamParaMim, 1);
  for (const pessoa of jogo.modo.falas) agir(jogo, pessoa, 'falei');
  assert.equal(jogo.fase, 'VOTO');
});

test('infiltrado pego: quem acertou ganha 500, e o chute certo salva 750', () => {
  const jogo = novo(5);
  pularAte(jogo, 'VOTO');
  const [espiao] = jogo.modo.infiltrados;
  const [a, b, c, d] = inocentes(jogo);
  acusar(jogo, a, espiao);
  acusar(jogo, b, espiao);
  acusar(jogo, c, espiao);
  acusar(jogo, d, a);
  acusar(jogo, espiao, a);
  assert.equal(jogo.fase, 'CHUTE');
  assert.deepEqual([a, b, c, d, espiao].map((p) => p.pontos), [500, 500, 500, 0, 0]);
  assert.throws(() => agir(jogo, a, 'chutar', { palavra: jogo.modo.carta.palavra }), /Só quem foi pego/);
  assert.throws(() => agir(jogo, espiao, 'chutar', { palavra: 'nada disso' }), /inválido/);
  assert.equal(jogo.modo.celular(espiao).opcoes.length, 6);
  agir(jogo, espiao, 'chutar', { palavra: jogo.modo.carta.palavra });
  assert.equal(jogo.fase, 'RESULTADO');
  assert.equal(espiao.pontos, 750);
  assert.deepEqual(jogo.modo.tv().infiltrados.map((i) => [i.pego, i.acertou]), [[true, true]]);
});

test('infiltrado que escapa ganha 1500 e não chuta', () => {
  const jogo = novo(4);
  pularAte(jogo, 'VOTO');
  const [espiao] = jogo.modo.infiltrados;
  const [a, b, c] = inocentes(jogo);
  acusar(jogo, a, b);
  acusar(jogo, c, b);
  acusar(jogo, b, espiao);
  acusar(jogo, espiao, b);
  assert.equal(jogo.fase, 'RESULTADO');
  assert.equal(espiao.pontos, 1500);
  assert.equal(b.pontos, 500);
});

test('empate conta contra o infiltrado, e sem voto nenhum ele escapa', () => {
  const empate = novo(4);
  pularAte(empate, 'VOTO');
  const [espiao] = empate.modo.infiltrados;
  const [a, b, c] = inocentes(empate);
  acusar(empate, a, espiao);
  acusar(empate, b, espiao);
  acusar(empate, c, a);
  acusar(empate, espiao, a);
  assert.equal(empate.fase, 'CHUTE');

  const calados = novo(4);
  pularAte(calados, 'VOTO');
  calados.pular(0);
  assert.equal(calados.fase, 'RESULTADO');
  assert.equal(calados.modo.infiltrados[0].pontos, 1500);
});

test('com dois infiltrados, cada um acusa duas pessoas diferentes', () => {
  const jogo = novo(8);
  pularAte(jogo, 'VOTO');
  const [x, y] = jogo.modo.infiltrados;
  const [a, b] = inocentes(jogo);
  assert.throws(() => acusar(jogo, a, x), /Escolha 2/);
  assert.throws(() => acusar(jogo, a, x, x), /Escolha 2/);
  assert.throws(() => acusar(jogo, a, a, x), /em si/);
  assert.throws(() => agir(jogo, a, 'acusar', { suspeitos: ['zz', x.id] }), /inválido/);
  for (const ruim of [null, 'ab', { length: 2 }]) {
    assert.throws(() => agir(jogo, a, 'acusar', { suspeitos: ruim }), /Escolha 2/);
  }
  acusar(jogo, a, x, y);
  acusar(jogo, b, x, a);
  jogo.pular(0);
  assert.deepEqual([a.pontos, b.pontos], [1000, 500]);
});

test('o papel de infiltrado roda entre as pessoas', () => {
  const jogo = novo(4);
  const foram = [];
  for (let rodada = 1; rodada <= 3; rodada += 1) {
    foram.push(jogo.modo.infiltrados[0]);
    pularAte(jogo, rodada === 3 ? 'PODIO' : 'PLACAR');
    if (rodada < 3) jogo.pular(0);
  }
  assert.equal(new Set(foram).size, 3);
});

test('a palavra e os infiltrados não vazam antes da hora', () => {
  const jogo = novo(9);
  const { modo } = jogo;
  jogo.entrar('fora', 'Plateia');
  const { palavra } = modo.carta;
  while (jogo.fase !== 'RESULTADO') {
    const tv = JSON.stringify(modo.tv());
    assert.ok(!tv.includes(`"${palavra}"`), `a TV mostrou a palavra em ${jogo.fase}`);
    if (jogo.fase !== 'CHUTE') assert.ok(!('infiltrados' in modo.tv()) && !('pegos' in modo.tv()));
    for (const pessoa of jogo.pessoas) {
      const visao = modo.celular(pessoa);
      const sabe = !modo.infiltrados.includes(pessoa) && !pessoa.plateia;
      if (!modo.pegos.includes(pessoa) || jogo.fase !== 'CHUTE') {
        assert.equal(JSON.stringify(visao).includes(`"${palavra}"`), sabe, `${pessoa.id} em ${jogo.fase}`);
      }
      assert.equal(visao.infiltrado, modo.infiltrados.includes(pessoa));
    }
    if (jogo.fase === 'VOTO') {
      for (const p of inocentes(jogo)) acusar(jogo, p, ...modo.infiltrados);
    }
    jogo.pular(0);
  }
});

test('se o infiltrado sai, a rodada recomeça; se quem saiu estava falando, a vez passa', () => {
  const jogo = novo(5);
  const espiao = jogo.modo.infiltrados[0];
  pularAte(jogo, 'DICAS');
  jogo.remover(espiao.id, 0);
  assert.equal(jogo.fase, 'PALAVRA');
  assert.equal(jogo.modo.rodada, 1);
  assert.equal(jogo.modo.infiltrados.length, 1);

  const outro = novo(8);
  pularAte(outro, 'DICAS');
  const falando = outro.modo.falas.find((p) => !outro.modo.infiltrados.includes(p));
  while (outro.modo.falando !== falando) outro.pular(0);
  const [, seguinte] = outro.modo.falas.slice(outro.modo.vez);
  outro.remover(falando.id, 0);
  assert.equal(outro.fase, seguinte ? 'DICAS' : 'VOTO');
  if (seguinte) assert.equal(outro.modo.falando, seguinte);
});
