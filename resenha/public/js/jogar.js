// A tela do celular: entrada, sala, regras, placar, pódio e os comandos do anfitrião.
// O que é de cada jogo está em `celular/`.
import { JOGOS, LIMITES, jogoPorId } from './catalogo.js';
import { simbolo } from './caras.js';
import { cao } from './celular/cao.js';
import { infiltrado } from './celular/infiltrado.js';
import { naLata } from './celular/na-lata.js';
import { agir, campoDeErro, montadorDeCara, relogio, socket, telaRecado } from './celular/pecas.js';
import { suaCara } from './celular/sua-cara.js';
import { telefone } from './celular/telefone.js';
import { carinha, criarRelogio, el, etiqueta, letreiro, memoria, numero, palco, pedir } from './comum.js';

const TELAS = { 'na-lata': naLata, cao, infiltrado, 'sua-cara': suaCara, telefone };
const ESPERA_DO_PODIO = 5_500; // para o celular não contar o final antes da TV

const principal = document.querySelector('main');
const pausa = document.querySelector('#pausa');
const rodape = document.querySelector('#eu');
const aviso = document.querySelector('#aviso');
const menu = document.querySelector('#menu');
const cena = palco(principal);
const contagem = criarRelogio((falta, parte) => cena.tique(parte, falta));
// O QR usa `?sala=`; a demonstração, `#sala=`.
let codigoDoLink = new URLSearchParams(location.search || location.hash.slice(1)).get('sala')?.trim().toUpperCase() ?? '';

// { codigo, token, apelido, cara }: é com isso que o celular volta depois de recarregar.
let sessao = memoria.ler('resenha.jogador');
let ultimoEstado = null;

async function comandar(comando, dados = {}) {
  const resposta = await pedir(socket, 'comandar', { comando, ...dados });
  aviso.textContent = resposta.ok ? '' : resposta.erro;
  if (!resposta.ok) setTimeout(() => { if (socket.connected) aviso.textContent = ''; }, 3000);
}

// --- Entrada ---

function telaEntrar({ mensagem = '' }) {
  const codigo = el('input', {
    id: 'codigo', name: 'codigo', required: true, maxlength: 4, minlength: 4, value: codigoDoLink,
    autocapitalize: 'characters', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
  });
  const apelido = el('input', {
    id: 'apelido', name: 'apelido', required: true, maxlength: LIMITES.apelido, value: sessao?.apelido ?? '',
    autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go',
  });
  const montador = montadorDeCara({ cor: 2, cara: sessao?.cara });
  const erro = campoDeErro(mensagem);
  const botao = el('button', { type: 'submit', class: 'principal folha' }, 'Entrar');

  // Quem veio pelo QR já tem o código: não precisa ver o campo.
  const campoDoCodigo = el('div', { class: 'campo' }, el('label', { for: 'codigo' }, 'Código da sala'), codigo);
  const salaDoLink = el('p', { class: 'sala-do-link' }, 'Sala ', el('strong', {}, codigoDoLink),
    el('button', { type: 'button', onclick: () => pedirCodigo() }, 'trocar'));
  function pedirCodigo() {
    campoDoCodigo.hidden = false;
    salaDoLink.hidden = true;
  }
  campoDoCodigo.hidden = codigoDoLink.length === 4;
  salaDoLink.hidden = !campoDoCodigo.hidden;

  async function entrar(evento) {
    evento.preventDefault();
    botao.disabled = true;
    erro.textContent = '';
    const { cara } = montador;
    const resposta = await pedir(socket, 'jogador:entrar', { codigo: codigo.value, apelido: apelido.value, cara });
    botao.disabled = false;
    if (!resposta.ok) {
      erro.textContent = resposta.erro;
      if (/sala/.test(resposta.erro)) pedirCodigo();
      return;
    }
    sessao = { codigo: resposta.codigo, token: resposta.token, apelido: apelido.value.trim(), cara };
    memoria.gravar('resenha.jogador', sessao);
    // O endereço passa a apontar para a sala em que a pessoa entrou de fato.
    codigoDoLink = sessao.codigo;
    history.replaceState(null, '', `?sala=${sessao.codigo}`);
    if (ultimoEstado) desenhar(ultimoEstado);
  }

  return {
    no: el('form', { class: 'entrar', onsubmit: entrar },
      letreiro(),
      salaDoLink,
      campoDoCodigo,
      el('div', { class: 'campo' }, el('label', { for: 'apelido' }, 'Seu apelido'), apelido),
      montador.no,
      erro,
      botao),
  };
}

// --- Telas de todos os jogos ---

