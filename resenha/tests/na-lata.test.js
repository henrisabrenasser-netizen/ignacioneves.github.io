import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NaLata, emGrupos } from '../server/jogos/na-lata.js';
import { agir, iniciado as iniciar, pularAte } from './apoio.js';

const iniciado = (pessoas, opcoes) => iniciar('na-lata', pessoas, opcoes);

function responderTudo(jogo) {
  for (const pessoa of jogo.jogadores) {
    for (const duelo of jogo.modo.pendentes(pessoa)) {
      agir(jogo, pessoa, 'responder', { duelo: duelo.id, texto: `${pessoa.id} em ${duelo.id}` });
    }
  }
}

const votar = (jogo, pessoa, duelo, opcao) => agir(jogo, pessoa, 'votar', { duelo: duelo.id, opcao });

/** Todos votam na primeira resposta que podem. */
function votarTodos(jogo) {
  const { duelo, votantesDoDuelo } = jogo.modo;
  for (const pessoa of votantesDoDuelo) votar(jogo, pessoa, duelo, duelo.autores[0] === pessoa ? 1 : 0);
  return duelo;
}

function emVotacao(pessoas, opcoes) {
  const jogo = iniciado(pessoas, opcoes);
  responderTudo(jogo);
  assert.equal(jogo.fase, 'DUELO_VOTO');
  return jogo;
}

for (const total of [3, 5, 11, 12]) {
  test(`partida completa com ${total} jogadores`, () => {
    const jogo = iniciado(total);
    const { modo } = jogo;
    const grupos = Math.max(1, Math.floor(total / 3)) * 2;

    for (const [rodada, confrontos] of [[1, total], [2, grupos]]) {
      assert.equal(jogo.fase, 'RESPONDER');
      assert.equal(modo.rodada, rodada);
      assert.equal(modo.duelos.length, confrontos);
      assert.equal(new Set(modo.duelos.map((d) => d.prompt)).size, confrontos);
      for (const pessoa of jogo.jogadores) assert.equal(modo.pendentes(pessoa).length, 2);
      for (const { autores } of modo.duelos) {
        assert.equal(new Set(autores).size, autores.length);
        if (rodada === 1) assert.equal(autores.length, 2);
        else assert.ok(autores.length >= 3 && autores.length <= 5);
      }
      responderTudo(jogo);
      for (let i = 1; i <= confrontos; i += 1) {
        assert.equal(jogo.fase, 'DUELO_VOTO');
        assert.equal(modo.votantesDoDuelo.length, rodada === 1 ? total - 2 : total);
        votarTodos(jogo);
        assert.equal(jogo.fase, 'DUELO_RESULTADO');
        jogo.pular(0);
      }
      assert.equal(jogo.fase, 'PLACAR');
      jogo.pular(0);
    }

    assert.equal(jogo.fase, 'FINAL_RESPONDER');
    for (const pessoa of jogo.jogadores) agir(jogo, pessoa, 'responderFinal', { texto: `final de ${pessoa.id}` });
    assert.equal(jogo.fase, 'FINAL_VOTO');
    const antes = jogo.jogadores.reduce((soma, p) => soma + p.pontos, 0);
    for (const pessoa of jogo.jogadores) {
      const alvo = modo.final.opcoes.findIndex((autor) => autor !== pessoa);
      agir(jogo, pessoa, 'votarFinal', { escolhas: [alvo, alvo, alvo] });
    }
    assert.equal(jogo.fase, 'FINAL_RESULTADO');
    jogo.pular(0);
    assert.equal(jogo.fase, 'PODIO');
    assert.equal(jogo.jogadores.reduce((soma, p) => soma + p.pontos, 0), antes + total * 3 * 500);
  });
}

test('os grupos têm de 3 a 5 pessoas, sem sobrar ninguém', () => {
  for (let n = 3; n <= 12; n += 1) {
    const grupos = emGrupos(Array.from({ length: n }, (_, i) => i));
    assert.equal(grupos.flat().length, n);
    for (const { length } of grupos) assert.ok(length >= 3 && length <= 5, `${n} pessoas: grupo de ${length}`);
  }
});

test('cada um recebe exatamente 2 perguntas em qualquer embaralhada', () => {
  for (let semente = 1; semente <= 100; semente += 1) {
    const jogo = iniciado(3 + (semente % 10), { semente });
    for (const pessoa of jogo.jogadores) assert.equal(jogo.modo.pendentes(pessoa).length, 2);
  }
});

