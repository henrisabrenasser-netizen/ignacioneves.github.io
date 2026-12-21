// Caô: um fato real com um pedaço faltando. Cada um inventa uma mentira para
// completar, e depois todos tentam achar a verdade no meio delas.
//
// (ESCREVER -> ESCOLHER -> REVELAR) x 5, com PLACAR depois da 2ª e da 4ª -> PODIO
import { LIMITES } from '../../public/js/catalogo.js';
import { ErroDeJogo, essencia, validarTexto } from '../texto.js';
import { Modo, contar, cracha, ids, premiar } from './modo.js';

export const MAX_MENTIRA = LIMITES.mentira;
export const PERGUNTAS = 5;
const MINIMO_DE_OPCOES = 4;
const PONTOS_VERDADE = 1000;
const PONTOS_ENGANOU = 500;

/** Ritmo da revelação na TV: abertura, cada mentira que enganou alguém e a verdade. */
const REVELACAO = { abertura: 1_500, mentira: 4_000, verdade: 9_000 };

export class Cao extends Modo {
  static id = 'cao';
  static tempos = { ESCREVER: 60_000, ESCOLHER: 35_000, PLACAR: 10_000 };
  static acoes = { inventar: 'ESCREVER', apostar: 'ESCOLHER' };
  static suspense = ['REVELAR'];

  numero = 0;
  fato = null; // { texto, verdade, tambem, iscas, fonte }
  mentiras = new Map(); // pessoa -> texto

  /** { texto, autores: [pessoa], verdade: bool }. Mentiras iguais viram uma opção só. */
  opcoes = [];
  apostas = new Map(); // pessoa -> índice da opção

  #enganou = new Map();
  #acertou = new Map();
  #caiu = new Map();

  /** A última pergunta vale o dobro. */
  get peso() {
    return this.numero === PERGUNTAS ? 2 : 1;
  }

  iniciar() {
    this.jogo.guardarPontos();
    this.#proxima();
  }

  avancar() {
    const { jogo } = this;
    switch (jogo.fase) {
      case 'ESCREVER':
        this.#montarOpcoes();
        jogo.mudarFase('ESCOLHER');
        break;
      case 'ESCOLHER':
        this.#apurar();
        break;
      case 'REVELAR':
        if (this.numero === PERGUNTAS) jogo.mudarFase('PODIO');
        else if (this.numero % 2 === 0) jogo.mudarFase('PLACAR');
        else this.#proxima();
        break;
      default:
        jogo.guardarPontos();
        this.#proxima();
    }
  }

  faltam() {
    switch (this.jogo.fase) {
      case 'ESCREVER': return this.jogo.jogadores.filter((p) => !this.mentiras.has(p));
      case 'ESCOLHER': return this.jogo.pessoas.filter((p) => !this.apostas.has(p));
      default: return null;
    }
  }

  remover(pessoa) {
    if (this.jogo.fase === 'ESCREVER') this.mentiras.delete(pessoa);
  }

  // --- Ações ---

  inventar(pessoa, { texto }) {
    if (pessoa.plateia) throw new ErroDeJogo('A plateia só aposta.');
    if (this.mentiras.has(pessoa)) throw new ErroDeJogo('Você já mandou a sua.');
    // O ponto final entregaria quem escreveu diferente do jogo.
    const mentira = validarTexto(texto, MAX_MENTIRA).replace(/(?<=[^.])\.$/, '');
    if (this.#ehVerdade(mentira)) {
      throw new ErroDeJogo('Eita, essa é a verdade! Guarde segredo e invente outra coisa.');
    }
    this.mentiras.set(pessoa, mentira);
  }

  apostar(pessoa, { opcao }) {
    if (this.apostas.has(pessoa)) throw new ErroDeJogo('Você já apostou.');
    if (!Number.isInteger(opcao) || !this.opcoes[opcao]) throw new ErroDeJogo('Aposta inválida.');
    if (this.opcoes[opcao].autores.includes(pessoa)) throw new ErroDeJogo('Esse caô é seu.');
    this.apostas.set(pessoa, opcao);
  }

