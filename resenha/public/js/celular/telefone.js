import { LIMITES, LIMITE_DO_DESENHO, PINCEIS, TINTAS } from '../catalogo.js';
import { el, memoria, pedir } from '../comum.js';
import { pintar } from '../tracos.js';
import { agir, campoDeErro, reacoes, relogio, socket, telaEscrever, telaRecado, topo, vibrar } from './pecas.js';

const RESOLUCAO = 800;
const NOMES_DAS_TINTAS = ['preto', 'vermelho', 'laranja', 'amarelo', 'verde', 'azul', 'roxo', 'rosa', 'marrom', 'borracha'];
const NOMES_DOS_PINCEIS = ['fino', 'médio', 'grosso'];
const DISTANCIA_MINIMA = 7; // pontos mais próximos que isto não fazem diferença

const novoQuadro = () => el('canvas', { class: 'quadro folha-de-desenho', width: RESOLUCAO, height: RESOLUCAO });

const telaFrase = ({ codigo, modo: { chave, sugestoes } }) => telaEscrever({
  titulo: 'Para começar',
  pergunta: 'Escreva uma cena maluca para alguém desenhar',
  chave: `${codigo} ${chave}`,
  maximo: LIMITES.frase,
  sugestoes,
  enviar: (texto) => agir('escrever', { texto }),
});

function telaDescrever({ codigo, modo: { chave, desenho } }) {
  const quadro = desenho && novoQuadro();
  if (quadro) {
    pintar(quadro, []);
    pedir(socket, 'desenho', { chave: desenho }).then(({ ok, tracos }) => ok && pintar(quadro, tracos));
  }
  return telaEscrever({
    titulo: 'Adivinhe',
    pergunta: desenho ? 'O que é isso?' : 'O desenho se perdeu no caminho. Invente uma cena.',
    chave: `${codigo} ${chave}`,
    maximo: LIMITES.frase,
    antes: quadro,
    classe: 'com-desenho',
    enviar: (texto) => agir('escrever', { texto }),
  });
}

