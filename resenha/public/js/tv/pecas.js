// Peças das telas da TV, usadas por todos os jogos.
import { simbolo } from '../caras.js';
import { carinha, cor, el, etiqueta, numero, plural } from '../comum.js';

/** Texto que ocupa a caixa toda, com letra de até `maximo` rem. */
export function caixa(texto, maximo, classe = '') {
  return el('div', { class: `caixa ${classe}` }, el('p', { 'data-caber': maximo }, texto));
}

/**
 * Acha a maior letra que cabe em cada caixa. Primeiro tenta sem partir palavras;
 * se alguém mandou uma palavra gigante, aí sim deixa quebrar no meio.
 */
export function caber(raiz = document.querySelector('main')) {
  for (const texto of raiz.querySelectorAll('[data-caber]')) {
    const area = texto.parentElement;
    const maximo = Number(texto.dataset.caber);
    const cabe = (tamanho) => {
      texto.style.fontSize = `${tamanho}rem`;
      return texto.offsetHeight <= area.clientHeight && texto.scrollWidth <= area.clientWidth;
    };
    const ajustar = (minimo) => {
      if (cabe(maximo)) return true;
      if (!cabe(minimo)) return false;
      let [baixo, alto] = [minimo, maximo];
      while (alto - baixo > 0.1) {
        const meio = (baixo + alto) / 2;
        if (cabe(meio)) baixo = meio;
        else alto = meio;
      }
      return cabe(baixo);
    };
    texto.style.overflowWrap = 'normal';
    if (!ajustar(maximo * 0.45)) {
      texto.style.overflowWrap = 'anywhere';
      ajustar(0.8);
    }
  }
}

/** Faz um número subir até o valor final. */
export function contarAte(no, de, ate, atraso = 0) {
  const inicio = performance.now() + atraso;
  const passo = (agora) => {
    const parte = Math.min(1, Math.max(0, (agora - inicio) / 900));
    no.textContent = numero(Math.round(de + (ate - de) * parte));
    if (parte < 1 && no.isConnected) requestAnimationFrame(passo);
  };
  no.textContent = numero(de);
  requestAnimationFrame(passo);
}

export const relogio = () => el('p', { class: 'relogio', 'data-relogio': true, 'aria-label': 'Segundos restantes' });

/** Faixa de cima: símbolo do jogo, título, subtítulo e relógio. */
export function topo(jogo, titulo, subtitulo, { comRelogio = true } = {}) {
  return el('header', { class: 'topo' },
    el('div', { class: 'titulo folha' }, simbolo(jogo), el('h1', {}, titulo)),
    subtitulo && el('p', { class: 'subtitulo' }, subtitulo),
    comRelogio && relogio());
}

export const carimbo = (texto, classe = '') => el('p', { class: `carimbo ${classe}` }, texto);

/** Caras de quem votou, entrando uma a uma. */
export function plateiaDe(pessoas, { atraso = 0, maximo = 14 } = {}) {
  const visiveis = pessoas.slice(0, maximo);
  return el('div', { class: 'eleitores' },
    visiveis.map((p, i) => carinha(p, { '--atraso': `${atraso + i * 0.09}s` })),
    pessoas.length > maximo && el('span', {}, `e mais ${pessoas.length - maximo}`));
}

/** Quantas colunas deixam `n` cartazes mais bem distribuídos. */
export const colunasPara = (n) => ({ 1: 1, 2: 2, 3: 3, 4: 2, 5: 3, 6: 3, 9: 3 }[n] ?? 4);

// --- Tela de espera: quem já fez e quem falta ---

const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];
const BORDOES = {
  comeco: [
    'Valendo! Quem copiar do vizinho vai ouvir.', 'Vale tudo, menos ofender a mãe dos outros.',
    'Dica: a primeira ideia costuma ser a pior. Pode mandar.', 'Lembrem: isso vai aparecer na TV.',
  ],
  primeiro: [
    '{nome} já terminou. Suspeito.', '{nome} foi rápido demais. É confiança ou preguiça?',
    'Primeiro a entregar: {nome}. Vamos ver se presta.',
  ],
  meio: [
    'Metade da turma já foi.', 'Tem gente aí escrevendo um romance.', 'Quem terminou pode fingir que está pensando.',
    'Alguém coloca uma água no fogo.',
  ],
  ultimo: [
    'Só falta {nome}. Sem pressão.', '{nome}, o pessoal está envelhecendo.', 'Todo mundo olhando para {nome}.',
    'Silêncio, por favor: {nome} está pensando.',
  ],
  fim: ['Acabando! Manda qualquer coisa.', 'Últimos segundos. O que tiver aí serve.'],
};

