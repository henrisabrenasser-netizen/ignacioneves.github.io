// Núcleo da partida: pessoas, relógio, pontos e troca de fases. As regras de cada
// jogo ficam em `jogos/`. Aqui não há rede, e quem chama informa que horas são
// (`agora`, em milissegundos).
import { randomInt } from 'node:crypto';
import { LIMITES, PARTES_DA_CARA, jogoPorId } from '../public/js/catalogo.js';
import { MODOS } from './jogos/index.js';
import { ErroDeJogo, limparTexto, semEnfeite, temAlgoVisivel } from './texto.js';

export { ErroDeJogo };

export const MAX_JOGADORES = 12;
export const MAX_PESSOAS = 60;
export const MAX_APELIDO = LIMITES.apelido;
const TEMPO_INTRO = 30_000;
/** Se só falta quem está sem conexão, o relógio encurta para isto. */
export const PRESSA = 12_000;

function validarCara(cara) {
  return Object.values(PARTES_DA_CARA).map((opcoes, i) => {
    const parte = Array.isArray(cara) ? cara[i] : null;
    return Number.isInteger(parte) && parte >= 0 && parte < opcoes ? parte : randomInt(opcoes);
  });
}

export class Jogo {
  fase = 'LOBBY';
  passo = 0; // muda a cada troca de fase
  partida = 0; // conta as partidas da sala, para nada de uma se confundir com a outra
  escolhido = 'na-lata';

  /** Jogo em andamento: um objeto de uma das classes de `jogos/`, ou null no menu. */
  modo = null;

  /**
   * Todas as pessoas da sala, por ordem de chegada:
   * { id, apelido, cor, cara, pontos, plateia, ausente, coroas }.
   */
  pessoas = [];

  /** Hora em que a fase atual acaba, ou null se ela não tem relógio ou está em pausa. */
  prazo = null;
  duracao = null;

  #agora = 0;
  #restanteNaPausa = null;
  #entenderam = new Set();
  #baralho;
  #aleatorio;
  #velocidade;

  /**
   * @param baralho objeto com `sortear(monte)`, que devolve algo ainda não usado
   * @param velocidade 20 faz tudo durar 20 vezes menos (só para testes)
   */
  constructor({ baralho, aleatorio = Math.random, velocidade = 1 }) {
    this.#baralho = baralho;
    this.#aleatorio = aleatorio;
    this.#velocidade = velocidade;
  }

  // --- Consultas ---

  /** Quem joga (e não só vota). */
  get jogadores() {
    return this.pessoas.filter((pessoa) => !pessoa.plateia);
  }

  /** Quem manda na partida pelo celular: a primeira pessoa a chegar que esteja conectada. */
  get anfitriao() {
    return this.pessoas.find((pessoa) => !pessoa.ausente) ?? null;
  }

  get pausado() {
    return this.#restanteNaPausa !== null;
  }

  pessoa(id) {
    return this.pessoas.find((pessoa) => pessoa.id === id);
  }

  restante(agora) {
    if (this.pausado) return this.#restanteNaPausa;
    return this.prazo === null ? null : Math.max(0, this.prazo - agora);
  }

