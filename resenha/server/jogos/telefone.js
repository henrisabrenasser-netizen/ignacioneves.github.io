// Telefone Rabiscado: telefone sem fio alternando texto e desenho. Cada pessoa começa
// um álbum, os álbuns rodam, e no fim a TV mostra no que cada frase virou.
//
// FRASE -> DESENHAR -> DESCREVER -> DESENHAR -> DESCREVER -> ALBUM, uma fase por página -> PODIO
import { LIMITES, LIMITE_DO_DESENHO, PINCEIS, TINTAS } from '../../public/js/catalogo.js';
import { ErroDeJogo, validarTexto } from '../texto.js';
import { Modo, contar, cracha, ids, premiar } from './modo.js';

export const MAX_FRASE = LIMITES.frase;
export const LADO = 1000; // o desenho é um quadrado de 1000 por 1000
const PONTOS_CURTIDA = 100;
const JOGADORES_PARA_CADEIA_LONGA = 5;
const TEMPO_NA_TV = { texto: 5_000, desenho: 7_500, fimDoAlbum: 3_000 };

/** Aceita só listas de números inteiros dentro do quadro: [tinta, pincel, x, y, x, y...]. */
export function validarDesenho(tracos) {
  if (!Array.isArray(tracos) || tracos.length === 0) throw new ErroDeJogo('Desenhe alguma coisa.');
  const invalido = new ErroDeJogo('O desenho não chegou direito. Tente enviar de novo.');
  if (tracos.length > LIMITE_DO_DESENHO.tracos) throw new ErroDeJogo('Desenho grande demais. Apague um pouco.');
  let numeros = 0;
  for (const traco of tracos) {
    if (!Array.isArray(traco) || traco.length < 4 || traco.length % 2 !== 0) throw invalido;
    numeros += traco.length;
    if (numeros > LIMITE_DO_DESENHO.numeros) throw new ErroDeJogo('Desenho grande demais. Apague um pouco.');
    const [tinta, pincel, ...pontos] = traco;
    const dentro = (n, limite) => Number.isInteger(n) && n >= 0 && n < limite;
    if (!dentro(tinta, TINTAS.length) || !dentro(pincel, PINCEIS.length)) throw invalido;
    if (!pontos.every((n) => dentro(n, LADO + 1))) throw invalido;
  }
  return tracos;
}

export class Telefone extends Modo {
  static id = 'telefone';
  static tempos = { FRASE: 45_000, DESENHAR: 80_000, DESCREVER: 45_000 };
  static acoes = { escrever: ['FRASE', 'DESCREVER'], desenhar: 'DESENHAR', curtir: 'ALBUM' };

  roda = []; // ordem em que os álbuns passam de mão
  etapas = [];
  etapa = 0;

  /** { dono, paginas: [{ autor, texto | tracos, curtidas: Set }] }. Página perdida tem texto e traços nulos. */
  albuns = [];

  /** Páginas que a TV vai mostrar, em ordem: { album, pagina }. */
  #roteiro = [];
  #naTv = 0;
  #sugestoes = new Map();
  #curtidasDesenho = new Map();
  #curtidasTexto = new Map();

  iniciar() {
    const { jogo } = this;
    this.roda = jogo.embaralhar(jogo.jogadores);
    this.etapas = this.roda.length >= JOGADORES_PARA_CADEIA_LONGA
      ? ['FRASE', 'DESENHAR', 'DESCREVER', 'DESENHAR', 'DESCREVER']
      : ['FRASE', 'DESENHAR', 'DESCREVER'];
    this.albuns = this.roda.map((dono) => ({ dono, paginas: [] }));
    for (const pessoa of this.roda) this.#sugestoes.set(pessoa, [1, 2, 3].map(() => jogo.sortear('frases')));
    jogo.mudarFase('FRASE');
  }

  avancar() {
    const { jogo } = this;
    if (jogo.fase === 'ALBUM') {
      this.#naTv += 1;
      this.#mostrarPagina();
      return;
    }
    this.albuns.forEach((album, i) => { album.paginas[this.etapa] ??= this.#paginaPerdida(i); });
    this.etapa += 1;
    if (this.etapa < this.etapas.length) {
      jogo.mudarFase(this.etapas[this.etapa]);
      return;
    }
    this.#roteiro = this.albuns.flatMap(({ paginas }, album) => (
      paginas.flatMap(({ texto, tracos }, pagina) => (texto || tracos ? [{ album, pagina }] : []))));
    this.#mostrarPagina();
  }

  faltam() {
    if (this.jogo.fase === 'ALBUM') return null;
    return this.jogo.jogadores.filter((p) => this.#albumCom(p) && !this.#paginaFeita(p));
  }

  // --- Quem está com o quê ---

  #indiceDoAlbumCom(pessoa) {
    const lugar = this.roda.indexOf(pessoa);
    if (lugar === -1) return -1;
    return (((lugar - this.etapa) % this.roda.length) + this.roda.length) % this.roda.length;
  }

  #albumCom(pessoa) {
    return this.albuns[this.#indiceDoAlbumCom(pessoa)];
  }

  #paginaFeita(pessoa) {
    return Boolean(this.#albumCom(pessoa)?.paginas[this.etapa]);
  }

