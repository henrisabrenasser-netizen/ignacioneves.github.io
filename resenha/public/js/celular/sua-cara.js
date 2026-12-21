import { carinha, el } from '../comum.js';
import { agir, campoDeErro, telaRecado, topo, vibrar } from './pecas.js';

function telaApontar({ eu, modo: { numero, pergunta, pessoas } }) {
  const erro = campoDeErro();
  const botoes = pessoas.map((pessoa) => (
    el('button', { type: 'button', class: 'rosto-botao', onclick: () => apontar(pessoa.id) },
      carinha(pessoa), el('span', { class: 'nome' }, pessoa.id === eu.id ? 'Eu' : pessoa.apelido))));

  async function apontar(quem) {
    for (const botao of botoes) botao.disabled = true;
    vibrar(20);
    const resposta = await agir('apontar', { quem });
    if (resposta.ok) return;
    erro.textContent = resposta.erro;
    for (const botao of botoes) botao.disabled = false;
  }

  return {
    no: el('section', { class: 'voto' },
      topo(`Pergunta ${numero}`), el('p', { class: 'prompt' }, pergunta), el('div', { class: 'grade' }, botoes), erro),
  };
}

/** Espera a TV mostrar quem foi para só então comentar. */
function telaReveladora({ modo: { fuiEleito, comMaioria } }) {
  const no = el('div', {}, telaRecado('E quem foi?', 'Olhe para a TV.')().no);
  let contou = false;
  return {
    no,
    tique(parte) {
      if (contou || parte < 0.3) return;
      contou = true;
      if (fuiEleito) vibrar([80, 40, 80]);
      const recado = fuiEleito
        ? telaRecado('É a sua cara!', 'Você tem direito a defesa, em voz alta.', { bom: true })
        : telaRecado(comMaioria ? 'Foi com a maioria' : 'Só você achou isso', null, { bom: comMaioria });
      no.replaceChildren(recado().no);
    },
  };
}

export const suaCara = {
  tela({ fase, passo, modo }) {
    if (fase !== 'APONTAR') return [passo, telaReveladora];
    return modo.votei ? [`${passo} pronto`, telaRecado('Dedo apontado', 'Esperando os outros.')] : [passo, telaApontar];
  },
};