test('briga de grupo: autores votam, mas não em si, e a unanimidade conta sem o próprio autor', () => {
  const jogo = iniciado(4);
  pularAte(jogo, 'PLACAR');
  jogo.pular(0);
  responderTudo(jogo);
  const { duelo, votantesDoDuelo } = jogo.modo;
  assert.equal(duelo.autores.length, 4);
  assert.equal(votantesDoDuelo.length, 4);
  assert.throws(() => votar(jogo, duelo.autores[0], duelo, 0), /inválido/);
  votarTodos(jogo);
  // 3 dos 4 votos, todos os que a resposta podia receber: 2 x (750 + 500).
  assert.deepEqual(duelo.resultado, { pontos: [2500, 500, 0, 0], unanimidade: true, wo: false });
});

test('a plateia vota, mas não responde', () => {
  const jogo = iniciado(14);
  assert.throws(() => agir(jogo, 'p13', 'responder', { duelo: jogo.modo.duelos[0].id, texto: 'oi' }), /não é sua/);
  responderTudo(jogo);
  assert.equal(jogo.modo.votantesDoDuelo.length, 12); // 14 menos os 2 autores
  assert.equal(votarTodos(jogo).votos.size, 12);
  pularAte(jogo, 'FINAL_RESPONDER');
  assert.throws(() => agir(jogo, 'p13', 'responderFinal', { texto: 'oi' }), /só vota/);
});

test('sem resposta do outro lado, quem respondeu ganha 500 sem votação', () => {
  for (const rodada of [1, 2]) {
    const jogo = iniciado(3);
    if (rodada === 2) { pularAte(jogo, 'PLACAR'); jogo.pular(0); }
    const [duelo] = jogo.modo.duelos;
    agir(jogo, duelo.autores[1], 'responder', { duelo: duelo.id, texto: 'só eu respondi' });
    jogo.pular(0);
    assert.equal(jogo.fase, 'DUELO_RESULTADO');
    assert.equal(duelo.resultado.wo, true);
    assert.deepEqual(duelo.resultado.pontos, duelo.autores.map((_, i) => (i === 1 ? 500 : 0)));
    jogo.pular(0);
    assert.equal(jogo.fase, 'PLACAR');
  }
});

test('na briga de grupo, quem não respondeu ainda vota e a resposta vazia não recebe voto', () => {
  const jogo = iniciado(4);
  pularAte(jogo, 'PLACAR');
  jogo.pular(0);
  const [duelo] = jogo.modo.duelos;
  for (const autor of duelo.autores.slice(0, 2)) agir(jogo, autor, 'responder', { duelo: duelo.id, texto: autor.id });
  jogo.pular(0);
  assert.equal(jogo.fase, 'DUELO_VOTO');
  assert.deepEqual(jogo.modo.votantesDoDuelo.map((p) => p.id).sort(), duelo.autores.slice(2).map((p) => p.id).sort());
  assert.throws(() => votar(jogo, duelo.autores[2], duelo, 3), /inválido/);
  votar(jogo, duelo.autores[2], duelo, 0);
  votar(jogo, duelo.autores[3], duelo, 1);
  assert.deepEqual(duelo.resultado.pontos, [1000, 1000, 0, 0]);
});

test('respostas: tamanho, repetição e dono', () => {
  const jogo = iniciado(4);
  const [duelo] = jogo.modo.duelos;
  const [autor] = duelo.autores;
  const intruso = jogo.jogadores.find((p) => !duelo.autores.includes(p));
  const enviar = (texto, quem = autor) => agir(jogo, quem, 'responder', { duelo: duelo.id, texto });

  for (const vazio of ['', '  \n ', '\u200b', null, undefined, 3, {}]) {
    assert.throws(() => enviar(vazio), /Escreva alguma coisa/);
  }
  assert.throws(() => enviar('x'.repeat(81)), /até 80/);
  assert.throws(() => enviar('oi', intruso), /não é sua/);
  enviar(` ${'x'.repeat(80)} `);
  assert.throws(() => enviar('de novo'), /já respondeu/);
});

test('votos: autor, repetição, opção e duelo errados', () => {
  const jogo = emVotacao(5);
  const { duelo, votantesDoDuelo: [eleitor] } = jogo.modo;
  assert.throws(() => votar(jogo, duelo.autores[0], duelo, 1), /seu próprio duelo/);
  assert.throws(() => votar(jogo, eleitor, { id: '1.1.9' }, 0), /já acabou/);
  for (const ruim of [2, -1, '0', null, undefined, NaN]) {
    assert.throws(() => votar(jogo, eleitor, duelo, ruim), /inválido/);
  }
  votar(jogo, eleitor, duelo, 0);
  assert.throws(() => votar(jogo, eleitor, duelo, 1), /já votou/);
});