/**
 * Fila de caras: quem falta fica apagado, quem terminou acende. Embaixo, o comentário
 * do apresentador muda conforme o andamento. O estado precisa de `pessoas`; `esperando`
 * pode vir no estado ou no `modo`.
 */
export function salaDeEspera({ comentar = true } = {}) {
  const fila = el('ul', { class: 'fila' });
  const contagem = el('span', { class: 'contagem' });
  const comentario = el('span', { class: 'comentario' }, comentar ? sortear(BORDOES.comeco) : '');
  const nos = new Map();
  let momento = 'comeco';

  function dizer(novo, pessoa) {
    if (!comentar || momento === novo) return;
    momento = novo;
    comentario.textContent = sortear(BORDOES[novo]).replaceAll('{nome}', () => pessoa?.apelido ?? '');
    comentario.animate?.([{ opacity: 0, transform: 'translateY(0.6rem)' }, { opacity: 1, transform: 'none' }], 250);
  }

  return {
    no: el('div', { class: 'espera' }, fila, el('p', { class: 'bordao' }, contagem, comentario)),
    atualizar({ pessoas, modo, esperando = modo.esperando }) {
      const jogando = pessoas.filter((p) => !p.plateia);
      for (const [id, no] of nos) if (!jogando.some((p) => p.id === id)) { no.remove(); nos.delete(id); }
      for (const p of jogando) {
        if (!nos.has(p.id)) {
          nos.set(p.id, el('li', {}, carinha(p), el('span', { class: 'nome' }, p.apelido)));
          fila.append(nos.get(p.id));
        }
        const falta = esperando.includes(p.id);
        nos.get(p.id).className = `${falta ? 'falta' : 'pronto'} ${p.conectado ? '' : 'ausente'}`;
      }
      contagem.textContent = esperando.length === 0 ? 'Todos prontos' : `${esperando.length === 1 ? 'Falta' : 'Faltam'} ${esperando.length}`;
      const prontos = jogando.filter((p) => !esperando.includes(p.id));
      if (esperando.length === 1) dizer('ultimo', jogando.find((p) => p.id === esperando[0]));
      else if (prontos.length >= jogando.length / 2) dizer('meio');
      else if (prontos.length === 1) dizer('primeiro', prontos[0]);
    },
    tique(parte) { if (parte > 0.88) dizer('fim'); },
  };
}

/** Tela com um chamado grande no meio e a fila embaixo. */
export function telaDeEspera({ jogo, titulo, subtitulo, chamado, maximo = 11, classe = '', extra }) {
  const espera = salaDeEspera();
  return {
    no: el('section', { class: `chamada ${classe}` },
      topo(jogo, titulo, subtitulo),
      el('div', { class: 'cartaz folha' }, caixa(chamado, maximo), extra),
      espera.no),
    atualizar: espera.atualizar,
    tique: espera.tique,
  };
}

// --- Placar ---

export function linhasDoPlacar(placar, { contar = false } = {}) {
  return placar.map((p, ordem) => {
    const total = el('span', { class: 'total' }, numero(p.pontos));
    if (contar) contarAte(total, p.pontos - p.ganho, p.pontos, 600);
    return el('li', { class: 'linha folha', style: { ...cor(p), '--ordem': ordem } },
      el('span', { class: 'lugar' }, `${p.posicao}º`),
      carinha(p),
      el('span', { class: 'nome' }, p.apelido),
      el('span', { class: 'ganho' }, p.ganho > 0 ? `+${numero(p.ganho)}` : ''),
      total);
  });
}

export { carinha, etiqueta, plural };
