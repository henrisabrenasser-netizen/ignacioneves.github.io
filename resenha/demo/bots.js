// Os adversários da demonstração. Decidem como os de `npm run bots`, mas demoram como
// gente e, no Infiltrado, dizem uma palavra de verdade.
import { caraAoAcaso } from '../public/js/caras.js';
import { decidir } from '../scripts/cerebro.js';
import { atender } from '../server/conexao.js';

const NOMES = ['Beto', 'Carla', 'Duda', 'Edu', 'Fabi', 'Guga', 'Helô', 'Igor', 'Jú', 'Kaká', 'Lia'];
/** Segundos para pensar em cada fase, do mais rápido ao mais lento. */
const DEMORA = {
  INTRO: [0.6, 2.5], RESPONDER: [3, 9], FINAL_RESPONDER: [4, 11], ESCREVER: [4, 12], FRASE: [4, 12],
  DESENHAR: [8, 20], DESCREVER: [4, 12], PALAVRA: [1, 3], DICAS: [2.5, 4.5], VOTO: [5, 12], ALBUM: [0.8, 2.5],
};
const PADRAO = [2, 6];

const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];

/**
 * @param textos.palavras categoria -> palavras
 * @param textos.dicas palavra -> o que dá para dizer sobre ela
 * @param aoFalar recebe { apelido, cor, cara, dica } quando um bot dá a dica no Infiltrado
 */
export async function chamarBots({ salas, codigo, quantos, textos, aoFalar }) {
  const ditas = new Set();
  let rodada = null;

  /** Quem é infiltrado só sabe a categoria: chuta uma palavra dela e fala sobre essa. */
  function darDica({ partida, eu, modo }) {
    if (rodada !== `${partida} ${modo.rodada}`) {
      rodada = `${partida} ${modo.rodada}`;
      ditas.clear();
    }
    const palavra = modo.palavra ?? sortear(textos.palavras[modo.categoria]);
    const possiveis = textos.dicas[palavra];
    // Já disseram tudo? Repete mudando de assunto, como faria quem ficou sem ideia.
    const dica = possiveis.find((d) => !ditas.has(d))
      ?? sortear(textos.palavras[modo.categoria].flatMap((p) => textos.dicas[p]).filter((d) => !ditas.has(d)));
    ditas.add(dica);
    aoFalar({ apelido: eu.apelido, cor: eu.cor, cara: eu.cara, dica });
  }

  function criarBot() {
    const acoes = new Map();
    let estado = null;
    let pensando = false;
    const pedir = (evento, dados) => new Promise((responder) => { acoes.get(evento)(dados, responder); });

    async function jogar() {
      if (pensando) return;
      pensando = true;
      while (estado && decidir(estado)) {
        const [minimo, maximo] = DEMORA[estado.fase] ?? PADRAO;
        await new Promise((ok) => { setTimeout(ok, (minimo + Math.random() * (maximo - minimo)) * 1000); });
        const jogada = estado && decidir(estado); // a fase pode ter mudado enquanto pensava
        if (!jogada) break;
        if (jogada.acao === 'falei') darDica(estado);
        await pedir('jogador:agir', jogada);
      }
      pensando = false;
    }
    atender({
      on: (evento, acao) => acoes.set(evento, acao),
      emit(evento, dados) {
        if (evento === 'expulso') estado = null;
        if (evento !== 'estado') return;
        estado = dados;
        jogar();
      },
    }, salas);
    return { entrar: (apelido) => pedir('jogador:entrar', { codigo, apelido, cara: caraAoAcaso() }) };
  }

  const nomes = [...NOMES].sort(() => Math.random() - 0.5);
  for (let entraram = 0; entraram < quantos && nomes.length > 0;) {
    await new Promise((ok) => { setTimeout(ok, 500); });
    if ((await criarBot().entrar(nomes.pop())).ok) entraram += 1; // recusa só se o apelido já existe
  }
}
