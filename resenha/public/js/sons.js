// Som da TV: efeitos, trilha e narrador. Tudo é gerado na hora pelo navegador, sem
// nenhum arquivo de áudio. A voz é a do próprio sistema, se houver uma em português.
import { memoria } from './comum.js';

const ligados = { efeitos: true, musica: true, voz: true, ...memoria.ler('resenha.audio') };
let audio = null;
let saida = null; // efeitos
let trilha = null; // música

// --- Ligação ---

// O navegador só libera som depois de um clique ou tecla. Tenta já ao abrir, porque
// alguns liberam em sites já conhecidos.
let avisarMudanca = () => {};
function acordar() {
  if (!audio) {
    audio = new AudioContext();
    audio.addEventListener('statechange', () => avisarMudanca());
    const teto = audio.createDynamicsCompressor(); // segura os picos quando tudo toca junto
    teto.connect(audio.destination);
    saida = audio.createGain();
    saida.gain.value = 0.9;
    saida.connect(teto);
    trilha = audio.createGain();
    trilha.gain.value = 0;
    trilha.connect(teto);
    ajustarVolume(); // a tela pode já ter pedido música antes do primeiro clique
  }
  if (audio.state === 'suspended') audio.resume();
}
document.addEventListener('pointerdown', acordar);
document.addEventListener('keydown', acordar);
queueMicrotask(acordar);

const tocando = () => audio?.state === 'running';

// --- Instrumentos ---

function envelope(t, duracao, volume, destino) {
  const ganho = audio.createGain();
  ganho.gain.setValueAtTime(0.0001, t);
  ganho.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  ganho.gain.exponentialRampToValueAtTime(0.0001, t + duracao);
  ganho.connect(destino);
  return ganho;
}

function notaEm(t, frequencia, duracao, { tipo = 'triangle', volume = 0.3, ate = frequencia, destino = saida } = {}) {
  const oscilador = audio.createOscillator();
  oscilador.type = tipo;
  oscilador.frequency.setValueAtTime(frequencia, t);
  oscilador.frequency.exponentialRampToValueAtTime(ate, t + duracao);
  oscilador.connect(envelope(t, duracao, volume, destino));
  oscilador.start(t);
  oscilador.stop(t + duracao);
}

let areia = null; // um segundo de chiado, reaproveitado por todos os sons
function chiadoEm(t, duracao, { frequencia = 1500, volume = 0.4, destino = saida } = {}) {
  if (!areia) {
    areia = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const canal = areia.getChannelData(0);
    for (let i = 0; i < canal.length; i += 1) canal[i] = Math.random() * 2 - 1;
  }
  const fonte = audio.createBufferSource();
  fonte.buffer = areia;
  const filtro = audio.createBiquadFilter();
  filtro.type = 'bandpass';
  filtro.frequency.value = frequencia;
  fonte.connect(filtro).connect(envelope(t, duracao, volume, destino));
  fonte.start(t, Math.random() * 0.5, duracao);
}

const nota = (frequencia, inicio, duracao, opcoes) => notaEm(audio.currentTime + inicio, frequencia, duracao, opcoes);
const chiado = (inicio, duracao, opcoes) => chiadoEm(audio.currentTime + inicio, duracao, opcoes);

/** Tapa de cartaz no muro. */
function tapa(inicio) {
  chiado(inicio, 0.09, { frequencia: 900, volume: 0.8 });
  nota(150, inicio, 0.12, { tipo: 'sine', volume: 0.6, ate: 60 });
}

const arpejo = (notas, inicio, intervalo, duracao, opcoes) => notas.forEach((f, i) => nota(f, inicio + i * intervalo, duracao, opcoes));

function palmas(inicio, segundos, quantas) {
  for (let i = 0; i < quantas; i += 1) {
    chiado(inicio + Math.random() * segundos, 0.04, { frequencia: 1200 + Math.random() * 1500, volume: 0.25 });
  }
}

