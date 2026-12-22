// O que cada tela pode pedir ao servidor. `socket` é qualquer conexão com `on` e `emit`:
// a do Socket.IO, ou a de mentira da demonstração, que roda inteira no navegador.
import { ErroDeJogo } from './jogo.js';

export function atender(socket, salas, convidar) {
  let sala = null;
  let meuId = null; // null enquanto for uma TV

  /** Liga um evento a uma ação e devolve o resultado (ou o erro) a quem pediu. */
  function ao(evento, acao) {
    socket.on(evento, async (dados, responder) => {
      const devolver = typeof responder === 'function' ? responder : () => {};
      try {
        const pedido = dados !== null && typeof dados === 'object' ? dados : {};
        devolver({ ok: true, ...await acao(pedido) });
      } catch (erro) {
        const conhecido = erro instanceof ErroDeJogo;
        if (!conhecido) console.error(`Erro em ${evento}:`, erro);
        devolver({ ok: false, erro: conhecido ? erro.message : 'Algo deu errado. Tente de novo.' });
      }
    });
  }

  function sairDaSala() {
    const anterior = sala;
    sala = null;
    meuId = null;
    if (!anterior) return;
    anterior.desconectar(socket);
    salas.apagarSeAbandonada(anterior);
  }

  ao('tv:abrir', async ({ codigo, chave }) => {
    sairDaSala();
    sala = salas.abrirNaTv({ codigo, chave });
    sala.conectarTv(socket);
    return { codigo: sala.codigo, chave: sala.chave, ...await convidar(sala.codigo) };
  });

  ao('jogador:entrar', ({ codigo, apelido, cara }) => {
    const destino = salas.achar(codigo);
    sairDaSala();
    const entrada = destino.entrar(apelido, socket, cara);
    sala = destino;
    meuId = entrada.id;
    return { codigo: sala.codigo, token: entrada.token };
  });

  ao('jogador:voltar', ({ codigo, token }) => {
    const destino = salas.achar(codigo);
    sairDaSala();
    meuId = destino.voltar(token, socket).id;
    sala = destino;
    return { codigo: sala.codigo };
  });

  /** Ação de quem está jogando pelo celular. */
  function aoJogar(evento, acao) {
    ao(evento, (dados) => {
      if (!sala || !meuId) throw new ErroDeJogo('Você não está nesta sala.');
      acao(dados);
    });
  }

  aoJogar('jogador:cara', ({ cara }) => sala.agir((jogo) => jogo.mudarCara(meuId, cara)));
  aoJogar('jogador:agir', ({ acao, ...dados }) => {
    sala.agir((jogo, agora) => jogo.agir(meuId, acao, dados, agora));
  });
  aoJogar('jogador:reagir', ({ qual }) => sala.reagir(meuId, qual));

  ao('comandar', ({ comando, ...dados }) => {
    if (!sala) throw new ErroDeJogo('Você não está nesta sala.');
    sala.comandar(meuId, comando, dados);
  });

  ao('desenho', ({ chave }) => {
    if (!sala) throw new ErroDeJogo('Você não está nesta sala.');
    return { tracos: sala.desenho(meuId, chave) };
  });

  socket.on('disconnect', sairDaSala);
}