  /** Quem ainda não tocou em "Entendi" na tela de regras. */
  get lendoRegras() {
    return this.jogadores.filter((pessoa) => !this.#entenderam.has(pessoa));
  }

  /** Jogadores do primeiro ao último. Quem empata divide a posição. */
  classificacao() {
    return this.jogadores
      .map((pessoa) => ({
        pessoa,
        pontos: pessoa.pontos,
        ganho: pessoa.pontos - pessoa.pontosAntes,
        posicao: 1 + this.jogadores.filter((outra) => outra.pontos > pessoa.pontos).length,
      }))
      .sort((a, b) => a.posicao - b.posicao);
  }

  // --- Entrada e saída ---

  entrar(id, apelidoDigitado, cara) {
    const apelido = limparTexto(apelidoDigitado);
    if (!temAlgoVisivel(apelido)) throw new ErroDeJogo('Escolha um apelido.');
    if (apelido.length > MAX_APELIDO) {
      throw new ErroDeJogo(`O apelido pode ter até ${MAX_APELIDO} letras.`);
    }
    const chave = semEnfeite(apelido);
    if (this.pessoas.some((outra) => semEnfeite(outra.apelido) === chave)) {
      throw new ErroDeJogo('Já tem alguém com esse apelido. Escolha outro.');
    }
    if (this.pessoas.length >= MAX_PESSOAS) throw new ErroDeJogo('A sala está cheia.');

    const pessoa = {
      id,
      apelido,
      cor: this.#corLivre(),
      cara: validarCara(cara),
      pontos: 0,
      pontosAntes: 0, // no começo da rodada, para o placar mostrar quanto a pessoa ganhou
      pontosVistos: 0, // o que o celular pode mostrar sem estragar a revelação da TV
      coroas: 0, // partidas vencidas nesta sala
      plateia: true,
      ausente: false,
    };
    this.pessoas.push(pessoa);
    if (this.fase === 'LOBBY') this.#distribuirVagas();
    return pessoa;
  }

  mudarCara(id, cara) {
    const pessoa = this.pessoa(id);
    if (pessoa) pessoa.cara = validarCara(cara);
  }

  /** Marca quem ficou um tempo sem conexão. Essa pessoa deixa de segurar o jogo. */
  ausentar(id, ausente, agora) {
    this.#agora = agora;
    const pessoa = this.pessoa(id);
    if (!pessoa) return;
    pessoa.ausente = ausente;
    this.#conferirFaltantes();
  }

  remover(id, agora) {
    this.#agora = agora;
    const pessoa = this.pessoa(id);
    if (!pessoa) throw new ErroDeJogo('Essa pessoa já saiu.');
    this.pessoas = this.pessoas.filter((outra) => outra !== pessoa);

    if (this.fase === 'LOBBY') {
      this.#distribuirVagas();
      return;
    }
    if (this.fase === 'PODIO') return;
    if (this.jogadores.length < jogoPorId(this.modo.id).minimo - 1) {
      this.#abrirMenu();
      return;
    }
    if (!pessoa.plateia && this.fase !== 'INTRO') this.modo.remover(pessoa);
    this.#conferirFaltantes();
  }

  // --- Comandos do anfitrião ---

  escolher(id) {
    this.#exigirFase('LOBBY');
    if (!jogoPorId(id)) throw new ErroDeJogo('Esse jogo não existe.');
    this.escolhido = id;
  }

  /** Começa o jogo escolhido, do menu ou direto do pódio. */
  comecar(agora) {
    if (this.fase !== 'PODIO') this.#exigirFase('LOBBY');
    const { minimo, nome } = jogoPorId(this.escolhido);
    if (this.pessoas.length < minimo) {
      throw new ErroDeJogo(`${nome} precisa de pelo menos ${minimo} pessoas.`);
    }
    this.#agora = agora;
    if (this.fase === 'PODIO') this.#abrirMenu();
    this.partida += 1;
    this.modo = new MODOS[this.escolhido](this);
    this.#entenderam.clear();
    this.mudarFase('INTRO', TEMPO_INTRO);
  }

  pausar(agora) {
    if (this.prazo === null) throw new ErroDeJogo('Não há relógio para pausar agora.');
    this.#restanteNaPausa = this.restante(agora);
    this.prazo = null;
  }

  continuar(agora) {
    if (!this.pausado) throw new ErroDeJogo('O jogo não está em pausa.');
    this.#agora = agora;
    this.prazo = agora + this.#restanteNaPausa;
    this.#restanteNaPausa = null;
    this.#conferirFaltantes(); // alguém pode ter sido expulso durante a pausa
  }

  /**
   * Encerra a fase atual na hora, valendo o que já foi respondido ou votado.
   * `passoVisto` é a fase que estava na tela no clique: se ela já acabou sozinha,
   * o clique não pula a seguinte por engano.
   */
  pular(agora, passoVisto = this.passo) {
    if (this.duracao === null) throw new ErroDeJogo('Não há o que pular agora.');
    this.#agora = agora;
    if (passoVisto === this.passo) this.#avancar();
  }

  /** Volta ao menu, no pódio ou abandonando a partida no meio. */
  abrirMenu(agora) {
    if (this.fase === 'LOBBY') throw new ErroDeJogo('O menu já está aberto.');
    this.#agora = agora;
    this.#abrirMenu();
  }

  /** Avança se o tempo da fase acabou. Devolve se algo mudou. */
  conferirRelogio(agora) {
    if (this.prazo === null || agora < this.prazo) return false;
    this.#agora = agora;
    this.#avancar();
    return true;
  }

  // --- Ações dos celulares ---

  /** Repassa ao jogo atual a ação de uma pessoa, depois de conferir se ela vale agora. */
  agir(id, acao, dados, agora) {
    const pessoa = this.pessoa(id);
    if (!pessoa) throw new ErroDeJogo('Você não está nesta sala.');
    const acoes = this.fase === 'INTRO' ? { entendi: 'INTRO' } : this.modo?.constructor.acoes ?? {};
    const fases = Object.hasOwn(acoes, acao) ? [acoes[acao]].flat() : [];
    if (!fases.includes(this.fase)) throw new ErroDeJogo('Não dá para fazer isso agora.');
    if (this.pausado) throw new ErroDeJogo('O jogo está em pausa.');
    this.#agora = agora;
    if (acao === 'entendi') this.#entenderam.add(pessoa);
    else this.modo[acao](pessoa, dados ?? {});
    this.#conferirFaltantes();
  }

  // --- Serviços para os jogos ---

  mudarFase(fase, duracao = this.modo?.constructor.tempos[fase] ?? null) {
    this.fase = fase;
    this.passo += 1;
    this.duracao = duracao === null ? null : duracao / this.#velocidade;
    this.#restanteNaPausa = null;
    this.prazo = this.duracao === null ? null : this.#agora + this.duracao;
    if (fase === 'PODIO') this.#coroar();
    if (!this.modo?.constructor.suspense.includes(fase)) {
      for (const pessoa of this.pessoas) pessoa.pontosVistos = pessoa.pontos;
    }
  }

  /** Marca o começo de uma rodada, para o placar saber quanto cada um ganhou nela. */
  guardarPontos() {
    for (const pessoa of this.pessoas) pessoa.pontosAntes = pessoa.pontos;
  }

  sortear(monte) {
    return this.#baralho.sortear(monte);
  }

  embaralhar(lista) {
    const copia = [...lista];
    for (let i = copia.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.#aleatorio() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }

  // --- Andamento ---

  #avancar() {
    if (this.fase === 'INTRO') this.modo.iniciar();
    else this.modo.avancar();
  }

  /**
   * Avança assim que todos agiram. Se só falta quem está sem conexão, encurta o
   * relógio em vez de avançar: o celular pode só ter bloqueado a tela.
   */
  #conferirFaltantes() {
    if (this.pausado || !this.modo || this.fase === 'PODIO') return;
    const faltam = this.fase === 'INTRO' ? this.lendoRegras : this.modo.faltam();
    if (!faltam) return;
    if (faltam.length === 0) {
      this.#avancar();
    } else if (faltam.every((p) => p.ausente) && this.pessoas.some((p) => !p.ausente)) {
      this.prazo = Math.min(this.prazo, this.#agora + PRESSA / this.#velocidade);
    }
  }

  #coroar() {
    for (const { pessoa, posicao, pontos } of this.classificacao()) {
      if (posicao === 1 && pontos > 0) pessoa.coroas += 1;
    }
  }

  #abrirMenu() {
    this.modo = null;
    for (const pessoa of this.pessoas) Object.assign(pessoa, { pontos: 0, pontosAntes: 0 });
    this.#distribuirVagas();
    this.mudarFase('LOBBY', null);
  }

  #exigirFase(fase) {
    if (this.fase !== fase) throw new ErroDeJogo('Não dá para fazer isso agora.');
  }

  /** Menor número de cor que ninguém está usando. A tela decide qual cor é cada número. */
  #corLivre() {
    let cor = 0;
    while (this.pessoas.some((pessoa) => pessoa.cor === cor)) cor += 1;
    return cor;
  }

  /** As primeiras 12 pessoas a chegar jogam; o resto é plateia. */
  #distribuirVagas() {
    this.pessoas.forEach((pessoa, i) => { pessoa.plateia = i >= MAX_JOGADORES; });
  }
}
