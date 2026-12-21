// Base de todos os jogos. Cada jogo diz o que fazer em cada fase e o que cada tela
// pode ver. Pessoas, relógio, pausa e pódio são do núcleo (`../jogo.js`).

export class Modo {
  static id = '';

  /** Duração de cada fase, em milissegundos. */
  static tempos = {};

  /** Ação do celular -> fase (ou fases) em que ela vale. O método tem o mesmo nome. */
  static acoes = {};

  /** Fases em que a TV ainda está revelando, e o celular não pode mostrar os pontos novos. */
  static suspense = [];

  constructor(jogo) {
    this.jogo = jogo;
  }

  get id() {
    return this.constructor.id;
  }

  /** Começa a primeira rodada, depois da tela de regras. */
  iniciar() {}

  /** O tempo da fase acabou, ou todos já agiram. */
  avancar() {}

  /** Quem ainda precisa agir nesta fase. null se a fase não espera ninguém. */
  faltam() { return null; }

  /** Um jogador saiu no meio da partida. Ele já não está em `jogo.jogadores`. */
  remover() {}

  /** O que a TV pode ver. Nunca pode conter um segredo ainda não revelado. */
  tv() { return {}; }

  /** O que o celular desta pessoa pode ver. */
  celular() { return {}; }

  /** Prêmios de consolação do pódio. */
  premios() { return []; }
}

/** O que identifica alguém na tela. */
export const cracha = ({ id, apelido, cor, cara }) => ({ id, apelido, cor, cara });

export const ids = (pessoas) => pessoas.map(({ id }) => id);

/** Soma `quanto` na conta de uma pessoa. */
export function contar(contas, pessoa, quanto = 1) {
  contas.set(pessoa, (contas.get(pessoa) ?? 0) + quanto);
}

/** Prêmio para quem tem a maior conta. Não sai se ninguém chegou ao mínimo ou se deu empate geral. */
export function premiar(jogo, titulo, contas, descrever, minimo = 1) {
  const validas = [...contas].filter(([pessoa, n]) => n >= minimo && jogo.jogadores.includes(pessoa));
  const maior = Math.max(...validas.map(([, n]) => n));
  const donos = validas.filter(([, n]) => n === maior).map(([pessoa]) => cracha(pessoa));
  if (donos.length === 0 || donos.length > 2) return [];
  return [{ titulo, donos, motivo: descrever(maior) }];
}
