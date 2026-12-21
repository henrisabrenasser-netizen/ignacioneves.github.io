// Um monte de cartas por tipo de conteúdo. Uma carta só repete depois que todas saíram.
import { randomInt } from 'node:crypto';

export class Baralho {
  #montes;
  #restantes = {};

  /** @param montes por exemplo { normais: [...], finais: [...] } */
  constructor(montes) {
    this.#montes = montes;
  }

  sortear(monte) {
    if (!this.#restantes[monte]?.length) this.#restantes[monte] = [...this.#montes[monte]];
    const cartas = this.#restantes[monte];
    return cartas.splice(randomInt(cartas.length), 1)[0];
  }
}
