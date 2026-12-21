// Na Lata: respostas anônimas que se enfrentam no voto.
//
// RESPONDER -> (DUELO_VOTO -> DUELO_RESULTADO)... -> PLACAR, duas vezes, e depois
// FINAL_RESPONDER -> FINAL_VOTO -> FINAL_RESULTADO -> PODIO
import { pontuarDuelo, pontuarFinal, pontuarWo } from '../pontuacao.js';
import { LIMITES } from '../../public/js/catalogo.js';
import { ErroDeJogo, validarTexto } from '../texto.js';
import { Modo, contar, cracha, ids, premiar } from './modo.js';

export const MAX_RESPOSTA = LIMITES.resposta;
export const VOTOS_NA_FINAL = 3;
const TEMPO_POR_RESPOSTA_EXTRA = 4_000;

/** Divide em grupos de 3 a 5 pessoas, o mais iguais possível. */
export function emGrupos(pessoas) {
  const total = Math.max(1, Math.floor(pessoas.length / 3));
  return Array.from({ length: total }, (_, g) => pessoas.filter((_p, i) => i % total === g));
}

export class NaLata extends Modo {
  static id = 'na-lata';
  static tempos = {
    RESPONDER: 90_000,
    DUELO_VOTO: 20_000,
    DUELO_RESULTADO: 10_000,
    PLACAR: 11_000,
    FINAL_RESPONDER: 60_000,
    FINAL_VOTO: 45_000,
    FINAL_RESULTADO: 12_000,
  };
  static acoes = {
    responder: 'RESPONDER',
    votar: 'DUELO_VOTO',
    responderFinal: 'FINAL_RESPONDER',
    votarFinal: 'FINAL_VOTO',
  };
  static suspense = ['FINAL_RESULTADO'];

  rodada = 0;

  /** Confrontos da rodada: { id, prompt, autores, respostas, votos: Map(pessoa -> índice), resultado }. */
  duelos = [];

  /** Final: { prompt, respostas: Map(pessoa -> texto), opcoes: [pessoa], votos: Map(pessoa -> índices) }. */
  final = null;

  #indice = -1;
  #recebidos = new Map();
  #unanimes = new Map();
  #doContra = new Map();

  get duelo() {
    return this.duelos[this.#indice] ?? null;
  }

  // --- Quem pode o quê ---

  /** Perguntas que a pessoa ainda precisa responder, sempre na mesma ordem. */
  pendentes(pessoa) {
    return this.duelos.filter((duelo) => {
      const lado = duelo.autores.indexOf(pessoa);
      return lado !== -1 && duelo.respostas[lado] === null;
    });
  }

  /** Respostas em que a pessoa pode votar: as que existem e não são dela. */
  #opcoesPara(pessoa, { autores, respostas }) {
    return respostas.flatMap((texto, i) => (texto !== null && autores[i] !== pessoa ? [i] : []));
  }

