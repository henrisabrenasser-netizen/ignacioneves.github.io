// As caras dos jogadores e os símbolos dos jogos, desenhados em SVG.
// Aqui só há marcação fixa e números já validados pelo servidor: nada do que alguém
// digita passa por este arquivo.
import { PARTES_DA_CARA } from './catalogo.js';

const T = '#141414';
const P = '#fff6dc';
const risco = (d, largura = 5) => `<path d="${d}" fill="none" stroke="${T}" stroke-width="${largura}" stroke-linecap="round" stroke-linejoin="round"/>`;
const cheio = (d, cor = T) => `<path d="${d}" fill="${cor}"/>`;
const bola = (x, y, r, cor = T) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${cor}"/>`;
const olhao = (x, y, r, px, py) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${P}" stroke="${T}" stroke-width="4"/>${bola(x + px, y + py, r * 0.42)}`;

const OLHOS = [
  bola(37, 53, 5) + bola(63, 53, 5),
  olhao(36, 52, 10, 2, 2) + olhao(64, 52, 10, -2, 2),
  olhao(36, 53, 10, 0, 4) + olhao(64, 53, 10, 0, 4) + cheio('M24 40h24v12H26zM52 40h24v12H54z', 'var(--cor)') + risco('M25 53h22M53 53h22'),
  olhao(35, 50, 13, 3, -1) + olhao(66, 54, 7, 1, 1),
  risco('M28 54q8 -9 16 0') + olhao(64, 52, 10, 0, 1),
  bola(37, 55, 5) + bola(63, 55, 5) + risco('M27 43l17 7M73 43l-17 7', 6),
  cheio('M22 45h56v6q-2 13 -13 13t-13 -11h-4q-2 11 -13 11t-13 -13z') + risco('M29 51l7 -1M60 51l7 -1', 3).replaceAll(T, P),
  cheio('M36 63l-11 -11q-3 -8 4 -9q5 0 7 5q2 -5 7 -5q7 1 4 9zM64 63l-11 -11q-3 -8 4 -9q5 0 7 5q2 -5 7 -5q7 1 4 9z', '#d3123a'),
  risco('M29 46l14 14M43 46l-14 14M57 46l14 14M71 46l-14 14'),
];

const BOCAS = [
  risco('M34 71q16 15 32 0'),
  cheio('M29 68h42q-3 21 -21 21t-21 -21z') + cheio('M34 69h32l-2 6H36z', P),
  risco('M36 76h28'),
  risco('M33 71h34') + `<path d="M46 73h16v7q-1 9 -8 9t-8 -9z" fill="#ff5a7e" stroke="${T}" stroke-width="4"/>`,
  risco('M32 76q6 -8 12 0t12 0t12 0'),
  `<ellipse cx="50" cy="77" rx="8" ry="10" fill="${T}"/>`,
  risco('M38 78q18 4 28 -9'),
  cheio('M50 68q-7 -6 -14 0t-14 1q4 11 15 10q9 0 13 -6q4 6 13 6q11 1 15 -10q-7 5 -14 -1t-14 0z') + risco('M44 85h12', 4),
  cheio('M30 70h40q-4 17 -20 17t-20 -17z') + cheio('M36 70h7l-3 9zM57 70h7l-4 9z', P),
];

