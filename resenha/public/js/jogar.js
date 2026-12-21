import { cor, criarRelogio, el, letreiro, memoria, numero, palco, pedir } from './comum.js';

const MAX_APELIDO = 12;
const MAX_RESPOSTA = 80;
const VOTOS_NA_FINAL = 3;
const ESPERA_DO_PODIO = 14_000; // para o celular não contar o final antes da TV

const socket = io({ reconnectionDelayMax: 2000 });
const principal = document.querySelector('main');
const pausa = document.querySelector('#pausa');
const rodape = document.querySelector('#eu');
const mostrar = palco(principal);
// Quando o tempo está acabando, o que já foi escrito ou escolhido é enviado sozinho.
let enviarNoFim = null;
const relogio = criarRelogio((falta) => {
  if (falta !== null && falta <= 1000) enviarNoFim?.();
});
const aviso = document.querySelector('#aviso');
let codigoDoLink = new URLSearchParams(location.search).get('sala')?.trim().toUpperCase() ?? '';

// { codigo, token, apelido }: é com isso que o celular volta depois de recarregar.
let sessao = memoria.ler('resenha.jogador');

// --- Telas ---

function telaEntrar({ mensagem = '' }) {
  const codigo = el('input', {
    id: 'codigo', name: 'codigo', required: true, maxlength: 4, minlength: 4, value: codigoDoLink,
    autocapitalize: 'characters', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
  });
  const apelido = el('input', {
    id: 'apelido', name: 'apelido', required: true, maxlength: MAX_APELIDO, value: sessao?.apelido ?? '',
    autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go',
  });
  const erro = el('p', { class: 'erro', role: 'alert' }, mensagem);
  const botao = el('button', { type: 'submit' }, 'Entrar');

  async function entrar(evento) {
    evento.preventDefault();
    botao.disabled = true;
    erro.textContent = '';
    const resposta = await pedir(socket, 'jogador:entrar', { codigo: codigo.value, apelido: apelido.value });
    botao.disabled = false;
    if (!resposta.ok) {
      erro.textContent = resposta.erro;
      return;
    }
    sessao = { codigo: resposta.codigo, token: resposta.token, apelido: apelido.value.trim() };
    memoria.gravar('resenha.jogador', sessao);
    // O endereço passa a apontar para a sala em que a pessoa entrou de fato.
    codigoDoLink = sessao.codigo;
    history.replaceState(null, '', `?sala=${sessao.codigo}`);
    if (ultimoEstado) desenhar(ultimoEstado);
  }

  return {
    no: el('form', { class: 'entrar', onsubmit: entrar },
      letreiro(),
      el('label', { for: 'codigo' }, 'Código da sala'),
      codigo,
      el('label', { for: 'apelido' }, 'Seu apelido'),
      apelido,
      erro,
      botao,
    ),
  };
}

function telaEspera() {
  const nome = el('p', { class: 'cracha pessoa' });
  const texto = el('p');
  return {
    no: el('section', { class: 'recado bom' }, el('h1', {}, 'Você entrou!'), nome, texto),
    atualizar({ eu, totalJogadores }) {
      nome.textContent = eu.apelido;
      nome.style.setProperty('--cor', cor(eu)['--cor']);
      texto.textContent = eu.plateia
        ? 'As vagas de jogador acabaram, então você é plateia: não responde, mas vota em tudo.'
        : `${totalJogadores} na sala. A partida começa pela TV.`;
    },
  };
}

/** Tela só de texto, para quando não há nada a fazer no celular. */
function telaRecado(titulo, texto, { destaque, bom = false } = {}) {
  return () => ({
    no: el('section', { class: `recado ${bom ? 'bom' : ''}` },
      el('h1', {}, titulo),
      destaque && el('p', { class: 'destaque' }, destaque),
      texto && el('p', {}, texto)),
  });
}

function topo(titulo) {
  return el('header', { class: 'topo' }, el('p', {}, titulo), el('p', { class: 'relogio', 'data-relogio': true }));
}

/** Campo de resposta. `chave` identifica a pergunta, para guardar o rascunho. */
function telaEscrever({ titulo, prompt, chave, enviar }) {
  const rascunho = memoria.ler('resenha.rascunho');
  const campo = el('textarea', {
    id: 'resposta', rows: 3, maxlength: MAX_RESPOSTA, required: true, enterkeyhint: 'send', autocomplete: 'off',
  });
  if (rascunho?.chave === chave) campo.value = rascunho.texto;
  const contador = el('p', { class: 'contador' });
  const erro = el('p', { class: 'erro', role: 'alert' });
  const botao = el('button', { type: 'submit' }, 'Enviar');

  const contar = () => { contador.textContent = `${campo.value.length}/${MAX_RESPOSTA}`; };
  contar();

  async function mandar(evento) {
    evento?.preventDefault();
    if (botao.disabled || !campo.value.trim()) return;
    botao.disabled = true;
    erro.textContent = '';
    const resposta = await enviar(campo.value);
    botao.disabled = false;
    if (resposta.ok) memoria.apagar('resenha.rascunho');
    else erro.textContent = resposta.erro;
  }

  campo.addEventListener('input', () => {
    contar();
    memoria.gravar('resenha.rascunho', { chave, texto: campo.value });
  });
  campo.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter' && !evento.isComposing) mandar(evento);
  });

  return {
    no: el('form', { class: 'escrever', onsubmit: mandar },
      topo(titulo),
      el('label', { class: 'prompt', for: 'resposta' }, prompt),
      campo, contador, erro, botao),
    entrou() { enviarNoFim = mandar; },
    sair() { enviarNoFim = null; },
  };
}

