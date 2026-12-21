import { criarRelogio, el, memoria, numero, palco, pedir } from './comum.js';

const socket = io({ reconnectionDelayMax: 2000 });
const mostrar = palco(document.querySelector('main'));
const relogio = criarRelogio();
const aviso = document.querySelector('#aviso');
let convite = null; // código, endereço e QR da sala

const cor = ({ cor: indice }) => ({ '--cor': `var(--cor-${indice % 12})` });

async function comandar(evento, dados) {
  const resposta = await pedir(socket, evento, dados);
  aviso.textContent = resposta.ok ? '' : resposta.erro;
}

function etiqueta(pessoa, classe = '') {
  return el('li', {
    class: `pessoa ${classe} ${pessoa.conectado === false ? 'ausente' : ''}`,
    style: cor(pessoa),
  }, pessoa.apelido);
}

function topo(titulo, subtitulo) {
  return el('header', { class: 'topo' },
    el('div', {}, el('h1', {}, titulo), subtitulo && el('p', {}, subtitulo)),
    el('p', { class: 'relogio', 'data-relogio': true, 'aria-label': 'Segundos restantes' }),
  );
}

// --- Telas ---

function telaLobby() {
  const jogadores = el('ul', { class: 'pessoas' });
  const plateia = el('p', { class: 'plateia' });
  const contagem = el('h2');
  const comecar = el('button', { class: 'principal', onclick: () => comandar('tv:comecar') }, 'Começar');
  const no = el('section', { class: 'lobby' },
    el('div', { class: 'convite' },
      el('h1', {}, 'Resenha'),
      el('img', { class: 'qr', src: convite.qr, alt: 'QR code para entrar na sala' }),
      el('p', { class: 'endereco' }, convite.endereco.replace(/^https?:\/\//, '')),
      el('p', { class: 'codigo' }, convite.codigo),
    ),
    el('div', { class: 'chegada' }, contagem, jogadores, plateia, comecar),
  );
  return {
    no,
    atualizar({ pessoas, minimo }) {
      const jogando = pessoas.filter((p) => !p.plateia);
      const assistindo = pessoas.filter((p) => p.plateia);
      const faltam = minimo - jogando.length;
      contagem.textContent = jogando.length === 0
        ? 'Aponte a câmera do celular para o QR'
        : `${jogando.length} na sala`;
      jogadores.replaceChildren(...jogando.map((p) => etiqueta(p)));
      plateia.textContent = assistindo.length > 0
        ? `Plateia: ${assistindo.map((p) => p.apelido).join(', ')}`
        : '';
      comecar.disabled = faltam > 0;
      comecar.textContent = faltam > 0
        ? `${faltam === 1 ? 'Falta' : 'Faltam'} ${faltam} para começar`
        : 'Começar';
    },
  };
}

/** Quem já respondeu e quem falta. Serve para as rodadas e para a final. */
function listaDeEspera() {
  const lista = el('ul', { class: 'pessoas' });
  return {
    no: lista,
    atualizar({ pessoas, esperando }) {
      lista.replaceChildren(...pessoas
        .filter((p) => !p.plateia)
        .map((p) => etiqueta(p, esperando.includes(p.id) ? 'falta' : 'pronto')));
    },
  };
}

function telaResponder({ rodada }) {
  const espera = listaDeEspera();
  return {
    no: el('section', { class: 'responder' },
      topo(`Rodada ${rodada}`, rodada === 2 ? 'Agora tudo vale o dobro' : 'Cada um tem 2 perguntas'),
      el('p', { class: 'chamada' }, 'Respondam no celular'),
      espera.no,
    ),
    atualizar: espera.atualizar,
  };
}

function telaDuelo({ rodada, duelo }) {
  const cartazes = duelo.respostas.map((resposta) => {
    const autor = el('p', { class: 'autor' });
    const pontos = el('p', { class: 'pontos' });
    const eleitores = el('ul', { class: 'pessoas' });
    const no = el('article', { class: 'cartaz' },
      el('p', { class: 'resposta' }, resposta ?? 'Não respondeu'), autor, pontos, eleitores);
    if (resposta === null) no.classList.add('vazio');
    return { no, autor, pontos, eleitores };
  });
  const rodape = el('p', { class: 'rodape' });
  return {
    no: el('section', { class: 'duelo' },
      topo(`Duelo ${duelo.numero} de ${duelo.total}`, `Rodada ${rodada}`),
      el('p', { class: 'prompt' }, duelo.prompt),
      el('div', { class: 'cartazes' }, cartazes.map((c) => c.no)),
      rodape,
    ),
    atualizar({ duelo: { resultado, votaram, votantes } }) {
      if (!resultado) {
        rodape.textContent = `Votem no celular: ${votaram} de ${votantes}`;
        return;
      }
      if (resultado.wo) rodape.textContent = 'Sem adversário: 500 pontos';
      else if (resultado.unanimidade) rodape.textContent = 'Unanimidade! Bônus para o vencedor';
      else rodape.textContent = votaram === 0 ? 'Ninguém votou' : '';
      cartazes.forEach((cartaz, i) => {
        const [meus, outros] = [resultado.pontos[i], resultado.pontos[1 - i]];
        cartaz.no.classList.toggle('venceu', meus > outros);
        cartaz.autor.textContent = resultado.autores[i].apelido;
        cartaz.pontos.textContent = `+${numero(meus)}`;
        cartaz.eleitores.replaceChildren(...resultado.eleitores[i].map((p) => etiqueta(p)));
      });
    },
  };
}

function linhasDoPlacar(placar) {
  return placar.map((p) => el('li', { class: 'linha', style: cor(p) },
    el('span', { class: 'posicao' }, `${p.posicao}º`),
    el('span', { class: 'nome' }, p.apelido),
    el('span', { class: 'ganho' }, `+${numero(p.ganho)}`),
    el('span', { class: 'total' }, numero(p.pontos)),
  ));
}

function telaPlacar({ rodada, placar }) {
  return {
    no: el('section', { class: 'placar' },
      topo('Placar', rodada === 2 ? 'Falta só a final' : 'Fim da rodada 1'),
      el('ol', { class: 'linhas' }, linhasDoPlacar(placar)),
    ),
  };
}

function telaFinalResponder({ final }) {
  const espera = listaDeEspera();
  return {
    no: el('section', { class: 'responder' },
      topo('Final', 'Todo mundo responde a mesma pergunta'),
      el('p', { class: 'prompt' }, final.prompt),
      espera.no,
    ),
    atualizar: espera.atualizar,
  };
}

function telaFinalVoto({ final }) {
  const rodape = el('p', { class: 'rodape' });
  return {
    no: el('section', { class: 'final' },
      topo('Final', 'Cada um tem 3 votos'),
      el('p', { class: 'prompt' }, final.prompt),
      el('div', { class: 'mural' }, final.respostas.map((texto) => (
        el('article', { class: 'cartaz' }, el('p', { class: 'resposta' }, texto))))),
      rodape,
    ),
    atualizar({ final: { votaram, votantes } }) {
      rodape.textContent = `Votem no celular: ${votaram} de ${votantes}`;
    },
  };
}

function telaPodio({ placar, final }) {
  return {
    no: el('section', { class: 'podio' },
      topo('Pódio'),
      el('ol', { class: 'linhas' }, linhasDoPlacar(placar)),
      el('div', { class: 'respostas-da-final' },
        el('p', { class: 'prompt' }, final.prompt),
        el('ul', {}, final.resultado.map(({ texto, autor, votos }) => el('li', {},
          el('strong', {}, `${votos} ${votos === 1 ? 'voto' : 'votos'}: `), `${texto} (${autor.apelido})`))),
      ),
    ),
  };
}

// --- Controles do anfitrião ---

const controles = document.querySelector('#controles');
const janela = document.querySelector('#jogadores');
const pausa = document.querySelector('#pausa');

const botaoPausar = el('button', {
  onclick: () => comandar(ultimoEstado.pausado ? 'tv:continuar' : 'tv:pausar'),
});
const botaoPular = el('button', {
  onclick: () => comandar('tv:pular', { passo: ultimoEstado.passo }),
}, 'Pular');
const botaoJogadores = el('button', { onclick: () => janela.showModal() }, 'Jogadores');
const botaoDeNovo = el('button', { class: 'destaque', onclick: () => comandar('tv:denovo') }, 'Jogar de novo');
controles.append(botaoDeNovo, botaoPausar, botaoPular, botaoJogadores);

function atualizarControles({ fase, duracao, pausado, pessoas }) {
  botaoPausar.hidden = duracao === null;
  botaoPular.hidden = duracao === null;
  botaoDeNovo.hidden = fase !== 'PODIO';
  botaoPausar.textContent = pausado ? 'Continuar' : 'Pausar';
  pausa.hidden = !pausado;

  janela.querySelector('ul').replaceChildren(...pessoas.map((p) => el('li', {},
    el('span', {}, p.apelido),
    el('span', { class: 'situacao' }, [p.plateia && 'plateia', !p.conectado && 'sem conexão'].filter(Boolean).join(', ')),
    el('button', {
      onclick: () => {
        if (confirm(`Expulsar ${p.apelido} da sala?`)) comandar('tv:expulsar', { id: p.id });
      },
    }, 'Expulsar'))));
  janela.querySelector('.ninguem').hidden = pessoas.length > 0;
}

function desenhar(estado) {
  const { fase, partida, rodada } = estado;
  const [nome, tela] = {
    LOBBY: ['lobby', telaLobby],
    RESPONDER: [`responder ${rodada}`, telaResponder],
    DUELO_VOTO: [`duelo ${rodada} ${estado.duelo?.numero}`, telaDuelo],
    DUELO_RESULTADO: [`duelo ${rodada} ${estado.duelo?.numero}`, telaDuelo], // mesma tela, revelada
    PLACAR: [`placar ${rodada}`, telaPlacar],
    FINAL_RESPONDER: ['final', telaFinalResponder],
    FINAL_VOTO: ['final voto', telaFinalVoto],
    PODIO: ['podio', telaPodio],
  }[fase];
  mostrar(`${estado.codigo} ${partida} ${nome}`, tela, estado);
  relogio.ajustar(estado);
  atualizarControles(estado);
}

// --- Conexão ---

let ultimoEstado = null;
socket.on('estado', (estado) => {
  ultimoEstado = estado;
  if (convite) desenhar(estado);
});

socket.on('connect', async () => {
  convite = null; // se o servidor reiniciou, a sala e o QR são outros
  const resposta = await pedir(socket, 'tv:abrir', memoria.ler('resenha.tv') ?? {});
  aviso.textContent = resposta.ok ? '' : resposta.erro;
  if (!resposta.ok) return;
  memoria.gravar('resenha.tv', { codigo: resposta.codigo, chave: resposta.chave });
  convite = resposta;
  if (ultimoEstado) desenhar(ultimoEstado);
});

socket.on('disconnect', () => { aviso.textContent = 'Sem conexão com o servidor. Tentando de novo...'; });
