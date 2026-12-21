// Prompts como um baralho: só repete depois que todos do tipo já saíram.
import { randomInt } from 'node:crypto';

export class Baralho {
  #cartas;
  #restantes = { normal: [], final: [] };

  constructor({ normais, finais }) {
    this.#cartas = { normal: normais, final: finais };
  }

  /** @param tipo 'normal' ou 'final' */
  sortear(tipo) {
    if (this.#restantes[tipo].length === 0) this.#restantes[tipo] = [...this.#cartas[tipo]];
    const monte = this.#restantes[tipo];
    return monte.splice(randomInt(monte.length), 1)[0];
  }
}
