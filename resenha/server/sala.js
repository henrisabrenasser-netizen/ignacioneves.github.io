// Salas: código, quem está conectado e o que cada tela pode ver.
import { randomInt, randomUUID } from 'node:crypto';
import { ErroDeJogo, Jogo, MIN_JOGADORES } from './jogo.js';

// Sem vogais (para não formar palavras) e sem letras fáceis de confundir.
const LETRAS = 'BCDFGHJKMNPQRSTVWXZ';
const TAMANHO_CODIGO = 4;
const MAX_SALAS = 100;
const VALIDADE_SALA_VAZIA = 2 * 60 * 60 * 1000;

/**
 * Uma conexão é qualquer objeto com `emit(evento, dados)`: o socket de verdade
 * no servidor, ou um objeto simples nos testes.
 */
export class Sala {
  chave = randomUUID(); // só a TV que criou a sala conhece
  #tvs = new Set();
  #porToken = new Map(); // token secreto do celular -> { id, conexoes }

  constructor(codigo, baralho) {
    this.codigo = codigo;
    this.jogo = new Jogo({ sortearPrompt: (tipo) => baralho.sortear(tipo) });
  }

  get vazia() {
    return this.#tvs.size === 0 && [...this.#porToken.values()].every((p) => p.conexoes.size === 0);
  }

  // --- Conexões ---

  conectarTv(conexao) {
    this.#tvs.add(conexao);
    this.transmitir();
  }

  /** Coloca alguém novo na sala e devolve o token que o celular guarda para voltar. */
  entrar(apelido, conexao) {
    const id = randomUUID().slice(0, 8);
    this.jogo.entrar(id, apelido);
    const token = randomUUID();
    this.#porToken.set(token, { id, conexoes: new Set([conexao]) });
    this.transmitir();
    return { id, token };
  }

  voltar(token, conexao) {
    const registro = this.#porToken.get(token);
    if (!registro) throw new ErroDeJogo('Você não está mais nesta sala. Entre de novo.');
    registro.conexoes.add(conexao);
    this.transmitir();
    return { id: registro.id };
  }

  desconectar(conexao) {
    this.#tvs.delete(conexao);
    for (const registro of this.#porToken.values()) registro.conexoes.delete(conexao);
    this.transmitir();
  }

  // --- Telas ---

  transmitir() {
    const paraTv = this.#tvs.size > 0 ? this.visaoTv() : null;
    for (const tv of this.#tvs) tv.emit('estado', paraTv);
    for (const { id, conexoes } of this.#porToken.values()) {
      if (conexoes.size === 0) continue;
      const visao = this.visaoCelular(id);
      for (const conexao of conexoes) conexao.emit('estado', visao);
    }
  }

  #conectado(id) {
    return [...this.#porToken.values()].some((p) => p.id === id && p.conexoes.size > 0);
  }

  visaoTv() {
    const { jogo } = this;
    return {
      codigo: this.codigo,
      fase: jogo.fase,
      minimo: MIN_JOGADORES,
      pessoas: jogo.pessoas.map(({ id, apelido, cor, pontos, plateia }) => (
        { id, apelido, cor, pontos, plateia, conectado: this.#conectado(id) }
      )),
    };
  }

  visaoCelular(id) {
    const { jogo } = this;
    const { apelido, cor, pontos, plateia } = jogo.pessoa(id);
    return {
      codigo: this.codigo,
      fase: jogo.fase,
      eu: { apelido, cor, pontos, plateia },
      totalJogadores: jogo.jogadores.length,
    };
  }
}

/** Todas as salas abertas neste servidor. */
export class Salas {
  #salas = new Map();
  #baralho;

  /** O baralho é um só para todas as salas: assim nada se repete na mesma noite. */
  constructor(baralho) {
    this.#baralho = baralho;
  }

  criar() {
    if (this.#salas.size >= MAX_SALAS) throw new ErroDeJogo('Há salas demais abertas.');
    let codigo;
    do {
      codigo = Array.from({ length: TAMANHO_CODIGO }, () => LETRAS[randomInt(LETRAS.length)]).join('');
    } while (this.#salas.has(codigo));
    const sala = new Sala(codigo, this.#baralho);
    this.#salas.set(codigo, sala);
    return sala;
  }

  achar(codigo) {
    const sala = this.#salas.get(typeof codigo === 'string' ? codigo.trim().toUpperCase() : '');
    if (!sala) throw new ErroDeJogo('Não achei essa sala. Confira o código na TV.');
    return sala;
  }

  /** A TV que recarregou volta para a sala dela; as outras ganham uma sala nova. */
  abrirNaTv({ codigo, chave }) {
    const sala = typeof codigo === 'string' ? this.#salas.get(codigo) : undefined;
    return sala && sala.chave === chave ? sala : this.criar();
  }

  /** Apaga a sala se ela continuar vazia por muito tempo. */
  apagarSeAbandonada(sala) {
    if (!sala.vazia) return;
    clearTimeout(sala.faxina);
    sala.faxina = setTimeout(() => {
      if (sala.vazia) this.#salas.delete(sala.codigo);
    }, VALIDADE_SALA_VAZIA);
    sala.faxina.unref();
  }
}
