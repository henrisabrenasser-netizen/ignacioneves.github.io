import { carinha, el } from '../comum.js';
import { agir, campoDeErro, escolhaUnica, reacoes, telaRecado, topo, vibrar } from './pecas.js';

/**
 * A palavra só aparece com o dedo em cima, e some ao soltar. O cartão de quem está
 * infiltrado tem o mesmo tamanho e as mesmas cores, para ninguém descobrir de longe.
 */
function cartaoSecreto({ infiltrado, palavra, categoria }) {
  const segredo = infiltrado ? 'Infiltrado' : palavra;
  const cartao = el('button', { type: 'button', class: 'secreto folha', style: { '--letras': Math.max(8, segredo.length) } },
    el('span', { class: 'tampa' }, 'Segure para ver'),
    el('span', { class: 'segredo' },
      el('small', {}, infiltrado ? 'Você é o' : 'A palavra é'),
      el('strong', {}, segredo),
      el('small', {}, infiltrado ? 'Disfarce!' : 'Não entregue!')));
  const abrir = (aberto) => () => cartao.classList.toggle('aberto', aberto);
  for (const evento of ['pointerdown', 'keydown']) cartao.addEventListener(evento, abrir(true));
  for (const evento of ['pointerup', 'pointercancel', 'pointerleave', 'keyup', 'blur']) cartao.addEventListener(evento, abrir(false));
  cartao.addEventListener('contextmenu', (evento) => evento.preventDefault());
  return [cartao, el('p', { class: 'dica' }, 'Categoria: ', el('strong', {}, categoria))];
}

function botaoUnico(texto, acao) {
  const erro = campoDeErro();
  const botao = el('button', {
    type: 'button',
    class: 'principal folha',
    onclick: async () => {
      botao.disabled = true;
      const resposta = await agir(acao);
      if (resposta.ok) return;
      erro.textContent = resposta.erro;
      botao.disabled = false;
    },
  }, texto);
  return [erro, botao];
}

const telaPalavra = ({ modo }) => ({
  no: el('section', { class: 'papel-secreto' }, topo(`Rodada ${modo.rodada}`), cartaoSecreto(modo), botaoUnico('Já vi', 'decorei')),
});

/** Uma tela só para todas as falas: a vez muda, mas o dedo continua no cartão. */
function telaDicas({ modo, eu }) {
  const vez = el('p', { class: 'prompt' });
  const falar = el('div', { class: 'falar' }, botaoUnico('Já falei', 'falei'));
  let eraMinha = false;
  return {
    no: el('section', { class: 'papel-secreto' }, topo(`Rodada ${modo.rodada}`), vez, !eu.plateia && cartaoSecreto(modo), falar, reacoes()),
    atualizar({ modo: { minhaVez, falando, faltamParaMim } }) {
      if (minhaVez && !eraMinha) vibrar([120, 60, 120]);
      eraMinha = minhaVez;
      falar.hidden = !minhaVez;
      falar.querySelector('button').disabled = false;
      if (minhaVez) vez.textContent = 'Sua vez! Fale uma palavra em voz alta.';
      else {
        const espera = (faltamParaMim === 1 && ' Depois é você.') || (faltamParaMim > 1 && ` Faltam ${faltamParaMim} para a sua vez.`) || '';
        vez.textContent = `${falando.apelido} está falando.${espera}`;
      }
    },
  };
}

function telaAcusar({ modo }) {
  const { quantos, suspeitos } = modo;
  const escolhidos = new Set();
  const erro = campoDeErro();
  const enviar = el('button', { type: 'button', class: 'principal folha', onclick: mandar });
  const botoes = suspeitos.map((pessoa) => (
    el('button', { type: 'button', class: 'rosto-botao', onclick: () => marcar(pessoa.id) }, carinha(pessoa), el('span', { class: 'nome' }, pessoa.apelido))));

  function marcar(id) {
    if (!escolhidos.delete(id)) {
      if (escolhidos.size === quantos) escolhidos.delete([...escolhidos][0]); // troca o mais antigo
      escolhidos.add(id);
    }
    vibrar(20);
    pintar();
  }

  function pintar() {
    botoes.forEach((botao, i) => botao.setAttribute('aria-pressed', escolhidos.has(suspeitos[i].id)));
    const faltam = quantos - escolhidos.size;
    enviar.disabled = faltam > 0;
    enviar.textContent = faltam > 0 ? `Escolha ${faltam === quantos ? faltam : `mais ${faltam}`}` : 'Acusar';
  }

  async function mandar() {
    if (enviar.disabled) return;
    enviar.disabled = true;
    const resposta = await agir('acusar', { suspeitos: [...escolhidos] });
    if (resposta.ok) return;
    erro.textContent = resposta.erro;
    enviar.disabled = false;
  }

  let ultimaChance = false;
  pintar();
  return {
    no: el('section', { class: 'voto com-acoes' },
      topo(quantos === 1 ? 'Quem está fingindo?' : `Quais ${quantos} estão fingindo?`),
      el('p', { class: 'dica' }, 'Discutam em voz alta antes de votar.'),
      el('div', { class: 'grade' }, botoes),
      erro,
      el('div', { class: 'acoes' }, enviar)),
    tique(parte, falta) {
      if (falta > 1000 || ultimaChance) return;
      ultimaChance = true;
      mandar();
    },
  };
}

function telaChutar({ modo: { opcoes, categoria } }) {
  const { botoes, erro } = escolhaUnica(opcoes.map((palavra) => ({ conteudo: palavra })), (i) => agir('chutar', { palavra: opcoes[i] }));
  return {
    no: el('section', { class: 'voto' }, topo('Pegaram você!'), el('p', { class: 'prompt' }, `Qual era a palavra? (${categoria})`), botoes, erro),
    entrou() { vibrar([120, 60, 120]); },
  };
}

export const infiltrado = {
  tela({ fase, passo, eu, modo }) {
    switch (fase) {
      case 'PALAVRA':
        if (eu.plateia) return [`${passo} plateia`, telaRecado('Você é plateia', 'Nem você sabe a palavra. Tente descobrir quem está fingindo.')];
        if (modo.decorei) return [`${passo} pronto`, telaRecado('Combinado', 'Esperando os outros verem a palavra.')];
        return [passo, telaPalavra];
      case 'DICAS': return [`dicas ${modo.rodada}`, telaDicas];
      case 'VOTO':
        return modo.votei
          ? [`${passo} pronto`, telaRecado('Voto enviado', 'Ainda dá para convencer os outros.')]
          : [passo, telaAcusar];
      case 'CHUTE':
        if (modo.opcoes) return [passo, telaChutar];
        return [`${passo} fora`, modo.fuiPego
          ? telaRecado('Chute enviado', 'Olhe para a TV.')
          : telaRecado('Pegaram alguém!', 'Quem foi pego ainda pode chutar a palavra.')];
      default: return [passo, telaRecado('Olhe para a TV', 'A palavra e os infiltrados estão lá.')];
    }
  },
};
