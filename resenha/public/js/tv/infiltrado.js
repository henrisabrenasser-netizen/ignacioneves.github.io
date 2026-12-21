import { carinha, cor, el, etiqueta, numero } from '../comum.js';
import { som } from '../sons.js';
import { caixa, carimbo, plateiaDe, relogio, salaDeEspera, telaDeEspera, topo } from './pecas.js';

const JOGO = 'infiltrado';
const quantosSao = ({ quantos }) => (quantos === 1 ? '1 infiltrado entre nós' : `${quantos} infiltrados entre nós`);
const titulo = ({ rodada, total }) => `Rodada ${rodada} de ${total}`;

const telaPalavra = ({ modo }) => telaDeEspera({
  jogo: JOGO,
  titulo: titulo(modo),
  subtitulo: quantosSao(modo),
  chamado: 'Veja a palavra no celular e não mostre para ninguém',
  maximo: 8,
  extra: el('p', { class: 'categoria' }, 'Categoria: ', el('strong', {}, modo.categoria)),
});

/** Uma pessoa por vez no centro; a fila mostra quem já falou e quem vem depois. */
function telaDicas({ modo: { falas, vez, categoria }, modo }) {
  const pessoa = falas[vez];
  const voltas = new Set(falas.map((p) => p.id)).size < falas.length;
  const metade = falas.length / 2;
  const nota = voltas && (vez < metade ? 'Primeira volta' : 'Segunda volta');
  return {
    no: el('section', { class: 'dicas' },
      topo(JOGO, nota || titulo(modo), quantosSao(modo)),
      el('div', { class: 'falando' },
        carinha(pessoa),
        el('div', { class: 'cartaz folha' },
          caixa(pessoa.apelido, 11),
          el('p', { class: 'categoria' }, 'Fale uma palavra. Categoria: ', el('strong', {}, categoria)))),
      el('ol', { class: 'fila' }, falas.map((p, i) => (
        el('li', { class: (i < vez && 'pronto') || (i === vez && 'agora') || 'falta' }, carinha(p), el('span', { class: 'nome' }, p.apelido)))))),
  };
}

function telaVoto({ modo }) {
  const espera = salaDeEspera({ comentar: false });
  return {
    no: el('section', { class: 'chamada' },
      topo(JOGO, 'Quem está fingindo?', quantosSao(modo)),
      el('div', { class: 'cartaz folha' },
        caixa('Discutam em voz alta e votem no celular', 9),
        el('p', { class: 'categoria' }, 'A categoria era: ', el('strong', {}, modo.categoria))),
      espera.no),
    atualizar: espera.atualizar,
  };
}

function telaChute({ modo: { pegos, categoria } }) {
  return {
    no: el('section', { class: 'chute' },
      el('header', { class: 'topo' }, el('p', { class: 'subtitulo' }, 'A casa caiu'), relogio()),
      el('div', { class: 'capturados' }, pegos.map((pessoa, i) => (
        el('div', { class: 'capturado', style: { '--ordem': i } }, carinha(pessoa), el('p', { class: 'nome-grande folha', style: cor(pessoa) }, pessoa.apelido), carimbo('Infiltrado'))))),
      el('div', { class: 'pergunta folha' }, caixa(`Última chance: qual era a palavra? Categoria: ${categoria}`, 3.6))),
  };
}

function telaResultado({ modo: { palavra, infiltrados, suspeitas } }) {
  const falsos = new Set(infiltrados.map((p) => p.id));
  const desfecho = ({ pego, chute, acertou }) => {
    if (!pego) return 'Enganou todo mundo: +1.500';
    if (acertou) return 'Caiu, mas acertou a palavra: +750';
    return chute ? `Caiu e chutou "${chute}"` : 'Caiu e nem chutou';
  };
  return {
    no: el('section', { class: 'dossie' },
      el('div', { class: 'cartaz folha palavra' }, el('p', {}, 'A palavra era'), caixa(palavra, 10, 'maiuscula')),
      el('div', { class: 'culpados' }, infiltrados.map((pessoa, i) => (
        el('div', { class: 'culpado folha', style: { '--ordem': i } },
          carinha(pessoa),
          el('div', {}, el('p', { class: 'nome' }, pessoa.apelido), el('p', {}, desfecho(pessoa))),
          !pessoa.pego && carimbo('Escapou'))))),
      el('ol', { class: 'suspeitas' }, suspeitas.slice(0, 7).map(({ pessoa, acusadores }, i) => (
        el('li', { class: falsos.has(pessoa.id) ? 'era' : '', style: { '--ordem': i } },
          etiqueta(pessoa),
          plateiaDe(acusadores, { atraso: 0.6 + i * 0.15 }),
          el('span', { class: 'veredito' }, falsos.has(pessoa.id) ? `+${numero(500)} para quem acusou` : 'Inocente')))))),
    entrou() { som.tocar(infiltrados.some((p) => !p.pego) ? 'escapou' : 'verdade'); },
  };
}

export const infiltrado = {
  tela({ fase, passo }) {
    return [passo, { PALAVRA: telaPalavra, DICAS: telaDicas, VOTO: telaVoto, CHUTE: telaChute }[fase] ?? telaResultado];
  },
  sons: { PALAVRA: 'comecou', DICAS: 'vez', VOTO: 'duelo', CHUTE: 'suspense' },
  trilhas: { PALAVRA: 'tenso', DICAS: 'tenso', VOTO: 'pensar', CHUTE: 'tenso' },
  contagem: ['DICAS', 'VOTO', 'CHUTE'],
  fala({ fase, modo }) {
    switch (fase) {
      case 'PALAVRA': return `A categoria é: ${modo.categoria}.`;
      case 'DICAS': return `${modo.falas[modo.vez].apelido}!`;
      case 'VOTO': return 'E aí, quem está fingindo?';
      case 'CHUTE': return `${modo.pegos.map((p) => p.apelido).join(' e ')}, a casa caiu!`;
      case 'RESULTADO': return `A palavra era ${modo.palavra}.`;
      default: return null;
    }
  },
  placar: ({ rodada, total }) => `${total - rodada === 1 ? 'Falta 1 rodada' : `Faltam ${total - rodada} rodadas`}. Ninguém confia em ninguém.`,
};
