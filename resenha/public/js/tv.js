import { cor, criarRelogio, el, letreiro, memoria, numero, palco, pedir } from './comum.js';
import { som } from './sons.js';

const TEMPO_RESPOSTAS_DA_FINAL = 10_000; // o pódio espera a TV mostrar quem escreveu o quê

const socket = io({ reconnectionDelayMax: 2000 });
const principal = document.querySelector('main');
const mostrar = palco(principal);
const aviso = document.querySelector('#aviso');
let convite = null; // código, endereço e QR da sala
let ultimoEstado = null;

let ultimoSegundo = null;
const relogio = criarRelogio((falta) => {
  const segundo = falta === null ? null : Math.ceil(falta / 1000);
  const contagem = ['RESPONDER', 'DUELO_VOTO', 'FINAL_RESPONDER', 'FINAL_VOTO'].includes(ultimoEstado?.fase);
  if (contagem && segundo !== ultimoSegundo && segundo > 0 && segundo <= 5) som.tocar('tique');
  ultimoSegundo = segundo;
});

async function comandar(evento, dados) {
  const resposta = await pedir(socket, evento, dados);
  aviso.textContent = resposta.ok ? '' : resposta.erro;
}

// --- Peças ---

function etiqueta(pessoa, classe = '', estilo = {}) {
  return el('li', {
    class: `pessoa ${classe} ${pessoa.conectado === false ? 'ausente' : ''}`,
    style: { ...cor(pessoa), ...estilo },
  }, pessoa.apelido);
}

function topo(titulo, subtitulo, { comRelogio = true } = {}) {
  return el('header', { class: 'topo' },
    el('div', {}, el('h1', {}, titulo), subtitulo && el('p', {}, subtitulo)),
    comRelogio && el('p', { class: 'relogio', 'data-relogio': true, 'aria-label': 'Segundos restantes' }),
  );
}

/** Texto que ocupa a caixa toda, com letra de até `maximo` rem. */
function caixa(texto, maximo, classe = '') {
  return el('div', { class: `caixa ${classe}` }, el('p', { 'data-caber': maximo }, texto));
}

/**
 * Acha a maior letra que cabe em cada caixa. Primeiro tenta sem partir palavras;
 * se alguém mandou uma palavra gigante, aí sim deixa quebrar no meio.
 */