function telaPergunta({ codigo, pergunta }) {
  return telaEscrever({
    titulo: `Pergunta ${pergunta.numero} de ${pergunta.total}`,
    prompt: pergunta.prompt,
    chave: `${codigo} ${pergunta.id}`,
    enviar: (texto) => pedir(socket, 'jogador:responder', { duelo: pergunta.id, texto }),
  });
}

function telaPerguntaFinal({ codigo, partida, final }) {
  return telaEscrever({
    titulo: 'Final',
    prompt: final.prompt,
    chave: `${codigo} ${partida} final`,
    enviar: (texto) => pedir(socket, 'jogador:responderFinal', { texto }),
  });
}

function telaVoto({ duelo }) {
  const erro = el('p', { class: 'erro', role: 'alert' });
  const botoes = duelo.respostas.map((resposta, opcao) => (
    el('button', { type: 'button', class: 'opcao', onclick: () => votar(opcao) }, resposta)));

  async function votar(opcao) {
    for (const botao of botoes) botao.disabled = true;
    const resposta = await pedir(socket, 'jogador:votar', { duelo: duelo.id, opcao });
    if (resposta.ok) return;
    erro.textContent = resposta.erro;
    for (const botao of botoes) botao.disabled = false;
  }

  return {
    no: el('section', { class: 'voto duelo-voto' },
      topo('Qual é a melhor?'), el('p', { class: 'prompt' }, duelo.prompt), botoes, erro),
  };
}

function telaVotoFinal({ final }) {
  const escolhas = [];
  const erro = el('p', { class: 'erro', role: 'alert' });
  const enviar = el('button', { type: 'button', class: 'principal', onclick: mandar });
  const limpar = el('button', { type: 'button', class: 'discreto', onclick: () => { escolhas.length = 0; pintar(); } }, 'Refazer');
  const botoes = final.respostas.map(({ texto, minha }, i) => (
    el('button', { type: 'button', class: 'opcao', disabled: minha, onclick: () => escolher(i) },
      el('span', {}, texto),
      el('span', { class: 'marcas' }, minha ? 'sua resposta' : ''))));

  function escolher(i) {
    if (escolhas.length === VOTOS_NA_FINAL) return;
    escolhas.push(i);
    pintar();
  }

  function pintar() {
    const sobram = VOTOS_NA_FINAL - escolhas.length;
    botoes.forEach((botao, i) => {
      if (final.respostas[i].minha) return;
      const votos = escolhas.filter((escolha) => escolha === i).length;
      botao.classList.toggle('escolhida', votos > 0);
      botao.lastChild.textContent = votos > 0 ? `${votos} ${votos === 1 ? 'voto' : 'votos'}` : '';
    });
    enviar.disabled = sobram > 0;
    enviar.textContent = sobram > 0 ? `${sobram === 1 ? 'Falta' : 'Faltam'} ${sobram}` : 'Enviar votos';
    limpar.disabled = escolhas.length === 0;
  }

  async function mandar() {
    if (enviar.disabled) return;
    enviar.disabled = true;
    const resposta = await pedir(socket, 'jogador:votarFinal', { escolhas });
    if (resposta.ok) return;
    erro.textContent = resposta.erro;
    enviar.disabled = false;
  }

  pintar();
  return {
    no: el('section', { class: 'voto mural' },
      topo('Distribua 3 votos'), el('p', { class: 'prompt' }, final.prompt), botoes, erro,
      el('div', { class: 'acoes' }, limpar, enviar)),
    entrou() { enviarNoFim = mandar; },
    sair() { enviarNoFim = null; },
  };
}

function telaResultado({ duelo }) {
  if (!duelo.souAutor) return telaRecado('Olhe para a TV', 'O resultado está lá.')();
  return telaRecado(
    duelo.meusPontos > 0 ? 'Ponto seu!' : 'Não foi dessa vez',
    null,
    { destaque: `+${numero(duelo.meusPontos)}`, bom: duelo.meusPontos > 0 },
  )();
}

function telaPlacar({ colocacao }) {
  if (!colocacao) return telaRecado('Placar', 'Está na TV.')();
  return telaRecado(`${colocacao.posicao}º lugar`, 'O placar completo está na TV.')();
}

