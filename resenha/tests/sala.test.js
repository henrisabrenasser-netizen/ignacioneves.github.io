import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Baralho } from '../server/baralho.js';
import { Salas } from '../server/sala.js';

/** Conexão de mentira que guarda o último estado recebido. */
function conexao() {
  return { estado: null, emit(evento, dados) { if (evento === 'estado') this.estado = dados; } };
}

function abrir() {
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
