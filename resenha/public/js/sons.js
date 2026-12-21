// Sons da TV, gerados na hora pelo navegador: não há arquivo de áudio.
import { memoria } from './comum.js';

let audio = null;
let saida = null;
let ligado = memoria.ler('resenha.som') ?? true;

// O navegador só libera som depois de um clique ou tecla.
function acordar() {
  if (!audio) {
    audio = new AudioContext();
    saida = audio.createGain();
    saida.gain.value = 0.9;
    saida.connect(audio.destination);
  }
  if (audio.state === 'suspended') audio.resume();
}
document.addEventListener('pointerdown', acordar);
document.addEventListener('keydown', acordar);

function envelope(inicio, duracao, volume) {
  const ganho = audio.createGain();
  const t = audio.currentTime + inicio;
  ganho.gain.setValueAtTime(0.0001, t);
  ganho.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  ganho.gain.exponentialRampToValueAtTime(0.0001, t + duracao);
  ganho.connect(saida);
  return { ganho, t };
}

function nota(frequencia, inicio, duracao, { tipo = 'triangle', volume = 0.3, ate = frequencia } = {}) {
  const { ganho, t } = envelope(inicio, duracao, volume);
  const oscilador = audio.createOscillator();
  oscilador.type = tipo;
  oscilador.frequency.setValueAtTime(frequencia, t);
  oscilador.frequency.exponentialRampToValueAtTime(ate, t + duracao);
  oscilador.connect(ganho);
  oscilador.start(t);
  oscilador.stop(t + duracao);
}

function chiado(inicio, duracao, { frequencia = 1500, volume = 0.4 } = {}) {
  const { ganho, t } = envelope(inicio, duracao, volume);
  const amostras = Math.ceil(audio.sampleRate * duracao);
  const buffer = audio.createBuffer(1, amostras, audio.sampleRate);
  const canal = buffer.getChannelData(0);
  for (let i = 0; i < amostras; i += 1) canal[i] = Math.random() * 2 - 1;
  const fonte = audio.createBufferSource();
  fonte.buffer = buffer;
  const filtro = audio.createBiquadFilter();
  filtro.type = 'bandpass';
  filtro.frequency.value = frequencia;
  fonte.connect(filtro).connect(ganho);
  fonte.start(t);
}

/** Tapa de cartaz no muro. */
function tapa(inicio) {
  chiado(inicio, 0.09, { frequencia: 900, volume: 0.8 });
  nota(150, inicio, 0.12, { tipo: 'sine', volume: 0.6, ate: 60 });
}

const receitas = {
  entrou() { nota(520, 0, 0.12); nota(780, 0.08, 0.16); },
  comecou() { [392, 523, 659, 784].forEach((f, i) => nota(f, i * 0.1, 0.25, { tipo: 'square', volume: 0.12 })); },
  pronto() { nota(660, 0, 0.1, { volume: 0.2 }); },
  voto() { nota(320, 0, 0.07, { tipo: 'square', volume: 0.08 }); },
  tique() { nota(1000, 0, 0.05, { tipo: 'square', volume: 0.12 }); },
  duelo() { tapa(0.75); tapa(1.15); },
  cartaz() { tapa(0.25); },
  revelou() { tapa(0.1); [0, 1, 2].forEach((i) => chiado(0.7 + i * 0.12, 0.05, { frequencia: 3000, volume: 0.2 })); nota(523, 1.4, 0.15); nota(784, 1.52, 0.35); },
  unanimidade() { tapa(2.1); [523, 659, 784, 1047].forEach((f, i) => nota(f, 2.2 + i * 0.09, 0.4, { tipo: 'square', volume: 0.12 })); },
  placar() { [330, 392, 494, 587].forEach((f, i) => nota(f, i * 0.12, 0.3)); },
  podio() {
    [0.1, 1.3, 2.6].forEach(tapa);
    [523, 523, 523, 698, 880, 1047].forEach((f, i) => nota(f, 2.7 + i * 0.14, i === 5 ? 1.2 : 0.2, { tipo: 'square', volume: 0.13 }));
    for (let i = 0; i < 60; i += 1) chiado(3.4 + Math.random() * 2.5, 0.04, { frequencia: 1200 + Math.random() * 1500, volume: 0.25 });
  },
};

export const som = {
  get ligado() { return ligado; },
  alternar() {
    ligado = !ligado;
    memoria.gravar('resenha.som', ligado);
  },
  tocar(nome) {
    if (ligado && audio?.state === 'running') receitas[nome]();
  },
};
