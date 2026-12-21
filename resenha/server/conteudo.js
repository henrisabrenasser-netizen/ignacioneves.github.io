// Carrega os textos dos jogos de `data/` e monta os montes que o baralho sorteia.
import { readFileSync } from 'node:fs';

const ler = (nome) => JSON.parse(readFileSync(new URL(`../data/${nome}.json`, import.meta.url), 'utf8'));

export function carregarMontes() {
  return {
    ...ler('prompts'), // normais e finais, do Na Lata
    fatos: ler('fatos'),
    quem: ler('quem'),
    frases: ler('frases'),
    palavras: Object.entries(ler('palavras')).flatMap(([categoria, palavras]) => (
      palavras.map((palavra) => ({
        categoria, palavra, vizinhas: palavras.filter((outra) => outra !== palavra),
      })))),
  };
}
