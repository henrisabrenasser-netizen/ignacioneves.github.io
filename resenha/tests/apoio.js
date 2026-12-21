// Peças usadas por vários testes.
import { Baralho } from '../server/baralho.js';
import { carregarMontes } from '../server/conteudo.js';
import { Jogo } from '../server/jogo.js';

/** Sorteio repetível, para um teste que falhar sempre falhar igual. */
export function sorteioFixo(semente = 1) {
  let s = semente;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

/** Baralho com o conteúdo de verdade. `fixo` troca um monte por uma carta só. */
export function baralhoDeTeste(fixo = {}) {
  const baralho = new Baralho(carregarMontes());
  return { sortear: (monte) => fixo[monte] ?? baralho.sortear(monte) };
}

/** Jogo com pessoas p1, p2... ainda no menu. */
export function criar(id, pessoas, { semente, fixo } = {}) {
  const jogo = new Jogo({ baralho: baralhoDeTeste(fixo), aleatorio: sorteioFixo(semente) });
  for (let i = 1; i <= pessoas; i += 1) jogo.entrar(`p${i}`, `Pessoa ${i}`);
  jogo.escolher(id);
  return jogo;
}

/** O mesmo, já depois da tela de regras. `agir` e `pular` valem no instante 0. */
export function iniciado(id, pessoas, opcoes) {
  const jogo = criar(id, pessoas, opcoes);
  jogo.comecar(0);
  jogo.pular(0);
  return jogo;
}

export const agir = (jogo, quem, acao, dados) => jogo.agir(quem.id ?? quem, acao, dados, 0);

export function pularAte(jogo, fase) {
  for (let i = 0; jogo.fase !== fase; i += 1) {
    if (i > 200) throw new Error(`não chegou em ${fase}`);
    jogo.pular(0);
  }
}

/** Conexão de mentira que guarda o que recebeu. */
export function conexao() {
  return {
    estado: null,
    reacoes: 0,
    expulso: false,
    emit(evento, dados) {
      if (evento === 'estado') this.estado = structuredClone(dados);
      if (evento === 'reacao') this.reacoes += 1;
      if (evento === 'expulso') this.expulso = true;
    },
  };
}

/** Lista todos os nomes de campo de um objeto, em qualquer profundidade. */
export function campos(valor) {
  if (valor === null || typeof valor !== 'object') return [];
  return Object.entries(valor).flatMap(([nome, v]) => [...(Array.isArray(valor) ? [] : [nome]), ...campos(v)]);
}
