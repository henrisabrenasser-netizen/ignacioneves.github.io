// Pontos do Na Lata. Só contas: não conhece jogadores nem fases.

const PONTOS_DUELO = 1000;
const PONTOS_WO = 500;
const BONUS_UNANIMIDADE = 500;
const MINIMO_UNANIMIDADE = 3;
const PONTOS_VOTO_FINAL = 500;

/**
 * Duelo (2 respostas) ou briga de grupo (3 a 5). `votos` traz quantos cada resposta
 * recebeu, e `possiveis`, quantos ela podia ter recebido: na briga de grupo os autores
 * também votam, mas não em si. A rodada 2 vale o dobro, incluindo o bônus de unanimidade.
 */
export function pontuarDuelo(votos, rodada, possiveis = null) {
  const total = votos.reduce((soma, n) => soma + n, 0);
  const peso = rodada === 2 ? 2 : 1;
  const unanime = votos.findIndex((n, i) => n >= MINIMO_UNANIMIDADE && n === (possiveis?.[i] ?? total));
  const pontos = votos.map((recebidos, i) => {
    if (total === 0) return 0;
    const bonus = i === unanime ? BONUS_UNANIMIDADE : 0;
    return Math.round(peso * (PONTOS_DUELO * recebidos / total + bonus));
  });
  return { pontos, unanimidade: unanime !== -1 };
}

/** Só um respondeu: 500 fixos, em qualquer rodada. */
export function pontuarWo(respondeu) {
  return respondeu.map((sim) => (sim ? PONTOS_WO : 0));
}

/** Final: pontos por quantidade de votos recebidos. */
export function pontuarFinal(votosRecebidos) {
  return votosRecebidos * PONTOS_VOTO_FINAL;
}
