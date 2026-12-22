// O que o servidor usa de `node:crypto`, na versão do navegador.
export const randomUUID = () => crypto.randomUUID();
export const randomInt = (limite) => Math.floor(Math.random() * limite);
