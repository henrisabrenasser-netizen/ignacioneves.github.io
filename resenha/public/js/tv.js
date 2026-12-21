import { el, memoria, palco, pedir } from './comum.js';

const socket = io();
const mostrar = palco(document.querySelector('main'));
const aviso = document.querySelector('#aviso');
let convite = null; // código, endereço e QR da sala

// --- Telas ---

function etiqueta(pessoa) {
  return el('li', {
    class: `pessoa${pessoa.conectado ? '' : ' ausente'}`,
    style: { '--cor': `var(--cor-${pessoa.cor % 12})` },
  }, pessoa.apelido);
}

function telaLobby() {
  const jogadores = el('ul', { class: 'pessoas' });
  const plateia = el('p', { class: 'plateia' });
  const contagem = el('h2');
  const no = el('section', { class: 'lobby' },
    el('div', { class: 'convite' },
      el('h1', {}, 'Resenha'),
      el('img', { class: 'qr', src: convite.qr, alt: 'QR code para entrar na sala' }),
      el('p', { class: 'endereco' }, convite.endereco.replace(/^https?:\/\//, '')),
      el('p', { class: 'codigo' }, convite.codigo),
    ),
    el('div', { class: 'chegada' }, contagem, jogadores, plateia),
  );
  return {
    no,
    atualizar({ pessoas, minimo }) {
      const jogando = pessoas.filter((p) => !p.plateia);
      const assistindo = pessoas.filter((p) => p.plateia);
      contagem.textContent = jogando.length === 0
        ? 'Aponte a câmera do celular para o QR'
        : `${jogando.length} na sala`;
      if (jogando.length > 0 && jogando.length < minimo) {
        contagem.textContent += `. Mínimo para começar: ${minimo}`;
      }
      jogadores.replaceChildren(...jogando.map(etiqueta));
      plateia.textContent = assistindo.length > 0
        ? `Plateia: ${assistindo.map((p) => p.apelido).join(', ')}`
        : '';
    },
  };
}

// --- Conexão ---

socket.on('connect', async () => {
  const resposta = await pedir(socket, 'tv:abrir', memoria.ler('resenha.tv') ?? {});
  aviso.textContent = resposta.ok ? '' : resposta.erro;
  if (!resposta.ok) return;
  memoria.gravar('resenha.tv', { codigo: resposta.codigo, chave: resposta.chave });
  convite = resposta;
  if (ultimoEstado) desenhar(ultimoEstado);
});
socket.on('disconnect', () => { aviso.textContent = 'Sem conexão com o servidor. Tentando de novo...'; });

let ultimoEstado = null;
socket.on('estado', (estado) => {
  ultimoEstado = estado;
  if (convite) desenhar(estado);
});

function desenhar(estado) {
  mostrar(`${estado.codigo} ${estado.fase}`, telaLobby, estado);
}
