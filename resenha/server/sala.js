// Salas: código, quem está conectado e o que cada tela pode ver.
import { randomInt, randomUUID } from 'node:crypto';
import { ErroDeJogo, Jogo, MIN_JOGADORES } from './jogo.js';

// Sem vogais (para não formar palavras) e sem letras fáceis de confundir.
const LETRAS = 'BCDFGHJKMNPQRSTVWXZ';
const TAMANHO_CODIGO = 4;
const MAX_SALAS = 100;
const VALIDADE_SALA_VAZIA = 2 * 60 * 60 * 1000;

/**
 * Uma conexão é qualquer objeto com `emit(evento, dados)`: o socket de verdade
 * no servidor, ou um objeto simples nos testes.
 */
export class Sala {
  chave = randomUUID(); // só a TV que criou a sala conhece
  faxina = null; // relógio que apaga a sala abandonada
  #tvs = new Set();
  #alarme = null;
  #porToken = new Map(); // token secreto do celular -> { id, conexoes }

  constructor(codigo, baralho, tempos) {
    this.codigo = codigo;
    this.jogo = new Jogo({ sortearPrompt: (tipo) => baralho.sortear(tipo), tempos });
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
  entrar(apelido, conexao) {
    const id = randomUUID().slice(0, 8);
    this.jogo.entrar(id, apelido);
    const token = randomUUID();
    this.#porToken.set(token, { id, conexoes: new Set([conexao]) });
    this.transmitir();
    return { id, token };
  }

  voltar(token, conexao) {
    const registro = this.#porToken.get(token);
    if (!registro) throw new ErroDeJogo('Você não está mais nesta sala. Entre de novo.');
    registro.conexoes.add(conexao);
    this.transmitir();
    return { id: registro.id };
  }

  desconectar(conexao) {
    this.#tvs.delete(conexao);
    for (const registro of this.#porToken.values()) registro.conexoes.delete(conexao);
    this.transmitir();
  }

  expulsar(id) {
    this.agir((jogo, agora) => jogo.remover(id, agora));
    const [token, registro] = [...this.#porToken].find(([, p]) => p.id === id);
    this.#porToken.delete(token);
    for (const conexao of registro.conexoes) conexao.emit('expulso');
  }

  // --- Partida ---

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

  // --- Telas ---
  // Regra de ouro: autoria só entra numa visão depois do voto (DUELO_RESULTADO e PODIO).
  // Antes disso, nem quem falta votar pode aparecer: por eliminação, sobrariam os autores.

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

  #conectado(id) {
    return [...this.#porToken.values()].some((p) => p.id === id && p.conexoes.size > 0);
  }

  #visaoComum(agora) {
    const { jogo } = this;
    return {
      codigo: this.codigo,
      partida: jogo.partida,
      fase: jogo.fase,
      rodada: jogo.rodada,
      restante: jogo.restante(agora),
      duracao: jogo.duracao,
      pausado: jogo.pausado,
    };
  }

  visaoTv(agora = Date.now()) {
    const { jogo } = this;
    const visao = {
      ...this.#visaoComum(agora),
      passo: jogo.passo,
      minimo: MIN_JOGADORES,
      pessoas: jogo.pessoas.map(({ id, apelido, cor, pontos, plateia }) => (
        { id, apelido, cor, pontos, plateia, conectado: this.#conectado(id) }
      )),
    };
    switch (jogo.fase) {
      case 'RESPONDER':
        visao.esperando = jogo.jogadores.filter((p) => jogo.pendentes(p).length > 0).map((p) => p.id);
        break;
      case 'DUELO_VOTO':
      case 'DUELO_RESULTADO':
        visao.duelo = {
          numero: jogo.numeroDoDuelo,
          total: jogo.duelos.length,
          prompt: jogo.duelo.prompt,
          respostas: jogo.duelo.respostas,
          votaram: jogo.duelo.votos.size,
          votantes: jogo.votantesDoDuelo.length,
        };
        if (jogo.fase === 'DUELO_RESULTADO') visao.duelo.resultado = resultadoDoDuelo(jogo.duelo);
        break;
      case 'PLACAR':
        visao.placar = placar(jogo);
        break;
      case 'FINAL_RESPONDER':
        visao.final = { prompt: jogo.final.prompt };
        visao.esperando = jogo.jogadores.filter((p) => !jogo.final.respostas.has(p)).map((p) => p.id);
        break;
      case 'FINAL_VOTO':
        visao.final = {
          prompt: jogo.final.prompt,
          respostas: jogo.final.opcoes.map((autor) => jogo.final.respostas.get(autor)),
          votaram: jogo.final.votos.size,
          votantes: jogo.votantesDaFinal.length,
        };
        break;
      case 'PODIO':
        visao.placar = placar(jogo);
        visao.final = { prompt: jogo.final.prompt, resultado: resultadoDaFinal(jogo.final) };
        break;
      default:
    }
    return visao;
  }

  visaoCelular(id, agora = Date.now()) {
    const { jogo } = this;
    const eu = jogo.pessoa(id);
    const visao = {
      ...this.#visaoComum(agora),
      eu: { apelido: eu.apelido, cor: eu.cor, pontos: eu.pontos, plateia: eu.plateia },
      totalJogadores: jogo.jogadores.length,
    };
    switch (jogo.fase) {
      case 'RESPONDER': {
        const minhas = jogo.duelos.filter((duelo) => duelo.autores.includes(eu));
        const [proxima] = jogo.pendentes(eu);
        visao.pergunta = proxima
          ? {
            id: proxima.id,
            prompt: proxima.prompt,
            numero: minhas.length - jogo.pendentes(eu).length + 1,
            total: minhas.length,
          }
          : null;
        break;
      }
      case 'DUELO_VOTO':
        visao.duelo = {
          id: jogo.duelo.id,
          prompt: jogo.duelo.prompt,
          respostas: jogo.duelo.respostas,
          souAutor: jogo.duelo.autores.includes(eu),
          meuVoto: jogo.duelo.votos.get(eu) ?? null,
        };
        break;
      case 'DUELO_RESULTADO': {
        const lado = jogo.duelo.autores.indexOf(eu);
        visao.duelo = {
          id: jogo.duelo.id,
          prompt: jogo.duelo.prompt,
          souAutor: lado !== -1,
          meusPontos: lado === -1 ? null : jogo.duelo.resultado.pontos[lado],
        };
        break;
      }
      case 'PLACAR':
      case 'PODIO':
        visao.colocacao = placar(jogo).find((linha) => linha.id === id) ?? null;
        break;
      case 'FINAL_RESPONDER':
        visao.final = { prompt: jogo.final.prompt, respondi: jogo.final.respostas.has(eu) };
        break;
      case 'FINAL_VOTO':
        visao.final = {
          prompt: jogo.final.prompt,
          respostas: jogo.final.opcoes.map((autor) => (
            { texto: jogo.final.respostas.get(autor), minha: autor === eu }
          )),
          podeVotar: jogo.votantesDaFinal.includes(eu),
          votei: jogo.final.votos.has(eu),
        };
        break;
      default:
    }
    return visao;
  }
}

const cracha = ({ apelido, cor }) => ({ apelido, cor });

function placar(jogo) {
  return jogo.classificacao().map(({ pessoa, pontos, ganho, posicao }) => (
    { id: pessoa.id, ...cracha(pessoa), pontos, ganho, posicao }
  ));
}

function resultadoDoDuelo({ autores, votos, resultado }) {
  const eleitores = [[], []];
  for (const [pessoa, opcao] of votos) eleitores[opcao].push(cracha(pessoa));
  return { ...resultado, autores: autores.map(cracha), eleitores };
}

/** Respostas da final, da mais votada para a menos votada. */
function resultadoDaFinal({ opcoes, respostas, votos }) {
  const escolhas = [...votos.values()].flat();
  return opcoes
    .map((autor, i) => ({
      texto: respostas.get(autor),
      autor: cracha(autor),
      votos: escolhas.filter((escolha) => escolha === i).length,
    }))
    .sort((a, b) => b.votos - a.votos);
}

/** Todas as salas abertas neste servidor. */
export class Salas {
  #salas = new Map();
  #baralho;
  #tempos;

  /** O baralho é um só para todas as salas: assim nada se repete na mesma noite. */
  constructor(baralho, tempos) {
    this.#baralho = baralho;
    this.#tempos = tempos;
  }

  criar() {
    if (this.#salas.size >= MAX_SALAS) throw new ErroDeJogo('Há salas demais abertas.');
    let codigo;
    do {
      codigo = Array.from({ length: TAMANHO_CODIGO }, () => LETRAS[randomInt(LETRAS.length)]).join('');
    } while (this.#salas.has(codigo));
    const sala = new Sala(codigo, this.#baralho, this.#tempos);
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
