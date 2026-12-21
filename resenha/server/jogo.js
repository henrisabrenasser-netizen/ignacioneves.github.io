// Regras do jogo. Lógica pura: nada de rede, e quem chama informa que horas são.

export const MIN_JOGADORES = 3;
export const MAX_JOGADORES = 12;
export const MAX_PESSOAS = 60;
export const MAX_APELIDO = 12;

/** Erro causado por uma ação inválida. A mensagem pode ser mostrada a quem jogou. */
export class ErroDeJogo extends Error {}

/** Junta espaços e tira caracteres de controle e de direção, que bagunçam a tela. */
export function limparTexto(texto) {
  if (typeof texto !== 'string') return '';
  return texto
    .replace(/\s+/gu, ' ')
    .replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, '')
    .trim();
}

/** "Zé", "ze" e "ZE" contam como o mesmo apelido. */
function chaveDoApelido(apelido) {
  return apelido.normalize('NFKD').replace(/[\p{M}\p{Cf}\s]/gu, '').toLowerCase();
}

function temAlgoVisivel(texto) {
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(texto);
}

export class Jogo {
  fase = 'LOBBY';

  /** Todas as pessoas da sala, por ordem de chegada. */
  pessoas = [];

  /** Quem joga (e não só vota). */
  get jogadores() {
    return this.pessoas.filter((pessoa) => !pessoa.plateia);
  }

  pessoa(id) {
    return this.pessoas.find((pessoa) => pessoa.id === id);
  }

  entrar(id, apelidoDigitado) {
    const apelido = limparTexto(apelidoDigitado);
    if (!temAlgoVisivel(apelido)) throw new ErroDeJogo('Escolha um apelido.');
    if (apelido.length > MAX_APELIDO) {
      throw new ErroDeJogo(`O apelido pode ter até ${MAX_APELIDO} letras.`);
    }
    const chave = chaveDoApelido(apelido);
    if (this.pessoas.some((outra) => chaveDoApelido(outra.apelido) === chave)) {
      throw new ErroDeJogo('Já tem alguém com esse apelido. Escolha outro.');
    }
    if (this.pessoas.length >= MAX_PESSOAS) throw new ErroDeJogo('A sala está cheia.');

    this.pessoas.push({ id, apelido, cor: this.#corLivre(), pontos: 0, plateia: true });
    if (this.fase === 'LOBBY') this.#distribuirVagas();
    return this.pessoa(id);
  }

  remover(id) {
    if (!this.pessoa(id)) throw new ErroDeJogo('Essa pessoa já saiu.');
    this.pessoas = this.pessoas.filter((pessoa) => pessoa.id !== id);
    if (this.fase === 'LOBBY') this.#distribuirVagas();
  }

  /** Menor número de cor que ninguém está usando. A tela decide qual cor é cada número. */
  #corLivre() {
    let cor = 0;
    while (this.pessoas.some((pessoa) => pessoa.cor === cor)) cor += 1;
    return cor;
  }

  /** As primeiras 12 pessoas a chegar jogam; o resto é plateia. */
  #distribuirVagas() {
    this.pessoas.forEach((pessoa, i) => { pessoa.plateia = i >= MAX_JOGADORES; });
  }
}
