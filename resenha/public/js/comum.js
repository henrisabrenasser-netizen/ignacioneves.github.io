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
  if (!socket.connected) return { ok: false, erro: 'Sem conexão. Tentando voltar...' };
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
 * Devolve se a tela é nova.
 */
export function palco(raiz) {
  let chaveAtual = null;
  let tela = null;
  return function mostrar(chave, criar, estado) {
    const nova = chave !== chaveAtual;
    if (nova) {
      tela?.sair?.();
      chaveAtual = chave;
      tela = criar(estado);
      raiz.replaceChildren(tela.no);
      tela.entrou?.();
    }
    tela.atualizar?.(estado);
    return nova;
  };
}

/**
 * Relógio da fase. O servidor manda quanto falta e o navegador só faz a contagem,
 * então não importa se a hora do celular está errada. Todo elemento com
 * `data-relogio` mostra os segundos; `aoTique` recebe os milissegundos que faltam.
 */
export function criarRelogio(aoTique = () => {}) {
  let fim = null;
  let parado = null;
  let total = null;

  function tique() {
    const falta = parado ?? (fim === null ? null : Math.max(0, fim - performance.now()));
    const texto = falta === null ? '' : String(Math.ceil(falta / 1000));
    for (const no of document.querySelectorAll('[data-relogio]')) {
      if (no.textContent !== texto) no.textContent = texto;
      no.style.setProperty('--fracao', total ? falta / total : 1);
      no.classList.toggle('acabando', falta !== null && falta <= 10_000);
    }
    aoTique(parado === null ? falta : null);
  }
  setInterval(tique, 200);

  return {
    ajustar({ restante, duracao = null, pausado }) {
      total = duracao;
      parado = pausado ? restante : null;
      fim = restante === null ? null : performance.now() + restante;
      tique();
    },
  };
}

export function numero(valor) {
  return valor.toLocaleString('pt-BR');
}

/** Cor da pessoa, para usar em `style`. */
export function cor({ cor: indice }) {
  return { '--cor': `var(--cor-${indice % 12})` };
}

/** O nome do jogo, com uma letra por cartaz. */
export function letreiro() {
  return el('h1', { class: 'letreiro', 'aria-label': 'Resenha' },
    [...'Resenha'].map((letra) => el('span', { 'aria-hidden': 'true' }, letra)));
}