const ENFEITES = [
  '',
  cheio('M17 40q2 -28 34 -28q30 0 32 25l13 6q1 5 -8 5q-34 -8 -71 -8z', '#d3123a') + risco('M17 40q2 -28 34 -28q30 0 32 25l13 6q1 5 -8 5q-34 -8 -71 -8z', 4) + bola(51, 12, 4),
  `<path d="M34 28L56 -2L68 30z" fill="#ffd400" stroke="${T}" stroke-width="4" stroke-linejoin="round"/>${bola(56, 1, 6, '#ff5a92')}${risco('M42 20l20 5M49 10l12 3', 4)}`,
  cheio('M36 30l3 -24l7 13l5 -20l6 19l8 -14l1 26z'),
  [[24, 34, 11], [34, 23, 12], [48, 18, 12], [62, 20, 12], [74, 31, 11]].map(([x, y, r]) => bola(x, y, r)).join(''),
  risco('M16 60q-3 -44 34 -44t34 44', 6) + `<rect x="7" y="50" width="15" height="25" rx="6" fill="#2b8be0" stroke="${T}" stroke-width="4"/><rect x="78" y="50" width="15" height="25" rx="6" fill="#2b8be0" stroke="${T}" stroke-width="4"/>`,
  risco('M38 28L30 8M62 28l8 -20', 4) + bola(30, 7, 6, '#3fae49') + bola(70, 7, 6, '#3fae49'),
  [0, 72, 144, 216, 288].map((g) => `<ellipse cx="72" cy="17" rx="6" ry="9" fill="#ff7fb0" stroke="${T}" stroke-width="3" transform="rotate(${g} 72 27)"/>`).join('') + bola(72, 27, 6, '#ffd400'),
  `<path d="M2 38q48 -16 96 0q-6 7 -48 5t-48 -5z" fill="#e8b84a" stroke="${T}" stroke-width="4"/><path d="M27 33q2 -26 23 -26t23 26q-23 -5 -46 0z" fill="#e8b84a" stroke="${T}" stroke-width="4"/>` + risco('M28 28q22 -5 44 0', 5),
  `<path d="M50 20L28 8v24zM50 20l22 -12v24z" fill="#ff5a92" stroke="${T}" stroke-width="4" stroke-linejoin="round"/>${bola(50, 20, 6)}`,
  cheio('M24 36q-12 -12 -8 -28q8 12 22 18zM76 36q12 -12 8 -28q-8 12 -22 18z', '#d3123a') + risco('M24 36q-12 -12 -8 -28q8 12 22 18M76 36q12 -12 8 -28q-8 12 -22 18', 4),
  cheio('M20 44q-4 -26 26 -30q34 -8 36 14q-10 -6 -20 0q8 2 14 8q-30 -8 -56 8z'),
];

const CABECAS = [
  'M50 20L74 26L87 46L86 71L71 92L45 95L22 86L12 63L16 38L31 24z',
  'M46 21L72 23L86 42L89 66L76 89L52 95L26 91L13 71L13 45L26 26z',
  'M52 20L77 29L88 50L84 75L68 92L42 94L20 83L12 58L18 35L34 22z',
];

function svg(classe, caixa, marcacao) {
  const molde = document.createElement('template');
  molde.innerHTML = `<svg class="${classe}" viewBox="${caixa}" aria-hidden="true">${marcacao}</svg>`;
  return molde.content.firstChild;
}

/** Cara de alguém: { cor, cara: [olhos, boca, enfeite] }. A cor vem de `--cor`, no CSS. */
export function rosto({ cor = 0, cara }) {
  const [olhos = 0, boca = 0, enfeite = 0] = cara ?? [];
  return svg('rosto', '0 0 100 100', `
    <path d="${CABECAS[cor % CABECAS.length]}" fill="var(--cor)" stroke="${T}" stroke-width="4" stroke-linejoin="round"/>
    ${OLHOS[olhos] ?? ''}${BOCAS[boca] ?? ''}${ENFEITES[enfeite] ?? ''}`);
}

export const caraAoAcaso = () => Object.values(PARTES_DA_CARA).map((n) => Math.floor(Math.random() * n));

const LINHA = `fill="${P}" stroke="${T}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"`;

