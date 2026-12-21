import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Baralho } from '../server/baralho.js';
import { Salas } from '../server/sala.js';

/** Conexão de mentira que guarda o último estado recebido. */
function conexao() {
  return { estado: null, emit(evento, dados) { if (evento === 'estado') this.estado = dados; } };
}

function abrir() { // sala vazia com uma TV ligada
  const salas = new Salas(new Baralho({ normais: ['p1', 'p2', 'p3'], finais: ['f1'] }));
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
function emPartida(total) {
  const { sala, tv } = abrir();
  const celulares = Array.from({ length: total }, (_, i) => {
    const celular = conexao();
    celular.id = sala.entrar(`Pessoa ${i}`, celular).id;
    return celular;
  });
  sala.agir((jogo, agora) => jogo.comecar(agora));
  return { sala, tv, celulares };
}

/** Lista todos os nomes de campo de um objeto, em qualquer profundidade. */
function campos(valor) {
  if (valor === null || typeof valor !== 'object') return [];
  return Object.entries(valor).flatMap(([nome, v]) => [...(Array.isArray(valor) ? [] : [nome]), ...campos(v)]);
}

test('a autoria não chega a ninguém antes da revelação', () => {
  const { sala, tv, celulares } = emPartida(5);
  const { jogo } = sala;

  for (const celular of celulares) {
    while (celular.estado.fase === 'RESPONDER' && celular.estado.pergunta) {
      const { id } = celular.estado.pergunta;
      sala.agir((j, agora) => j.responder(celular.id, id, `resposta secreta ${celular.id}`.slice(0, 16), agora));
    }
  }
  assert.equal(jogo.fase, 'DUELO_VOTO');
  assert.deepEqual(Object.keys(tv.estado.duelo).sort(), ['numero', 'prompt', 'respostas', 'total', 'votantes', 'votaram']);
  assert.equal(tv.estado.esperando, undefined);

  // Um celular só fica sabendo se ELE é autor, nunca quem são os outros.
  const autores = jogo.duelo.autores.map((p) => p.id);
  for (const celular of celulares) {
    assert.deepEqual(Object.keys(celular.estado.duelo).sort(), ['id', 'meuVoto', 'prompt', 'respostas', 'souAutor']);
    assert.equal(celular.estado.duelo.souAutor, autores.includes(celular.id));
    const texto = JSON.stringify(celular.estado);
    for (const pessoa of jogo.pessoas) {
      if (pessoa.id !== celular.id) assert.ok(!texto.includes(`"${pessoa.apelido}"`));
    }
  }

  sala.agir((j, agora) => j.pular(agora));
  assert.deepEqual(tv.estado.duelo.resultado.autores.map((a) => a.apelido), jogo.duelo.autores.map((a) => a.apelido));
});

test('na final, a TV e os celulares só veem os textos até o pódio', () => {
  const { sala, tv, celulares } = emPartida(3);
  while (sala.jogo.fase !== 'FINAL_RESPONDER') sala.agir((j, agora) => j.pular(agora));
  for (const { id } of celulares) sala.agir((j, agora) => j.responderFinal(id, `texto de ${id}`, agora));

  assert.equal(sala.jogo.fase, 'FINAL_VOTO');
  assert.ok(tv.estado.final.respostas.every((r) => typeof r === 'string'));
  assert.ok(!campos(tv.estado.final).includes('autor'));
  for (const celular of celulares) {
    assert.deepEqual(new Set(campos(celular.estado.final.respostas)), new Set(['texto', 'minha']));
    const minhas = celular.estado.final.respostas.filter((r) => r.minha);
    assert.deepEqual(minhas.map((r) => r.texto), [`texto de ${celular.id}`]);
  }

  sala.agir((j, agora) => j.pular(agora));
  assert.equal(tv.estado.fase, 'PODIO');
  assert.ok(tv.estado.final.resultado.every((r) => r.autor.apelido));
});

test('o despertador da sala avança as fases sozinho', async () => {
  const curtos = { RESPONDER: 20, DUELO_VOTO: 20, DUELO_RESULTADO: 20, PLACAR: 20, FINAL_RESPONDER: 20, FINAL_VOTO: 20 };
  const sala = new Salas(new Baralho({ normais: ['p'], finais: ['f'] }), curtos).criar();
  for (const nome of ['Ana', 'Beto', 'Carla']) sala.entrar(nome, conexao());
  sala.agir((jogo, agora) => jogo.comecar(agora));
  const limite = Date.now() + 3000;
  while (sala.jogo.fase !== 'PODIO' && Date.now() < limite) await new Promise((ok) => { setTimeout(ok, 10); });
  assert.equal(sala.jogo.fase, 'PODIO');
});
