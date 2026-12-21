import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JOGOS } from '../public/js/catalogo.js';
import { decidir } from '../scripts/cerebro.js';
import { Salas } from '../server/sala.js';
import { baralhoDeTeste, campos, conexao, sorteioFixo } from './apoio.js';

function abrir(velocidade) { // sala vazia com uma TV ligada
  const salas = new Salas(baralhoDeTeste(), velocidade);
  const sala = salas.criar();
  const tv = conexao();
  sala.conectarTv(tv);
  return { salas, sala, tv };
}

test('o código tem 4 letras e aceita minúsculas', () => {
  const { salas, sala } = abrir();
  assert.match(sala.codigo, /^[B-Z]{4}$/);
  assert.equal(salas.achar(` ${sala.codigo.toLowerCase()} `), sala);
  for (const errado of ['????', '', undefined, 42, {}]) {
    assert.throws(() => salas.achar(errado), /Não achei essa sala/);
  }
});

test('quem entra aparece na TV', () => {
  const { sala, tv } = abrir();
  sala.entrar('Ana', conexao());
  sala.entrar('Beto', conexao());
  assert.deepEqual(tv.estado.pessoas.map((p) => p.apelido), ['Ana', 'Beto']);
  assert.ok(tv.estado.pessoas.every((p) => p.conectado && !p.plateia));
});

test('apelido repetido, vazio ou longo não entra', () => {
  const { sala } = abrir();
  sala.entrar('Zé', conexao());
  for (const repetido of ['Zé', 'ze', ' ZÉ ', 'z e', 'Z\u200bé']) {
    assert.throws(() => sala.entrar(repetido, conexao()), /Já tem alguém/, repetido);
  }
  for (const vazio of ['', '   ', '\u200b', null, undefined, 5, {}]) {
    assert.throws(() => sala.entrar(vazio, conexao()), /Escolha um apelido/);
  }
  assert.throws(() => sala.entrar('A'.repeat(13), conexao()), /até 12/);
});

test('a 13ª pessoa vira plateia', () => {
  const { sala, tv } = abrir();
  const celulares = Array.from({ length: 13 }, (_, i) => {
    const c = conexao();
    sala.entrar(`J${i}`, c);
    return c;
  });
  assert.equal(tv.estado.pessoas.filter((p) => !p.plateia).length, 12);
  assert.equal(celulares[11].estado.eu.plateia, false);
  assert.equal(celulares[12].estado.eu.plateia, true);
});

test('quem cai aparece como ausente e volta com o token', () => {
  const { sala, tv } = abrir();
  const antes = conexao();
  const { id, token } = sala.entrar('Ana', antes);
  sala.desconectar(antes);
  assert.equal(tv.estado.pessoas[0].conectado, false);

  const depois = conexao();
  assert.equal(sala.voltar(token, depois).id, id);
  assert.equal(tv.estado.pessoas.length, 1);
  assert.equal(tv.estado.pessoas[0].conectado, true);
  assert.equal(depois.estado.eu.apelido, 'Ana');
  assert.throws(() => sala.voltar('outro', conexao()), /Entre de novo/);
});

test('a TV que recarrega volta para a mesma sala, e só com a chave certa', () => {
  const { salas, sala } = abrir();
  assert.equal(salas.abrirNaTv({ codigo: sala.codigo, chave: sala.chave }), sala);
  assert.notEqual(salas.abrirNaTv({ codigo: sala.codigo, chave: 'errada' }), sala);
  assert.notEqual(salas.abrirNaTv({ codigo: sala.codigo }), sala);
  assert.notEqual(salas.abrirNaTv({}), sala);
});

test('nenhuma tela recebe o token de ninguém nem a chave da TV', () => {
  const { sala, tv } = abrir();
  const celular = conexao();
  const { token } = sala.entrar('Ana', celular);
  for (const estado of [tv.estado, celular.estado]) {
    assert.ok(!JSON.stringify(estado).includes(token));
    assert.ok(!JSON.stringify(estado).includes(sala.chave));
  }
});