/** Símbolo de cada jogo, em preto e papel, como gravura de cartaz. */
const SIMBOLOS = {
  // Lata aberta com a resposta explodindo para fora.
  'na-lata': `
    <path d="M100 4l12 26l25 -16l1 29l30 -3l-15 25l27 13l-27 12H47L20 78l27 -13L32 40l30 3l1 -29l25 16z" fill="${T}"/>
    <path d="M100 32l7 18l16 -9l0 18l19 -1l-10 15l12 11H56l12 -11l-10 -15l19 1l0 -18l16 9z" fill="${P}"/>
    <path d="M46 92v84q0 18 54 18t54 -18V92z" ${LINHA}/>
    <path d="M46 116q0 14 54 14t54 -14v40q0 14 -54 14t-54 -14z" fill="${T}"/>
    <ellipse cx="100" cy="92" rx="54" ry="15" fill="${T}"/><ellipse cx="100" cy="93" rx="42" ry="8" fill="${P}"/>
    <path d="M70 143q30 10 60 0" fill="none" stroke="${P}" stroke-width="7" stroke-linecap="round"/>
    <path d="M150 88q30 -4 34 -34l-10 -6q-8 24 -30 28z" ${LINHA}/>`,
  // Cara de pau, de nariz comprido.
  cao: `
    <path d="M38 66q0 -44 48 -44q46 0 48 40l0 14h54q10 0 10 11t-10 11h-54q2 60 -48 62q-50 0 -48 -58z" ${LINHA}/>
    <path d="M30 60q6 -48 58 -48q42 0 52 34q-52 -10 -110 14z" fill="${T}"/>
    <path d="M134 76h54q10 0 10 11t-10 11h-54z" fill="${T}"/>
    <path d="M176 66q4 -18 20 -20q-2 16 -14 22M168 66q-8 -10 -4 -20" fill="none" stroke="${T}" stroke-width="7" stroke-linecap="round"/>
    <circle cx="106" cy="72" r="9" fill="${T}"/><path d="M90 52l28 4" stroke="${T}" stroke-width="7" stroke-linecap="round"/>
    <path d="M80 122q24 16 44 -2" fill="none" stroke="${T}" stroke-width="8" stroke-linecap="round"/>
    <path d="M66 154l-22 40h92l-16 -40" fill="${T}"/><path d="M92 160l-12 34h26z" fill="${P}"/>`,
  // Chapéu, óculos escuros e gola levantada.
  infiltrado: `
    <path d="M20 196q4 -52 44 -62h72q40 10 44 62z" fill="${T}"/>
    <path d="M58 70h84v42q-6 40 -42 42t-42 -42z" ${LINHA}/>
    <path d="M52 78h40l8 6l8 -6h40q0 26 -21 27q-20 0 -23 -17h-8q-3 17 -23 17q-21 -1 -21 -27z" fill="${T}"/>
    <path d="M62 84l12 0M114 84l12 0" stroke="${P}" stroke-width="5" stroke-linecap="round"/>
    <path d="M84 130h28" stroke="${T}" stroke-width="8" stroke-linecap="round"/>
    <path d="M10 66q90 -22 180 0q-4 13 -90 12T10 66z" fill="${T}"/>
    <path d="M54 60q2 -48 24 -50q12 8 22 8t22 -8q22 2 24 50q-46 -10 -92 0z" fill="${T}"/>
    <path d="M55 50q45 -10 90 0" stroke="${P}" stroke-width="8" fill="none"/>
    <path d="M64 134l-14 26l34 36l16 -34l16 34l34 -36l-14 -26l-36 28z" ${LINHA}/>`,
  // Espelho de mão com alguém rindo dentro.
  'sua-cara': `
    <path d="M86 138h28l6 50q0 10 -20 10t-20 -10z" fill="${T}"/>
    <ellipse cx="100" cy="76" rx="66" ry="70" fill="${T}"/>
    <ellipse cx="100" cy="76" rx="50" ry="54" fill="${P}"/>
    <circle cx="80" cy="64" r="8" fill="${T}"/><circle cx="120" cy="64" r="8" fill="${T}"/>
    <path d="M68 84h64q-4 32 -32 32t-32 -32z" fill="${T}"/><path d="M76 86h48l-3 9H79z" fill="${P}"/>
    <path d="M66 46q8 -10 20 -8M114 38q12 -2 20 8" stroke="${T}" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M12 26l14 12M6 62l18 4M188 26l-14 12M194 62l-18 4" stroke="${T}" stroke-width="8" stroke-linecap="round"/>`,
  // Duas latas ligadas por um barbante todo enrolado.
  telefone: `
    <path d="M52 64q30 40 6 56t-6 34q22 12 40 -14t-2 -44q-14 -10 -10 -26q24 -18 34 16t-6 60q10 26 34 2t-12 -46q4 -24 30 16" fill="none" stroke="${T}" stroke-width="7" stroke-linecap="round"/>
    <path d="M8 24l50 -14l14 48l-50 14z" ${LINHA}/><path d="M14 44l50 -14l5 18l-50 14z" fill="${T}"/>
    <ellipse cx="33" cy="17" rx="26" ry="8" transform="rotate(-16 33 17)" fill="${T}"/>
    <path d="M136 128l48 -20l20 46l-48 20z" ${LINHA}/><path d="M144 146l48 -20l7 17l-48 20z" fill="${T}"/>
    <ellipse cx="180" cy="164" rx="26" ry="8" transform="rotate(-23 180 164)" fill="${T}"/>`,
};

export const simbolo = (id) => svg('simbolo', '-4 -6 212 210', SIMBOLOS[id] ?? '');

export const coroa = () => svg('coroa', '0 0 100 70',
  `<path d="M8 62L2 16l26 18L50 4l22 30l26 -18l-6 46z" fill="#ffd400" stroke="${T}" stroke-width="7" stroke-linejoin="round"/>`);
