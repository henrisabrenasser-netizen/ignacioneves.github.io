// Jogadores de mentira, para testar sem precisar chamar os amigos.
//
//   npm run bots -- 11          abre um servidor próprio e joga os cinco jogos, acelerados
//   npm run bots -- 11 cao      a mesma coisa, só com um jogo
//   npm run bots -- 10 BCDF     coloca 10 bots na sala BCDF do servidor já aberto,
//                               no ritmo normal, para você jogar junto ou só assistir
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { io } from 'socket.io-client';
import { JOGOS, jogoPorId } from '../public/js/catalogo.js';
import { decidir } from './cerebro.js';

const NOMES = ['Ana', 'Beto', 'Carla', 'Duda', 'Edu', 'Fabi', 'Guga', 'Helô', 'Igor', 'Jú', 'Kaká', 'Lia'];
const MAX_JOGADORES = 12;

const total = Number(process.argv[2] ?? 11);
const alvo = process.argv[3];
if (!Number.isInteger(total) || total < 1 || total > 40 || (alvo && !jogoPorId(alvo) && !/^[a-z]{4}$/i.test(alvo))) {
  console.error(`Uso: npm run bots -- QUANTIDADE [CÓDIGO DA SALA ou JOGO]\nJogos: ${JOGOS.map(({ id }) => id).join(', ')}`);
  process.exit(1);
}

const esperar = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const problemas = [];
const velocidade = Number(process.env.VELOCIDADE) || 20;

async function ligar(base) {
  const socket = io(base, { forceNew: true });
  socket.on('connect_error', (erro) => {
    console.error(`Não consegui falar com o servidor em ${base}: ${erro.message}`);
    process.exit(1);
  });
  await once(socket, 'connect');
  socket.off('connect_error');
  return socket;
}

/** Envia um pedido. Recusa por ter chegado depois do fim da fase é normal; o resto é problema. */
async function pedir(socket, evento, dados) {
  const resposta = await socket.timeout(5000).emitWithAck(evento, dados);
  if (!resposta.ok && !/agora|já acabou|já passou|em pausa|É a verdade/i.test(resposta.erro)) {
    problemas.push(`${evento} ${dados.acao ?? ''}: ${resposta.erro}`);
  }
  return resposta;
}

/** Um bot joga o que `decidir` mandar, demorando até `demora` milissegundos em cada ação. */
async function criarBot(base, codigo, apelido, demora) {
  const socket = await ligar(base);
  let estado = null;
  let pensando = false;

  async function jogar() {
    if (pensando) return;
    pensando = true;
    while (socket.connected && estado && decidir(estado)) {
      await esperar((0.2 + Math.random() * 0.8) * demora);
      const jogada = decidir(estado); // a fase pode ter mudado enquanto pensava
      if (!jogada) break;
      const { acao, ...dados } = jogada;
      const vista = estado;
      await pedir(socket, 'jogador:agir', { acao, ...dados });
      if (vista === estado) await esperar(30); // ainda não chegou o estado novo
    }
    pensando = false;
  }
  socket.on('estado', (novo) => {
    estado = novo;
    jogar();
  });
  socket.on('expulso', () => socket.close());

  // Apelido já usado por gente de verdade: tenta com número.
  for (let i = 1; ; i += 1) {
    const nome = i === 1 ? apelido : `${apelido} ${i}`;
    const resposta = await socket.timeout(5000).emitWithAck('jogador:entrar', { codigo, apelido: nome });
    if (resposta.ok) return socket;
    if (!/Já tem alguém/.test(resposta.erro) || i > 9) {
      console.error(resposta.erro);
      process.exit(1);
    }
  }
}

async function criarBots(base, codigo, demora) {
  for (let i = 0; i < total; i += 1) {
    await criarBot(base, codigo, NOMES[i] ?? `Bot ${i + 1}`, demora);
  }
}