/** Sala com uma TV e `total` celulares, com a partida já começada. */
function emPartida(id, total) {
  const { sala, tv } = abrir();
  const celulares = Array.from({ length: total }, (_, i) => {
    const celular = conexao();
    Object.assign(celular, sala.entrar(`Pessoa ${i}`, celular));
    return celular;
  });
  sala.comandar(null, 'escolher', { jogo: id });
  sala.comandar(null, 'comecar', {});
  return { sala, tv, celulares };
}

/** O celular faz o que um bot faria com o que está vendo. Devolve se fez algo. */
function jogarComo(sala, celular, acaso) {
  const decisao = decidir(celular.estado, acaso);
  if (!decisao) return false;
  const { acao, ...dados } = decisao;
  sala.agir((jogo, agora) => jogo.agir(celular.id, acao, dados, agora));
  return true;
}

// Campos que entregariam um segredo, e a única fase em que a TV pode recebê-los.
const SEGREDOS = {
  autores: ['DUELO_RESULTADO', 'REVELAR'],
  eleitores: ['DUELO_RESULTADO', 'REVELAR'],
  autor: ['FINAL_RESULTADO', 'ALBUM'],
  verdade: ['REVELAR'],
  vitimas: ['REVELAR'],
  fonte: ['REVELAR'],
  palavra: ['RESULTADO'],
  infiltrados: ['RESULTADO'],
  acusadores: ['RESULTADO'],
  pegos: ['CHUTE'],
  eleitos: ['REVELAR'],
};

for (const { id, nome, minimo } of JOGOS) {
  test(`${nome}: partidas ao acaso terminam e não vazam segredos`, () => {
    for (let semente = 1; semente <= 12; semente += 1) {
      const acaso = sorteioFixo(semente * 7919);
      const { sala, tv, celulares } = emPartida(id, minimo + (semente % (15 - minimo)));
      for (let i = 0; tv.estado.fase !== 'PODIO' && tv.estado.fase !== 'LOBBY'; i += 1) {
        assert.ok(i < 5000, `travou em ${tv.estado.fase} com a semente ${semente}`);
        for (const campo of new Set(campos(tv.estado.modo))) {
          if (SEGREDOS[campo]) assert.ok(SEGREDOS[campo].includes(tv.estado.fase), `${campo} em ${tv.estado.fase}`);
        }
        const celular = celulares[Math.floor(acaso() * celulares.length)];
        const sorte = acaso();
        if (sorte < 0.004 && !celular.expulso) sala.comandar(null, 'expulsar', { id: celular.id });
        else if (sorte < 0.02) sala.comandar(null, 'pular', {});
        else if (celular.expulso || !jogarComo(sala, celular, acaso)) {
          // Ninguém mais tem o que fazer: o relógio resolve.
          const vivos = celulares.filter((c) => !c.expulso);
          if (!vivos.some((c) => jogarComo(sala, c, acaso))) sala.comandar(null, 'pular', {});
        }
      }
      if (tv.estado.fase === 'PODIO') {
        assert.ok(Array.isArray(tv.estado.premios));
        assert.ok(tv.estado.placar.length >= minimo - 1);
      }
      if (sala.jogo.fase !== 'LOBBY') sala.comandar(null, 'menu', {});
    }
  });
}

test('no Na Lata, um celular só sabe se ELE é autor, nunca quem são os outros', () => {
  const { sala, tv, celulares } = emPartida('na-lata', 5);
  while (sala.jogo.fase !== 'DUELO_VOTO') for (const c of celulares) jogarComo(sala, c);
  assert.deepEqual(
    Object.keys(tv.estado.modo.duelo).sort(),
    ['numero', 'prompt', 'respostas', 'total', 'votantes', 'votaram'],
  );
  assert.equal(tv.estado.modo.esperando, undefined); // por eliminação, daria para saber os autores
  const { autores } = sala.jogo.modo.duelo;
  for (const celular of celulares) {
    assert.equal(celular.estado.modo.duelo.minha, autores.findIndex((p) => p.id === celular.id));
    const texto = JSON.stringify(celular.estado.modo);
    for (const { apelido } of sala.jogo.pessoas) assert.ok(!texto.includes(`"${apelido}"`));
  }
});