function telaLobby({ eu }) {
  const situacao = el('p');
  let envio = null;
  const montador = montadorDeCara({
    cor: eu.cor,
    cara: eu.cara,
    aoMudar(cara) { // espera a pessoa parar de trocar antes de avisar a sala
      clearTimeout(envio);
      envio = setTimeout(() => {
        pedir(socket, 'jogador:cara', { cara });
        sessao = { ...sessao, cara };
        memoria.gravar('resenha.jogador', sessao);
      }, 300);
    },
  });
  const comecar = el('button', { type: 'button', class: 'principal folha', onclick: () => comandar('comecar') });
  const cartazes = new Map(JOGOS.map(({ id, nome, chamada }) => [id,
    el('button', { type: 'button', class: `jogo folha tema-${id}`, onclick: () => comandar('escolher', { jogo: id }) },
      simbolo(id), el('span', {}, el('strong', {}, nome), el('small', {}, chamada)))]));
  const comando = el('div', { class: 'comando' }, el('h2', {}, 'Você manda: qual jogo?'), [...cartazes.values()], comecar);
  const vai = el('p', { class: 'vai-ser' });

  return {
    no: el('section', { class: 'sala' }, el('h1', { class: 'folha' }, eu.apelido), montador.no, situacao, vai, comando),
    atualizar({ eu: { plateia, anfitriao }, anfitriao: nomeDoAnfitriao, jogo, totalJogadores }) {
      const { nome, minimo } = jogoPorId(jogo);
      situacao.textContent = plateia
        ? 'As vagas de jogador acabaram, então você é plateia: não responde, mas vota.'
        : `${totalJogadores} na sala.`;
      comando.hidden = !anfitriao;
      vai.hidden = anfitriao;
      vai.replaceChildren(...(nomeDoAnfitriao ? [el('strong', {}, nomeDoAnfitriao), ' escolhe o jogo. Por enquanto: ', el('strong', {}, nome)] : []));
      for (const [id, no] of cartazes) no.setAttribute('aria-pressed', id === jogo);
      const faltam = minimo - totalJogadores;
      comecar.disabled = faltam > 0;
      comecar.textContent = faltam > 0 ? `${faltam === 1 ? 'Falta 1 pessoa' : `Faltam ${faltam} pessoas`}` : `Jogar ${nome}`;
    },
  };
}

function telaIntro({ jogo }) {
  const { nome, passos } = jogoPorId(jogo);
  const botao = el('button', {
    type: 'button',
    class: 'principal folha',
    onclick: async () => {
      botao.disabled = true;
      if (!(await agir('entendi')).ok) botao.disabled = false;
    },
  }, 'Entendi, bora');
  return {
    no: el('section', { class: 'regras' },
      el('header', { class: 'topo' }, el('h1', { class: 'folha' }, nome), relogio()),
      el('ol', {}, passos.map((passo) => el('li', {}, passo))),
      botao),
  };
}

function telaPlacar({ colocacao }) {
  if (!colocacao) return telaRecado('Placar', 'Está na TV.')();
  return telaRecado(`${colocacao.posicao}º lugar`, 'O placar completo está na TV.', {
    destaque: colocacao.ganho > 0 ? `+${numero(colocacao.ganho)}` : null, bom: colocacao.posicao === 1,
  })();
}

function telaPodio({ colocacao }) {
  const recado = el('div', {}, telaRecado('E quem ganhou?', 'Olhe para a TV.')().no);
  const comandos = el('div', { class: 'comando' },
    el('button', { type: 'button', class: 'principal folha', onclick: () => comandar('comecar') }, 'Jogar de novo'),
    el('button', { type: 'button', class: 'discreto', onclick: () => comandar('menu') }, 'Escolher outro jogo'));
  comandos.hidden = true;
  let espera = null;
  let contou = false;

  function contar() {
    contou = true;
    const ganhou = colocacao?.posicao === 1 && colocacao.pontos > 0;
    const titulo = !colocacao ? 'Fim de jogo' : (ganhou && 'Você ganhou!') || `${colocacao.posicao}º lugar`;
    recado.replaceChildren(telaRecado(titulo, !ultimoEstado.eu.anfitriao && `${ultimoEstado.anfitriao ?? 'A TV'} escolhe o próximo jogo.`, {
      destaque: colocacao && `${numero(colocacao.pontos)} pontos`, bom: ganhou,
    })().no);
    comandos.hidden = !ultimoEstado.eu.anfitriao;
  }
  return {
    no: el('section', { class: 'fim' }, recado, comandos),
    entrou() { espera = setTimeout(contar, ESPERA_DO_PODIO); },
    atualizar({ eu }) { if (contou) comandos.hidden = !eu.anfitriao; },
    sair() { clearTimeout(espera); },
  };
}

// --- Rodapé, pausa e menu do anfitrião ---

/** Barra de baixo: quem sou eu, quantos pontos tenho e, se eu mando, o menu. */
function atualizarRodape({ fase, eu }) {
  rodape.hidden = fase === 'LOBBY' && !eu.anfitriao;
  rodape.replaceChildren(
    etiqueta(eu),
    fase === 'LOBBY' ? '' : el('span', { class: 'meus-pontos' }, eu.plateia ? 'plateia' : `${numero(eu.pontos)} pontos`),
    eu.anfitriao ? el('button', { type: 'button', onclick: () => menu.showModal() }, 'Menu') : '');
}