function caber() {
  for (const texto of principal.querySelectorAll('[data-caber]')) {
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
document.fonts.ready.then(caber);
window.addEventListener('resize', caber);

/** Faz um número subir até o valor final. */
function contarAte(no, de, ate, atraso = 0) {
  const inicio = performance.now() + atraso;
  const passo = (agora) => {
    const parte = Math.min(1, Math.max(0, (agora - inicio) / 900));
    no.textContent = numero(Math.round(de + (ate - de) * parte));
    if (parte < 1 && no.isConnected) requestAnimationFrame(passo);
  };
  no.textContent = numero(de);
  requestAnimationFrame(passo);
}

// --- Telas ---

function telaLobby() {
  const jogadores = el('ul', { class: 'pessoas' });
  const plateia = el('p', { class: 'plateia' });
  const contagem = el('h2');
  const comecar = el('button', { class: 'principal', onclick: () => comandar('tv:comecar') });
  const vistos = new Set();
  return {
    no: el('section', { class: 'lobby' },
      el('div', { class: 'convite' },
        el('p', { class: 'instrucao' }, 'Aponte a câmera do celular'),
        el('img', { class: 'qr', src: convite.qr, alt: 'QR code para entrar na sala' }),
        el('p', { class: 'endereco' }, convite.endereco.replace(/^https?:\/\//, '')),
        el('p', { class: 'codigo' }, convite.codigo),
      ),
      el('div', { class: 'chegada' }, letreiro(), contagem, jogadores, plateia, comecar),
    ),
    atualizar({ pessoas, minimo }) {
      const jogando = pessoas.filter((p) => !p.plateia);
      const assistindo = pessoas.filter((p) => p.plateia);
      const faltam = minimo - jogando.length;
      contagem.textContent = jogando.length === 0 ? 'Quem vai entrar?' : `${jogando.length} na sala`;
      jogadores.replaceChildren(...jogando.map((p) => etiqueta(p, vistos.has(p.id) ? '' : 'nova')));
      for (const { id } of jogando) vistos.add(id);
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
  const titulo = el('h2');
  const lista = el('ul', { class: 'pessoas' });
  const etiquetas = new Map();
  return {
    no: el('div', { class: 'espera' }, titulo, lista),
    atualizar({ pessoas, esperando }) {
      titulo.textContent = `${esperando.length === 1 ? 'Falta' : 'Faltam'} ${esperando.length}`;
      const jogando = pessoas.filter((p) => !p.plateia);
      for (const [id, no] of etiquetas) {
        if (!jogando.some((p) => p.id === id)) { no.remove(); etiquetas.delete(id); }
      }
      for (const p of jogando) {
        if (!etiquetas.has(p.id)) {
          etiquetas.set(p.id, etiqueta(p));
          lista.append(etiquetas.get(p.id));
        }
        const { classList } = etiquetas.get(p.id);
        classList.toggle('falta', esperando.includes(p.id));
        classList.toggle('pronto', !esperando.includes(p.id));
        classList.toggle('ausente', !p.conectado);
      }
    },
  };
}

function telaResponder({ rodada }) {
  const espera = listaDeEspera();
  return {
    no: el('section', { class: `responder rodada-${rodada}` },
      topo(`Rodada ${rodada}`, 'Cada um responde 2 perguntas no celular'),
      caixa(rodada === 2 ? 'Agora tudo vale o dobro' : 'Capricha na resposta', 13, 'chamada'),
      espera.no,
    ),
    atualizar: espera.atualizar,
  };
}

function telaDuelo({ rodada, duelo }) {
  const cartazes = duelo.respostas.map((resposta) => el('article', { class: `cartaz ${resposta === null ? 'vazio' : ''}` },
    caixa(resposta ?? 'Não respondeu', 7)));
  const cabecalho = topo(`Duelo ${duelo.numero} de ${duelo.total}`, rodada === 2 ? 'Rodada 2, valendo o dobro' : 'Rodada 1');
  const votos = el('p', { class: 'votos' });
  const faixa = el('div', { class: 'faixa' }, votos);
  let revelado = false;

  function revelar({ autores, eleitores, pontos, unanimidade, wo }) {
    revelado = true;
    cabecalho.querySelector('.relogio')?.remove(); // não há mais pressa
    faixa.replaceChildren(el('div', { class: 'apuracao' }, autores.map((autor, i) => {
      const visiveis = eleitores[i].slice(0, 16);
      const resto = eleitores[i].length - visiveis.length;
      return el('div', { class: 'lado' },
        el('div', { class: 'quem' },
          el('span', { class: 'pessoa', style: cor(autor) }, autor.apelido),
          el('span', { class: 'pontos' }, `+${numero(pontos[i])}`)),
        el('ul', { class: `pessoas ${visiveis.length > 8 ? 'muitos' : ''}` },
          visiveis.map((p, ordem) => etiqueta(p, '', { '--ordem': ordem })),
          resto > 0 && el('li', {}, `e mais ${resto}`)));
    })));
    const vencedor = pontos[0] === pontos[1] ? -1 : pontos.indexOf(Math.max(...pontos));
    if (vencedor !== -1) {
      const recado = (wo && 'Sem adversário') || (unanimidade && 'Unanimidade!');
      if (recado) cartazes[vencedor].append(el('p', { class: 'carimbo' }, recado));
      setTimeout(() => {
        cartazes[vencedor].classList.add('venceu');
        cartazes[1 - vencedor].classList.add('perdeu');
      }, 1400);
    }
  }

  return {
    no: el('section', { class: 'duelo' },
      cabecalho,
      caixa(duelo.prompt, 4.4, 'prompt'),
      el('div', { class: 'cartazes' }, cartazes),
      faixa,
    ),
    atualizar({ duelo: { resultado, votaram, votantes } }) {
      if (!resultado) votos.textContent = `Votem no celular: ${votaram} de ${votantes}`;
      else if (!revelado) revelar(resultado);
    },
  };
}

function linhasDoPlacar(placar, { contar = false } = {}) {
  return placar.map((p, ordem) => {
    const total = el('span', { class: 'total' }, numero(p.pontos));
    if (contar) contarAte(total, p.pontos - p.ganho, p.pontos, 600);
    return el('li', { class: 'linha', style: { ...cor(p), '--ordem': ordem } },
      el('span', {}, `${p.posicao}º`),
      el('span', {}, p.apelido),
      el('span', { class: 'ganho' }, `+${numero(p.ganho)}`),
      total);
  });
}

function telaPlacar({ rodada, placar }) {
  const porColuna = placar.length > 6 ? Math.ceil(placar.length / 2) : placar.length;
  const linhas = el('ol', { class: 'linhas', style: { '--por-coluna': porColuna } });
  return {
    no: el('section', { class: 'placar' },
      topo('Placar', rodada === 2 ? 'Falta só a final, e ela vale 500 por voto' : 'Fim da rodada 1', { comRelogio: false }),
      linhas,
    ),
    entrou() { linhas.append(...linhasDoPlacar(placar, { contar: true })); },
  };
}

function telaFinalResponder({ final }) {
  const espera = listaDeEspera();
  return {
    no: el('section', { class: 'responder' },
      topo('Final', 'Todo mundo responde a mesma pergunta'),
      caixa(final.prompt, 9, 'chamada'),
      espera.no,
    ),
    atualizar: espera.atualizar,
  };
}

function mural(cartazes) {
  const colunas = { 1: 1, 2: 2, 3: 3, 4: 2, 5: 3, 6: 3 }[cartazes.length] ?? 4;
  return el('div', { class: 'mural', style: { '--colunas': colunas } }, cartazes);
}

function telaFinalVoto({ final }) {
  const votos = el('p', { class: 'votos' });
  return {
    no: el('section', { class: 'final' },
      el('header', { class: 'pergunta' },
        caixa(final.prompt, 4.4, 'prompt'),
        el('p', { class: 'relogio', 'data-relogio': true, 'aria-label': 'Segundos restantes' })),
      mural(final.respostas.map((texto, ordem) => (
        el('article', { class: 'cartaz', style: { '--ordem': ordem } }, caixa(texto, 4))))),
      votos,
    ),
    atualizar({ final: { votaram, votantes } }) {
      votos.textContent = `Cada um tem 3 votos. Já votaram ${votaram} de ${votantes}`;
    },
  };
}

function respostasDaFinal({ final }) {
  return el('section', { class: 'final revelada' },
    caixa(final.prompt, 4.4, 'prompt'),
    mural(final.resultado.map(({ texto, autor, votos }, ordem) => (
      el('article', { class: 'cartaz', style: { '--ordem': ordem } },
        caixa(texto, 4),
        el('div', { class: 'rodape' },
          el('span', { class: 'pessoa', style: cor(autor) }, autor.apelido),
          `${votos} ${votos === 1 ? 'voto' : 'votos'}`))))),
  );
}

function degraus({ placar }) {
  // Na tela: 2º à esquerda, 1º no meio, 3º à direita. Entram do 3º para o 1º.
  const lugares = [
    { pessoa: placar[1], altura: '18rem', entrada: '1.2s' },
    { pessoa: placar[0], altura: '25rem', entrada: '2.5s', classe: 'primeiro' },
    { pessoa: placar[2], altura: '13rem', entrada: '0s' },
  ];
  const confetes = Array.from({ length: 70 }, (_, i) => el('i', {
    class: 'confete',
    style: {
      ...cor({ cor: i }),
      '--x': `${Math.random() * 100}vw`,
      '--desvio': `${Math.random() * 20 - 10}vw`,
      '--tempo': `${3 + Math.random() * 3}s`,
      '--espera': `${3 + Math.random() * 3}s`,
    },
  }));
  return el('section', { class: 'podio' },
    topo('Pódio', null, { comRelogio: false }),
    el('div', { class: 'degraus' }, lugares.map(({ pessoa, altura, entrada, classe }) => (
      el('div', { class: `degrau ${classe ?? ''}`, style: { '--altura': altura, '--entrada': entrada } },
        pessoa && [
          el('span', { class: 'pessoa', style: cor(pessoa) }, pessoa.apelido),
          el('div', { class: 'bloco' },
            el('span', { class: 'lugar' }, `${pessoa.posicao}º`),
            el('span', { class: 'total' }, numero(pessoa.pontos))),
        ])))),
    placar.length > 3 && el('ol', { class: 'linhas' }, linhasDoPlacar(placar.slice(3))),
    placar.length > 0 && confetes,
  );
}

function telaPodio(estado) {
  const no = el('div', { class: 'cena' });
  let espera = null;
  function subirPodio() {
    clearTimeout(espera);
    no.replaceChildren(degraus(estado));
    som.tocar('podio');
  }
  return {
    no,
    entrou() {
      if (estado.final.resultado.length === 0) {
        subirPodio();
        return;
      }
      no.append(respostasDaFinal(estado));
      espera = setTimeout(subirPodio, TEMPO_RESPOSTAS_DA_FINAL);
    },
    sair() { clearTimeout(espera); },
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
const botaoSom = el('button', { onclick: () => { som.alternar(); escreverSom(); } });
const botaoTelaCheia = el('button', {
  onclick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()),
}, 'Tela cheia');
const escreverSom = () => { botaoSom.textContent = som.ligado ? 'Som ligado' : 'Som desligado'; };
escreverSom();
controles.append(botaoDeNovo, botaoPausar, botaoPular, botaoJogadores, botaoSom, botaoTelaCheia);

// Durante a partida os controles somem quando o mouse para.
let mouseParado = null;
function mexeu() {
  document.body.classList.remove('parado');
  clearTimeout(mouseParado);
  mouseParado = setTimeout(() => {
    const precisaVer = !ultimoEstado || ultimoEstado.pausado || ['LOBBY', 'PODIO'].includes(ultimoEstado.fase);
    document.body.classList.toggle('parado', !precisaVer);
  }, 3000);
}
for (const evento of ['pointermove', 'pointerdown', 'keydown']) document.addEventListener(evento, mexeu);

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

// --- Desenho ---

/** Compara dois estados e toca o que mudou. */
function sonorizar(antes, agora) {
  if (!antes || antes.codigo !== agora.codigo) return;
  if (antes.passo !== agora.passo) {
    const nome = {
      RESPONDER: 'comecou', DUELO_VOTO: 'duelo', DUELO_RESULTADO: 'revelou', PLACAR: 'placar',
      FINAL_RESPONDER: 'comecou', FINAL_VOTO: 'cartaz', PODIO: 'cartaz',
    }[agora.fase];
    if (nome) som.tocar(nome);
    if (agora.duelo?.resultado?.unanimidade) som.tocar('unanimidade');
    return;
  }
  if (agora.fase === 'LOBBY' && agora.pessoas.length > antes.pessoas.length) som.tocar('entrou');
  if (agora.esperando?.length < antes.esperando?.length) som.tocar('pronto');
  if ((agora.duelo ?? agora.final)?.votaram > (antes.duelo ?? antes.final)?.votaram) som.tocar('voto');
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
  if (mostrar(`${estado.codigo} ${partida} ${nome}`, tela, estado)) caber();
  relogio.ajustar(estado);
  atualizarControles(estado);
}

// --- Conexão ---

socket.on('estado', (estado) => {
  sonorizar(ultimoEstado, estado);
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

// Pede ao navegador para não apagar a tela durante a partida.
async function manterAcesa() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* o navegador não deixou */ }
}
manterAcesa();
document.addEventListener('visibilitychange', () => { if (!document.hidden) manterAcesa(); });
