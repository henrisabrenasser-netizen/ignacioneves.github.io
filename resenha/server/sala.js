// Salas: código, quem está conectado e o que chega a cada tela.
import { randomInt, randomUUID } from 'node:crypto';
import { REACOES } from '../public/js/catalogo.js';
import { ErroDeJogo, Jogo } from './jogo.js';
import { cracha, ids } from './jogos/modo.js';

// Sem vogais (para não formar palavras) e sem letras fáceis de confundir.
const LETRAS = 'BCDFGHJKMNPQRSTVWXZ';
const TAMANHO_CODIGO = 4;
const MAX_SALAS = 100;
const VALIDADE_SALA_VAZIA = 2 * 60 * 60 * 1000;
/** Sem conexão por este tempo, a pessoa deixa de segurar o jogo. */
const TOLERANCIA_AUSENTE = 20_000;
const INTERVALO_REACAO = 350;

/**
 * O que o anfitrião pode fazer, pela TV ou pelo próprio celular.
 * `expulsar` também é um comando, mas mexe na sala inteira (veja `comandar`).
 */
const COMANDOS = {
  escolher: (jogo, agora, { jogo: id }) => jogo.escolher(id),
  comecar: (jogo, agora) => jogo.comecar(agora),
  pausar: (jogo, agora) => jogo.pausar(agora),
  continuar: (jogo, agora) => jogo.continuar(agora),
  pular: (jogo, agora, { passo }) => jogo.pular(agora, passo),
  menu: (jogo, agora) => jogo.abrirMenu(agora),
};

/**
 * Uma conexão é qualquer objeto com `emit(evento, dados)`: o socket de verdade
 * no servidor, ou um objeto simples nos testes.
 */
export class Sala {
  chave = randomUUID(); // só a TV que criou a sala conhece
  faxina = null; // relógio que apaga a sala abandonada
  #tvs = new Set();
  #alarme = null;
  #velocidade;
  /** token secreto do celular -> { id, conexoes, ausencia, ultimaReacao } */
  #porToken = new Map();

  constructor(codigo, baralho, velocidade = 1) {
    this.codigo = codigo;
    this.#velocidade = velocidade;
    this.jogo = new Jogo({ baralho, velocidade });
  }

  get vazia() {
    return this.#tvs.size === 0 && [...this.#porToken.values()].every((p) => p.conexoes.size === 0);
  }

  // --- Conexões ---

  conectarTv(conexao) {
    this.#tvs.add(conexao);
    this.transmitir();
  }

  /** Coloca alguém novo na sala e devolve o token que o celular guarda para voltar. */
  entrar(apelido, conexao, cara) {
    const id = randomUUID().slice(0, 8);
    this.jogo.entrar(id, apelido, cara);
    const token = randomUUID();
    this.#porToken.set(token, { id, conexoes: new Set([conexao]), ausencia: null, ultimaReacao: 0 });
    this.transmitir();
    return { id, token };
  }

  voltar(token, conexao) {
    const registro = this.#porToken.get(token);
    if (!registro) throw new ErroDeJogo('Você não está mais nesta sala. Entre de novo.');
    registro.conexoes.add(conexao);
    clearTimeout(registro.ausencia);
    this.agir((jogo, agora) => jogo.ausentar(registro.id, false, agora));
    return { id: registro.id };
  }

