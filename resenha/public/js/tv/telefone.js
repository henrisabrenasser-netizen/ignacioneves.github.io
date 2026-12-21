import { carinha, el, etiqueta } from '../comum.js';
import { som } from '../sons.js';
import { pintar } from '../tracos.js';
import { caixa, telaDeEspera, topo } from './pecas.js';

const JOGO = 'telefone';
const CHAMADOS = {
  FRASE: 'Escreva uma frase maluca',
  DESENHAR: 'Desenhe o que chegou no seu celular',
  DESCREVER: 'O que é isso? Descreva o desenho',
};

const telaTrabalho = ({ fase, modo: { etapa, total } }) => telaDeEspera({
  jogo: JOGO, titulo: `Etapa ${etapa} de ${total}`, subtitulo: 'Nada de mostrar a tela', chamado: CHAMADOS[fase],
});

function quadroVazio() {
  return el('canvas', { class: 'quadro', width: 900, height: 900 });
}

/** O álbum de uma pessoa: páginas anteriores em miniatura e a atual em destaque. */
function telaAlbum({ modo: { album, total, dono } }, { buscarDesenho }) {
  const anteriores = el('ol', { class: 'anteriores' });
  const atual = el('div', { class: 'pagina-atual' });
  const curtidas = el('p', { class: 'curtidas' });
  const autoria = el('p', { class: 'autoria' });
  let naTela = null;

  function miniatura({ chave, texto, desenho, autor }) {
    const quadro = desenho && quadroVazio();
    if (quadro) buscarDesenho(chave).then((tracos) => tracos && pintar(quadro, tracos));
    return el('li', { class: 'folha' }, quadro || el('p', {}, texto), carinha(autor));
  }

  function mostrar(pagina) {
    if (naTela) anteriores.append(miniatura(naTela));
    naTela = pagina;
    autoria.replaceChildren(etiqueta(pagina.autor), pagina.desenho ? 'desenhou' : 'escreveu');
    if (!pagina.desenho) {
      atual.replaceChildren(el('div', { class: 'cartaz folha' }, caixa(pagina.texto, 9)));
      return;
    }
    const quadro = quadroVazio();
    atual.replaceChildren(el('div', { class: 'cartaz folha desenho' }, quadro));
    pintar(quadro, []);
    buscarDesenho(pagina.chave).then((tracos) => {
      if (!tracos) return;
      const inicio = performance.now();
      const animar = (agora) => { // refaz o desenho traço a traço em 3 s
        const parte = Math.min(1, (agora - inicio) / 3000);
        pintar(quadro, tracos, { ate: parte });
        if (parte < 1 && quadro.isConnected) requestAnimationFrame(animar);
      };
      requestAnimationFrame(animar);
    });
  }

  return {
    no: el('section', { class: 'album' },
      topo(JOGO, `Álbum de ${dono.apelido}`, `${album} de ${total}`, { comRelogio: false }),
      anteriores, atual, el('footer', {}, autoria, curtidas)),
    atualizar({ modo: { paginas } }) {
      const ultima = paginas.at(-1);
      if (naTela?.chave !== ultima.chave) {
        // Quem recarrega no meio do álbum recebe as páginas anteriores de uma vez.
        for (const pagina of paginas.slice(anteriores.children.length + (naTela ? 1 : 0), -1)) anteriores.append(miniatura(pagina));
        mostrar(ultima);
      }
      curtidas.textContent = ultima.curtidas > 0 ? `❤️ ${ultima.curtidas}` : 'Curta pelo celular';
    },
  };
}

export const telefone = {
  tela({ fase, passo, modo }) {
    return fase === 'ALBUM' ? [`album ${modo.album}`, telaAlbum] : [passo, telaTrabalho];
  },
  sons: { FRASE: 'comecou', DESENHAR: 'comecou', DESCREVER: 'comecou', ALBUM: 'pagina' },
  trilhas: { FRASE: 'pensar', DESENHAR: 'festa', DESCREVER: 'pensar' },
  contagem: ['FRASE', 'DESENHAR', 'DESCREVER'],
  mudou(antes, agora) {
    const curtidas = (estado) => estado.modo?.paginas?.at(-1).curtidas ?? 0;
    if (curtidas(agora) > curtidas(antes)) som.tocar('curtiu');
  },
  fala({ fase, modo }) {
    if (fase === 'ALBUM') {
      const { texto, autor } = modo.paginas.at(-1);
      return texto ? `${modo.paginas.length === 1 ? `Álbum de ${autor.apelido}. ` : ''}${texto}` : null;
    }
    return fase === 'FRASE' ? null : CHAMADOS[fase];
  },
  placar: () => '',
};