/** Bots numa sala que já existe: ficam jogando até você fechar com Ctrl+C. */
async function visitar(codigo) {
  const base = process.env.URL_JOGO ?? `http://localhost:${process.env.PORT ?? 3000}`;
  await criarBots(base, codigo, 8000 / (Number(process.env.VELOCIDADE) || 1));
  console.log(`${total} bots na sala ${codigo}. Escolha um jogo e comece pela TV. Ctrl+C tira os bots.`);
}

/** Partidas inteiras com servidor e TV próprios. Termina com erro se algo sair do esperado. */
async function partidasSozinhas(jogos) {
  const servidor = spawn(process.execPath, [fileURLToPath(new URL('../server/index.js', import.meta.url))], {
    env: { ...process.env, PORT: '0', VELOCIDADE: String(velocidade) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  process.on('exit', () => servidor.kill());
  servidor.stderr.on('data', (texto) => problemas.push(`servidor: ${texto}`));
  servidor.on('exit', (codigo) => { console.error(`O servidor fechou (código ${codigo}).`); process.exit(1); });
  const [saida] = await once(servidor.stdout, 'data');
  const [base] = String(saida).match(/http:\/\/localhost:\d+/);

  const tv = await ligar(base);
  const { codigo } = await pedir(tv, 'tv:abrir', {});
  await criarBots(base, codigo, 150);
  console.log(`${total} bots na sala ${codigo}`);
  const jogadores = Math.min(total, MAX_JOGADORES);

  let jogou = false;
  for (const { id, nome, minimo } of jogos) {
    if (total < minimo) {
      console.log(`\n${nome}: precisa de ${minimo} pessoas, pulei.`);
      continue;
    }
    const inicio = Date.now();
    const fases = new Map(); // fase -> quantas vezes apareceu
    let passo = null;
    const fim = new Promise((resolver) => {
      tv.on('estado', (estado) => {
        if (estado.jogo !== id || estado.passo === passo || estado.fase === 'LOBBY') return;
        passo = estado.passo;
        fases.set(estado.fase, (fases.get(estado.fase) ?? 0) + 1);
        if (estado.fase === 'PODIO') resolver(estado);
      });
    });
    if (jogou) await pedir(tv, 'comandar', { comando: 'menu' });
    jogou = true;
    await pedir(tv, 'comandar', { comando: 'escolher', jogo: id });
    await pedir(tv, 'comandar', { comando: 'comecar' });

    const limite = Math.max(60_000, 30 * 60_000 / velocidade);
    const travou = esperar(limite).then(() => { throw new Error(`${nome} travou em ${[...fases.keys()].at(-1)}`); });
    const { placar, premios } = await Promise.race([fim, travou]);
    tv.off('estado');

    if (placar.length !== jogadores) problemas.push(`${nome}: ${placar.length} pessoas no placar em vez de ${jogadores}`);
    if (!placar.some(({ pontos }) => pontos > 0)) problemas.push(`${nome}: ninguém pontuou`);
    console.log(`\n${nome} (${((Date.now() - inicio) / 1000).toFixed(1)} s)`);
    console.log(`  ${[...fases].map(([fase, vezes]) => (vezes > 1 ? `${fase} x${vezes}` : fase)).join(', ')}`);
    console.log(`  ${placar.slice(0, 3).map(({ posicao, apelido, pontos }) => `${posicao}º ${apelido} ${pontos}`).join(', ')}`);
    for (const { titulo, donos, motivo } of premios) console.log(`  ${titulo}: ${donos.map((d) => d.apelido).join(' e ')} (${motivo})`);
  }

  if (problemas.length > 0) {
    console.error(`\nProblemas:\n- ${[...new Set(problemas)].join('\n- ')}`);
    process.exit(1);
  }
  console.log('\nTudo certo, nenhum erro.');
  process.exit(0);
}

if (!alvo || jogoPorId(alvo)) await partidasSozinhas(alvo ? [jogoPorId(alvo)] : JOGOS);
else await visitar(alvo.toUpperCase());