  desconectar(conexao) {
    this.#tvs.delete(conexao);
    for (const registro of this.#porToken.values()) {
      if (!registro.conexoes.delete(conexao) || registro.conexoes.size > 0) continue;
      clearTimeout(registro.ausencia);
      registro.ausencia = setTimeout(() => {
        this.agir((jogo, agora) => jogo.ausentar(registro.id, true, agora));
      }, TOLERANCIA_AUSENTE / this.#velocidade);
      registro.ausencia.unref();
    }
    this.transmitir();
  }

  #expulsar(id) {
    this.agir((jogo, agora) => jogo.remover(id, agora));
    const [token, registro] = [...this.#porToken].find(([, p]) => p.id === id);
    this.#porToken.delete(token);
    clearTimeout(registro.ausencia);
    for (const conexao of registro.conexoes) conexao.emit('expulso');
  }

  // --- Partida ---

  /** `quem` é o id do celular que mandou, ou null se foi a TV. */
  comandar(quem, comando, dados) {
    if (quem !== null && this.jogo.anfitriao?.id !== quem) {
      throw new ErroDeJogo('Só o anfitrião ou a TV pode fazer isso.');
    }
    if (comando === 'expulsar') {
      this.#expulsar(dados.id);
      return;
    }
    if (!Object.hasOwn(COMANDOS, comando)) throw new ErroDeJogo('Comando desconhecido.');
    this.agir((jogo, agora) => COMANDOS[comando](jogo, agora, dados));
  }

  /** Aplica uma ação ao jogo, acerta o despertador da fase e atualiza todas as telas. */
  agir(acao) {
    acao(this.jogo, Date.now());
    clearTimeout(this.#alarme);
    if (this.jogo.prazo !== null) {
      this.#alarme = setTimeout(
        () => this.agir((jogo, agora) => jogo.conferirRelogio(agora)),
        Math.max(0, this.jogo.prazo - Date.now()),
      );
      this.#alarme.unref(); // uma partida aberta não impede o servidor de fechar
    }
    this.transmitir();
  }

  /** Emoji que sobe na TV, sem dizer de quem é. Rápido demais, é ignorado. */
  reagir(id, qual, agora = Date.now()) {
    const registro = [...this.#porToken.values()].find((p) => p.id === id);
    if (!registro || !Number.isInteger(qual) || !REACOES[qual]) throw new ErroDeJogo('Reação inválida.');
    if (agora - registro.ultimaReacao < INTERVALO_REACAO) return;
    registro.ultimaReacao = agora;
    for (const tv of this.#tvs) tv.emit('reacao', { qual });
  }

  /** Desenho do Telefone Rabiscado, pedido à parte. `id` é null para a TV. */
  desenho(id, chave) {
    const { modo } = this.jogo;
    if (!modo?.desenho) throw new ErroDeJogo('Esse desenho não está disponível.');
    return modo.desenho(chave, id === null ? null : this.jogo.pessoa(id));
  }

  // --- Telas ---
  // Regra de ouro: autoria e segredos só entram numa visão depois da revelação. Cada
  // jogo cuida da própria parte, em `tv()` e `celular()`.

  transmitir() {
    const agora = Date.now();
    const paraTv = this.#tvs.size > 0 ? this.visaoTv(agora) : null;
    for (const tv of this.#tvs) tv.emit('estado', paraTv);
    for (const { id, conexoes } of this.#porToken.values()) {
      if (conexoes.size === 0 || !this.jogo.pessoa(id)) continue;
      const visao = this.visaoCelular(id, agora);
      for (const conexao of conexoes) conexao.emit('estado', visao);
    }
  }

  #pessoas() {
    const conectados = new Set([...this.#porToken.values()].filter((p) => p.conexoes.size > 0).map((p) => p.id));
    return this.jogo.pessoas.map((pessoa) => ({
      ...cracha(pessoa),
      plateia: pessoa.plateia,
      coroas: pessoa.coroas,
      conectado: conectados.has(pessoa.id),
      anfitriao: pessoa === this.jogo.anfitriao,
    }));
  }

  #visaoComum(agora) {
    const { jogo } = this;
    return {
      codigo: this.codigo,
      jogo: jogo.escolhido,
      partida: jogo.partida,
      fase: jogo.fase,
      passo: jogo.passo,
      restante: jogo.restante(agora),
      duracao: jogo.duracao,
      pausado: jogo.pausado,
      totalJogadores: jogo.jogadores.length,
    };
  }

  visaoTv(agora = Date.now()) {
    const { jogo } = this;
    const visao = { ...this.#visaoComum(agora), pessoas: this.#pessoas(), modo: jogo.modo?.tv() ?? null };
    if (jogo.fase === 'INTRO') visao.esperando = ids(jogo.lendoRegras);
    if (jogo.fase === 'PLACAR' || jogo.fase === 'PODIO') visao.placar = placar(jogo);
    if (jogo.fase === 'PODIO') visao.premios = jogo.modo.premios();
    return visao;
  }

  visaoCelular(id, agora = Date.now()) {
    const { jogo } = this;
    const eu = jogo.pessoa(id);
    const mando = eu === jogo.anfitriao;
    const visao = {
      ...this.#visaoComum(agora),
      eu: { ...cracha(eu), pontos: eu.pontosVistos, plateia: eu.plateia, coroas: eu.coroas, anfitriao: mando },
      anfitriao: jogo.anfitriao?.apelido ?? null,
      modo: jogo.modo?.celular(eu) ?? null,
    };
    if (mando) visao.pessoas = this.#pessoas();
    if (jogo.fase === 'INTRO') visao.entendi = !jogo.lendoRegras.includes(eu);
    if (jogo.fase === 'PLACAR' || jogo.fase === 'PODIO') {
      visao.colocacao = placar(jogo).find((linha) => linha.id === id) ?? null;
    }
    return visao;
  }
}

function placar(jogo) {
  return jogo.classificacao().map(({ pessoa, pontos, ganho, posicao }) => (
    { ...cracha(pessoa), pontos, ganho, posicao }
  ));
}

/** Todas as salas abertas neste servidor. */
export class Salas {
  #salas = new Map();
  #baralho;
  #velocidade;

  /** O baralho é um só para todas as salas: assim nada se repete na mesma noite. */
  constructor(baralho, velocidade = 1) {
    this.#baralho = baralho;
    this.#velocidade = velocidade;
  }

  criar() {
    if (this.#salas.size >= MAX_SALAS) throw new ErroDeJogo('Há salas demais abertas.');
    let codigo;
    do {
      codigo = Array.from({ length: TAMANHO_CODIGO }, () => LETRAS[randomInt(LETRAS.length)]).join('');
    } while (this.#salas.has(codigo));
    const sala = new Sala(codigo, this.#baralho, this.#velocidade);
    this.#salas.set(codigo, sala);
    return sala;
  }

  achar(codigo) {
    const sala = this.#salas.get(typeof codigo === 'string' ? codigo.trim().toUpperCase() : '');
    if (!sala) throw new ErroDeJogo('Não achei essa sala. Confira o código na TV.');
    return sala;
  }

  /** A TV que recarregou volta para a sala dela; as outras ganham uma sala nova. */
  abrirNaTv({ codigo, chave }) {
    const sala = typeof codigo === 'string' ? this.#salas.get(codigo) : undefined;
    return sala && sala.chave === chave ? sala : this.criar();
  }

  /** Apaga a sala se ela continuar vazia por muito tempo. */
  apagarSeAbandonada(sala) {
    if (!sala.vazia) return;
    clearTimeout(sala.faxina);
    sala.faxina = setTimeout(() => {
      if (sala.vazia) this.#salas.delete(sala.codigo);
    }, VALIDADE_SALA_VAZIA);
    sala.faxina.unref();
  }
}
