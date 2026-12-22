// A tela da TV: sala, menu, regras, placar, pódio e controles. O que é de cada jogo
// está em `tv/`.
import { JOGOS, REACOES, jogoPorId } from './catalogo.js';
import { coroa, simbolo } from './caras.js';
import { carinha, cor, criarRelogio, el, etiqueta, letreiro, memoria, numero, palco, pedir } from './comum.js';
import { som } from './sons.js';
import { cao } from './tv/cao.js';
import { infiltrado } from './tv/infiltrado.js';
import { naLata } from './tv/na-lata.js';
import { caber, caixa, linhasDoPlacar, salaDeEspera, topo } from './tv/pecas.js';
import { suaCara } from './tv/sua-cara.js';
import { telefone } from './tv/telefone.js';

const TELAS = { 'na-lata': naLata, cao, infiltrado, 'sua-cara': suaCara, telefone };

const socket = io({ reconnectionDelayMax: 2000 });
const principal = document.querySelector('main');
const cena = palco(principal);
const aviso = document.querySelector('#aviso');
let convite = null; // código, endereço e QR da sala
let ultimoEstado = null;

async function comandar(comando, dados = {}) {
  const resposta = await pedir(socket, 'comandar', { comando, ...dados });
  aviso.textContent = resposta.ok ? '' : resposta.erro;
}

let ultimoSegundo = null;
const relogio = criarRelogio((falta, parte) => {
  cena.tique(parte, falta);
  const segundo = Math.ceil(falta / 1000);
  const { fase, jogo } = ultimoEstado ?? {};
  if (segundo !== ultimoSegundo && segundo > 0 && segundo <= 5 && TELAS[jogo]?.contagem.includes(fase)) som.tocar('tique');
  ultimoSegundo = segundo;
});

document.fonts.ready.then(() => caber());
window.addEventListener('resize', () => caber());

/** Desenhos do Telefone Rabiscado, buscados uma vez só. */
const desenhos = new Map();
async function buscarDesenho(chave) {
  const nome = `${convite.codigo} ${chave}`;
  if (!desenhos.has(nome)) {
    const resposta = await pedir(socket, 'desenho', { chave });
    if (!resposta.ok) return null;
    desenhos.set(nome, resposta.tracos);
  }
  return desenhos.get(nome);
}

// --- Telas de todos os jogos ---