test('os pontos no celular esperam a revelação da TV', () => {
  const { sala, celulares } = emPartida('cao', 3);
  while (sala.jogo.fase !== 'REVELAR') for (const c of celulares) jogarComo(sala, c);
  assert.ok(celulares.every((c) => c.estado.eu.pontos === 0));
  sala.comandar(null, 'pular', {});
  assert.deepEqual(celulares.map((c) => c.estado.eu.pontos), sala.jogo.pessoas.map((p) => p.pontos));
});

test('o anfitrião comanda pelo celular; os outros, não', () => {
  const { sala, tv } = abrir();
  const [ana, beto, caio] = ['Ana', 'Beto', 'Caio'].map((nome) => {
    const c = conexao();
    return Object.assign(c, sala.entrar(nome, c));
  });
  assert.equal(ana.estado.eu.anfitriao, true);
  assert.equal(ana.estado.pessoas.length, 3); // só quem manda recebe a lista
  assert.equal(beto.estado.pessoas, undefined);
  assert.equal(beto.estado.anfitriao, 'Ana');
  sala.comandar(ana.id, 'escolher', { jogo: 'sua-cara' });
  assert.equal(tv.estado.jogo, 'sua-cara');
  for (const comando of ['escolher', 'comecar', 'pular', 'expulsar', 'menu']) {
    assert.throws(() => sala.comandar(beto.id, comando, { jogo: 'cao', id: ana.id }), /Só o anfitrião/);
  }
  for (const ruim of ['agir', 'constructor', '__proto__', null, undefined, {}]) {
    assert.throws(() => sala.comandar(ana.id, ruim, {}), /desconhecido/);
  }
  sala.comandar(ana.id, 'comecar', {});
  assert.equal(tv.estado.fase, 'INTRO');
  sala.comandar(ana.id, 'expulsar', { id: caio.id });
  assert.equal(caio.expulso, true);
  assert.throws(() => sala.voltar(caio.token, conexao()), /Entre de novo/);
});

test('reações chegam à TV sem dizer de quem são, e com limite de ritmo', () => {
  const { sala, tv } = abrir();
  const { id } = sala.entrar('Ana', conexao());
  sala.reagir(id, 0, 1000);
  sala.reagir(id, 1, 1100); // rápido demais
  sala.reagir(id, 1, 1400);
  assert.equal(tv.reacoes, 2);
  for (const ruim of [-1, 99, '0', null, undefined, 0.5]) assert.throws(() => sala.reagir(id, ruim, 9000), /inválida/);
});

test('quem fica sem conexão deixa de segurar o jogo, e volta com os pontos', async () => {
  const { sala, tv } = abrir(100); // 100 vezes mais rápido: a tolerância vira 200 ms
  const celulares = ['Ana', 'Beto', 'Caio', 'Duda'].map((nome) => {
    const c = conexao();
    return Object.assign(c, sala.entrar(nome, c));
  });
  const [ana] = celulares;
  sala.desconectar(ana);
  assert.equal(tv.estado.pessoas[0].anfitriao, true); // pode ter só bloqueado a tela
  await new Promise((ok) => { setTimeout(ok, 260); });
  assert.equal(tv.estado.pessoas[1].anfitriao, true);
  sala.voltar(ana.token, conexao());
  assert.equal(tv.estado.pessoas[0].anfitriao, true);
});

test('o despertador da sala avança as fases sozinho', async () => {
  const { sala, tv } = abrir(1000);
  for (const nome of ['Ana', 'Beto', 'Carla']) sala.entrar(nome, conexao());
  sala.comandar(null, 'comecar', {});
  const limite = Date.now() + 5000;
  while (tv.estado.fase !== 'PODIO' && Date.now() < limite) await new Promise((ok) => { setTimeout(ok, 10); });
  assert.equal(tv.estado.fase, 'PODIO');
});
