import { comLacuna, el, fundoDaOpcao, numero } from '../comum.js';
import { som } from '../sons.js';
import { caber, caixa, carimbo, colunasPara, etiqueta, plateiaDe, plural, salaDeEspera, topo } from './pecas.js';

const JOGO = 'cao';
const titulo = ({ numero: n, total }) => `Fato ${n} de ${total}`;
const dobro = ({ peso }) => peso === 2 && 'O último vale o dobro';

/** O fato com a lacuna. O texto entra em pedaços, por isso não usa `caixa`. */
const fato = (texto, maximo, recheio) => el('div', { class: 'caixa' }, el('p', { 'data-caber': maximo }, comLacuna(texto, recheio)));

function telaEscrever({ modo }) {
  const espera = salaDeEspera();
  return {
    no: el('section', { class: 'chamada' },
      topo(JOGO, titulo(modo), dobro(modo) || 'Invente uma mentira que pareça verdade'),
      el('div', { class: 'cartaz folha' }, fato(modo.texto, 8)),
      espera.no),
    atualizar: espera.atualizar,
    tique: espera.tique,
  };
}

function telaEscolher({ modo }) {
  const votos = el('p', { class: 'subtitulo votos' });
  const cabecalho = topo(JOGO, 'Qual é a verdade?', null);
  cabecalho.lastChild.before(votos);
  const colunas = modo.opcoes.length <= 4 ? 2 : colunasPara(modo.opcoes.length);
  return {
    no: el('section', { class: 'escolha' },
      cabecalho,
      el('div', { class: 'pergunta folha' }, fato(modo.texto, 4)),
      el('div', { class: 'mural', style: { '--colunas': colunas } },
        modo.opcoes.map(({ texto }, i) => (
          el('article', { class: `cartaz folha ${fundoDaOpcao(i)}`, style: { '--ordem': i } }, caixa(texto, 4.4, 'maiuscula')))))),
    atualizar({ modo: { votaram, votantes } }) { votos.textContent = `Apostem no celular: ${votaram} de ${votantes}`; },
  };
}

/**
 * A revelação tem etapas: cada mentira que enganou alguém aparece, mostra quem caiu e
 * leva o carimbo; por último, a verdade. O servidor manda a duração de cada etapa, e
 * `tique` diz em que ponto estamos, então recarregar a página não perde o fio.
 */
function telaRevelar({ modo }) {
  const { ordem, opcoes, ritmo, peso } = modo;
  const cena = el('div', { class: 'revelacao' }, el('p', { class: 'abertura' }, 'Hora da verdade'));
  const total = ritmo.abertura + ritmo.mentira * (ordem.length - 1) + ritmo.verdade;
  let etapa = -1;
  let carimbada = false;

  function mostrar(opcao) {
    const { texto, vitimas, verdade } = opcao;
    cena.replaceChildren(
      el('div', { class: `cartaz folha ${verdade ? 'verdade' : fundoDaOpcao(ordem[etapa])}` }, caixa(texto, 9, 'maiuscula')),
      el('div', { class: 'quem-caiu' },
        el('p', {}, verdade
          ? (vitimas.length === 0 ? 'Ninguém acreditou' : `${plural(vitimas.length, 'pessoa achou', 'pessoas acharam')}`)
          : `${plural(vitimas.length, 'pessoa caiu', 'pessoas caíram')} nessa`),
        plateiaDe(vitimas, { atraso: 0.5 })));
    caber(cena);
    som.tocar('cartaz');
  }

  function carimbar({ texto, autores, vitimas, verdade }) {
    carimbada = true;
    const cartaz = cena.querySelector('.cartaz');
    if (verdade) {
      cartaz.append(carimbo('Verdade!', 'verde'));
      cena.append(el('p', { class: 'autoria' },
        vitimas.length > 0 && el('span', { class: 'pontos' }, `+${numero(1000 * peso)}`),
        `Fonte: ${modo.fonte}`));
      som.tocar('verdade');
      som.falar(`Verdade! ${modo.texto.replace('____', texto)}`);
      return;
    }
    cartaz.append(carimbo('Caô!'));
    cena.append(el('p', { class: 'autoria' }, autores.length > 0
      ? ['Caô de ', autores.map((autor) => etiqueta(autor)),
        el('span', { class: 'pontos' }, `+${numero(500 * peso * vitimas.length)}`)]
      : 'Essa mentira era nossa. Ninguém leva.'));
    som.tocar('caiu');
    if (autores.length > 0) som.falar(`Caô de ${autores.map((autor) => autor.apelido).join(' e ')}!`);
  }

  return {
    no: el('section', { class: 'cena-cao' },
      topo(JOGO, titulo(modo), dobro(modo), { comRelogio: false }),
      el('div', { class: 'pergunta folha' }, fato(modo.texto, 4)),
      cena),
    tique(parte) {
      const passou = parte * total - ritmo.abertura;
      if (passou < 0) return;
      const agora = Math.min(ordem.length - 1, Math.floor(passou / ritmo.mentira));
      if (agora !== etapa) {
        etapa = agora;
        carimbada = false;
        mostrar(opcoes[ordem[etapa]]);
      }
      if (!carimbada && passou - etapa * ritmo.mentira > 1600) carimbar(opcoes[ordem[etapa]]);
    },
  };
}

export const cao = {
  tela({ fase, passo }) {
    return [passo, { ESCREVER: telaEscrever, ESCOLHER: telaEscolher }[fase] ?? telaRevelar];
  },
  sons: { ESCREVER: 'comecou', ESCOLHER: 'cartaz', REVELAR: 'suspense' },
  trilhas: { ESCREVER: 'pensar', ESCOLHER: 'tenso' },
  contagem: ['ESCREVER', 'ESCOLHER'],
  fala({ fase, modo }) {
    if (fase === 'ESCREVER') return modo.texto.replace('____', '... tal coisa');
    if (fase === 'ESCOLHER') return 'Só uma é verdade. Qual?';
    return null;
  },
  placar: ({ numero: n, total }) => (n + 1 === total ? 'O último fato vale o dobro.' : `Ainda faltam ${total - n} fatos.`),
};