test('final: 3 votos, podendo repetir, nunca em si', () => {
  const jogo = iniciado(3);
  pularAte(jogo, 'FINAL_RESPONDER');
  for (const p of jogo.jogadores) agir(jogo, p, 'responderFinal', { texto: `resposta de ${p.id}` });
  const { opcoes } = jogo.modo.final;
  const votarFinal = (quem, escolhas) => agir(jogo, quem, 'votarFinal', { escolhas });
  for (const ruim of [[1, 2], [1, 1, 1, 1], [1, 2, 3], [1, 2, -1], [1, 2, '1'], null, 'abc', { length: 3 }]) {
    assert.throws(() => votarFinal(opcoes[0], ruim));
  }
  assert.throws(() => votarFinal(opcoes[0], [0, 1, 2]), /em si/);
  votarFinal(opcoes[0], [1, 1, 2]);
  assert.throws(() => votarFinal(opcoes[0], [1, 1, 2]), /já votou/);
  votarFinal(opcoes[1], [0, 0, 0]);
  votarFinal(opcoes[2], [0, 1, 1]);
  assert.equal(jogo.fase, 'FINAL_RESULTADO');
  assert.deepEqual(opcoes.map((p) => p.pontos), [2000, 2000, 500]);
  assert.ok(opcoes.every((p) => p.pontosVistos === 0)); // o celular só mostra depois da revelação
  jogo.pular(0);
  assert.deepEqual(opcoes.map((p) => p.pontosVistos), [2000, 2000, 500]);
  assert.deepEqual(jogo.classificacao().map((c) => c.posicao), [1, 1, 3]);
});

test('final com uma ou nenhuma resposta não trava', () => {
  const nenhuma = iniciado(3);
  pularAte(nenhuma, 'FINAL_RESPONDER');
  nenhuma.pular(0);
  assert.equal(nenhuma.fase, 'PODIO');

  const uma = iniciado(3);
  pularAte(uma, 'FINAL_RESPONDER');
  agir(uma, 'p1', 'responderFinal', { texto: 'só eu' });
  uma.pular(0);
  assert.equal(uma.fase, 'FINAL_VOTO');
  agir(uma, 'p2', 'votarFinal', { escolhas: [0, 0, 0] });
  agir(uma, 'p3', 'votarFinal', { escolhas: [0, 0, 0] }); // p1 não tem em quem votar
  assert.equal(uma.fase, 'FINAL_RESULTADO');
  assert.equal(uma.pessoa('p1').pontos, 3000);
});

test('quem é expulso perde as respostas que ainda não apareceram', () => {
  const jogo = iniciado(4);
  const lento = jogo.pessoa('p4');
  for (const pessoa of jogo.jogadores.filter((p) => p !== lento)) {
    for (const duelo of jogo.modo.pendentes(pessoa)) {
      agir(jogo, pessoa, 'responder', { duelo: duelo.id, texto: 'pronto' });
    }
  }
  assert.equal(jogo.fase, 'RESPONDER');
  jogo.remover('p4', 0);
  const semAdversario = jogo.modo.duelos.filter((d) => d.autores.includes(lento));
  pularAte(jogo, 'PLACAR');
  assert.ok(semAdversario.every((d) => d.resultado.wo));
  assert.ok(!jogo.classificacao().some((c) => c.pessoa === lento));
});

test('{jogador} vira o apelido de quem não responde aquele prompt', () => {
  for (let semente = 1; semente <= 50; semente += 1) {
    const jogo = iniciado(5, { semente, fixo: { normais: 'O segredo de {jogador}' } });
    for (const { prompt, autores } of jogo.modo.duelos) {
      const citado = jogo.jogadores.find((p) => prompt === `O segredo de ${p.apelido}`);
      assert.ok(citado, prompt);
      assert.ok(!autores.includes(citado));
    }
  }
});

test('grupo maior tem mais tempo para ler', () => {
  const jogo = iniciado(4);
  pularAte(jogo, 'PLACAR');
  jogo.pular(0);
  responderTudo(jogo);
  assert.equal(jogo.duracao, NaLata.tempos.DUELO_VOTO + 8_000);
});
