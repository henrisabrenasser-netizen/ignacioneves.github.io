// Pinta os desenhos do Telefone Rabiscado. Um desenho é uma lista de traços, e cada
// traço é [tinta, pincel, x, y, x, y...], num quadro de 1000 por 1000.
import { PINCEIS, TINTAS } from './catalogo.js';

const LADO = 1000;
const PAPEL = TINTAS.at(-1);

export const contarPontos = (tracos) => tracos.reduce((soma, traco) => soma + (traco.length - 2) / 2, 0);

function riscar(contexto, [tinta, pincel, ...pontos]) {
  contexto.strokeStyle = TINTAS[tinta];
  contexto.fillStyle = TINTAS[tinta];
  contexto.lineWidth = PINCEIS[pincel];
  contexto.beginPath();
  if (pontos.length === 2) { // um toque só
    contexto.arc(pontos[0], pontos[1], PINCEIS[pincel] / 2, 0, 7);
    contexto.fill();
    return;
  }
  contexto.moveTo(pontos[0], pontos[1]);
  for (let i = 2; i < pontos.length - 2; i += 2) {
    const meio = [(pontos[i] + pontos[i + 2]) / 2, (pontos[i + 1] + pontos[i + 3]) / 2];
    contexto.quadraticCurveTo(pontos[i], pontos[i + 1], ...meio);
  }
  contexto.lineTo(...pontos.slice(-2));
  contexto.stroke();
}

/**
 * Redesenha o quadro. `ate` (0 a 1) mostra só o começo, na ordem em que foi feito.
 * `base` é outro quadro já pintado, que fica por baixo no lugar do papel vazio.
 */
export function pintar(quadro, tracos, { ate = 1, base = null } = {}) {
  const contexto = quadro.getContext('2d');
  contexto.setTransform(quadro.width / LADO, 0, 0, quadro.height / LADO, 0, 0);
  contexto.lineCap = 'round';
  contexto.lineJoin = 'round';
  if (base) contexto.drawImage(base, 0, 0, LADO, LADO);
  else {
    contexto.fillStyle = PAPEL;
    contexto.fillRect(0, 0, LADO, LADO);
  }
  let sobram = Math.ceil(contarPontos(tracos) * ate);
  for (const traco of tracos) {
    if (sobram <= 0) return;
    riscar(contexto, traco.slice(0, 2 + sobram * 2));
    sobram -= (traco.length - 2) / 2;
  }
}
