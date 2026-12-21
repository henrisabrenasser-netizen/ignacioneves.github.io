import { carinha, cor, el, etiqueta, numero } from '../comum.js';
import { som } from '../sons.js';
import { caber, caixa, plateiaDe, plural, relogio, topo } from './pecas.js';

const JOGO = 'sua-cara';
const titulo = ({ numero: n, total }) => `Pergunta ${n} de ${total}`;
const SUSPENSE = 0.24; // parte da fase em que as caras ainda estão passando

function telaApontar({ pessoas, modo }) {
  const votos = el('p', { class: 'subtitulo votos' });
  const cabecalho = topo(JOGO, titulo(modo), modo.peso === 2 && 'Valendo o dobro');
  cabecalho.lastChild.before(votos);
  return {
    no: el('section', { class: 'chamada' },
      cabecalho,
      el('div', { class: 'cartaz folha' }, caixa(modo.pergunta, 9.5)),
      el('ul', { class: 'fila suspeitos' }, pessoas.filter((p) => !p.plateia).map((p) => (
        el('li', {}, carinha(p), el('span', { class: 'nome' }, p.apelido)))))),
    atualizar({ modo: { votaram, votantes } }) { votos.textContent = `Apontem no celular: ${votaram} de ${votantes}`; },
  };
}

function telaRevelar({ pessoas, modo: { pergunta, eleitos, outros, peso } }) {
  const palcoDaCara = el('div', { class: 'espelho' });
  const jogando = pessoas.filter((p) => !p.plateia);
  let revelado = false;
  let ultima = -1;

  function revelar() {
    revelado = true;
    som.tocar(eleitos.length > 0 ? 'unanimidade' : 'escapou');
    som.falar(eleitos.length > 0 ? `Deu ${eleitos.map(({ pessoa }) => pessoa.apelido).join(' e ')}!` : 'Ninguém concorda com ninguém.');
    if (eleitos.length === 0) {
      palcoDaCara.replaceChildren(el('div', { class: 'cartaz folha' }, caixa('Ninguém concorda com ninguém', 9)));
      caber(palcoDaCara);
    } else {
      palcoDaCara.replaceChildren(...eleitos.slice(0, 3).map(({ pessoa, eleitores }) => (
        el('div', { class: 'eleito' },
          carinha(pessoa), el('p', { class: 'nome-grande folha', style: cor(pessoa) }, pessoa.apelido),
          el('p', {}, `${plural(eleitores.length, 'voto', 'votos')}, +${numero(500 * peso)} para cada`),
          plateiaDe(eleitores, { atraso: 0.3 })))));
    }
    no.append(el('ul', { class: 'outros' }, outros.slice(0, 5).map(({ pessoa, eleitores }) => (
      el('li', {}, etiqueta(pessoa), plateiaDe(eleitores, { atraso: 0.8 }))))));
  }

  const no = el('section', { class: 'veredito' },
    el('header', { class: 'cabeca' }, el('div', { class: 'pergunta folha' }, caixa(pergunta, 4.2)), relogio()),
    palcoDaCara);
  no.querySelector('.relogio').remove();
  return {
    no,
    tique(parte) {
      if (revelado) return;
      if (parte >= SUSPENSE) { revelar(); return; }
      const vez = Math.floor(parte * 90); // as caras passam depressa, como roleta
      if (vez === ultima || jogando.length === 0) return;
      ultima = vez;
      palcoDaCara.replaceChildren(el('div', { class: 'eleito roleta' }, carinha(jogando[vez % jogando.length])));
    },
  };
}

export const suaCara = {
  tela({ fase, passo }) { return [passo, fase === 'APONTAR' ? telaApontar : telaRevelar]; },
  sons: { APONTAR: 'cartaz', REVELAR: 'suspense' },
  trilhas: { APONTAR: 'pensar' },
  contagem: ['APONTAR'],
  fala({ fase, modo }) { return fase === 'APONTAR' ? modo.pergunta : null; },
  placar: () => 'Metade já foi. A última pergunta vale o dobro.',
};