  #ehVerdade(texto) {
    const { verdade, tambem = [] } = this.fato;
    return [verdade, ...tambem].some((certa) => essencia(certa) === essencia(texto));
  }

  // --- Andamento ---

  #proxima() {
    this.numero += 1;
    this.fato = this.jogo.sortear('fatos');
    this.mentiras = new Map();
    this.opcoes = [];
    this.apostas = new Map();
    this.jogo.mudarFase('ESCREVER');
  }

  #montarOpcoes() {
    const porTexto = new Map();
    for (const [pessoa, texto] of this.mentiras) {
      const igual = porTexto.get(essencia(texto));
      if (igual) igual.autores.push(pessoa);
      else porTexto.set(essencia(texto), { texto, autores: [pessoa], verdade: false });
    }
    // Com pouca gente (ou gente sem ideia), o próprio jogo completa com mentiras dele.
    for (const isca of this.fato.iscas) {
      if (porTexto.size + 1 >= MINIMO_DE_OPCOES) break;
      if (!porTexto.has(essencia(isca))) porTexto.set(essencia(isca), { texto: isca, autores: [], verdade: false });
    }
    this.opcoes = this.jogo.embaralhar([
      ...porTexto.values(),
      { texto: this.fato.verdade, autores: [], verdade: true },
    ]);
  }

  #apurar() {
    for (const [pessoa, i] of this.apostas) {
      const { verdade, autores } = this.opcoes[i];
      if (verdade) {
        pessoa.pontos += PONTOS_VERDADE * this.peso;
        contar(this.#acertou, pessoa);
      } else {
        contar(this.#caiu, pessoa);
      }
      for (const autor of autores) {
        autor.pontos += PONTOS_ENGANOU * this.peso;
        contar(this.#enganou, autor);
      }
    }
    const { abertura, mentira, verdade } = REVELACAO;
    this.jogo.mudarFase('REVELAR', abertura + mentira * (this.#ordemDaRevelacao().length - 1) + verdade);
  }

  #vitimas(i) {
    return [...this.apostas].filter(([, opcao]) => opcao === i).map(([pessoa]) => pessoa);
  }

  /** Mentiras que enganaram alguém, da que menos enganou para a que mais, e a verdade no fim. */
  #ordemDaRevelacao() {
    const mentiras = this.opcoes
      .map((opcao, i) => ({ i, verdade: opcao.verdade, vitimas: this.#vitimas(i).length }))
      .filter(({ verdade, vitimas }) => !verdade && vitimas > 0)
      .sort((a, b) => a.vitimas - b.vitimas);
    return [...mentiras.map(({ i }) => i), this.opcoes.findIndex(({ verdade }) => verdade)];
  }

  premios() {
    const { jogo } = this;
    return [
      ...premiar(jogo, 'Cara de pau', this.#enganou, (n) => `enganou ${n} ${n === 1 ? 'pessoa' : 'pessoas'}`),
      ...premiar(jogo, 'Detector de caô', this.#acertou, (n) => `achou ${n} ${n === 1 ? 'verdade' : 'verdades'}`),
      ...premiar(jogo, 'Cai em tudo', this.#caiu, (n) => `caiu em ${n} caôs`, 2),
    ];
  }

  // --- Telas ---

  tv() {
    const visao = { numero: this.numero, total: PERGUNTAS, peso: this.peso, texto: this.fato?.texto };
    switch (this.jogo.fase) {
      case 'ESCREVER':
        visao.esperando = ids(this.faltam());
        break;
      case 'ESCOLHER':
        visao.opcoes = this.opcoes.map(({ texto }) => ({ texto }));
        visao.votaram = this.apostas.size;
        visao.votantes = this.jogo.pessoas.length;
        break;
      case 'REVELAR':
        visao.opcoes = this.opcoes.map(({ texto, autores, verdade }, i) => (
          { texto, verdade, autores: autores.map(cracha), vitimas: this.#vitimas(i).map(cracha) }
        ));
        visao.ordem = this.#ordemDaRevelacao();
        visao.ritmo = REVELACAO;
        visao.fonte = new URL(this.fato.fonte).hostname.replace(/^www\./, '');
        break;
      default:
    }
    return visao;
  }

  celular(eu) {
    const comum = { numero: this.numero, texto: this.fato?.texto };
    switch (this.jogo.fase) {
      case 'ESCREVER': return { ...comum, inventei: this.mentiras.has(eu) };
      case 'ESCOLHER':
        return {
          ...comum,
          opcoes: this.opcoes.map(({ texto, autores }) => ({ texto, minha: autores.includes(eu) })),
          apostei: this.apostas.has(eu),
        };
      case 'REVELAR': {
        const minha = this.opcoes.findIndex(({ autores }) => autores.includes(eu));
        return {
          ...comum,
          acertei: this.opcoes[this.apostas.get(eu)]?.verdade ?? false,
          enganei: minha === -1 ? 0 : this.#vitimas(minha).length,
          verdade: this.fato.verdade,
        };
      }
      default: return comum;
    }
  }
}
