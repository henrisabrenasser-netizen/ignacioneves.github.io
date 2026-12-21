import { el, fundoDaOpcao, numero } from '../comum.js';
import { som } from '../sons.js';
import { caixa, carimbo, colunasPara, etiqueta, plateiaDe, plural, relogio, telaDeEspera, topo } from './pecas.js';

const JOGO = 'na-lata';

const telaResponder = ({ modo: { rodada } }) => telaDeEspera({
  jogo: JOGO,
  titulo: `Rodada ${rodada}`,
  subtitulo: 'Duas perguntas no celular de cada um',
  chamado: rodada === 2 ? 'Briga de grupo, valendo o dobro' : 'Capricha na resposta',
});

function telaConfronto({ modo: { rodada, duelo } }) {
  const total = duelo.respostas.length;
  const nome = total === 2 ? 'Duelo' : 'Briga';
  const cabecalho = topo(JOGO, `${nome} ${duelo.numero} de ${duelo.total}`, rodada === 2 && 'Valendo o dobro');
  const votos = el('p', { class: 'subtitulo votos' });
  cabecalho.lastChild.before(votos);
  const cartazes = duelo.respostas.map((resposta, i) => (
    el('article', { class: `cartaz folha ${fundoDaOpcao(i)} ${resposta === null ? 'vazio' : ''}`, style: { '--ordem': i } },
      caixa(resposta ?? 'Não respondeu', 7))));
  const bases = duelo.respostas.map(() => el('div', { class: 'base' }));
  let revelado = false;

  function revelar({ autores, eleitores, pontos, unanimidade, wo }) {
    revelado = true;
    no.classList.add('revelado');
    cabecalho.querySelector('.relogio')?.remove(); // não há mais pressa
    votos.remove();
    const melhor = Math.max(...pontos);
    const vencedores = pontos.flatMap((p, i) => (p === melhor && p > 0 ? [i] : []));
    bases.forEach((base, i) => {
      if (duelo.respostas[i] === null) return;
      base.append(
        el('div', { class: 'autor' }, etiqueta(autores[i]), el('span', { class: 'pontos' }, `+${numero(pontos[i])}`)),
        plateiaDe(eleitores[i], { atraso: 0.2, maximo: total === 2 ? 16 : 11 }));
      if (vencedores.length === pontos.length) return; // empate geral
      setTimeout(() => cartazes[i].classList.add(vencedores.includes(i) ? 'venceu' : 'perdeu'), 1700);
    });
    if (vencedores.length === 1) {
      const recado = (wo && 'Sem adversário') || (unanimidade && 'Unanimidade!');
      if (recado) cartazes[vencedores[0]].append(carimbo(recado));
      if (unanimidade) setTimeout(() => som.tocar('unanimidade'), 1700);
    }
  }

  const no = el('section', { class: `confronto ${total > 3 ? 'duas-fileiras' : ''}` },
    cabecalho,
    el('div', { class: 'pergunta folha' }, caixa(duelo.prompt, 4.2)),
    el('div', { class: 'lados', style: { '--colunas': colunasPara(total) } },
      cartazes.map((cartaz, i) => el('div', { class: 'lado' }, cartaz, bases[i]))));
  return {
    no,
    atualizar({ modo: { duelo: { resultado, votaram, votantes } } }) {
      if (!resultado) votos.textContent = `Votem no celular: ${votaram} de ${votantes}`;
      else if (!revelado) revelar(resultado);
    },
  };
}

const telaFinalResponder = ({ modo: { final } }) => telaDeEspera({
  jogo: JOGO, titulo: 'Final', subtitulo: 'Todo mundo responde a mesma', chamado: final.prompt, maximo: 9,
});

function murais(final, cartazes, atributos) {
  return el('section', { class: 'final' },
    el('header', { class: 'cabeca' }, el('div', { class: 'pergunta folha' }, caixa(final.prompt, 4.2)), relogio()),
    el('div', { class: 'mural', style: { '--colunas': colunasPara(cartazes.length) }, ...atributos }, cartazes));
}

function telaFinalVoto({ modo: { final } }) {
  const votos = el('p', { class: 'recado-final' });
  const no = murais(final, final.respostas.map((texto, i) => (
    el('article', { class: `cartaz folha ${fundoDaOpcao(i)}`, style: { '--ordem': i } }, caixa(texto, 4)))));
  no.append(votos);
  return {
    no,
    atualizar({ modo: { final: { votaram, votantes } } }) {
      votos.textContent = `Cada um tem 3 votos. Já votaram ${votaram} de ${votantes}`;
    },
  };
}

function telaFinalResultado({ modo: { final } }) {
  const total = final.resultado.length;
  // Da menos votada para a mais votada.
  const no = murais(final, final.resultado.map(({ texto, autor, votos }, i) => (
    el('article', { class: `cartaz folha ${fundoDaOpcao(i)} ${i === 0 && votos > 0 ? 'campea' : ''}`, style: { '--ordem': (total - 1 - i) * 3 } },
      caixa(texto, 4),
      el('div', { class: 'rodape' }, etiqueta(autor), plural(votos, 'voto', 'votos'))))));
  no.classList.add('revelada');
  no.querySelector('.relogio').remove();
  return { no };
}

export const naLata = {
  tela({ fase, passo, modo }) {
    switch (fase) {
      case 'RESPONDER': return [passo, telaResponder];
      case 'DUELO_VOTO':
      case 'DUELO_RESULTADO': return [`confronto ${modo.rodada} ${modo.duelo.numero}`, telaConfronto];
      case 'FINAL_RESPONDER': return [passo, telaFinalResponder];
      case 'FINAL_VOTO': return [passo, telaFinalVoto];
      default: return [passo, telaFinalResultado];
    }
  },
  sons: { RESPONDER: 'comecou', DUELO_VOTO: 'duelo', DUELO_RESULTADO: 'suspense', FINAL_RESPONDER: 'comecou', FINAL_VOTO: 'cartaz', FINAL_RESULTADO: 'suspense' },
  trilhas: { RESPONDER: 'pensar', DUELO_VOTO: 'tenso', FINAL_RESPONDER: 'pensar', FINAL_VOTO: 'tenso' },
  contagem: ['RESPONDER', 'DUELO_VOTO', 'FINAL_RESPONDER', 'FINAL_VOTO'],
  fala({ fase, modo }) {
    if (fase === 'DUELO_VOTO') {
      const { prompt, respostas } = modo.duelo;
      return respostas.length === 2 ? `${prompt}... ${respostas[0]}. Ou... ${respostas[1]}?` : prompt;
    }
    if (fase === 'RESPONDER' && modo.rodada === 2) return 'Rodada dois. Agora é briga de grupo, e tudo vale o dobro.';
    if (fase === 'FINAL_RESPONDER') return `A final! ${modo.final.prompt}`;
    if (fase === 'FINAL_RESULTADO') return `A melhor da noite: ${modo.final.resultado[0].texto}`;
    return null;
  },
  placar: ({ rodada }) => (rodada === 1
    ? 'A rodada 2 vale o dobro. Ainda dá tempo de virar.'
    : 'Falta a final: 500 pontos por voto.'),
};