/** Uma frase de cuíca, para quando alguém é enganado. */
function cuica(inicio) {
  [[420, 640], [640, 380], [380, 560], [300, 250]].forEach(([de, ate], i) => (
    nota(de, inicio + i * 0.14, 0.13, { tipo: 'sawtooth', volume: 0.1, ate })));
}

// --- Efeitos ---

const efeitos = {
  entrou() { nota(520, 0, 0.12); nota(780, 0.08, 0.16); },
  escolheu() { tapa(0); nota(600, 0.05, 0.1, { volume: 0.2 }); },
  comecou() { arpejo([392, 523, 659, 784], 0, 0.1, 0.25, { tipo: 'square', volume: 0.12 }); },
  pronto() { nota(660, 0, 0.1, { volume: 0.2 }); nota(990, 0.06, 0.1, { volume: 0.12 }); },
  voto() { nota(320, 0, 0.07, { tipo: 'square', volume: 0.08 }); },
  tique() { nota(1000, 0, 0.05, { tipo: 'square', volume: 0.12 }); },
  duelo() { tapa(0.5); tapa(0.9); },
  cartaz() { tapa(0.1); },
  vez() { nota(440, 0, 0.1); nota(660, 0.1, 0.22); },
  suspense() { for (let i = 0; i < 12; i += 1) chiado(i * 0.09, 0.07, { frequencia: 300 + i * 40, volume: 0.1 + i * 0.025 }); },
  revelou() { tapa(0); nota(523, 0.08, 0.15); nota(784, 0.2, 0.35); },
  caiu() { tapa(0); cuica(0.15); },
  verdade() { tapa(0); arpejo([523, 659, 784, 1047], 0.1, 0.08, 0.5, { tipo: 'square', volume: 0.1 }); palmas(0.5, 1.2, 25); },
  unanimidade() { arpejo([523, 659, 784, 1047], 0.1, 0.09, 0.4, { tipo: 'square', volume: 0.12 }); palmas(0.4, 1.5, 35); },
  escapou() { arpejo([330, 311, 294, 277], 0, 0.16, 0.3, { tipo: 'sawtooth', volume: 0.1 }); cuica(0.75); },
  pagina() { chiado(0, 0.18, { frequencia: 2500, volume: 0.2 }); },
  curtiu() { nota(880, 0, 0.08, { volume: 0.14 }); nota(1320, 0.05, 0.12, { volume: 0.12 }); },
  reagiu() { nota(700 + Math.random() * 500, 0, 0.06, { tipo: 'sine', volume: 0.08, ate: 1500 }); },
  placar() { arpejo([330, 392, 494, 587], 0, 0.12, 0.3); },
  podio() {
    [0.1, 1.3, 2.6].forEach(tapa);
    [523, 523, 523, 698, 880, 1047].forEach((f, i) => nota(f, 2.7 + i * 0.14, i === 5 ? 1.2 : 0.2, { tipo: 'square', volume: 0.13 }));
    palmas(3.4, 2.5, 60);
  },
  premio() { arpejo([784, 988, 1175], 0, 0.07, 0.25, { volume: 0.2 }); },
};

// --- Trilha: um samba-funk de 4 compassos, montado nota a nota ---

const BATIDA = 60 / 102 / 4; // semicolcheia a 102 bpm
// Am7, D7, G7M, E7. A primeira nota é o baixo.
const ACORDES = [[220, 261.6, 329.6, 392], [146.8, 261.6, 369.9, 440], [196, 246.9, 293.7, 370], [164.8, 207.7, 246.9, 293.7]];
const BAIXO = [1, 0, 0, 0.6, 0, 0, 0.8, 0, 1, 0, 0.5, 0, 0, 0.7, 0, 0.4];
const TAMBORIM = [1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0];
const PALHETA = [0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0];
const CLIMAS = {
  festa: { volume: 0.34, baixo: 1, tamborim: 1, chocalho: 1, palheta: 1 },
  pensar: { volume: 0.2, baixo: 1, tamborim: 0.6, chocalho: 0.7, palheta: 0 },
  tenso: { volume: 0.22, baixo: 0.9, tamborim: 0, chocalho: 0.5, palheta: 0 },
};
let clima = null;
let passo = 0;
let proximo = 0;