  /** Vota quem tem escolha. Num duelo, isso deixa os dois autores de fora. */
  get votantesDoDuelo() {
    return this.jogo.pessoas.filter((pessoa) => this.#opcoesPara(pessoa, this.duelo).length >= 2);
  }

  get votantesDaFinal() {
    return this.jogo.pessoas.filter((pessoa) => this.final.opcoes.some((autor) => autor !== pessoa));
  }

  faltam() {
    const { jogadores } = this.jogo;
    switch (this.jogo.fase) {
      case 'RESPONDER': return jogadores.filter((p) => this.pendentes(p).length > 0);
      case 'DUELO_VOTO': return this.votantesDoDuelo.filter((p) => !this.duelo.votos.has(p));
      case 'FINAL_RESPONDER': return jogadores.filter((p) => !this.final.respostas.has(p));
      case 'FINAL_VOTO': return this.votantesDaFinal.filter((p) => !this.final.votos.has(p));
      default: return null;
    }
  }

  /** O que a pessoa escreveu e ainda não apareceu na TV é descartado. */
  remover(pessoa) {
    for (const duelo of this.duelos.slice(this.#indice + 1)) {
      const lado = duelo.autores.indexOf(pessoa);
      if (lado !== -1) duelo.respostas[lado] = null;
    }
    if (this.jogo.fase === 'FINAL_RESPONDER') this.final.respostas.delete(pessoa);
  }

  // --- Ações ---

  responder(pessoa, { duelo: id, texto }) {
    const duelo = this.duelos.find((d) => d.id === id);
    const lado = duelo?.autores.indexOf(pessoa) ?? -1;
    if (lado === -1) throw new ErroDeJogo('Essa pergunta não é sua.');
    if (duelo.respostas[lado] !== null) throw new ErroDeJogo('Você já respondeu essa.');
    duelo.respostas[lado] = validarTexto(texto, MAX_RESPOSTA);
  }

  votar(pessoa, { duelo: id, opcao }) {
    if (this.duelo.id !== id) throw new ErroDeJogo('Essa votação já acabou.');
    if (!this.votantesDoDuelo.includes(pessoa)) throw new ErroDeJogo('Você não vota no seu próprio duelo.');
    if (this.duelo.votos.has(pessoa)) throw new ErroDeJogo('Você já votou.');
    if (!this.#opcoesPara(pessoa, this.duelo).includes(opcao)) throw new ErroDeJogo('Voto inválido.');
    this.duelo.votos.set(pessoa, opcao);
  }

  responderFinal(pessoa, { texto }) {
    if (pessoa.plateia) throw new ErroDeJogo('A plateia só vota.');
    if (this.final.respostas.has(pessoa)) throw new ErroDeJogo('Você já respondeu.');
    this.final.respostas.set(pessoa, validarTexto(texto, MAX_RESPOSTA));
  }

  /** `escolhas` traz 3 índices de respostas. Pode repetir para dar mais de um voto à mesma. */
  votarFinal(pessoa, { escolhas }) {
    const { opcoes, votos } = this.final;
    if (votos.has(pessoa)) throw new ErroDeJogo('Você já votou.');
    if (!Array.isArray(escolhas) || escolhas.length !== VOTOS_NA_FINAL) {
      throw new ErroDeJogo(`Distribua os ${VOTOS_NA_FINAL} votos.`);
    }
    if (!escolhas.every((i) => Number.isInteger(i) && i >= 0 && i < opcoes.length)) {
      throw new ErroDeJogo('Voto inválido.');
    }
    if (escolhas.some((i) => opcoes[i] === pessoa)) throw new ErroDeJogo('Não vale votar em si.');
    votos.set(pessoa, [...escolhas]);
  }

  // --- Andamento ---

  iniciar() {
    this.#iniciarRodada(1);
  }

  avancar() {
    const { jogo } = this;
    switch (jogo.fase) {
      case 'RESPONDER':
      case 'DUELO_RESULTADO':
        this.#proximoDuelo();
        break;
      case 'DUELO_VOTO':
        this.#apurarDuelo();
        jogo.mudarFase('DUELO_RESULTADO');
        break;
      case 'PLACAR':
        if (this.rodada === 1) this.#iniciarRodada(2);
        else this.#iniciarFinal();
        break;
      case 'FINAL_RESPONDER':
        this.final.opcoes = jogo.embaralhar(this.final.respostas.keys());
        jogo.mudarFase(this.votantesDaFinal.length === 0 ? 'PODIO' : 'FINAL_VOTO');
        break;
      case 'FINAL_VOTO':
        this.#apurarFinal();
        jogo.mudarFase('FINAL_RESULTADO');
        break;
      default:
        jogo.mudarFase('PODIO');
    }
  }

  /**
   * Rodada 1: jogadores em círculo, e o prompt `i` vai para os jogadores `i` e `i + 1`.
   * Rodada 2: duas divisões em grupos de 3 a 5. Nas duas, cada um responde 2 perguntas.
   * A ordem é embaralhada de novo antes de ir para a TV, senão dois duelos seguidos
   * teriam sempre um autor em comum e daria para adivinhar.
   */
  #iniciarRodada(rodada) {
    const { jogo } = this;
    this.rodada = rodada;
    jogo.guardarPontos();
    this.#indice = -1;
    const circulo = jogo.embaralhar(jogo.jogadores);
    const confrontos = rodada === 1
      ? circulo.map((jogador, i) => [jogador, circulo[(i + 1) % circulo.length]])
      : [...emGrupos(circulo), ...emGrupos(jogo.embaralhar(circulo))];
    this.duelos = jogo.embaralhar(confrontos).map((autores, i) => ({
      id: `${jogo.partida}.${rodada}.${i + 1}`,
      prompt: this.#novoPrompt('normais', autores),
      autores: jogo.embaralhar(autores),
      respostas: autores.map(() => null),
      votos: new Map(),
      resultado: null,
    }));
    jogo.mudarFase('RESPONDER');
  }

  #proximoDuelo() {
    const { jogo } = this;
    this.#indice += 1;
    while (this.duelo && this.duelo.respostas.every((resposta) => resposta === null)) this.#indice += 1;

    if (!this.duelo) {
      jogo.mudarFase('PLACAR');
      return;
    }
    const validas = this.duelo.respostas.filter((resposta) => resposta !== null).length;
    if (validas === 1 || this.votantesDoDuelo.length === 0) {
      this.#apurarDuelo();
      jogo.mudarFase('DUELO_RESULTADO');
    } else {
      const extra = Math.max(0, validas - 2) * TEMPO_POR_RESPOSTA_EXTRA;
      jogo.mudarFase('DUELO_VOTO', NaLata.tempos.DUELO_VOTO + extra);
    }
  }

  #apurarDuelo() {
    const { autores, respostas, votos } = this.duelo;
    const contagem = autores.map(() => 0);
    for (const opcao of votos.values()) contagem[opcao] += 1;
    // Quantos votos cada resposta podia receber: todos, menos o do próprio autor.
    const possiveis = autores.map((autor) => votos.size - (votos.has(autor) ? 1 : 0));

    const wo = respostas.filter((resposta) => resposta !== null).length === 1;
    const { pontos, unanimidade } = wo
      ? { pontos: pontuarWo(respostas.map((resposta) => resposta !== null)), unanimidade: false }
      : pontuarDuelo(contagem, this.rodada, possiveis);
    this.duelo.resultado = { pontos, unanimidade, wo };

    autores.forEach((autor, i) => {
      autor.pontos += pontos[i];
      contar(this.#recebidos, autor, contagem[i]);
    });
    const melhor = Math.max(...pontos);
    if (unanimidade) contar(this.#unanimes, autores[pontos.indexOf(melhor)]);
    for (const [pessoa, opcao] of votos) if (pontos[opcao] < melhor) contar(this.#doContra, pessoa);
  }

  #iniciarFinal() {
    this.jogo.guardarPontos();
    this.final = {
      prompt: this.#novoPrompt('finais', []),
      respostas: new Map(),
      opcoes: [],
      votos: new Map(),
    };
    this.jogo.mudarFase('FINAL_RESPONDER');
  }

  #votosDaFinal() {
    const recebidos = this.final.opcoes.map(() => 0);
    for (const escolhas of this.final.votos.values()) for (const i of escolhas) recebidos[i] += 1;
    return recebidos;
  }

  #apurarFinal() {
    this.#votosDaFinal().forEach((votos, i) => {
      const autor = this.final.opcoes[i];
      autor.pontos += pontuarFinal(votos);
      contar(this.#recebidos, autor, votos);
    });
  }

  /** Troca {jogador} por alguém da sala, de preferência quem não vai responder. */
  #novoPrompt(monte, autores) {
    const { jogo } = this;
    const outros = jogo.jogadores.filter((pessoa) => !autores.includes(pessoa));
    const [citado] = jogo.embaralhar(outros.length > 0 ? outros : jogo.jogadores);
    return jogo.sortear(monte).replaceAll('{jogador}', () => citado.apelido);
  }

  premios() {
    const { jogo } = this;
    return [
      ...premiar(jogo, 'Xodó do povo', this.#recebidos, (n) => `${n} votos recebidos`, 2),
      ...premiar(jogo, 'Rolo compressor', this.#unanimes, (n) => (n === 1 ? '1 unanimidade' : `${n} unanimidades`)),
      ...premiar(jogo, 'Do contra', this.#doContra, (n) => `votou ${n} vezes em quem perdeu`, 2),
    ];
  }

  // --- Telas ---
  // Autoria só entra depois do voto. Antes disso, nem quem falta votar pode aparecer:
  // por eliminação, sobrariam os autores.

  tv() {
    const { duelo, final } = this;
    const visao = { rodada: this.rodada };
    switch (this.jogo.fase) {
      case 'RESPONDER':
        visao.esperando = ids(this.faltam());
        break;
      case 'DUELO_VOTO':
      case 'DUELO_RESULTADO':
        visao.duelo = {
          numero: this.#indice + 1,
          total: this.duelos.length,
          prompt: duelo.prompt,
          respostas: duelo.respostas,
          votaram: duelo.votos.size,
          votantes: this.votantesDoDuelo.length,
        };
        if (duelo.resultado) {
          const eleitores = duelo.autores.map(() => []);
          for (const [pessoa, opcao] of duelo.votos) eleitores[opcao].push(cracha(pessoa));
          visao.duelo.resultado = { ...duelo.resultado, autores: duelo.autores.map(cracha), eleitores };
        }
        break;
      case 'FINAL_RESPONDER':
        visao.final = { prompt: final.prompt };
        visao.esperando = ids(this.faltam());
        break;
      case 'FINAL_VOTO':
        visao.final = {
          prompt: final.prompt,
          respostas: final.opcoes.map((autor) => final.respostas.get(autor)),
          votaram: final.votos.size,
          votantes: this.votantesDaFinal.length,
        };
        break;
      case 'FINAL_RESULTADO': {
        const recebidos = this.#votosDaFinal();
        visao.final = {
          prompt: final.prompt,
          resultado: final.opcoes
            .map((autor, i) => ({ texto: final.respostas.get(autor), autor: cracha(autor), votos: recebidos[i] }))
            .sort((a, b) => b.votos - a.votos),
        };
        break;
      }
      default:
    }
    return visao;
  }

  celular(eu) {
    const { duelo, final } = this;
    switch (this.jogo.fase) {
      case 'RESPONDER': {
        const total = this.duelos.filter(({ autores }) => autores.includes(eu)).length;
        const pendentes = this.pendentes(eu);
        const [proxima] = pendentes;
        return {
          pergunta: proxima
            ? { id: proxima.id, prompt: proxima.prompt, numero: total - pendentes.length + 1, total }
            : null,
        };
      }
      case 'DUELO_VOTO':
        return {
          duelo: {
            id: duelo.id,
            prompt: duelo.prompt,
            respostas: duelo.respostas,
            minha: duelo.autores.findIndex((autor, i) => autor === eu && duelo.respostas[i] !== null),
            voto: this.votantesDoDuelo.includes(eu),
            votei: duelo.votos.has(eu),
          },
        };
      case 'DUELO_RESULTADO': {
        const lado = duelo.autores.indexOf(eu);
        return { duelo: { id: duelo.id, meusPontos: lado === -1 ? null : duelo.resultado.pontos[lado] } };
      }
      case 'FINAL_RESPONDER':
        return { final: { prompt: final.prompt, respondi: final.respostas.has(eu) } };
      case 'FINAL_VOTO':
        return {
          final: {
            prompt: final.prompt,
            respostas: final.opcoes.map((autor) => ({ texto: final.respostas.get(autor), minha: autor === eu })),
            voto: this.votantesDaFinal.includes(eu),
            votei: final.votos.has(eu),
          },
        };
      default:
        return {};
    }
  }
}
