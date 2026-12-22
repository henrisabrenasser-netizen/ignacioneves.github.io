// Faz o papel do Socket.IO dentro das telas da demonstração: em vez da rede, conversa
// com a página de fora, onde o servidor do jogo está rodando.
{
  const ouvintes = new Map();
  const esperando = new Map();
  let pedidos = 0;
  const enviar = (mensagem) => window.parent.postMessage({ resenha: true, ...mensagem }, '*');

  const socket = {
    connected: false,
    on(evento, acao) { ouvintes.set(evento, [...(ouvintes.get(evento) ?? []), acao]); return socket; },
    timeout: () => socket,
    emitWithAck: (evento, dados) => new Promise((responder) => {
      pedidos += 1;
      esperando.set(pedidos, responder);
      enviar({ tipo: 'pedido', numero: pedidos, evento, dados });
    }),
    // Não há rede para cair: reconectar não precisa fazer nada.
    connect: () => socket,
    disconnect: () => socket,
  };
  window.io = () => socket;

  window.addEventListener('message', ({ source, data }) => {
    if (source !== window.parent || !data?.resenha) return;
    if (data.tipo === 'resposta') {
      esperando.get(data.numero)?.(data.resposta);
      esperando.delete(data.numero);
      return;
    }
    if (data.evento === 'connect') socket.connected = true;
    for (const acao of ouvintes.get(data.evento) ?? []) acao(data.dados);
  });
  window.addEventListener('load', () => enviar({ tipo: 'pronto' }));

  // A página fica dentro de outra, onde `confirm` não abre e o endereço não é nosso.
  window.confirm = () => true;
  history.replaceState = () => {};

  // A página de fora abre espaço enquanto o teclado está na tela.
  const digitavel = (no) => no instanceof Element && no.matches('input, textarea');
  document.addEventListener('focusin', ({ target }) => { if (digitavel(target)) enviar({ tipo: 'teclado', aberto: true }); });
  document.addEventListener('focusout', ({ target }) => { if (digitavel(target)) enviar({ tipo: 'teclado', aberto: false }); });

  // Na TV pequena os botões seriam minúsculos, e o menu do celular faz o mesmo.
  const estilo = document.createElement('style');
  estilo.textContent = '@media (max-width: 600px) { #controles { display: none; } }';
  document.head.append(estilo);
}
