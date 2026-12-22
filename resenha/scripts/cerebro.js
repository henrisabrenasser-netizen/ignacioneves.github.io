// O que um jogador de mentira faria com o que está vendo no celular. Usado pelos bots
// e pelos testes: como só enxerga a própria tela, ninguém trapaceia.
import { PINCEIS, TINTAS } from '../public/js/catalogo.js';

const RESPOSTAS = [
  'meu primo que vende curso de day trade', 'é culpa da lua em gêmeos', 'pergunta pro síndico',
  'dois reais ou um presente misterioso', 'um miojo com ketchup', 'a tia do zap avisou',
  'foi o estagiário', 'chinelo virado', 'boleto vencido', 'o pão de alho que caiu no chão',
  'áudio de 9 minutos em velocidade 0,5', 'nada que um café não resolva', 'reunião que podia ser e-mail',
  'a senha é o CPF do vizinho', 'uma capivara de óculos escuros', 'ele disse que já estava chegando',
  'três quilos de farofa', 'cadeira de plástico branca', 'o grupo da família às 7 da manhã',
  'um pix de 12 centavos', 'a vizinha que sabe de tudo', 'pão com ovo e arrependimento', 'meu ex com violão',
  'um pombo com crachá', 'desculpa, tava no mudo', 'a conta do bar dividida por igual', 'só mais cinco minutinhos',
  'um coach de coach', 'a sogra no karaokê', 'o último pedaço de pizza', 'um panetone de março',
  'o tio do pavê em pessoa', 'uma air fryer de segunda mão', 'chorar no banheiro da firma', 'tapa na TV pra funcionar',
  'um grupo com 312 mensagens', 'a gaveta das sacolinhas', 'dançar sem música', 'um cachorro caramelo de gravata',
  'ligar em vez de mandar mensagem', 'a unha do pé', 'a playlist da academia', 'um bolo com cabelo',
  'o moço da internet que não veio', 'uma promoção de 1%', 'o travesseiro do hotel', 'miojo cru na laje',
];
const MENTIRAS = [
  'um porco premiado', 'dois sacos de cimento', 'uma sanfona', 'um fantasma', 'uma vaca leiteira',
  'pão com mortadela', 'uma cadeira elétrica', 'um ventríloquo', 'uma peruca real', 'um bode',
  'sabonete usado', 'uma roda-gigante', 'um tijolo', 'o próprio irmão', 'uma banheira de gelatina',
  'cocada', 'um jumento', 'um guarda-chuva', 'melancias', 'um dentista', 'cartas de amor', 'um trombone',
  'água de coco', 'galinhas', 'um tamanco', 'queijo derretido', 'uma múmia', 'abacaxis', 'um espelho rachado',
];
const FRASES = [
  'Uma galinha dirigindo um ônibus', 'Um padre surfando', 'Dois pombos jogando xadrez',
  'O sol tomando sorvete', 'Um sofá correndo maratona', 'Um tubarão no dentista',
  'Uma sogra astronauta', 'Um bode de patins', 'Um ovo com medo da frigideira',
  'Uma onça na aula de dança', 'Um cacto carente', 'Um robô com dor nas costas',
  'Um vampiro na praia', 'Uma vaca fazendo ioga', 'Um pinguim vendendo picolé', 'O Papai Noel na academia',
  'Uma batata de óculos', 'Um polvo na bateria', 'Um dinossauro no elevador', 'Um fantasma com soluço',
];

const sorteador = (acaso) => (lista) => lista[Math.floor(acaso() * lista.length)];

/** Rabisco qualquer: círculos, retas e ondas, dentro do quadro. */
export function rabiscar(acaso = Math.random) {
  const dentro = (n) => Math.max(0, Math.min(1000, Math.round(n)));
  const traco = () => {
    const [cx, cy, raio] = [200 + acaso() * 600, 200 + acaso() * 600, 60 + acaso() * 220];
    const forma = Math.floor(acaso() * 3);
    const pontos = Array.from({ length: 25 }, (_, i) => {
      const t = i / 24;
      if (forma === 0) return [cx + raio * Math.cos(t * 6.4), cy + raio * Math.sin(t * 6.4)];
      if (forma === 1) return [cx - raio + 2 * raio * t, cy + raio * (acaso() * 0.1 - t)];
      return [cx - raio + 2 * raio * t, cy + (raio / 3) * Math.sin(t * 14)];
    });
    return [
      Math.floor(acaso() * (TINTAS.length - 1)), Math.floor(acaso() * PINCEIS.length),
      ...pontos.flat().map(dentro),
    ];
  };
  return Array.from({ length: 4 + Math.floor(acaso() * 5) }, traco);
}

/** Devolve { acao, ...dados }, ou null se não há o que fazer nesta tela. */
export function decidir({ fase, modo, eu, entendi, pausado }, acaso = Math.random) {
  const sortear = sorteador(acaso);
  if (pausado) return null;
  switch (fase) {
    case 'INTRO': return entendi ? null : { acao: 'entendi' };

    case 'RESPONDER':
      return modo.pergunta && { acao: 'responder', duelo: modo.pergunta.id, texto: sortear(RESPOSTAS) };
    case 'DUELO_VOTO': {
      const { id, respostas, minha, voto, votei } = modo.duelo;
      if (!voto || votei) return null;
      const opcoes = respostas.flatMap((texto, i) => (texto === null || i === minha ? [] : [i]));
      return { acao: 'votar', duelo: id, opcao: sortear(opcoes) };
    }
    case 'FINAL_RESPONDER':
      return eu.plateia || modo.final.respondi ? null : { acao: 'responderFinal', texto: sortear(RESPOSTAS) };
    case 'FINAL_VOTO': {
      if (!modo.final.voto || modo.final.votei) return null;
      const opcoes = modo.final.respostas.flatMap(({ minha }, i) => (minha ? [] : [i]));
      return { acao: 'votarFinal', escolhas: [1, 2, 3].map(() => sortear(opcoes)) };
    }

    case 'ESCREVER': return eu.plateia || modo.inventei ? null : { acao: 'inventar', texto: sortear(MENTIRAS) };
    case 'ESCOLHER': {
      if (modo.apostei) return null;
      const opcoes = modo.opcoes.flatMap(({ minha }, i) => (minha ? [] : [i]));
      return { acao: 'apostar', opcao: sortear(opcoes) };
    }

    case 'PALAVRA': return eu.plateia || modo.decorei ? null : { acao: 'decorei' };
    case 'DICAS': return modo.minhaVez ? { acao: 'falei' } : null;
    case 'VOTO': {
      if (modo.votei) return null;
      const suspeitos = new Set();
      while (suspeitos.size < modo.quantos) suspeitos.add(sortear(modo.suspeitos).id);
      return { acao: 'acusar', suspeitos: [...suspeitos] };
    }
    case 'CHUTE': return modo.opcoes && { acao: 'chutar', palavra: sortear(modo.opcoes) };

    case 'APONTAR': return modo.votei ? null : { acao: 'apontar', quem: sortear(modo.pessoas).id };

    case 'FRASE':
    case 'DESCREVER': return modo.feito ? null : { acao: 'escrever', texto: sortear(FRASES) };
    case 'DESENHAR': return modo.feito ? null : { acao: 'desenhar', tracos: rabiscar(acaso) };
    case 'ALBUM': {
      const { chave, minha, curti } = modo.pagina;
      return minha || curti || acaso() < 0.5 ? null : { acao: 'curtir', pagina: chave };
    }
    default: return null;
  }
}
