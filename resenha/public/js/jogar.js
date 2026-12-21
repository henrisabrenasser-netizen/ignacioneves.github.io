import { el, memoria, palco, pedir } from './comum.js';

const MAX_APELIDO = 12;

const socket = io();
const mostrar = palco(document.querySelector('main'));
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
      el('h1', {}, 'Resenha'),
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
  const nome = el('p', { class: 'cracha' });
  const texto = el('p');
  return {
    no: el('section', { class: 'espera' }, el('h1', {}, 'Você entrou!'), nome, texto),
    atualizar({ eu, totalJogadores }) {
      nome.textContent = eu.apelido;
      nome.style.setProperty('--cor', `var(--cor-${eu.cor % 12})`);
      texto.textContent = eu.plateia
        ? 'As vagas de jogador acabaram, então você é plateia: não responde, mas vota em tudo.'
        : `${totalJogadores} na sala. A partida começa pela TV.`;
    },
  };
}

// --- Conexão ---

function pedirEntrada(mensagem) {
  ultimoEstado = null;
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
  if (resposta.ok) return;
  sessao = { apelido: sessao.apelido };
  memoria.gravar('resenha.jogador', sessao);
  pedirEntrada(resposta.erro);
});
socket.on('disconnect', () => { aviso.textContent = 'Sem conexão. Tentando voltar...'; });

let ultimoEstado = null;
socket.on('estado', (estado) => {
  ultimoEstado = estado;
  if (sessao?.token) desenhar(estado);
});

function desenhar(estado) {
  mostrar(estado.fase, telaEspera, estado);
}
