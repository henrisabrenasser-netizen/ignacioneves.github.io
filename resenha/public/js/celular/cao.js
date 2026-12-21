import { LIMITES } from '../catalogo.js';
import { comLacuna, el, fundoDaOpcao } from '../comum.js';
import { agir, escolhaUnica, telaEscrever, telaRecado, topo } from './pecas.js';

const telaInventar = ({ codigo, partida, modo }) => telaEscrever({
  titulo: `Fato ${modo.numero}`,
  pergunta: comLacuna(modo.texto),
  chave: `${codigo} ${partida} cao ${modo.numero}`,
  maximo: LIMITES.mentira,
  classe: 'mentira',
  dica: 'Escreva só o pedaço que falta. Quanto mais parecer verdade, melhor.',
  enviar: (texto) => agir('inventar', { texto }),
});

function telaApostar({ modo: { texto, opcoes } }) {
  const { botoes, erro } = escolhaUnica(opcoes.map((opcao, i) => ({
    conteudo: opcao.texto, classe: `${fundoDaOpcao(i)} maiuscula`, travada: opcao.minha, nota: opcao.minha && 'o seu caô',
  })), (opcao) => agir('apostar', { opcao }));
  return {
    no: el('section', { class: 'voto' }, topo('Qual é a verdade?'), el('p', { class: 'prompt menor' }, comLacuna(texto)), botoes, erro),
  };
}

/** O resultado fica na TV até a verdade aparecer lá; só depois o celular comenta. */
function telaReveladora({ modo: { acertei, enganei, verdade } }) {
  const no = el('div', {}, telaRecado('Hora da verdade', 'Olhe para a TV.')().no);
  let contou = false;
  return {
    no,
    tique(parte, falta) {
      if (contou || falta > 6000) return;
      contou = true;
      const titulo = (acertei && 'Você acertou!') || (enganei > 0 && 'Mentira de qualidade') || 'Caiu direitinho';
      const enganou = enganei > 0 ? ` Seu caô pegou ${enganei === 1 ? '1 pessoa' : `${enganei} pessoas`}.` : '';
      no.replaceChildren(telaRecado(titulo, `A verdade: ${verdade}.${enganou}`, { bom: acertei || enganei > 0 })().no);
    },
  };
}

export const cao = {
  tela({ fase, passo, eu, modo }) {
    if (fase === 'ESCREVER') {
      if (eu.plateia) return [`${passo} plateia`, telaRecado('Você é plateia', 'O pessoal está inventando. Já já você aposta.')];
      if (modo.inventei) return [`${passo} pronto`, telaRecado('Caô enviado', 'Agora faça cara de inocente.')];
      return [passo, telaInventar];
    }
    if (fase === 'ESCOLHER') {
      return modo.apostei
        ? [`${passo} pronto`, telaRecado('Aposta feita', 'Esperando os outros caírem.')]
        : [passo, telaApostar];
    }
    return [passo, telaReveladora];
  },
};
