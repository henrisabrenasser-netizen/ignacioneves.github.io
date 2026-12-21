// Cálculo dos pontos. Só contas: não conhece jogadores nem fases.

const PONTOS_DUELO = 1000;
const PONTOS_WO = 500;
const BONUS_UNANIMIDADE = 500;
const MINIMO_UNANIMIDADE = 3;
const PONTOS_VOTO_FINAL = 500;

/**
 * Duelo com as duas respostas. `votos` é [votos da 1ª, votos da 2ª].
 * A rodada 2 vale o dobro, incluindo o bônus de unanimidade.
 */
export function pontuarDuelo(votos, rodada) {
  const total = votos[0] + votos[1];
  const peso = rodada === 2 ? 2 : 1;
  const vencedorUnanime = total >= MINIMO_UNANIMIDADE ? votos.indexOf(total) : -1;
  const pontos = votos.map((recebidos, i) => {
    if (total === 0) return 0;
    const bonus = i === vencedorUnanime ? BONUS_UNANIMIDADE : 0;
    return Math.round(peso * (PONTOS_DUELO * recebidos / total + bonus));
  });
  return { pontos, unanimidade: vencedorUnanime !== -1 };
}

/** Duelo em que só um respondeu: 500 fixos, em qualquer rodada. */
export function pontuarWo(respondeu) {
  return respondeu.map((sim) => (sim ? PONTOS_WO : 0));
}

/** Final: pontos por quantidade de votos recebidos. */
export function pontuarFinal(votosRecebidos) {
  return votosRecebidos * PONTOS_VOTO_FINAL;
}