function telaDesenhar({ codigo, modo: { chave, frase } }) {
  const nome = `${codigo} ${chave}`;
  const rascunho = memoria.ler('resenha.rascunho');
  let tracos = rascunho?.chave === nome && Array.isArray(rascunho.tracos) ? rascunho.tracos : [];
  let traco = null; // o que está sendo feito agora
  let [tinta, pincel] = [0, 0];
  let ultimaChance = false;

  const quadro = novoQuadro();
  const pronto = novoQuadro(); // traços terminados, para não redesenhar tudo a cada movimento
  const erro = campoDeErro();
  const enviar = el('button', { type: 'button', class: 'principal folha', onclick: mandar }, 'Enviar desenho');
  const desfazer = el('button', { type: 'button', onclick: () => mudar(tracos.slice(0, -1)) }, 'Desfazer');
  const limpar = el('button', { type: 'button', onclick: () => { if (confirm('Apagar o desenho todo?')) mudar([]); } }, 'Limpar');
  const cores = TINTAS.map((cor, i) => (
    el('button', { type: 'button', class: i === TINTAS.length - 1 ? 'tinta borracha' : 'tinta', style: { '--tinta-do-botao': cor }, 'aria-label': NOMES_DAS_TINTAS[i], onclick: () => { tinta = i; marcar(); } })));
  const pinceis = PINCEIS.map((largura, i) => (
    el('button', { type: 'button', class: 'pincel', 'aria-label': `pincel ${NOMES_DOS_PINCEIS[i]}`, onclick: () => { pincel = i; marcar(); } },
      el('i', { style: { '--largura': `${0.35 + i * 0.4}rem` } }))));

  function marcar() {
    cores.forEach((botao, i) => botao.setAttribute('aria-pressed', i === tinta));
    pinceis.forEach((botao, i) => botao.setAttribute('aria-pressed', i === pincel));
  }

  function mudar(novos) {
    tracos = novos;
    pintar(pronto, tracos);
    pintar(quadro, [], { base: pronto });
    memoria.gravar('resenha.rascunho', { chave: nome, tracos });
    for (const botao of [desfazer, limpar, enviar]) botao.disabled = tracos.length === 0;
  }

  const cheio = () => tracos.length >= LIMITE_DO_DESENHO.tracos
    || tracos.reduce((soma, t) => soma + t.length, traco?.length ?? 0) > LIMITE_DO_DESENHO.numeros - 4;

  function pontoDe({ clientX, clientY }) {
    const { left, top, width, height } = quadro.getBoundingClientRect();
    const dentro = (n) => Math.max(0, Math.min(1000, Math.round(n * 1000)));
    return [dentro((clientX - left) / width), dentro((clientY - top) / height)];
  }

  let dedo = null;
  quadro.addEventListener('pointerdown', (evento) => {
    if (dedo !== null || evento.button > 0) return; // um dedo por vez
    if (cheio()) { erro.textContent = 'Acabou a tinta! Desfaça algum traço.'; return; }
    evento.preventDefault();
    dedo = evento.pointerId;
    quadro.setPointerCapture(dedo);
    traco = [tinta, pincel, ...pontoDe(evento)];
    pintar(quadro, [traco], { base: pronto });
  });
  quadro.addEventListener('pointermove', (evento) => {
    if (evento.pointerId !== dedo) return;
    const antes = traco.length;
    for (const passo of evento.getCoalescedEvents?.() ?? [evento]) {
      const [x, y] = pontoDe(passo);
      if (!cheio() && Math.hypot(x - traco.at(-2), y - traco.at(-1)) >= DISTANCIA_MINIMA) traco.push(x, y);
    }
    if (traco.length > antes) pintar(quadro, [traco], { base: pronto });
  });
  function soltar(evento) {
    if (evento.pointerId !== dedo) return;
    dedo = null;
    const feito = traco;
    traco = null;
    erro.textContent = '';
    mudar([...tracos, feito]);
  }
  quadro.addEventListener('pointerup', soltar);
  quadro.addEventListener('pointercancel', soltar);

  async function mandar() {
    if (enviar.disabled) return;
    enviar.disabled = true;
    const resposta = await agir('desenhar', { tracos });
    if (resposta.ok) {
      memoria.apagar('resenha.rascunho');
      return;
    }
    erro.textContent = resposta.erro;
    enviar.disabled = false;
    vibrar(80);
  }

  marcar();
  mudar(tracos);
  return {
    no: el('section', { class: 'desenhar' },
      el('header', { class: 'topo' }, el('p', { class: 'prompt' }, frase), relogio()),
      quadro,
      el('div', { class: 'tintas' }, cores),
      el('div', { class: 'ferramentas' }, pinceis, desfazer, limpar),
      erro,
      enviar),
    tique(parte, falta) {
      if (falta > 1500 || ultimaChance) return;
      ultimaChance = true;
      if (traco) { tracos = [...tracos, traco]; traco = null; dedo = null; enviar.disabled = false; }
      mandar();
    },
  };
}

/** Uma tela só para o álbum inteiro: o botão se renova a cada página. */
function telaCurtir() {
  const titulo = el('p', { class: 'prompt' });
  const erro = campoDeErro();
  let chave = null;
  const botao = el('button', {
    type: 'button',
    class: 'curtir',
    onclick: async () => {
      botao.disabled = true;
      vibrar(20);
      botao.animate?.([{ transform: 'scale(1.3)' }, { transform: 'none' }], 250);
      const resposta = await agir('curtir', { pagina: chave });
      erro.textContent = resposta.ok ? '' : resposta.erro;
    },
  }, el('span', { 'aria-hidden': 'true' }, '❤️'), el('span', { class: 'legenda' }));
  return {
    no: el('section', { class: 'recado' }, titulo, botao, erro, reacoes()),
    atualizar({ modo: { pagina } }) {
      if (pagina.chave !== chave) erro.textContent = '';
      chave = pagina.chave;
      botao.disabled = pagina.minha || pagina.curti;
      titulo.textContent = pagina.minha ? 'Essa é sua! Finja surpresa.' : `Gostou ${pagina.tipo === 'frase' ? 'da frase' : 'do desenho'}?`;
      botao.lastChild.textContent = (pagina.minha && 'Não vale curtir a sua') || (pagina.curti && 'Curtida enviada') || 'Curtir';
    },
  };
}

export const telefone = {
  tela({ fase, passo, eu, modo }) {
    if (fase === 'ALBUM') return ['album', telaCurtir];
    if (eu.plateia) return ['plateia', telaRecado('Você é plateia', 'Os álbuns estão rodando. No fim, você curte os melhores.')];
    if (modo.feito) return [`${passo} pronto`, telaRecado('Página enviada', 'Já já chega outra para você.')];
    return [passo, { FRASE: telaFrase, DESENHAR: telaDesenhar }[fase] ?? telaDescrever];
  },
};