function telaLobby() {
  const jogadores = el('ul', { class: 'turma' });
  const contagem = el('p', { class: 'subtitulo' });
  const comecar = el('button', { class: 'principal folha', onclick: () => comandar('comecar') });
  const semSom = el('p', { class: 'sem-som' }, 'Clique em qualquer lugar para ligar o som');
  const conferirSom = () => { semSom.hidden = som.liberado; };
  som.aoLiberar(conferirSom);
  conferirSom();
  const cartazes = new Map(JOGOS.map(({ id, nome, chamada, minimo, minutos }) => [id,
    el('button', { class: `jogo folha tema-${id}`, onclick: () => comandar('escolher', { jogo: id }) },
      simbolo(id),
      el('span', { class: 'nome' }, nome),
      el('span', { class: 'detalhe' }, chamada, el('small', {}, `${minimo} a 12 pessoas`, el('br'), `uns ${minutos} minutos`)))]));
  const vistos = new Set();
  return {
    no: el('section', { class: 'lobby' },
      el('div', { class: 'convite folha' },
        convite.qr ? [
          el('p', { class: 'instrucao' }, 'Aponte a câmera do celular'),
          el('img', { class: 'qr', src: convite.qr, alt: 'QR code para entrar na sala' }),
          el('p', { class: 'endereco' }, convite.endereco.replace(/^https?:\/\//, '')),
        ] : el('p', { class: 'instrucao sem-qr' }, convite.recado),
        el('p', { class: 'codigo' }, convite.codigo)),
      el('div', { class: 'chegada' },
        el('header', {}, letreiro(), el('div', {}, contagem, semSom)),
        jogadores,
        el('div', { class: 'jogos' }, [...cartazes.values()]),
        comecar)),
    atualizar({ pessoas, jogo }) {
      const jogando = pessoas.filter((p) => !p.plateia);
      const plateia = pessoas.length - jogando.length;
      jogadores.classList.toggle('cheia', jogando.length > 8);
      contagem.textContent = jogando.length === 0 ? 'Quem vai entrar?'
        : `${jogando.length} na sala${plateia > 0 ? ` e ${plateia} na plateia` : ''}`;
      if (jogando.length === 0) {
        jogadores.replaceChildren(el('li', { class: 'dica-inicial' }, 'Cada um escolhe um apelido e monta uma cara. Quem entrar primeiro pode comandar tudo pelo celular.'));
      } else jogadores.replaceChildren(...jogando.map((p) => {
        const no = etiqueta(p, { tag: 'li', classe: `${vistos.has(p.id) ? '' : 'nova'} ${p.conectado ? '' : 'ausente'}` });
        if (p.coroas > 0) no.append(coroa(), p.coroas > 1 ? String(p.coroas) : '');
        return no;
      }));
      for (const { id } of jogando) vistos.add(id);
      for (const [id, no] of cartazes) no.setAttribute('aria-pressed', id === jogo);
      const { minimo, nome } = jogoPorId(jogo);
      const faltam = minimo - pessoas.length;
      comecar.disabled = faltam > 0;
      comecar.textContent = faltam > 0 ? `${faltam === 1 ? 'Falta' : 'Faltam'} ${faltam} para jogar ${nome}` : `Jogar ${nome}`;
    },
  };
}

function telaIntro({ jogo }) {
  const { nome, chamada, passos } = jogoPorId(jogo);
  const espera = salaDeEspera({ comentar: false });
  return {
    no: el('section', { class: 'intro' },
      el('div', { class: 'cartaz folha' }, simbolo(jogo), caixa(nome, 9, 'maiuscula'), el('p', {}, chamada)),
      el('ol', { class: 'passos' }, passos.map((passo, i) => (
        el('li', { style: { '--ordem': i } }, el('span', { class: 'numero folha' }, i + 1), el('p', {}, passo))))),
      espera.no),
    atualizar: espera.atualizar,
  };
}

function telaPlacar({ jogo, placar, modo }) {
  const porColuna = placar.length > 6 ? Math.ceil(placar.length / 2) : placar.length;
  const linhas = el('ol', { class: 'linhas', style: { '--por-coluna': porColuna } });
  return {
    no: el('section', { class: 'placar' }, topo(jogo, 'Placar', TELAS[jogo].placar(modo), { comRelogio: false }), linhas),
    entrou() { linhas.append(...linhasDoPlacar(placar, { contar: true })); },
  };
}

function telaPodio({ jogo, placar, premios }) {
  // Na tela: 2º à esquerda, 1º no meio, 3º à direita. Entram do 3º para o 1º.
  const lugares = [
    { pessoa: placar[1], altura: '8.6rem', entrada: '1.2s' },
    { pessoa: placar[0], altura: '10.8rem', entrada: '2.5s', classe: 'primeiro' },
    { pessoa: placar[2], altura: '7rem', entrada: '0s' },
  ];
  const confetes = Array.from({ length: 80 }, (_, i) => el('i', {
    class: 'confete',
    style: {
      ...cor({ cor: i }),
      '--x': `${Math.random() * 100}vw`,
      '--desvio': `${Math.random() * 20 - 10}vw`,
      '--tempo': `${3 + Math.random() * 3}s`,
      '--espera': `${2.6 + Math.random() * 3}s`,
    },
  }));
  let espera = null;
  return {
    no: el('section', { class: `podio ${placar.length > 3 ? '' : 'curto'}` },
      topo(jogo, 'Pódio', jogoPorId(jogo).nome, { comRelogio: false }),
      el('div', { class: 'degraus' }, lugares.map(({ pessoa, altura, entrada, classe = '' }) => (
        el('div', { class: `degrau ${classe}`, style: { '--altura': altura, '--entrada': entrada } },
          pessoa && [
            pessoa.posicao === 1 && pessoa.pontos > 0 && coroa(),
            carinha(pessoa),
            el('span', { class: 'nome' }, pessoa.apelido),
            el('div', { class: 'bloco folha' },
              el('span', { class: 'lugar' }, `${pessoa.posicao}º`),
              el('span', { class: 'total' }, numero(pessoa.pontos))),
          ])))),
      placar.length > 3 && el('ol', { class: 'linhas' }, linhasDoPlacar(placar.slice(3))),
      el('ul', { class: 'premios' }, premios.map(({ titulo, donos, motivo }, i) => (
        el('li', { class: 'folha', style: { '--ordem': i } },
          donos.map((dono) => carinha(dono)),
          el('div', {}, el('strong', {}, titulo), el('p', {}, `${donos.map((d) => d.apelido).join(' e ')}: ${motivo}`)))))),
      confetes),
    entrou() {
      som.tocar('podio');
      espera = setTimeout(() => {
        if (placar[0]?.pontos > 0) som.falar(`E quem ganhou foi... ${placar.filter((p) => p.posicao === 1).map((p) => p.apelido).join(' e ')}!`);
      }, 2600);
    },
    sair() { clearTimeout(espera); },
  };
}

// --- Controles ---

const controles = document.querySelector('#controles');
const janela = document.querySelector('#ajustes');
const pausa = document.querySelector('#pausa');

const botao = (texto, onclick, classe) => el('button', { onclick, class: classe }, texto);
const pausarOuContinuar = () => comandar(ultimoEstado.pausado ? 'continuar' : 'pausar');
const pular = () => comandar('pular', { passo: ultimoEstado.passo });
const botaoDeNovo = botao('Jogar de novo', () => comandar('comecar'), 'destaque');
const botaoMenu = botao('Escolher outro jogo', () => {
  if (ultimoEstado.fase === 'PODIO' || confirm('Abandonar a partida e voltar ao menu?')) comandar('menu');
});
const botaoPausar = botao('Pausar', pausarOuContinuar);
const botaoPular = botao('Pular', pular);
controles.append(botaoDeNovo, botaoMenu, botaoPausar, botaoPular,
  botao('Ajustes', () => janela.showModal()),
  botao('Tela cheia', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())));

document.addEventListener('keydown', (evento) => {
  if (janela.open || !ultimoEstado || evento.target.closest('button, input') || evento.repeat) return;
  const temRelogio = ultimoEstado.duracao !== null;
  if (evento.key === ' ' && temRelogio) { evento.preventDefault(); pausarOuContinuar(); }
  if (evento.key === 'ArrowRight' && temRelogio) pular();
});

// Som, música e voz ligam e desligam separados.
function desenharAudio() {
  janela.querySelector('.audio').replaceChildren(...[['efeitos', 'Efeitos'], ['musica', 'Música'], ['voz', 'Narrador']].map(([qual, nome]) => {
    const semVoz = qual === 'voz' && !som.temVoz;
    return el('button', {
      'aria-pressed': som.ligados[qual] && !semVoz,
      disabled: semVoz,
      onclick: () => { som.alternar(qual); desenharAudio(); },
    }, semVoz ? 'Narrador: sem voz em português aqui' : `${nome}: ${som.ligados[qual] ? 'sim' : 'não'}`);
  }));
}
desenharAudio();
janela.addEventListener('toggle', desenharAudio);
globalThis.speechSynthesis?.addEventListener?.('voiceschanged', desenharAudio);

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
  botaoMenu.hidden = fase === 'LOBBY';
  botaoPausar.textContent = pausado ? 'Continuar' : 'Pausar';
  pausa.hidden = !pausado;

  janela.querySelector('ul').replaceChildren(...pessoas.map((p) => el('li', {},
    carinha(p),
    el('span', {}, p.apelido),
    el('span', { class: 'situacao' },
      [p.anfitriao && 'manda pelo celular', p.plateia && 'plateia', !p.conectado && 'sem conexão'].filter(Boolean).join(', ')),
    el('button', {
      onclick: () => { if (confirm(`Expulsar ${p.apelido} da sala?`)) comandar('expulsar', { id: p.id }); },
    }, 'Expulsar'))));
  janela.querySelector('.ninguem').hidden = pessoas.length > 0;
}

