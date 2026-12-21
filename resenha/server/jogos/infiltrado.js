// Infiltrado: todos recebem a mesma palavra, menos quem está infiltrado, que só sabe a
// categoria. Cada um fala uma pista em voz alta, e o grupo vota em quem está fingindo.
//
// (PALAVRA -> DICAS, uma por pessoa -> VOTO -> CHUTE, se alguém for pego -> RESULTADO -> PLACAR) x 3 -> PODIO
import { ErroDeJogo } from '../texto.js';
import { Modo, contar, cracha, ids, premiar } from './modo.js';

export const RODADAS = 3;
const JOGADORES_PARA_DOIS = 8;
const JOGADORES_PARA_DUAS_VOLTAS = 5;
const OPCOES_DO_CHUTE = 6;
export const PONTOS = { acusou: 500, escapou: 1500, chutou: 750 };

export class Infiltrado extends Modo {
  static id = 'infiltrado';
  static tempos = {
    PALAVRA: 20_000, DICAS: 25_000, VOTO: 75_000, CHUTE: 20_000, RESULTADO: 14_000, PLACAR: 9_000,
  };
  static acoes = { decorei: 'PALAVRA', falei: 'DICAS', acusar: 'VOTO', chutar: 'CHUTE' };
  static suspense = ['CHUTE', 'RESULTADO'];

  rodada = 0;
  carta = null; // { categoria, palavra, vizinhas }
  infiltrados = [];

  /** Falas da rodada, na ordem. Com pouca gente são duas voltas. */
  falas = [];
  vez = 0;
  acusacoes = new Map(); // pessoa -> [pessoas acusadas]
  opcoes = []; // palavras do chute
  chutes = new Map(); // infiltrado -> palavra

  #decoraram = new Set();
  #jaForam = new Map();
  #faro = new Map();
  #escapou = new Map();
  #suspeito = new Map();

  get falando() {
    return this.falas[this.vez] ?? null;
  }

  iniciar() {
    this.#novaRodada(1);
  }

  avancar() {
    const { jogo } = this;
    switch (jogo.fase) {
      case 'PALAVRA':
        jogo.mudarFase('DICAS');
        break;
      case 'DICAS':
        this.vez += 1;
        jogo.mudarFase(this.falando ? 'DICAS' : 'VOTO');
        break;
      case 'VOTO':
        this.#apurar();
        jogo.mudarFase(this.pegos.length > 0 ? 'CHUTE' : 'RESULTADO');
        break;
      case 'CHUTE':
        for (const [pessoa, palavra] of this.chutes) {
          if (palavra === this.carta.palavra) pessoa.pontos += PONTOS.chutou;
        }
        jogo.mudarFase('RESULTADO');
        break;
      case 'RESULTADO':
        jogo.mudarFase(this.rodada === RODADAS ? 'PODIO' : 'PLACAR');
        break;
      default:
        this.#novaRodada(this.rodada + 1);
    }
  }

