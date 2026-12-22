// No navegador os textos chegam por `fetch` (veja motor.js), então ninguém lê arquivo.
export const readFileSync = () => { throw new Error('Sem arquivos no navegador.'); };