function telaPodio({ colocacao }) {
  const no = el('div', {}, telaRecado('E o pódio?', 'Olhe para a TV.')().no);
  let espera = null;
  function contar() {
    const ganhou = colocacao?.posicao === 1;
    const titulo = !colocacao ? 'Fim de jogo' : (ganhou && 'Você ganhou!') || `${colocacao.posicao}º lugar`;
    no.replaceChildren(telaRecado(titulo, 'Fique por aqui: a próxima partida começa pela TV.', {
      destaque: colocacao && `${numero(colocacao.pontos)} pontos`, bom: ganhou,
    })().no);
  }
  return {
    no,
    entrou() { espera = setTimeout(contar, ESPERA_DO_PODIO); },
    sair() { clearTimeout(espera); },
  };
}

/** Barra de baixo: quem sou eu e quantos pontos tenho. */
function atualizarRodape({ fase, eu }) {
  rodape.hidden = ['LOBBY', 'PODIO'].includes(fase);
  rodape.replaceChildren(
    el('span', { class: 'pessoa', style: cor(eu) }, eu.apelido),
    el('span', {}, eu.plateia ? 'plateia' : `${numero(eu.pontos)} pontos`),
  );
}

/** Escolhe a tela conforme a fase. O nome muda sempre que a tela precisa ser refeita. */
function escolherTela(estado) {
  const { fase, eu, pergunta, duelo, final, rodada } = estado;
  switch (fase) {
    case 'LOBBY': return ['espera', telaEspera];
    case 'RESPONDER':
      if (pergunta) return [`pergunta ${pergunta.id}`, telaPergunta];
      return ['respondeu', eu.plateia
        ? telaRecado('Você é plateia', 'O pessoal está respondendo. Já já você vota.')
        : telaRecado('Respostas enviadas', 'Agora é esperar o resto do pessoal.')];
    case 'DUELO_VOTO':
      if (duelo.souAutor) return [`autor ${duelo.id}`, telaRecado('É a sua resposta na TV!', 'Você não vota neste duelo. Faça cara de paisagem.')];
      if (duelo.meuVoto !== null) return [`votou ${duelo.id}`, telaRecado('Voto enviado', 'Esperando os outros votarem.')];
      return [`voto ${duelo.id}`, telaVoto];
    case 'DUELO_RESULTADO': return [`resultado ${duelo.id}`, telaResultado];
    case 'PLACAR': return [`placar ${rodada}`, telaPlacar];
    case 'FINAL_RESPONDER':
      if (eu.plateia) return ['final plateia', telaRecado('Final', 'Todo mundo está respondendo. Depois você vota.')];
      if (final.respondi) return ['final respondida', telaRecado('Resposta enviada', 'Agora é esperar o resto do pessoal.')];
      return ['final', telaPerguntaFinal];
    case 'FINAL_VOTO':
      if (final.votei) return ['final votou', telaRecado('Votos enviados', 'O pódio aparece já já na TV.')];
      if (!final.podeVotar) return ['final sem voto', telaRecado('Só tem a sua resposta', 'Não há em quem votar.')];
      return ['final voto', telaVotoFinal];
    default: return ['podio', telaPodio];
  }
}

function desenhar(estado) {
  const [nome, tela] = escolherTela(estado);
  mostrar(`${estado.codigo} ${estado.partida} ${nome}`, tela, estado);
  relogio.ajustar(estado);
  atualizarRodape(estado);
  // Em pausa o formulário fica atrás do aviso, com o texto intacto.
  pausa.hidden = !estado.pausado;
  principal.inert = estado.pausado;
}

// --- Conexão ---

function esquecerSala(mensagem) {
  sessao = { apelido: sessao?.apelido };
  memoria.gravar('resenha.jogador', sessao);
  pedirEntrada(mensagem);
}

function pedirEntrada(mensagem) {
  ultimoEstado = null;
  pausa.hidden = true;
  rodape.hidden = true;
  principal.inert = false;
  relogio.ajustar({ restante: null, pausado: false });
  mostrar(`entrar ${mensagem ?? ''}`, telaEntrar, { mensagem });
}

socket.on('connect', async () => {
  aviso.textContent = '';
  const outraSala = codigoDoLink && codigoDoLink !== sessao?.codigo;
  if (!sessao?.token || outraSala) {
    if (!ultimoEstado) pedirEntrada();
    return;
  }
  const resposta = await pedir(socket, 'jogador:voltar', sessao);
  // Se caiu de novo no meio do pedido, a próxima conexão tenta outra vez.
  if (resposta.ok || !socket.connected) return;
  esquecerSala(resposta.erro);
});
socket.on('expulso', () => esquecerSala('O anfitrião tirou você da sala. Se foi sem querer, entre de novo.'));
socket.on('disconnect', () => { aviso.textContent = 'Sem conexão. Tentando voltar...'; });

let ultimoEstado = null;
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