  faltam() {
    const { jogadores, pessoas } = this.jogo;
    switch (this.jogo.fase) {
      case 'PALAVRA': return jogadores.filter((p) => !this.#decoraram.has(p));
      case 'DICAS': return [this.falando];
      case 'VOTO': return pessoas.filter((p) => !this.acusacoes.has(p));
      case 'CHUTE': return this.pegos.filter((p) => !this.chutes.has(p));
      default: return null;
    }
  }

  remover(pessoa) {
    const { jogo } = this;
    const falava = this.falando === pessoa;
    this.falas = this.falas.filter((outra, i) => i < this.vez || outra !== pessoa);
    this.infiltrados = this.infiltrados.filter((outra) => outra !== pessoa);
    if (['RESULTADO', 'PLACAR'].includes(jogo.fase)) return;
    if (this.infiltrados.length === 0) this.#novaRodada(this.rodada); // sem infiltrado não há jogo
    else if (falava && jogo.fase === 'DICAS') jogo.mudarFase(this.falando ? 'DICAS' : 'VOTO');
  }

  // --- Ações ---

  decorei(pessoa) {
    this.#decoraram.add(pessoa);
  }

  falei(pessoa) {
    if (pessoa !== this.falando) throw new ErroDeJogo('Ainda não é a sua vez.');
    this.avancar();
  }

  /** Cada um acusa tantas pessoas quantos forem os infiltrados. */
  acusar(pessoa, { suspeitos }) {
    if (this.acusacoes.has(pessoa)) throw new ErroDeJogo('Você já votou.');
    const quantos = this.infiltrados.length;
    if (!Array.isArray(suspeitos) || new Set(suspeitos).size !== quantos || suspeitos.length !== quantos) {
      throw new ErroDeJogo(quantos === 1 ? 'Escolha uma pessoa.' : `Escolha ${quantos} pessoas.`);
    }
    const acusados = suspeitos.map((id) => this.jogo.jogadores.find((outra) => outra.id === id));
    if (acusados.includes(undefined)) throw new ErroDeJogo('Voto inválido.');
    if (acusados.includes(pessoa)) throw new ErroDeJogo('Não vale votar em si.');
    this.acusacoes.set(pessoa, acusados);
  }

  chutar(pessoa, { palavra }) {
    if (!this.pegos.includes(pessoa)) throw new ErroDeJogo('Só quem foi pego chuta.');
    if (this.chutes.has(pessoa)) throw new ErroDeJogo('Você já chutou.');
    if (!this.opcoes.includes(palavra)) throw new ErroDeJogo('Chute inválido.');
    this.chutes.set(pessoa, palavra);
  }

  // --- Andamento ---

  #novaRodada(rodada) {
    const { jogo } = this;
    this.rodada = rodada;
    jogo.guardarPontos();
    this.carta = jogo.sortear('palavras');
    const quantos = jogo.jogadores.length >= JOGADORES_PARA_DOIS ? 2 : 1;
    // Quem foi menos vezes tem preferência, para mais gente viver o papel.
    this.infiltrados = jogo.embaralhar(jogo.jogadores)
      .sort((a, b) => (this.#jaForam.get(a) ?? 0) - (this.#jaForam.get(b) ?? 0))
      .slice(0, quantos);
    for (const pessoa of this.infiltrados) contar(this.#jaForam, pessoa);
    const roda = jogo.embaralhar(jogo.jogadores);
    this.falas = roda.length <= JOGADORES_PARA_DUAS_VOLTAS ? [...roda, ...roda] : roda;
    this.vez = 0;
    this.acusacoes = new Map();
    this.chutes = new Map();
    this.opcoes = jogo.embaralhar([
      this.carta.palavra,
      ...jogo.embaralhar(this.carta.vizinhas).slice(0, OPCOES_DO_CHUTE - 1),
    ]);
    this.#decoraram.clear();
    jogo.mudarFase('PALAVRA');
  }

  /** Quem acusou cada jogador, do mais acusado para o menos. */
  get suspeitas() {
    return this.jogo.jogadores
      .map((pessoa) => ({
        pessoa,
        acusadores: [...this.acusacoes].filter(([, acusados]) => acusados.includes(pessoa)).map(([quem]) => quem),
      }))
      .sort((a, b) => b.acusadores.length - a.acusadores.length);
  }

  /** Infiltrados entre os mais votados. Empate na última vaga conta contra eles. */
  get pegos() {
    const { suspeitas, infiltrados } = this;
    return infiltrados.filter((pessoa) => {
      const votos = suspeitas.find((s) => s.pessoa === pessoa)?.acusadores.length ?? 0;
      const naFrente = suspeitas.filter((s) => s.acusadores.length > votos).length;
      return votos > 0 && naFrente < infiltrados.length;
    });
  }

  #apurar() {
    for (const [pessoa, acusados] of this.acusacoes) {
      if (this.infiltrados.includes(pessoa)) continue;
      const certos = acusados.filter((acusado) => this.infiltrados.includes(acusado)).length;
      pessoa.pontos += PONTOS.acusou * certos;
      if (certos > 0) contar(this.#faro, pessoa, certos);
    }
    for (const { pessoa, acusadores } of this.suspeitas) {
      if (!this.infiltrados.includes(pessoa) && acusadores.length > 0) {
        contar(this.#suspeito, pessoa, acusadores.length);
      }
    }
    for (const pessoa of this.infiltrados) {
      if (this.pegos.includes(pessoa)) continue;
      pessoa.pontos += PONTOS.escapou;
      contar(this.#escapou, pessoa);
    }
  }

  premios() {
    const { jogo } = this;
    return [
      ...premiar(jogo, 'Faro fino', this.#faro, (n) => `acertou ${n} ${n === 1 ? 'acusação' : 'acusações'}`),
      ...premiar(jogo, 'Escorrega que nem quiabo', this.#escapou, (n) => (n === 1 ? 'se infiltrou e escapou' : `escapou ${n} vezes`)),
      ...premiar(jogo, 'Culpa no cartório', this.#suspeito, (n) => `${n} acusações sem ter feito nada`, 2),
    ];
  }

  // --- Telas ---
  // A palavra e a identidade dos infiltrados não podem chegar à TV nem a outro celular
  // antes da hora. No CHUTE aparece só quem já foi pego.

  tv() {
    const visao = {
      rodada: this.rodada,
      total: RODADAS,
      quantos: this.infiltrados.length,
      categoria: this.carta?.categoria,
    };
    switch (this.jogo.fase) {
      case 'PALAVRA':
        visao.esperando = ids(this.faltam());
        break;
      case 'DICAS':
        visao.falas = this.falas.map(cracha);
        visao.vez = this.vez;
        break;
      case 'VOTO':
        visao.esperando = ids(this.faltam().filter((p) => !p.plateia));
        visao.votaram = this.acusacoes.size;
        visao.votantes = this.jogo.pessoas.length;
        break;
      case 'CHUTE':
        visao.pegos = this.pegos.map(cracha);
        break;
      case 'RESULTADO':
        visao.palavra = this.carta.palavra;
        visao.infiltrados = this.infiltrados.map((pessoa) => ({
          ...cracha(pessoa),
          pego: this.pegos.includes(pessoa),
          chute: this.chutes.get(pessoa) ?? null,
          acertou: this.chutes.get(pessoa) === this.carta.palavra,
        }));
        visao.suspeitas = this.suspeitas
          .filter(({ acusadores }) => acusadores.length > 0)
          .map(({ pessoa, acusadores }) => ({ pessoa: cracha(pessoa), acusadores: acusadores.map(cracha) }));
        break;
      default:
    }
    return visao;
  }

  celular(eu) {
    const souInfiltrado = this.infiltrados.includes(eu);
    const papel = {
      rodada: this.rodada,
      quantos: this.infiltrados.length,
      categoria: this.carta?.categoria,
      infiltrado: souInfiltrado,
      palavra: souInfiltrado || eu.plateia ? null : this.carta?.palavra,
    };
    switch (this.jogo.fase) {
      case 'PALAVRA': return { ...papel, decorei: this.#decoraram.has(eu) };
      case 'DICAS':
        return {
          ...papel,
          minhaVez: this.falando === eu,
          vez: this.vez,
          falando: cracha(this.falando),
          faltamParaMim: this.falas.indexOf(eu, this.vez) - this.vez,
        };
      case 'VOTO':
        return {
          ...papel,
          votei: this.acusacoes.has(eu),
          suspeitos: this.jogo.jogadores.filter((p) => p !== eu).map(cracha),
        };
      case 'CHUTE': {
        const possoChutar = this.pegos.includes(eu) && !this.chutes.has(eu);
        return { ...papel, fuiPego: this.pegos.includes(eu), opcoes: possoChutar ? this.opcoes : null };
      }
      case 'RESULTADO': return { rodada: this.rodada };
      default: return {};
    }
  }
}