function atualizarMenu({ fase, eu, pausado, duracao, pessoas = [], passo }) {
  pausa.hidden = !pausado;
  // Em pausa o formulário fica atrás do aviso, com o texto intacto.
  principal.inert = pausado;
  pausa.querySelector('button').hidden = !eu.anfitriao;
  if (!eu.anfitriao) {
    menu.close();
    return;
  }
  const fechar = (acao) => () => { menu.close(); acao(); };
  const botao = (texto, acao) => el('button', { type: 'button', onclick: fechar(acao) }, texto);
  menu.querySelector('.comandos').replaceChildren(...[
    duracao !== null && (pausado ? botao('Continuar', () => comandar('continuar')) : botao('Pausar', () => comandar('pausar'))),
    duracao !== null && botao('Pular esta parte', () => comandar('pular', { passo })),
    !['LOBBY', 'PODIO'].includes(fase) && botao('Largar e escolher outro jogo', () => {
      if (confirm('Abandonar a partida e voltar ao menu?')) comandar('menu');
    }),
  ].filter(Boolean));
  menu.querySelector('ul').replaceChildren(...pessoas.filter(({ id }) => id !== eu.id).map((pessoa) => (
    el('li', {}, carinha(pessoa), el('span', {}, pessoa.apelido, !pessoa.conectado && el('small', {}, ' sem conexão')),
      el('button', {
        type: 'button', onclick: () => { if (confirm(`Expulsar ${pessoa.apelido} da sala?`)) comandar('expulsar', { id: pessoa.id }); },
      }, 'Expulsar')))));
}

pausa.querySelector('button').addEventListener('click', () => comandar('continuar'));

// --- Desenho ---

function escolherTela(estado) {
  const { fase, passo, jogo, entendi } = estado;
  switch (fase) {
    case 'LOBBY': return ['lobby', telaLobby];
    case 'INTRO':
      return entendi
        ? [`${passo} pronto`, telaRecado(jogoPorId(jogo).nome, 'Esperando os outros lerem as regras.')]
        : [passo, telaIntro];
    case 'PLACAR': return [passo, telaPlacar];
    case 'PODIO': return [passo, telaPodio];
    default: return TELAS[jogo].tela(estado);
  }
}

function desenhar(estado) {
  const [nome, tela] = escolherTela(estado);
  document.body.dataset.jogo = estado.fase === 'LOBBY' ? '' : estado.jogo;
  if (cena.mostrar(`${estado.codigo} ${estado.partida} ${nome}`, tela, estado)) window.scrollTo(0, 0);
  contagem.ajustar(estado);
  atualizarRodape(estado);
  atualizarMenu(estado);
}

// --- Conexão ---

function esquecerSala(mensagem) {
  sessao = { apelido: sessao?.apelido, cara: sessao?.cara };
  memoria.gravar('resenha.jogador', sessao);
  pedirEntrada(mensagem);
}

function pedirEntrada(mensagem) {
  ultimoEstado = null;
  pausa.hidden = true;
  rodape.hidden = true;
  principal.inert = false;
  menu.close();
  document.body.dataset.jogo = '';
  contagem.ajustar({ restante: null, pausado: false });
  cena.mostrar(`entrar ${mensagem ?? ''}`, telaEntrar, { mensagem });
}

socket.on('connect', async () => {
  aviso.textContent = '';
  const outraSala = codigoDoLink && codigoDoLink !== sessao?.codigo;
  if (!sessao?.token || outraSala) {
    if (!ultimoEstado) pedirEntrada();
    return;
  }
  const resposta = await pedir(socket, 'jogador:voltar', { codigo: sessao.codigo, token: sessao.token });
  // Se caiu de novo no meio do pedido, a próxima conexão tenta outra vez.
  if (resposta.ok || !socket.connected) return;
  esquecerSala(resposta.erro);
});
socket.on('expulso', () => esquecerSala('O anfitrião tirou você da sala. Se foi sem querer, entre de novo.'));
socket.on('disconnect', () => { aviso.textContent = 'Sem conexão. Tentando voltar...'; });
socket.on('estado', (estado) => {
  ultimoEstado = estado;
  if (sessao?.token) desenhar(estado);
});

// Ao desbloquear o celular, a conexão antiga costuma estar morta sem o navegador saber.
// Refazer na hora é mais rápido do que esperar ele perceber.
let escondidoEm = 0;
function reconectar() {
  if (!socket.connected || Date.now() - escondidoEm > 5000) socket.disconnect().connect();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) escondidoEm = Date.now();
  else reconectar();
});
window.addEventListener('pageshow', (evento) => { if (evento.persisted) reconectar(); });
