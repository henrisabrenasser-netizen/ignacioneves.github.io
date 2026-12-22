// Demonstração: o servidor do jogo roda dentro da página, com a TV em cima, o celular
// embaixo e bots no lugar dos amigos. As telas e as regras são as mesmas do jogo de verdade.
import { rosto } from '../public/js/caras.js';
import { cor, el, letreiro } from '../public/js/comum.js';
import { decidir } from '../scripts/cerebro.js';
import { Baralho } from '../server/baralho.js';
import { atender } from '../server/conexao.js';
import { ARQUIVOS, montar } from '../server/conteudo.js';
import { Salas } from '../server/sala.js';
import { chamarBots } from './bots.js';

const BOTS = 5;

// O servidor chama `unref` nos relógios (coisa do Node). Aqui eles são só números.
Object.defineProperty(Number.prototype, 'unref', { value() {}, configurable: true });

const ler = async (nome) => (await fetch(`${nome}.json`)).json();
const [dicas, ...lidos] = await Promise.all([ler('demo/dicas'), ...ARQUIVOS.map((nome) => ler(`data/${nome}`))]);
const textos = Object.fromEntries(ARQUIVOS.map((nome, i) => [nome, lidos[i]]));
const salas = new Salas(new Baralho(montar(textos)));

const mesa = document.querySelector('#mesa');
const tv = document.querySelector('#tv');
const celular = document.querySelector('#celular');
const falas = document.querySelector('#falas');
const abertura = document.querySelector('#abertura');
const comecar = document.querySelector('#comecar');
const ampliar = document.querySelector('#ampliar');
let sala = null;

// --- Espaço na tela ---

let digitando = false;
let precisaDeEspaco = false;
let ultimoPasso = null;
let espera = null;
const telaBaixa = matchMedia('(max-height: 720px)');
function arrumar() { mesa.classList.toggle('sem-tv', digitando || precisaDeEspaco); }

/** A TV sai da frente quando o celular tem muito para mostrar, e volta logo depois. */
function acompanhar(estado) {
  const { fase, partida, passo } = estado;
  const minhaVez = fase !== 'ALBUM' && Boolean(decidir(estado));
  const cheias = ['DESENHAR', 'VOTO', ...(telaBaixa.matches ? ['INTRO', 'ESCOLHER', 'FINAL_VOTO'] : [])];
  precisaDeEspaco = minhaVez && cheias.includes(fase);
  arrumar();
  // Chegou a sua vez com a TV ampliada: volta para o celular.
  if (minhaVez && ultimoPasso !== `${partida} ${passo}`) {
    ultimoPasso = `${partida} ${passo}`;
    mudarTamanho(false);
  }
}

function teclado(aberto) {
  clearTimeout(espera);
  // Ao fechar, espera um pouco: se a tela pulasse já, o toque em "Enviar" erraria o botão.
  espera = setTimeout(() => { digitando = aberto; arrumar(); }, aberto ? 0 : 500);
}

/** O navegador só libera som num toque. O toque é aqui fora, então a TV é avisada na hora. */
function ligarSom() {
  try { tv.contentDocument.dispatchEvent(new Event('pointerdown')); } catch { /* fica sem som até tocarem na TV */ }
}

function mudarTamanho(grande) {
  mesa.classList.toggle('ampliada', grande);
  ampliar.textContent = grande ? 'Voltar ao celular' : 'Ampliar a TV';
}
ampliar.addEventListener('click', () => {
  mudarTamanho(!mesa.classList.contains('ampliada'));
  ligarSom();
});

// --- As dicas que os bots falam em voz alta, no Infiltrado ---

let rodadaDasFalas = null;
function atualizarFalas({ jogo, fase, partida, modo }) {
  const rodada = jogo === 'infiltrado' && ['DICAS', 'VOTO', 'CHUTE'].includes(fase) ? `${partida} ${modo.rodada}` : null;
  if (rodada === rodadaDasFalas) return;
  rodadaDasFalas = rodada;
  falas.replaceChildren();
  falas.hidden = rodada === null;
}
function aoFalar({ apelido, cor: indice, cara, dica }) {
  const fala = el('li', { style: cor({ cor: indice }) }, rosto({ cara }), el('span', {}, `${apelido}: `, el('strong', {}, dica)));
  falas.append(fala);
}

// --- Conexão com as duas telas ---

const convidar = async () => ({ recado: 'Escolha um apelido no celular desta página' });

function ligar(quadro, endereco, { aoResponder = () => {}, aoEmitir = () => {} } = {}) {
  const acoes = new Map();
  const enviar = (mensagem) => quadro.contentWindow?.postMessage({ resenha: true, ...mensagem }, '*');
  atender({
    on: (evento, acao) => acoes.set(evento, acao),
    emit(evento, dados) {
      aoEmitir(evento, dados);
      enviar({ tipo: 'evento', evento, dados });
    },
  }, salas, convidar);
  window.addEventListener('message', ({ source, data }) => {
    if (source !== quadro.contentWindow || !data?.resenha) return;
    if (data.tipo === 'pronto') enviar({ tipo: 'evento', evento: 'connect' });
    if (data.tipo === 'teclado') teclado(data.aberto);
    if (data.tipo === 'pedido') {
      acoes.get(data.evento)?.(data.dados, (resposta) => {
        enviar({ tipo: 'resposta', numero: data.numero, resposta });
        aoResponder(data.evento, resposta);
      });
    }
  });
  quadro.src = endereco;
}

let botsVieram = false;
ligar(tv, 'public/tv.html', {
  aoResponder(evento, { ok, codigo }) {
    if (evento !== 'tv:abrir' || !ok || sala) return;
    sala = salas.achar(codigo);
    ligar(celular, `public/jogar.html#sala=${codigo}`, {
      aoEmitir(nome, estado) {
        if (nome !== 'estado') return;
        acompanhar(estado);
        atualizarFalas(estado);
      },
      // Os bots chegam depois, para quem está com o celular na mão ser o anfitrião.
      aoResponder(nome, resposta) {
        if (nome !== 'jogador:entrar' || !resposta.ok || botsVieram) return;
        botsVieram = true;
        chamarBots({ salas, codigo, quantos: BOTS, textos: { palavras: textos.palavras, dicas }, aoFalar });
      },
    });
    comecar.disabled = false;
    comecar.textContent = 'Ligar a TV';
  },
});

abertura.querySelector('.titulo').replaceWith(letreiro());
comecar.addEventListener('click', () => {
  ligarSom();
  abertura.remove();
});

// Sair da página pausa a partida: ninguém perde a vez por causa de uma mensagem.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || !sala || sala.jogo.pausado || sala.jogo.prazo === null) return;
  sala.comandar(null, 'pausar', {});
});