  /** Ninguém preencheu a tempo. A primeira frase é escrita pelo jogo; o resto fica em branco. */
  #paginaPerdida(album) {
    const autor = this.roda[(album + this.etapa) % this.roda.length];
    const texto = this.etapa === 0 ? this.#sugestoes.get(autor)[0] : null;
    return { autor, texto, tracos: null, curtidas: new Set() };
  }

  /** O que a pessoa recebeu: a última frase do álbum, para desenhar... */
  #fraseRecebida(pessoa) {
    return this.#albumCom(pessoa).paginas.findLast(({ texto }) => texto)?.texto;
  }

  /** ...ou o desenho da página anterior, para descrever. */
  #desenhoRecebido(pessoa) {
    const album = this.#indiceDoAlbumCom(pessoa);
    if (album === -1) return null;
    return this.albuns[album].paginas[this.etapa - 1].tracos ? this.#chave(album, this.etapa - 1) : null;
  }

  #chave(album, pagina) {
    return `${this.jogo.partida}.${album}.${pagina}`;
  }

  // --- Ações ---

  #guardar(pessoa, conteudo) {
    const album = this.#albumCom(pessoa);
    if (!album) throw new ErroDeJogo('A plateia só curte.');
    if (album.paginas[this.etapa]) throw new ErroDeJogo('Você já mandou essa.');
    album.paginas[this.etapa] = { autor: pessoa, texto: null, tracos: null, ...conteudo, curtidas: new Set() };
  }

  escrever(pessoa, { texto }) {
    this.#guardar(pessoa, { texto: validarTexto(texto, MAX_FRASE) });
  }

  desenhar(pessoa, { tracos }) {
    this.#guardar(pessoa, { tracos: validarDesenho(tracos) });
  }

  curtir(pessoa, { pagina: chave }) {
    if (chave !== this.#chaveNaTv) throw new ErroDeJogo('Essa página já passou.');
    const { autor, curtidas, tracos } = this.#paginaNaTv;
    if (autor === pessoa) throw new ErroDeJogo('Não vale curtir a própria página.');
    if (curtidas.has(pessoa)) throw new ErroDeJogo('Você já curtiu essa.');
    curtidas.add(pessoa);
    autor.pontos += PONTOS_CURTIDA;
    contar(tracos ? this.#curtidasDesenho : this.#curtidasTexto, autor);
  }

  // --- Álbuns na TV ---

  get #posicao() {
    return this.#roteiro[this.#naTv];
  }

  get #paginaNaTv() {
    return this.albuns[this.#posicao.album].paginas[this.#posicao.pagina];
  }

  get #chaveNaTv() {
    return this.#chave(this.#posicao.album, this.#posicao.pagina);
  }

  #mostrarPagina() {
    if (!this.#posicao) {
      this.jogo.mudarFase('PODIO');
      return;
    }
    const ultimaDoAlbum = this.#roteiro[this.#naTv + 1]?.album !== this.#posicao.album;
    this.jogo.mudarFase('ALBUM', TEMPO_NA_TV[this.#paginaNaTv.tracos ? 'desenho' : 'texto']
      + (ultimaDoAlbum ? TEMPO_NA_TV.fimDoAlbum : 0));
  }

  /**
   * Os desenhos são grandes, então não vão no estado: a tela pede pela chave.
   * A TV só vê o que já foi mostrado, e o celular, só o que a pessoa vai descrever.
   */
  desenho(chave, pessoa) {
    const [, album, pagina] = String(chave).split('.').map(Number);
    const tracos = this.albuns[album]?.paginas[pagina]?.tracos;
    const liberado = pessoa
      ? this.jogo.fase === 'DESCREVER' && this.#desenhoRecebido(pessoa) === chave
      : this.jogo.fase === 'ALBUM'
        && this.#roteiro.findIndex((r) => this.#chave(r.album, r.pagina) === chave) <= this.#naTv;
    if (!tracos || !liberado || chave !== this.#chave(album, pagina)) throw new ErroDeJogo('Esse desenho não está disponível.');
    return tracos;
  }

  premios() {
    const { jogo } = this;
    const curtidas = (n) => `${n} curtidas`;
    return [
      ...premiar(jogo, 'Picasso da roda', this.#curtidasDesenho, (n) => `${curtidas(n)} nos desenhos`, 2),
      ...premiar(jogo, 'Legenda de ouro', this.#curtidasTexto, (n) => `${curtidas(n)} nas frases`, 2),
    ];
  }

  // --- Telas ---

  tv() {
    const { fase } = this.jogo;
    if (this.etapas.includes(fase)) {
      return { etapa: this.etapa + 1, total: this.etapas.length, esperando: ids(this.faltam()) };
    }
    if (fase !== 'ALBUM') return {};
    const { album, pagina: atual } = this.#posicao;
    const { dono, paginas } = this.albuns[album];
    return {
      album: album + 1,
      total: this.albuns.length,
      dono: cracha(dono),
      paginas: paginas.slice(0, atual + 1).flatMap(({ autor, texto, tracos, curtidas }, i) => (texto || tracos ? [{
        chave: this.#chave(album, i),
        texto,
        desenho: Boolean(tracos),
        autor: cracha(autor),
        curtidas: curtidas.size,
      }] : [])),
    };
  }

  celular(eu) {
    const { fase } = this.jogo;
    const comum = { etapa: this.etapa, chave: `${this.jogo.partida}.${this.etapa}` };
    if (this.etapas.includes(fase)) {
      if (!this.roda.includes(eu)) return { ...comum, feito: true };
      const feito = this.#paginaFeita(eu);
      if (fase === 'FRASE') return { ...comum, feito, sugestoes: this.#sugestoes.get(eu) };
      if (fase === 'DESENHAR') return { ...comum, feito, frase: this.#fraseRecebida(eu) };
      return { ...comum, feito, desenho: this.#desenhoRecebido(eu) };
    }
    if (fase !== 'ALBUM') return {};
    const { autor, texto, curtidas } = this.#paginaNaTv;
    return {
      pagina: {
        chave: this.#chaveNaTv, tipo: texto ? 'frase' : 'desenho', minha: autor === eu, curti: curtidas.has(eu),
      },
    };
  }
}