// --- Sons e efeitos de tela ---

/** Folhas que descolam da TV quando a tela muda. */
function descolar() {
  const faixas = el('div', { class: 'troca', 'aria-hidden': 'true' }, Array.from({ length: 5 }, (_, i) => el('i', { style: { '--ordem': i } })));
  document.body.append(faixas);
  setTimeout(() => faixas.remove(), 1000);
}

function sonorizar(antes, agora) {
  const modo = TELAS[agora.jogo];
  const novaFase = antes?.passo !== agora.passo;
  if (novaFase || antes?.pausado !== agora.pausado) {
    const clima = ['LOBBY', 'INTRO'].includes(agora.fase) ? 'festa' : modo.trilhas[agora.fase];
    som.ambiente(agora.pausado ? null : clima ?? null);
  }
  if (!antes || antes.codigo !== agora.codigo) return;
  if (novaFase) {
    som.calar();
    const nome = { INTRO: 'comecou', PLACAR: 'placar' }[agora.fase] ?? modo.sons[agora.fase];
    if (nome) som.tocar(nome);
    const { nome: titulo, chamada } = jogoPorId(agora.jogo);
    const fala = agora.fase === 'INTRO' ? `${titulo}. ${chamada}.` : agora.modo && agora.fase !== 'PODIO' && modo.fala(agora);
    if (fala) som.falar(fala);
    return;
  }
  if (agora.fase === 'LOBBY') {
    if (agora.pessoas.length > antes.pessoas.length) som.tocar('entrou');
    else if (agora.jogo !== antes.jogo) som.tocar('escolheu');
  }
  const faltam = (estado) => (estado.esperando ?? estado.modo?.esperando)?.length;
  const votaram = ({ modo: m }) => m && (m.votaram ?? (m.duelo ?? m.final)?.votaram);
  if (faltam(agora) < faltam(antes)) som.tocar('pronto');
  else if (votaram(agora) > votaram(antes)) som.tocar('voto');
  modo.mudou?.(antes, agora);
}

