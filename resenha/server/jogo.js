// Regras do jogo: máquina de estados pura. Nada de rede, e quem chama informa
// que horas são (`agora`, em milissegundos).
import { pontuarDuelo, pontuarFinal, pontuarWo } from './pontuacao.js';

export const MIN_JOGADORES = 3;
export const MAX_JOGADORES = 12;
export const MAX_PESSOAS = 60;
export const MAX_APELIDO = 12;
export const MAX_RESPOSTA = 80;
export const VOTOS_NA_FINAL = 3;
const RODADAS = 2;

/** Duração de cada fase. LOBBY e PODIO não têm relógio: quem decide é a TV. */
export const TEMPOS = {
  RESPONDER: 90_000,
  DUELO_VOTO: 20_000,
  DUELO_RESULTADO: 10_000,
  PLACAR: 12_000,
  FINAL_RESPONDER: 90_000,
  FINAL_VOTO: 45_000,
};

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

/** "Zé", "ze" e "ZE" contam como o mesmo apelido. */
function chaveDoApelido(apelido) {
  return apelido.normalize('NFKD').replace(/[\p{M}\p{Cf}\s]/gu, '').toLowerCase();
}

function temAlgoVisivel(texto) {
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(texto);
}

function embaralhar(lista, aleatorio) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i -= 1) {
    const j = Math.floor(aleatorio() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

export class Jogo {
  fase = 'LOBBY';
  partida = 0; // conta as partidas da sala, para nada de uma se confundir com a outra
  rodada = 0;
  passo = 0; // muda a cada troca de fase

  /** Todas as pessoas da sala, por ordem de chegada: { id, apelido, cor, pontos, plateia }. */
  pessoas = [];

  /** Duelos da rodada: { id, prompt, autores, respostas, votos: Map(pessoa -> 0 ou 1), resultado }. */
  duelos = [];

  /** Rodada final: { prompt, respostas: Map(pessoa -> texto), opcoes, votos: Map(pessoa -> índices) }. */
  final = null;

  /** Hora em que a fase atual acaba, ou null se ela não tem relógio ou está em pausa. */
  prazo = null;

  #indice = -1;
  #restanteNaPausa = null;
  #sortearPrompt;
  #aleatorio;
  #tempos;

  /**
   * @param sortearPrompt função que recebe 'normal' ou 'final' e devolve um prompt ainda não usado
   */
  constructor({ sortearPrompt, aleatorio = Math.random, tempos = TEMPOS }) {
    this.#sortearPrompt = sortearPrompt;
    this.#aleatorio = aleatorio;
    this.#tempos = tempos;
  }

  // --- Consultas ---

  /** Quem joga (e não só vota). */
  get jogadores() {
    return this.pessoas.filter((pessoa) => !pessoa.plateia);
  }

  get duelo() {
    return this.duelos[this.#indice] ?? null;
  }

  get numeroDoDuelo() {
    return this.#indice + 1;
  }

  get pausado() {
    return this.#restanteNaPausa !== null;
  }

  get duracao() {
    return this.#tempos[this.fase] ?? null;
  }

  pessoa(id) {
    return this.pessoas.find((pessoa) => pessoa.id === id);
  }

  restante(agora) {
    if (this.pausado) return this.#restanteNaPausa;
    return this.prazo === null ? null : Math.max(0, this.prazo - agora);
  }

  /** Duelos que a pessoa ainda precisa responder, sempre na mesma ordem. */
  pendentes(pessoa) {
    return this.duelos.filter((duelo) => {
      const lado = duelo.autores.indexOf(pessoa);
      return lado !== -1 && duelo.respostas[lado] === null;
    });
  }

  /** Todos votam no duelo, menos os dois autores. */
  get votantesDoDuelo() {
    return this.pessoas.filter((pessoa) => !this.duelo.autores.includes(pessoa));
  }

  /** Na final vota quem tem pelo menos uma resposta de outra pessoa para escolher. */
  get votantesDaFinal() {
    return this.pessoas.filter((pessoa) => this.final.opcoes.some((autor) => autor !== pessoa));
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

  entrar(id, apelidoDigitado) {
    const apelido = limparTexto(apelidoDigitado);
    if (!temAlgoVisivel(apelido)) throw new ErroDeJogo('Escolha um apelido.');
    if (apelido.length > MAX_APELIDO) {
      throw new ErroDeJogo(`O apelido pode ter até ${MAX_APELIDO} letras.`);
    }
    const chave = chaveDoApelido(apelido);
    if (this.pessoas.some((outra) => chaveDoApelido(outra.apelido) === chave)) {
      throw new ErroDeJogo('Já tem alguém com esse apelido. Escolha outro.');
    }
    if (this.pessoas.length >= MAX_PESSOAS) throw new ErroDeJogo('A sala está cheia.');

    const pessoa = { id, apelido, cor: this.#corLivre(), pontos: 0, pontosAntes: 0, plateia: true };
    this.pessoas.push(pessoa);
    if (this.fase === 'LOBBY') this.#distribuirVagas();
    return pessoa;
  }

  /**
   * Tira alguém da sala. O que essa pessoa escreveu e ainda não apareceu na TV é
   * descartado, e o adversário ganha como se ela não tivesse respondido.
   */
  remover(id, agora) {
    const pessoa = this.pessoa(id);
    if (!pessoa) throw new ErroDeJogo('Essa pessoa já saiu.');
    this.pessoas = this.pessoas.filter((outra) => outra !== pessoa);

    if (this.fase === 'LOBBY') {
      this.#distribuirVagas();
      return;
    }
    if (this.fase === 'PODIO') return;
    if (this.jogadores.length < 2) {
      this.#voltarAoLobby();
      return;
    }
    for (const duelo of this.duelos.slice(this.#indice + 1)) {
      const lado = duelo.autores.indexOf(pessoa);
      if (lado !== -1) duelo.respostas[lado] = null;
    }
    if (this.fase === 'FINAL_RESPONDER') this.final.respostas.delete(pessoa);
    this.#avancarSeTodosForam(agora);
  }

  // --- Ações da TV ---

  comecar(agora) {
    this.#exigirFase('LOBBY');
    if (this.jogadores.length < MIN_JOGADORES) {
      throw new ErroDeJogo(`Precisa de pelo menos ${MIN_JOGADORES} jogadores.`);
    }
    this.partida += 1;
    this.#iniciarRodada(1, agora);
  }

  pausar(agora) {
    if (this.prazo === null) throw new ErroDeJogo('Não há relógio para pausar agora.');
    this.#restanteNaPausa = this.restante(agora);
    this.prazo = null;
  }

  continuar(agora) {
    if (!this.pausado) throw new ErroDeJogo('O jogo não está em pausa.');
    this.prazo = agora + this.#restanteNaPausa;
    this.#restanteNaPausa = null;
    this.#avancarSeTodosForam(agora); // alguém pode ter sido expulso durante a pausa
  }

  /**
   * Encerra a fase atual na hora, valendo o que já foi respondido ou votado.
   * `passoVisto` é a fase que estava na tela no clique: se ela já acabou sozinha,
   * o clique não pula a seguinte por engano.
   */
  pular(agora, passoVisto = this.passo) {
    if (this.duracao === null) throw new ErroDeJogo('Não há o que pular agora.');
    if (passoVisto === this.passo) this.#avancar(agora);
  }

  jogarDeNovo() {
    this.#exigirFase('PODIO');
    this.#voltarAoLobby();
  }

  /** Avança se o tempo da fase acabou. Devolve se algo mudou. */
  conferirRelogio(agora) {
    if (this.prazo === null || agora < this.prazo) return false;
    this.#avancar(agora);
    return true;
  }

  // --- Ações dos celulares ---

  responder(id, dueloId, texto, agora) {
    const pessoa = this.#exigirAcao(id, 'RESPONDER');
    const duelo = this.duelos.find((d) => d.id === dueloId);
    const lado = duelo?.autores.indexOf(pessoa) ?? -1;
    if (lado === -1) throw new ErroDeJogo('Essa pergunta não é sua.');
    if (duelo.respostas[lado] !== null) throw new ErroDeJogo('Você já respondeu essa.');
    duelo.respostas[lado] = this.#validarResposta(texto);
    this.#avancarSeTodosForam(agora);
  }

  votar(id, dueloId, opcao, agora) {
    const pessoa = this.#exigirAcao(id, 'DUELO_VOTO');
    if (this.duelo.id !== dueloId) throw new ErroDeJogo('Essa votação já acabou.');
    if (this.duelo.autores.includes(pessoa)) throw new ErroDeJogo('Você não vota no seu próprio duelo.');
    if (this.duelo.votos.has(pessoa)) throw new ErroDeJogo('Você já votou.');
    if (opcao !== 0 && opcao !== 1) throw new ErroDeJogo('Voto inválido.');
    this.duelo.votos.set(pessoa, opcao);
    this.#avancarSeTodosForam(agora);
  }

  responderFinal(id, texto, agora) {
    const pessoa = this.#exigirAcao(id, 'FINAL_RESPONDER');
    if (pessoa.plateia) throw new ErroDeJogo('A plateia só vota.');
    if (this.final.respostas.has(pessoa)) throw new ErroDeJogo('Você já respondeu.');
    this.final.respostas.set(pessoa, this.#validarResposta(texto));
    this.#avancarSeTodosForam(agora);
  }

  /** `escolhas` traz 3 índices de respostas. Pode repetir para dar mais de um voto à mesma. */
  votarFinal(id, escolhas, agora) {
    const pessoa = this.#exigirAcao(id, 'FINAL_VOTO');
    const { opcoes, votos } = this.final;
    if (votos.has(pessoa)) throw new ErroDeJogo('Você já votou.');
    if (!Array.isArray(escolhas) || escolhas.length !== VOTOS_NA_FINAL) {
      throw new ErroDeJogo(`Distribua os ${VOTOS_NA_FINAL} votos.`);
    }
    if (!escolhas.every((i) => Number.isInteger(i) && i >= 0 && i < opcoes.length)) {
      throw new ErroDeJogo('Voto inválido.');
    }
    if (escolhas.some((i) => opcoes[i] === pessoa)) throw new ErroDeJogo('Não vale votar em si.');
    votos.set(pessoa, [...escolhas]);
    this.#avancarSeTodosForam(agora);
  }

  // --- Andamento da partida ---

  #mudarFase(fase, agora) {
    this.fase = fase;
    this.passo += 1;
    this.#restanteNaPausa = null;
    this.prazo = this.duracao === null ? null : agora + this.duracao;
  }

  #avancar(agora) {
    switch (this.fase) {
      case 'RESPONDER':
      case 'DUELO_RESULTADO':
        this.#proximoDuelo(agora);
        break;
      case 'DUELO_VOTO':
        this.#apurarDuelo();
        this.#mudarFase('DUELO_RESULTADO', agora);
        break;
      case 'PLACAR':
        if (this.rodada < RODADAS) this.#iniciarRodada(this.rodada + 1, agora);
        else this.#iniciarFinal(agora);
        break;
      case 'FINAL_RESPONDER':
        this.final.opcoes = embaralhar(this.final.respostas.keys(), this.#aleatorio);
        if (this.votantesDaFinal.length === 0) this.#mudarFase('PODIO', agora);
        else this.#mudarFase('FINAL_VOTO', agora);
        break;
      case 'FINAL_VOTO':
        this.#apurarFinal();
        this.#mudarFase('PODIO', agora);
        break;
      default:
        throw new Error(`Não sei avançar a partir de ${this.fase}`);
    }
  }

  #avancarSeTodosForam(agora) {
    if (this.pausado) return;
    const acabou = {
      RESPONDER: () => this.jogadores.every((pessoa) => this.pendentes(pessoa).length === 0),
      DUELO_VOTO: () => this.votantesDoDuelo.every((pessoa) => this.duelo.votos.has(pessoa)),
      FINAL_RESPONDER: () => this.jogadores.every((pessoa) => this.final.respostas.has(pessoa)),
      FINAL_VOTO: () => this.votantesDaFinal.every((pessoa) => this.final.votos.has(pessoa)),
    }[this.fase];
    if (acabou?.()) this.#avancar(agora);
  }

  #guardarPontos() {
    for (const pessoa of this.pessoas) pessoa.pontosAntes = pessoa.pontos;
  }

  /**
   * Jogadores em círculo: o prompt `i` vai para os jogadores `i` e `i + 1`, e cada um
   * responde 2. Os duelos são embaralhados de novo antes de ir para a TV, senão dois
   * duelos seguidos teriam sempre um autor em comum e daria para adivinhar.
   */
  #iniciarRodada(rodada, agora) {
    this.rodada = rodada;
    this.#guardarPontos();
    this.#indice = -1;
    const circulo = embaralhar(this.jogadores, this.#aleatorio);
    const duelos = circulo.map((jogador, i) => {
      const autores = embaralhar([jogador, circulo[(i + 1) % circulo.length]], this.#aleatorio);
      return {
        prompt: this.#novoPrompt('normal', autores),
        autores,
        respostas: [null, null],
        votos: new Map(),
        resultado: null,
      };
    });
    this.duelos = embaralhar(duelos, this.#aleatorio)
      .map((duelo, i) => ({ id: `${this.partida}.${rodada}.${i + 1}`, ...duelo }));
    this.#mudarFase('RESPONDER', agora);
  }

  #proximoDuelo(agora) {
    this.#indice += 1;
    while (this.duelo && this.duelo.respostas.every((resposta) => resposta === null)) this.#indice += 1;

    if (!this.duelo) {
      this.#mudarFase('PLACAR', agora);
    } else if (this.duelo.respostas.includes(null) || this.votantesDoDuelo.length === 0) {
      this.#apurarDuelo();
      this.#mudarFase('DUELO_RESULTADO', agora);
    } else {
      this.#mudarFase('DUELO_VOTO', agora);
    }
  }

  #apurarDuelo() {
    const { autores, respostas, votos } = this.duelo;
    const contagem = [0, 0];
    for (const opcao of votos.values()) contagem[opcao] += 1;

    const wo = respostas.includes(null);
    const { pontos, unanimidade } = wo
      ? { pontos: pontuarWo(respostas.map((resposta) => resposta !== null)), unanimidade: false }
      : pontuarDuelo(contagem, this.rodada);
    this.duelo.resultado = { pontos, unanimidade, wo };
    autores.forEach((autor, i) => { autor.pontos += pontos[i]; });
  }

  #iniciarFinal(agora) {
    this.#guardarPontos();
    this.final = {
      prompt: this.#novoPrompt('final', []),
      respostas: new Map(),
      opcoes: [],
      votos: new Map(),
    };
    this.#mudarFase('FINAL_RESPONDER', agora);
  }

  #apurarFinal() {
    const { opcoes, votos } = this.final;
    const recebidos = opcoes.map(() => 0);
    for (const escolhas of votos.values()) for (const i of escolhas) recebidos[i] += 1;
    opcoes.forEach((autor, i) => { autor.pontos += pontuarFinal(recebidos[i]); });
  }

  #voltarAoLobby() {
    this.rodada = 0;
    this.duelos = [];
    this.final = null;
    this.#indice = -1;
    for (const pessoa of this.pessoas) {
      pessoa.pontos = 0;
      pessoa.pontosAntes = 0;
    }
    this.#distribuirVagas();
    this.#mudarFase('LOBBY', 0);
  }

  /** Troca {jogador} por alguém da sala, de preferência quem não vai responder. */
  #novoPrompt(tipo, autores) {
    const outros = this.jogadores.filter((pessoa) => !autores.includes(pessoa));
    const [citado] = embaralhar(outros.length > 0 ? outros : this.jogadores, this.#aleatorio);
    return this.#sortearPrompt(tipo).replaceAll('{jogador}', () => citado.apelido);
  }

  // --- Validação ---

  #exigirFase(fase) {
    if (this.fase !== fase) throw new ErroDeJogo('Não dá para fazer isso agora.');
  }

  #exigirAcao(id, fase) {
    this.#exigirFase(fase);
    if (this.pausado) throw new ErroDeJogo('O jogo está em pausa.');
    const pessoa = this.pessoa(id);
    if (!pessoa) throw new ErroDeJogo('Você não está nesta sala.');
    return pessoa;
  }

  #validarResposta(digitada) {
    const texto = limparTexto(digitada);
    if (!temAlgoVisivel(texto)) throw new ErroDeJogo('Escreva alguma coisa.');
    if (texto.length > MAX_RESPOSTA) {
      throw new ErroDeJogo(`A resposta pode ter até ${MAX_RESPOSTA} caracteres.`);
    }
    return texto;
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
