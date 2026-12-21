// Peças usadas pela TV e pelo celular.

/**
 * Cria um elemento. Textos entram sempre como texto puro (nunca como HTML),
 * então nada que um jogador escreva vira código na página.
 */
export function el(tag, atributos = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [nome, valor] of Object.entries(atributos)) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (nome.startsWith('on')) no.addEventListener(nome.slice(2), valor);
    else if (nome === 'style') for (const [k, v] of Object.entries(valor)) no.style.setProperty(k, v);
    else no.setAttribute(nome, valor === true ? '' : valor);
  }
  no.append(...filhos.flat().filter((filho) => filho !== null && filho !== undefined && filho !== false));
  return no;
}

/** Envia uma ação e devolve { ok, erro, ... }. Sem resposta em 5 s, avisa. */
export async function pedir(socket, evento, dados = {}) {
  try {
    return await socket.timeout(5000).emitWithAck(evento, dados);
  } catch {
    return { ok: false, erro: 'Sem resposta do servidor. Confira a conexão.' };
  }
}

/** Lembrança no navegador. Se o armazenamento estiver bloqueado, só não lembra. */
export const memoria = {
  ler(chave) {
    try { return JSON.parse(localStorage.getItem(chave)); } catch { return null; }
  },
  gravar(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* sem armazenamento */ }
  },
  apagar(chave) {
    try { localStorage.removeItem(chave); } catch { /* sem armazenamento */ }
  },
};

/**
 * Mostra uma tela por vez dentro de `raiz`. Cada tela é uma função que recebe o
 * estado e devolve { no, atualizar }. Enquanto a chave não muda, a tela continua
 * a mesma e só é atualizada: assim não se perde o que alguém está digitando.
 */
export function palco(raiz) {
  let chaveAtual = null;
  let tela = null;
  return function mostrar(chave, criar, estado) {
    if (chave !== chaveAtual) {
      tela?.sair?.();
      chaveAtual = chave;
      tela = criar(estado);
      raiz.replaceChildren(tela.no);
      tela.entrou?.();
    }
    tela.atualizar?.(estado);
  };
}