socket.on('reacao', ({ qual }) => {
  if (document.querySelectorAll('.reacao').length > 40) return;
  const no = el('span', {
    class: 'reacao', style: { '--x': `${4 + Math.random() * 92}vw`, '--desvio': `${Math.random() * 10 - 5}vw` },
  }, REACOES[qual]);
  no.addEventListener('animationend', () => no.remove());
  document.body.append(no);
  som.tocar('reagiu');
});

// --- Desenho ---

const NUCLEO = { LOBBY: telaLobby, INTRO: telaIntro, PLACAR: telaPlacar, PODIO: telaPodio };

function desenhar(estado) {
  const { fase, passo, jogo } = estado;
  const [nome, criar] = NUCLEO[fase] ? [fase === 'LOBBY' ? 'lobby' : passo, NUCLEO[fase]] : TELAS[jogo].tela(estado);
  const primeira = principal.childElementCount === 0;
  document.body.dataset.jogo = fase === 'LOBBY' ? '' : jogo;
  if (cena.mostrar(`${estado.codigo} ${estado.partida} ${nome}`, (e) => criar(e, { buscarDesenho }), estado)) {
    if (!primeira) descolar();
    mexeu(); // para os controles sumirem mesmo que ninguém encoste no mouse
  }
  caber();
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
