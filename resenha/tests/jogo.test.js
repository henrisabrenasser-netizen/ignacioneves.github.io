import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Jogo, TEMPOS } from '../server/jogo.js';

/** Sorteio repetível, para um teste que falhar sempre falhar igual. */
function sorteioFixo(semente = 1) {
  let s = semente;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function criar(pessoas, { semente, prompt } = {}) {
  let n = 0;
  const jogo = new Jogo({
    sortearPrompt: (tipo) => prompt ?? `${tipo} ${n += 1}`,
    aleatorio: sorteioFixo(semente),
  });
  for (let i = 1; i <= pessoas; i += 1) jogo.entrar(`p${i}`, `Pessoa ${i}`);
  return jogo;
}

function iniciado(pessoas, opcoes) {
  const jogo = criar(pessoas, opcoes);
  jogo.comecar(0);
  return jogo;
}

function responderTudo(jogo, agora = 0) {
  for (const pessoa of jogo.jogadores) {
    for (const duelo of jogo.pendentes(pessoa)) {
      jogo.responder(pessoa.id, duelo.id, `${pessoa.id} em ${duelo.id}`, agora);
    }
  }
}

function votarTodos(jogo, escolher = () => 0, agora = 0) {
  const { duelo } = jogo;
  jogo.votantesDoDuelo.forEach((pessoa, i) => jogo.votar(pessoa.id, duelo.id, escolher(i), agora));
  return duelo;
}

/** Joga até a votação do primeiro duelo. */
function emVotacao(pessoas, opcoes) {
  const jogo = iniciado(pessoas, opcoes);
  responderTudo(jogo);
  assert.equal(jogo.fase, 'DUELO_VOTO');
  return jogo;
}

function pularAte(jogo, fase) {
  for (let i = 0; jogo.fase !== fase; i += 1) {
    assert.ok(i < 100, `não chegou em ${fase}`);
    jogo.pular(0);
  }
}

for (const total of [3, 11, 12]) {
  test(`partida completa com ${total} jogadores`, () => {
    const jogo = iniciado(total);
    const fases = [];

    for (const rodada of [1, 2]) {
      assert.equal(jogo.fase, 'RESPONDER');
      assert.equal(jogo.rodada, rodada);
      assert.equal(jogo.duelos.length, total);
      assert.equal(new Set(jogo.duelos.map((d) => d.prompt)).size, total);
      for (const pessoa of jogo.jogadores) assert.equal(jogo.pendentes(pessoa).length, 2);
      for (const { autores } of jogo.duelos) assert.notEqual(autores[0], autores[1]);

      responderTudo(jogo);
      for (let i = 1; i <= total; i += 1) {
        assert.equal(jogo.fase, 'DUELO_VOTO');
        assert.equal(jogo.numeroDoDuelo, i);
        assert.equal(jogo.votantesDoDuelo.length, total - 2);
        votarTodos(jogo);
        assert.equal(jogo.fase, 'DUELO_RESULTADO');
        jogo.pular(0);
      }
      assert.equal(jogo.fase, 'PLACAR');
      fases.push(jogo.classificacao().reduce((soma, c) => soma + c.pontos, 0));
      jogo.pular(0);
    }

    // Todos os votos vão para a 1ª resposta: 1000 por duelo, mais 500 se houver 3 votos.
    const porDuelo = total - 2 >= 3 ? 1500 : 1000;
    assert.deepEqual(fases, [porDuelo * total, porDuelo * total * 3]);

    assert.equal(jogo.fase, 'FINAL_RESPONDER');
    for (const pessoa of jogo.jogadores) jogo.responderFinal(pessoa.id, `final de ${pessoa.id}`, 0);
    assert.equal(jogo.fase, 'FINAL_VOTO');
    for (const pessoa of jogo.jogadores) {
      const alvo = jogo.final.opcoes.findIndex((autor) => autor !== pessoa);
      jogo.votarFinal(pessoa.id, [alvo, alvo, alvo], 0);
    }
    assert.equal(jogo.fase, 'PODIO');
    const soma = jogo.classificacao().reduce((s, c) => s + c.pontos, 0);
    assert.equal(soma, fases[1] + total * 3 * 500);
    assert.equal(jogo.prazo, null);
  });
}

test('menos de 3 jogadores não começa', () => {
  assert.throws(() => criar(2).comecar(0), /pelo menos 3/);
});

test('cada um recebe exatamente 2 prompts em qualquer embaralhada', () => {
  for (let semente = 1; semente <= 200; semente += 1) {
    const jogo = iniciado(3 + (semente % 10), { semente });
    for (const pessoa of jogo.jogadores) assert.equal(jogo.pendentes(pessoa).length, 2);
  }
});

test('a plateia vota, mas não responde', () => {
  const jogo = iniciado(14);
  assert.equal(jogo.jogadores.length, 12);
  assert.throws(() => jogo.responder('p13', jogo.duelos[0].id, 'oi', 0), /não é sua/);
  responderTudo(jogo);
  assert.equal(jogo.votantesDoDuelo.length, 12); // 14 menos os 2 autores
  assert.equal(votarTodos(jogo).votos.size, 12);
  pularAte(jogo, 'FINAL_RESPONDER');
  assert.throws(() => jogo.responderFinal('p13', 'oi', 0), /só vota/);
  assert.equal(jogo.classificacao().length, 12);
});

test('quem entra no meio vira plateia e joga na partida seguinte', () => {
  const jogo = iniciado(3);
  jogo.entrar('novo', 'Atrasado');
  assert.equal(jogo.pessoa('novo').plateia, true);
  pularAte(jogo, 'PODIO');
  jogo.jogarDeNovo();
  assert.equal(jogo.fase, 'LOBBY');
  assert.equal(jogo.pessoa('novo').plateia, false);
  assert.ok(jogo.pessoas.every((p) => p.pontos === 0));
  jogo.comecar(0);
  assert.equal(jogo.duelos.length, 4);
});

test('o relógio avança a fase, e nunca antes da hora', () => {
  const jogo = iniciado(3);
  assert.equal(jogo.restante(0), 90_000);
  assert.equal(jogo.conferirRelogio(TEMPOS.RESPONDER - 1), false);
  assert.equal(jogo.fase, 'RESPONDER');
  assert.equal(jogo.conferirRelogio(TEMPOS.RESPONDER), true);
  assert.equal(jogo.fase, 'PLACAR'); // ninguém respondeu: todos os duelos são pulados
  assert.ok(jogo.jogadores.every((p) => p.pontos === 0));
});

test('sem resposta de um lado, o outro ganha 500 sem votação', () => {
  for (const rodada of [1, 2]) {
    const jogo = iniciado(3);
    if (rodada === 2) { pularAte(jogo, 'PLACAR'); jogo.pular(0); }
    const [duelo] = jogo.duelos;
    jogo.responder(duelo.autores[1].id, duelo.id, 'só eu respondi', 0);
    jogo.pular(0);
    assert.equal(jogo.fase, 'DUELO_RESULTADO');
    assert.deepEqual(duelo.resultado, { pontos: [0, 500], unanimidade: false, wo: true });
    assert.equal(duelo.autores[1].pontos, 500);
    jogo.pular(0);
    assert.equal(jogo.fase, 'PLACAR');
  }
});

test('respostas: tamanho, repetição, dono e fase', () => {
  const jogo = iniciado(4);
  const [duelo] = jogo.duelos;
  const [autor] = duelo.autores;
  const intruso = jogo.jogadores.find((p) => !duelo.autores.includes(p));
  const enviar = (texto, id = autor.id) => jogo.responder(id, duelo.id, texto, 0);

  for (const vazio of ['', '  \n ', '\u200b', null, undefined, 3, {}]) {
    assert.throws(() => enviar(vazio), /Escreva alguma coisa/);
  }
  assert.throws(() => enviar('x'.repeat(81)), /até 80/);
  assert.throws(() => enviar('oi', intruso.id), /não é sua/);
  assert.throws(() => enviar('oi', 'fantasma'), /não está nesta sala/);
  assert.throws(() => jogo.votar(intruso.id, duelo.id, 0, 0), /Não dá para fazer isso agora/);
  enviar(` ${'x'.repeat(80)} `);
  assert.throws(() => enviar('de novo'), /já respondeu/);
});

test('votos: autor, repetição, opção e duelo errados', () => {
  const jogo = emVotacao(5);
  const { duelo } = jogo;
  const [eleitor] = jogo.votantesDoDuelo;
  assert.throws(() => jogo.votar(duelo.autores[0].id, duelo.id, 1, 0), /seu próprio duelo/);
  assert.throws(() => jogo.votar(eleitor.id, '1.1.9', 0, 0), /já acabou/);
  for (const ruim of [2, -1, '0', null, undefined, NaN]) {
    assert.throws(() => jogo.votar(eleitor.id, duelo.id, ruim, 0), /inválido/);
  }
  jogo.votar(eleitor.id, duelo.id, 0, 0);
  assert.throws(() => jogo.votar(eleitor.id, duelo.id, 1, 0), /já votou/);
});

test('final: 3 votos, podendo repetir, nunca em si', () => {
  const jogo = iniciado(3);
  pularAte(jogo, 'FINAL_RESPONDER');
  for (const p of jogo.jogadores) jogo.responderFinal(p.id, `resposta de ${p.id}`, 0);
  const { opcoes } = jogo.final;
  const eu = opcoes[0];
  for (const ruim of [[1, 2], [1, 1, 1, 1], [1, 2, 3], [1, 2, -1], [1, 2, '1'], null, 'abc', { length: 3 }]) {
    assert.throws(() => jogo.votarFinal(eu.id, ruim, 0));
  }
  assert.throws(() => jogo.votarFinal(eu.id, [0, 1, 2], 0), /em si/);
  jogo.votarFinal(eu.id, [1, 1, 2], 0);
  assert.throws(() => jogo.votarFinal(eu.id, [1, 1, 2], 0), /já votou/);
  jogo.votarFinal(opcoes[1].id, [0, 0, 0], 0);
  jogo.votarFinal(opcoes[2].id, [0, 1, 1], 0);
  assert.equal(jogo.fase, 'PODIO');
  assert.deepEqual(opcoes.map((p) => p.pontos), [2000, 2000, 500]);
  assert.deepEqual(jogo.classificacao().map((c) => c.posicao), [1, 1, 3]);
});

test('final com uma ou nenhuma resposta não trava', () => {
  const nenhuma = iniciado(3);
  pularAte(nenhuma, 'FINAL_RESPONDER');
  nenhuma.pular(0);
  assert.equal(nenhuma.fase, 'PODIO');

  const uma = iniciado(3);
  pularAte(uma, 'FINAL_RESPONDER');
  uma.responderFinal('p1', 'só eu', 0);
  uma.pular(0);
  assert.equal(uma.fase, 'FINAL_VOTO');
  uma.votarFinal('p2', [0, 0, 0], 0);
  uma.votarFinal('p3', [0, 0, 0], 0); // p1 não tem em quem votar, então não segura a fase
  assert.equal(uma.fase, 'PODIO');
  assert.equal(uma.pessoa('p1').pontos, 3000);
});

test('pausa congela o relógio e as ações', () => {
  const jogo = emVotacao(4);
  jogo.pausar(5_000);
  assert.equal(jogo.restante(999_999), 15_000);
  assert.equal(jogo.conferirRelogio(999_999), false);
  const [eleitor] = jogo.votantesDoDuelo;
  assert.throws(() => jogo.votar(eleitor.id, jogo.duelo.id, 0, 6_000), /em pausa/);
  assert.throws(() => jogo.pausar(6_000), /Não há relógio/);
  jogo.continuar(100_000);
  assert.equal(jogo.prazo, 115_000);
  assert.throws(() => jogo.continuar(100_000), /não está em pausa/);
  jogo.votar(eleitor.id, jogo.duelo.id, 0, 100_000);
});

test('pular funciona em pausa e a fase seguinte começa com o relógio andando', () => {
  const jogo = emVotacao(4);
  jogo.pausar(0);
  jogo.pular(1_000);
  assert.equal(jogo.fase, 'DUELO_RESULTADO');
  assert.equal(jogo.pausado, false);
  assert.equal(jogo.prazo, 1_000 + TEMPOS.DUELO_RESULTADO);
});

test('expulsar quem faltava responder destrava a fase', () => {
  const jogo = iniciado(4);
  const lento = jogo.pessoa('p4');
  for (const pessoa of jogo.jogadores.filter((p) => p !== lento)) {
    for (const duelo of jogo.pendentes(pessoa)) jogo.responder(pessoa.id, duelo.id, 'pronto', 0);
  }
  assert.equal(jogo.fase, 'RESPONDER');
  jogo.remover('p4', 0);
  assert.notEqual(jogo.fase, 'RESPONDER');
  const semAdversario = jogo.duelos.filter((d) => d.autores.includes(lento));
  assert.equal(semAdversario.length, 2);
  pularAte(jogo, 'PLACAR');
  assert.ok(semAdversario.every((d) => d.resultado.wo));
  assert.ok(!jogo.classificacao().some((c) => c.pessoa === lento));
  jogo.pular(0);
  assert.equal(jogo.duelos.length, 3);
});

test('expulsar o último eleitor que faltava encerra a votação', () => {
  const jogo = emVotacao(5);
  const [a, b, c] = jogo.votantesDoDuelo;
  jogo.votar(a.id, jogo.duelo.id, 0, 0);
  jogo.votar(b.id, jogo.duelo.id, 1, 0);
  jogo.remover(c.id, 0);
  assert.equal(jogo.fase, 'DUELO_RESULTADO');
  assert.deepEqual(jogo.duelo.resultado.pontos, [500, 500]);
});

test('expulsão durante a pausa só vale o avanço ao continuar', () => {
  const jogo = emVotacao(5);
  const [a, b, c] = jogo.votantesDoDuelo;
  jogo.votar(a.id, jogo.duelo.id, 0, 0);
  jogo.votar(b.id, jogo.duelo.id, 0, 0);
  jogo.pausar(0);
  jogo.remover(c.id, 0);
  assert.equal(jogo.fase, 'DUELO_VOTO');
  jogo.continuar(0);
  assert.equal(jogo.fase, 'DUELO_RESULTADO');
});

test('expulsar em qualquer fase nunca trava a partida', () => {
  for (let semente = 1; semente <= 300; semente += 1) {
    const sorteio = sorteioFixo(semente * 31);
    const jogo = iniciado(3 + (semente % 9), { semente });
    let agora = 0;
    for (let passo = 0; jogo.fase !== 'PODIO' && jogo.fase !== 'LOBBY'; passo += 1) {
      assert.ok(passo < 500, `travou em ${jogo.fase} com a semente ${semente}`);
      if (sorteio() < 0.08) {
        const { pessoas } = jogo;
        jogo.remover(pessoas[Math.floor(sorteio() * pessoas.length)].id, agora);
      } else if (sorteio() < 0.5 && jogo.fase === 'RESPONDER') {
        responderTudo(jogo, agora);
      } else {
        agora = jogo.prazo;
        jogo.conferirRelogio(agora);
      }
    }
  }
});

test('se sobrar menos de 2 jogadores, volta ao lobby', () => {
  const jogo = iniciado(3);
  jogo.remover('p1', 0);
  assert.equal(jogo.fase, 'RESPONDER');
  jogo.remover('p2', 0);
  assert.equal(jogo.fase, 'LOBBY');
});

test('{jogador} vira o apelido de quem não responde aquele prompt', () => {
  for (let semente = 1; semente <= 50; semente += 1) {
    const jogo = iniciado(5, { semente, prompt: 'O segredo de {jogador}' });
    for (const { prompt, autores } of jogo.duelos) {
      const citado = jogo.jogadores.find((p) => prompt === `O segredo de ${p.apelido}`);
      assert.ok(citado, prompt);
      assert.ok(!autores.includes(citado));
    }
  }
});

test('o máximo do relógio com 11 jogadores fica em até 30 minutos', () => {
  const jogo = iniciado(11);
  let agora = 0;
  while (jogo.fase !== 'PODIO') {
    if (jogo.fase === 'RESPONDER') {
      // Todo mundo responde no último instante.
      agora = jogo.prazo - 1;
      responderTudo(jogo, agora);
    } else {
      agora = jogo.prazo;
      jogo.conferirRelogio(agora);
    }
  }
  assert.ok(agora <= 30 * 60_000, `${agora / 60_000} minutos`);
});

test('pular com clique atrasado não pula a fase seguinte', () => {
  const jogo = emVotacao(4);
  const visto = jogo.passo;
  votarTodos(jogo);
  jogo.pular(0, visto);
  assert.equal(jogo.fase, 'DUELO_RESULTADO');
  jogo.pular(0, jogo.passo);
  assert.equal(jogo.fase, 'DUELO_VOTO');
});
