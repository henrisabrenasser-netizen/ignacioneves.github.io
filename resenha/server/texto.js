// Limpeza e validação do que as pessoas digitam.

/** Erro causado por uma ação inválida. A mensagem pode ser mostrada a quem jogou. */
export class ErroDeJogo extends Error {}

/** Junta espaços e tira caracteres de controle e de direção, que bagunçam a tela. */
export function limparTexto(texto) {
  if (typeof texto !== 'string') return '';
  return texto
    .replace(/\s+/gu, ' ')
    .replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, '')
    .trim();
}

export function temAlgoVisivel(texto) {
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(texto);
}

/** Sem acento, maiúscula nem espaço: "Zé", "ze" e "Z É" ficam iguais. */
export function semEnfeite(texto) {
  return texto.normalize('NFKD').replace(/[\p{M}\p{Cf}\s]/gu, '').toLowerCase();
}

/** Para comparar respostas: também ignora pontuação e o artigo do começo. */
export function essencia(texto) {
  const palavras = texto.normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}\p{S}\s]/gu, ' ').trim().split(/\s+/);
  if (palavras.length > 1 && /^(o|a|os|as|um|uma|uns|umas)$/.test(palavras[0])) palavras.shift();
  return palavras.join('');
}

export function validarTexto(digitado, maximo) {
  const texto = limparTexto(digitado);
  if (!temAlgoVisivel(texto)) throw new ErroDeJogo('Escreva alguma coisa.');
  if (texto.length > maximo) throw new ErroDeJogo(`Dá para escrever até ${maximo} caracteres.`);
  return texto;
}
