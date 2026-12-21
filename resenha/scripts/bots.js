// Jogadores de mentira, para testar sem precisar chamar os amigos.
//
//   npm run bots -- 11          abre um servidor próprio e joga uma partida inteira, acelerada
//   npm run bots -- 10 ABCD     coloca 10 bots na sala ABCD do servidor já aberto,
//                               no ritmo normal, para você jogar junto ou só assistir
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { io } from 'socket.io-client';

const NOMES = ['Ana', 'Beto', 'Carla', 'Duda', 'Edu', 'Fabi', 'Guga', 'Helô', 'Igor', 'Jú', 'Kaká', 'Lia'];
const RESPOSTAS = [
  'meu primo que vende curso de day trade', 'é culpa da lua em gêmeos', 'pergunta pro síndico',
  'dois reais ou um presente misterioso', 'um miojo com ketchup', 'a tia do zap avisou',
  'foi o estagiário', 'chinelo virado', 'boleto vencido', 'o pão de alho que caiu no chão',
  'áudio de 9 minutos em velocidade 0,5', 'nada que um café não resolva',
];

const total = Number(process.argv[2] ?? 11);
const codigoInformado = process.argv[3]?.toUpperCase();
if (!Number.isInteger(total) || total < 1 || total > 40) {
  console.error('Uso: npm run bots -- QUANTIDADE [CÓDIGO DA SALA]');
  process.exit(1);
}

const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];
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

/** Envia uma ação. Recusa por ter chegado depois do fim da fase é normal; o resto é problema. */
async function pedir(socket, evento, dados) {
  const resposta = await socket.timeout(5000).emitWithAck(evento, dados);
  if (!resposta.ok && !/agora|já acabou|em pausa/.test(resposta.erro)) {
    problemas.push(`${evento}: ${resposta.erro}`);
  }
  return resposta;
}

/** Um bot que responde e vota, demorando até `demora` milissegundos em cada ação. */
async function criarBot(base, codigo, apelido, demora) {
  const socket = await ligar(base);
  let feito = null; // para agir uma vez só em cada pergunta ou votação

  socket.on('estado', async ({ fase, partida, pausado, pergunta, duelo, final, eu }) => {
    const tarefa = {
      RESPONDER: () => pergunta && [pergunta.id, 'jogador:responder',
        { duelo: pergunta.id, texto: sortear(RESPOSTAS) }],
      DUELO_VOTO: () => !duelo.souAutor && duelo.meuVoto === null && [duelo.id, 'jogador:votar',
        { duelo: duelo.id, opcao: sortear([0, 1]) }],
      FINAL_RESPONDER: () => !eu.plateia && !final.respondi && ['final', 'jogador:responderFinal',
        { texto: sortear(RESPOSTAS) }],
      FINAL_VOTO: () => {
        if (final.votei || !final.podeVotar) return null;
        const opcoes = final.respostas.flatMap((r, i) => (r.minha ? [] : [i]));
        return ['voto final', 'jogador:votarFinal', { escolhas: [1, 2, 3].map(() => sortear(opcoes)) }];
      },
    }[fase]?.();
    if (!tarefa || pausado) return;
    const [nome, evento, dados] = tarefa;
    const chave = `${partida} ${fase} ${nome}`;
    if (feito === chave) return;
    feito = chave;
    await esperar(Math.random() * demora);
    const resposta = await pedir(socket, evento, dados);
    if (!resposta.ok && feito === chave) feito = null; // tenta de novo no próximo estado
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

function criarBots(base, codigo, demora) {
  return Promise.all(Array.from({ length: total }, (_, i) => (
    criarBot(base, codigo, i < NOMES.length ? NOMES[i] : `Bot ${i + 1}`, demora))));
}

/** Bots numa sala que já existe: ficam jogando até você fechar com Ctrl+C. */
async function visitar() {
  const base = process.env.URL_JOGO ?? `http://localhost:${process.env.PORT ?? 3000}`;
  await criarBots(base, codigoInformado, 6000);
  console.log(`${total} bots na sala ${codigoInformado}. Comece a partida pela TV. Ctrl+C tira os bots.`);
}

/** Partida inteira com servidor e TV próprios. Termina com erro se algo sair do esperado. */
async function partidaSozinha() {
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
  const inicio = Date.now();
  const contagem = { duelos: 0, wo: 0 };
  let ultimo = '';
  const fim = new Promise((resolver) => {
    tv.on('estado', (estado) => {
      const { fase, rodada, duelo } = estado;
      const agora = `${fase} ${rodada} ${duelo?.numero ?? ''}`;
      if (agora === ultimo) return;
      ultimo = agora;
      if (fase === 'DUELO_VOTO' && duelo.resultado) problemas.push('a autoria vazou antes do voto');
      if (fase === 'DUELO_RESULTADO') {
        contagem.duelos += 1;
        if (duelo.resultado.wo) contagem.wo += 1;
      } else if (fase !== 'DUELO_VOTO') {
        console.log(`${((Date.now() - inicio) / 1000).toFixed(1).padStart(5)} s  ${fase}${/RESPONDER|PLACAR/.test(fase) && !/FINAL/.test(fase) ? ` (rodada ${rodada})` : ''}`);
      }
      if (fase === 'PODIO') resolver(estado);
    });
  });

  const { codigo } = await pedir(tv, 'tv:abrir', {});
  await criarBots(base, codigo, 150);
  console.log(`${total} bots na sala ${codigo}`);
  const comeco = await pedir(tv, 'tv:comecar', {});
  if (!comeco.ok) {
    console.error(comeco.erro);
    process.exit(1);
  }

  const limite = Math.max(60_000, 30 * 60_000 / velocidade);
  const travou = esperar(limite).then(() => { throw new Error(`a partida travou em ${ultimo}`); });
  const { placar, final } = await Promise.race([fim, travou]);

  const jogadores = Math.min(total, 12);
  if (contagem.duelos !== jogadores * 2) problemas.push(`${contagem.duelos} duelos em vez de ${jogadores * 2}`);
  if (contagem.wo > 0) problemas.push(`${contagem.wo} duelos sem adversário`);
  if (placar.length !== jogadores) problemas.push(`${placar.length} pessoas no placar em vez de ${jogadores}`);
  const votos = final.resultado.reduce((soma, r) => soma + r.votos, 0);
  if (votos !== total * 3) problemas.push(`${votos} votos na final em vez de ${total * 3}`);

  console.log('\nPódio');
  for (const { posicao, apelido, pontos } of placar) {
    console.log(`${String(posicao).padStart(2)}º  ${apelido.padEnd(12)} ${pontos}`);
  }
  if (problemas.length > 0) {
    console.error(`\nProblemas:\n- ${problemas.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`\nPartida completa sem erros: ${contagem.duelos} duelos e a final.`);
  process.exit(0);
}

await (codigoInformado ? visitar() : partidaSozinha());
