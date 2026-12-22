// Carrega os textos dos jogos de `data/` e monta os montes que o baralho sorteia.
import { readFileSync } from 'node:fs';

export const ARQUIVOS = ['prompts', 'fatos', 'quem', 'frases', 'palavras'];

const ler = (nome) => JSON.parse(readFileSync(new URL(`../data/${nome}.json`, import.meta.url), 'utf8'));

/** @param textos o conteúdo dos arquivos de `data/`, pelo nome */
export function montar(textos) {
  return {
    ...textos.prompts, // normais e finais, do Na Lata
    fatos: textos.fatos,
    quem: textos.quem,
    frases: textos.frases,
    palavras: Object.entries(textos.palavras).flatMap(([categoria, palavras]) => (
      palavras.map((palavra) => ({
        categoria, palavra, vizinhas: palavras.filter((outra) => outra !== palavra),
      })))),
  };
}

export const carregarMontes = () => montar(Object.fromEntries(ARQUIVOS.map((nome) => [nome, ler(nome)])));
