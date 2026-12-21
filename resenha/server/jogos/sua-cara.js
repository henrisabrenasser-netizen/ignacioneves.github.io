// É a Sua Cara: a TV pergunta "quem daqui...?", todos apontam alguém, e ganha ponto
// quem pensa igual à maioria.
//
// (APONTAR -> REVELAR) x 8, com PLACAR no meio -> PODIO
import { ErroDeJogo } from '../texto.js';
import { Modo, contar, cracha, premiar } from './modo.js';

export const PERGUNTAS = 8;
export const PONTOS = { maioria: 500, cache: 250 };

export class SuaCara extends Modo {
  static id = 'sua-cara';
  static tempos = { APONTAR: 20_000, REVELAR: 11_000, PLACAR: 9_000 };
  static acoes = { apontar: 'APONTAR' };
  static suspense = ['REVELAR'];

  numero = 0;
  pergunta = '';
  votos = new Map(); // pessoa -> pessoa apontada

  #famosos = new Map();
  #sintonia = new Map();
  #sozinho = new Map();

  /** A última vale o dobro. */
  get peso() {
    return this.numero === PERGUNTAS ? 2 : 1;
  }

  iniciar() {
    this.jogo.guardarPontos();
    this.#proxima();
  }

  avancar() {
    const { jogo } = this;
    if (jogo.fase === 'APONTAR') {
      this.#apurar();
      jogo.mudarFase('REVELAR');
    } else if (jogo.fase === 'REVELAR' && this.numero === PERGUNTAS) {
      jogo.mudarFase('PODIO');
    } else if (jogo.fase === 'REVELAR' && this.numero === PERGUNTAS / 2) {
      jogo.mudarFase('PLACAR');
    } else {
      if (jogo.fase === 'PLACAR') jogo.guardarPontos();
      this.#proxima();
    }
  }

  faltam() {
    return this.jogo.fase === 'APONTAR' ? this.jogo.pessoas.filter((p) => !this.votos.has(p)) : null;
  }

  /** Aqui vale apontar a si mesmo: às vezes é a resposta honesta. */
  apontar(pessoa, { quem }) {
    if (this.votos.has(pessoa)) throw new ErroDeJogo('Você já apontou.');
    const apontada = this.jogo.jogadores.find((outra) => outra.id === quem);
    if (!apontada) throw new ErroDeJogo('Escolha alguém da lista.');
    this.votos.set(pessoa, apontada);
  }

  #proxima() {
    this.numero += 1;
    this.pergunta = this.jogo.sortear('quem');
    this.votos = new Map();
    this.jogo.mudarFase('APONTAR');
  }

  /** Apontados e por quem, do mais votado para o menos. */
  get apontados() {
    return this.jogo.jogadores
      .map((pessoa) => ({
        pessoa,
        eleitores: [...this.votos].filter(([, apontada]) => apontada === pessoa).map(([quem]) => quem),
      }))
      .filter(({ eleitores }) => eleitores.length > 0)
      .sort((a, b) => b.eleitores.length - a.eleitores.length);
  }

  /** Os mais votados. Se cada um apontou uma pessoa diferente, não há maioria. */
  get eleitos() {
    const { apontados } = this;
    const maximo = apontados[0]?.eleitores.length ?? 0;
    return maximo < 2 ? [] : apontados.filter(({ eleitores }) => eleitores.length === maximo);
  }

  #apurar() {
    const { eleitos } = this;
    for (const { pessoa, eleitores } of eleitos) {
      pessoa.pontos += PONTOS.cache * this.peso;
      for (const eleitor of eleitores) {
        eleitor.pontos += PONTOS.maioria * this.peso;
        contar(this.#sintonia, eleitor);
      }
    }
    for (const { pessoa, eleitores } of this.apontados) {
      contar(this.#famosos, pessoa, eleitores.length);
      if (eleitores.length === 1) contar(this.#sozinho, eleitores[0]);
    }
  }

  premios() {
    const { jogo } = this;
    return [
      ...premiar(jogo, 'Boca do povo', this.#famosos, (n) => `${n} votos na cara`, 3),
      ...premiar(jogo, 'Termômetro da roda', this.#sintonia, (n) => `foi com a maioria ${n} vezes`, 2),
      ...premiar(jogo, 'Mora em outro planeta', this.#sozinho, (n) => `${n} palpites que ninguém mais deu`, 2),
    ];
  }

  // --- Telas ---

  tv() {
    const visao = { numero: this.numero, total: PERGUNTAS, peso: this.peso, pergunta: this.pergunta };
    if (this.jogo.fase === 'APONTAR') {
      visao.votaram = this.votos.size;
      visao.votantes = this.jogo.pessoas.length;
    }
    if (this.jogo.fase === 'REVELAR') {
      const limpar = ({ pessoa, eleitores }) => ({ pessoa: cracha(pessoa), eleitores: eleitores.map(cracha) });
      const { eleitos } = this;
      visao.eleitos = eleitos.map(limpar);
      visao.outros = this.apontados.filter(({ pessoa }) => !eleitos.some((e) => e.pessoa === pessoa)).map(limpar);
    }
    return visao;
  }

  celular(eu) {
    const { eleitos } = this;
    const comum = { numero: this.numero, pergunta: this.pergunta };
    switch (this.jogo.fase) {
      case 'APONTAR':
        return { ...comum, votei: this.votos.has(eu), pessoas: this.jogo.jogadores.map(cracha) };
      case 'REVELAR':
        return {
          ...comum,
          fuiEleito: eleitos.some(({ pessoa }) => pessoa === eu),
          comMaioria: eleitos.some(({ eleitores }) => eleitores.includes(eu)),
        };
      default: return comum;
    }
  }
}
