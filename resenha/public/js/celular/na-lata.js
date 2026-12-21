import { LIMITES } from '../catalogo.js';
import { el, fundoDaOpcao, numero } from '../comum.js';
import { agir, campoDeErro, escolhaUnica, telaEscrever, telaRecado, topo, vibrar } from './pecas.js';

const VOTOS_NA_FINAL = 3;

const telaPergunta = ({ codigo, modo: { pergunta } }) => telaEscrever({
  titulo: `Pergunta ${pergunta.numero} de ${pergunta.total}`,
  pergunta: pergunta.prompt,
  chave: `${codigo} ${pergunta.id}`,
  maximo: LIMITES.resposta,
  enviar: (texto) => agir('responder', { duelo: pergunta.id, texto }),
});

const telaPerguntaFinal = ({ codigo, partida, modo: { final } }) => telaEscrever({
  titulo: 'Final',
  pergunta: final.prompt,
  chave: `${codigo} ${partida} final`,
  maximo: LIMITES.resposta,
  enviar: (texto) => agir('responderFinal', { texto }),
});

function telaVoto({ modo: { duelo } }) {
  // As cores são as mesmas da TV, então a posição de cada resposta não pode mudar.
  const lista = duelo.respostas.map((texto, i) => ({ texto, i })).filter(({ texto }) => texto !== null);
  const { botoes, erro } = escolhaUnica(lista.map(({ texto, i }) => ({
    conteudo: texto, classe: fundoDaOpcao(i), travada: i === duelo.minha, nota: i === duelo.minha && 'a sua',
  })), (n) => agir('votar', { duelo: duelo.id, opcao: lista[n].i }));
  return {
    no: el('section', { class: `voto ${lista.length === 2 ? 'de-dois' : ''}` },
      topo('Qual é a melhor?'), el('p', { class: 'prompt' }, duelo.prompt), botoes, erro),
  };
}

function telaVotoFinal({ modo: { final } }) {
  const escolhas = [];
  const erro = campoDeErro();
  let ultimaChance = false;
  const enviar = el('button', { type: 'button', class: 'principal folha', onclick: mandar });
  const limpar = el('button', { type: 'button', class: 'discreto', onclick: () => { escolhas.length = 0; pintar(); } }, 'Refazer');
  const botoes = final.respostas.map(({ texto, minha }, i) => (
    el('button', { type: 'button', class: `opcao folha ${fundoDaOpcao(i)}`, disabled: minha, onclick: () => escolher(i) },
      texto, el('span', { class: 'marcas' }, minha ? 'a sua' : ''))));

  function escolher(i) {
    if (escolhas.length === VOTOS_NA_FINAL) return;
    escolhas.push(i);
    vibrar(20);
    pintar();
  }

  function pintar() {
    const sobram = VOTOS_NA_FINAL - escolhas.length;
    botoes.forEach((botao, i) => {
      if (final.respostas[i].minha) return;
      const votos = escolhas.filter((escolha) => escolha === i).length;
      botao.classList.toggle('escolhida', votos > 0);
      botao.lastChild.textContent = votos > 0 ? `${votos} ${votos === 1 ? 'voto' : 'votos'}` : '';
    });
    enviar.disabled = sobram > 0;
    enviar.textContent = sobram > 0 ? `${sobram === 1 ? 'Falta' : 'Faltam'} ${sobram}` : 'Enviar votos';
    limpar.disabled = escolhas.length === 0;
  }

  async function mandar() {
    if (enviar.disabled) return;
    enviar.disabled = true;
    const resposta = await agir('votarFinal', { escolhas });
    if (resposta.ok) return;
    erro.textContent = resposta.erro;
    enviar.disabled = false;
  }

  pintar();
  return {
    no: el('section', { class: 'voto com-acoes' },
      topo('Distribua 3 votos'),
      el('p', { class: 'prompt' }, final.prompt),
      el('p', { class: 'dica' }, 'Pode colocar mais de um na mesma.'),
      botoes, erro,
      el('div', { class: 'acoes' }, limpar, enviar)),
    tique(parte, falta) {
      if (falta > 1000 || ultimaChance) return;
      ultimaChance = true;
      mandar();
    },
  };
}

function resultado({ meusPontos }) {
  if (meusPontos === null) return telaRecado('Olhe para a TV', 'O resultado está lá.');
  return telaRecado(meusPontos > 0 ? 'Ponto seu!' : 'Não foi dessa vez', null,
    { destaque: `+${numero(meusPontos)}`, bom: meusPontos > 0 });
}

const ESPERANDO = 'Agora é esperar o resto do pessoal.';

export const naLata = {
  tela({ fase, passo, eu, modo }) {
    const { pergunta, duelo, final } = modo;
    switch (fase) {
      case 'RESPONDER':
        if (pergunta) return [`pergunta ${pergunta.id}`, telaPergunta];
        return ['respondeu', eu.plateia
          ? telaRecado('Você é plateia', 'O pessoal está respondendo. Já já você vota.')
          : telaRecado('Respostas enviadas', ESPERANDO)];
      case 'DUELO_VOTO':
        if (duelo.votei) return [`votou ${duelo.id}`, telaRecado('Voto enviado', 'Esperando os outros votarem.')];
        if (!duelo.voto) return [`autor ${duelo.id}`, telaRecado('É a sua resposta na TV!', 'Você não vota neste duelo. Faça cara de paisagem.')];
        return [`voto ${duelo.id}`, telaVoto];
      case 'DUELO_RESULTADO': return [passo, resultado(duelo)];
      case 'FINAL_RESPONDER':
        if (eu.plateia) return [`${passo} plateia`, telaRecado('Final', 'Todo mundo está respondendo. Depois você vota.')];
        if (final.respondi) return [`${passo} respondida`, telaRecado('Resposta enviada', ESPERANDO)];
        return [passo, telaPerguntaFinal];
      case 'FINAL_VOTO':
        if (final.votei) return [`${passo} votou`, telaRecado('Votos enviados', 'Fique de olho na TV.')];
        if (!final.voto) return [`${passo} sem voto`, telaRecado('Só tem a sua resposta', 'Não há em quem votar.')];
        return [passo, telaVotoFinal];
      default: return [passo, telaRecado('Olhe para a TV', 'Vai sair quem escreveu o quê.')];
    }
  },
};