function tocarPasso(t, n) {
  const { baixo, tamborim, chocalho, palheta } = CLIMAS[clima];
  const [acorde, i] = [ACORDES[Math.floor(n / 16) % 4], n % 16];
  const destino = trilha;
  if (BAIXO[i] && baixo) {
    const grave = i === 10 || i === 15 ? acorde[0] * 0.75 : acorde[0] / 2;
    notaEm(t, grave, 0.22, { volume: 0.55 * BAIXO[i] * baixo, destino });
  }
  if (TAMBORIM[i] && tamborim) chiadoEm(t, 0.035, { frequencia: 3200, volume: 0.35 * tamborim, destino });
  if (chocalho) chiadoEm(t, 0.03, { frequencia: 7000, volume: (i % 4 === 0 ? 0.3 : 0.14) * chocalho, destino });
  if (PALHETA[i] && palheta) for (const f of acorde.slice(1)) notaEm(t, f, 0.13, { volume: 0.1 * palheta, destino });
}

setInterval(() => {
  if (!clima || !ligados.musica || !tocando()) { proximo = 0; return; }
  if (proximo < audio.currentTime) proximo = audio.currentTime + 0.06;
  while (proximo < audio.currentTime + 0.4) {
    tocarPasso(proximo, passo);
    proximo += BATIDA;
    passo += 1;
  }
}, 100);

function ajustarVolume() {
  if (!audio) return;
  const volume = clima && ligados.musica ? CLIMAS[clima].volume : 0;
  trilha.gain.setTargetAtTime(falando ? volume * 0.3 : volume, audio.currentTime, 0.15);
}

// --- Narrador ---

let falando = false;
let voz = null;
function acharVoz() {
  const vozes = globalThis.speechSynthesis?.getVoices() ?? [];
  const nossas = vozes.filter(({ lang }) => /^pt([-_]BR)?$/i.test(lang));
  voz = nossas.find(({ name }) => /natural|google|luciana|francisca/i.test(name))
    ?? nossas[0] ?? vozes.find(({ lang }) => /^pt/i.test(lang)) ?? null;
}
acharVoz();
globalThis.speechSynthesis?.addEventListener?.('voiceschanged', acharVoz);

export const som = {
  ligados,
  get temVoz() { return voz !== null; },
  /** Falso até alguém clicar na página da TV. */
  get liberado() { return tocando(); },
  aoLiberar(aviso) { avisarMudanca = aviso; },

  alternar(qual) {
    ligados[qual] = !ligados[qual];
    memoria.gravar('resenha.audio', ligados);
    if (qual === 'voz') this.calar();
    ajustarVolume();
  },

  tocar(nome) {
    if (ligados.efeitos && tocando()) efeitos[nome]();
  },

  /** 'festa', 'pensar', 'tenso' ou null para silêncio. */
  ambiente(novo) {
    if (novo === clima) return;
    if (!clima) passo = 0;
    clima = novo;
    ajustarVolume();
  },

  /** Lê um texto em voz alta, no lugar do que estivesse sendo dito. */
  falar(texto) {
    if (!ligados.voz || !voz || !tocando()) return;
    this.calar();
    const fala = new SpeechSynthesisUtterance(texto);
    fala.voice = voz;
    fala.lang = voz.lang;
    fala.rate = 1.12;
    fala.onstart = () => { falando = true; ajustarVolume(); };
    fala.onend = () => { falando = false; ajustarVolume(); };
    fala.onerror = fala.onend;
    speechSynthesis.speak(fala);
  },

  calar() {
    globalThis.speechSynthesis?.cancel();
    falando = false;
  },
};
