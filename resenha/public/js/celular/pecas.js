// Peças das telas do celular, usadas por todos os jogos.
import { LIMITES, PARTES_DA_CARA, REACOES } from '../catalogo.js';
import { caraAoAcaso, rosto } from '../caras.js';
import { el, memoria, pedir } from '../comum.js';

export const socket = io({ reconnectionDelayMax: 2000 });

/** Joga: manda uma ação do jogo atual. */
export const agir = (acao, dados = {}) => pedir(socket, 'jogador:agir', { acao, ...dados });

export const vibrar = (padrao) => { try { navigator.vibrate?.(padrao); } catch { /* sem vibração */ } };

export const campoDeErro = (mensagem = '') => el('p', { class: 'erro', role: 'alert' }, mensagem);

export const relogio = () => el('p', { class: 'relogio', 'data-relogio': true, 'aria-label': 'Segundos restantes' });

export const topo = (titulo) => el('header', { class: 'topo' }, el('p', {}, titulo), relogio());

/** Botões de emoji: a reação sobe na TV, sem dizer de quem é. */
export function reacoes() {
  return el('div', { class: 'reacoes', role: 'group', 'aria-label': 'Reagir na TV' }, REACOES.map((emoji, qual) => (
    el('button', {
      type: 'button',
      onclick: ({ currentTarget }) => {
        pedir(socket, 'jogador:reagir', { qual });
        currentTarget.animate?.([{ transform: 'translateY(-0.7rem) scale(1.35)' }, { transform: 'none' }], 250);
      },
    }, emoji))));
}

/** Tela sem nada para fazer além de olhar a TV e reagir. */
export function telaRecado(titulo, texto, { destaque, bom = false } = {}) {
  return () => ({
    no: el('section', { class: `recado ${bom ? 'bom' : ''}` },
      el('h1', { class: 'folha' }, titulo),
      destaque && el('p', { class: 'destaque' }, destaque),
      texto && el('p', {}, texto),
      reacoes()),
  });
}

/**
 * Campo de texto. `chave` identifica a pergunta, para guardar o rascunho: recarregar
 * não apaga nada. Se o tempo estiver acabando, o que já foi escrito é enviado sozinho.
 */
export function telaEscrever({ titulo, pergunta, chave, maximo = LIMITES.resposta, enviar, dica, sugestoes = [], antes, classe = '' }) {
  const rascunho = memoria.ler('resenha.rascunho');
  const campo = el('textarea', {
    id: 'resposta', rows: 2, maxlength: maximo, required: true, enterkeyhint: 'send', autocomplete: 'off',
  });
  if (rascunho?.chave === chave) campo.value = rascunho.texto;
  const contador = el('p', { class: 'contador' });
  const erro = campoDeErro();
  const botao = el('button', { type: 'submit', class: 'principal folha' }, 'Enviar');
  let ultimaChance = false;

  function mudou() {
    contador.textContent = `${campo.value.length}/${maximo}`;
    memoria.gravar('resenha.rascunho', { chave, texto: campo.value });
  }

  async function mandar(evento) {
    evento?.preventDefault();
    if (botao.disabled || !campo.value.trim()) return;
    botao.disabled = true;
    erro.textContent = '';
    const resposta = await enviar(campo.value);
    botao.disabled = false;
    if (resposta.ok) memoria.apagar('resenha.rascunho');
    else {
      erro.textContent = resposta.erro;
      vibrar(80);
    }
  }

  campo.addEventListener('input', mudou);
  campo.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter' && !evento.isComposing) mandar(evento);
  });
  contador.textContent = `${campo.value.length}/${maximo}`;

  return {
    no: el('form', { class: `escrever ${classe}`, onsubmit: mandar },
      topo(titulo),
      antes,
      el('label', { class: 'prompt', for: 'resposta' }, pergunta),
      campo,
      contador,
      sugestoes.length > 0 && el('div', { class: 'sugestoes' },
        el('p', {}, 'Sem ideia? Use uma destas:'),
        sugestoes.map((texto) => el('button', { type: 'button', onclick: () => { campo.value = texto; mudou(); } }, texto))),
      dica && el('p', { class: 'dica' }, dica),
      erro,
      botao),
    tique(parte, falta) {
      if (falta > 1000 || ultimaChance) return;
      ultimaChance = true;
      mandar();
    },
  };
}

/**
 * Lista de opções em que um toque já decide. Cada opção é { conteudo, classe, travada }.
 * Com erro, os botões voltam.
 */
export function escolhaUnica(opcoes, enviar) {
  const erro = campoDeErro();
  const botoes = opcoes.map(({ conteudo, classe = '', travada = false, nota }, i) => (
    el('button', { type: 'button', class: `opcao folha ${classe}`, disabled: travada, onclick: () => escolher(i) },
      conteudo, nota && el('span', { class: 'marcas' }, nota))));

  async function escolher(i) {
    for (const botao of botoes) botao.disabled = true;
    botoes[i].classList.add('escolhida');
    vibrar(20);
    const resposta = await enviar(i);
    if (resposta.ok) return;
    erro.textContent = resposta.erro;
    botoes.forEach((botao, n) => {
      botao.disabled = opcoes[n].travada ?? false;
      botao.classList.remove('escolhida');
    });
  }

  return { botoes, erro };
}

/** Escolhe olhos, boca e enfeite. `aoMudar` recebe a cara nova. */
export function montadorDeCara({ cor, cara, aoMudar = () => {} }) {
  let atual = cara ?? caraAoAcaso();
  const retrato = el('div', { class: 'retrato', style: { '--cor': `var(--cor-${cor})` } });
  const nomes = { olhos: 'Olhos', boca: 'Boca', enfeite: 'Enfeite' };

  function trocar(nova) {
    atual = nova;
    retrato.replaceChildren(rosto({ cor, cara: atual }));
    aoMudar(atual);
  }
  retrato.append(rosto({ cor, cara: atual }));

  const girar = (parte, passo) => () => {
    const total = Object.values(PARTES_DA_CARA)[parte];
    trocar(atual.map((n, i) => (i === parte ? (n + passo + total) % total : n)));
  };
  return {
    get cara() { return atual; },
    no: el('div', { class: 'montador' },
      retrato,
      el('div', { class: 'partes' },
        Object.keys(PARTES_DA_CARA).map((parte, i) => el('div', { class: 'parte' },
          el('button', { type: 'button', 'aria-label': `${nomes[parte]}: anterior`, onclick: girar(i, -1) }, '‹'),
          el('span', {}, nomes[parte]),
          el('button', { type: 'button', 'aria-label': `${nomes[parte]}: próximo`, onclick: girar(i, 1) }, '›'))),
        el('button', { type: 'button', class: 'sortear', onclick: () => trocar(caraAoAcaso()) }, 'Sortear cara'))),
  };
}
