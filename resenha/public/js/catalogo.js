// Os jogos da noite. É o único lugar com nome, resumo e regras curtas de cada um:
// o servidor e as duas telas leem daqui.
export const JOGOS = [
  {
    id: 'na-lata',
    nome: 'Na Lata',
    chamada: 'Responda na hora e vença no voto',
    minimo: 3,
    minutos: 12,
    passos: [
      'Cada um recebe perguntas no celular e responde a maior besteira que conseguir.',
      'As respostas se enfrentam na TV, sem nome. Todo mundo vota na melhor.',
      'A rodada 2 é briga de grupo e vale o dobro. Na final, cada um tem 3 votos.',
    ],
  },
  {
    id: 'cao',
    nome: 'Caô',
    chamada: 'Invente a mentira, ache a verdade',
    minimo: 3,
    minutos: 8,
    passos: [
      'Aparece um fato real e absurdo, com um pedaço faltando.',
      'Invente uma mentira que pareça verdade para completar a frase.',
      'Depois ache a verdade no meio dos caôs. Quem cair no seu te dá pontos.',
    ],
  },
  {
    id: 'infiltrado',
    nome: 'Infiltrado',
    chamada: 'Alguém aqui não sabe a palavra',
    minimo: 4,
    minutos: 10,
    passos: [
      'Todo mundo recebe a mesma palavra secreta, menos quem está infiltrado.',
      'Na sua vez, fale em voz alta uma única palavra que tenha a ver com ela.',
      'Discutam e votem em quem está fingindo. Quem for pego ainda pode chutar a palavra.',
    ],
  },
  {
    id: 'sua-cara',
    nome: 'É a Sua Cara',
    chamada: 'A pergunta é sobre a gente',
    minimo: 3,
    minutos: 4,
    passos: [
      'A TV pergunta "quem daqui...?" e você aponta alguém no celular.',
      'Ganha ponto quem apontar a mesma pessoa que a maioria.',
      'Quem for apontado ganha um cachê e tem direito a defesa, em voz alta.',
    ],
  },
  {
    id: 'telefone',
    nome: 'Telefone Rabiscado',
    chamada: 'Telefone sem fio, só que desenhado',
    minimo: 3,
    minutos: 10,
    passos: [
      'Escreva uma frase maluca. Ela vai para outra pessoa desenhar.',
      'O desenho segue para alguém descrever, a descrição vira outro desenho, e assim vai.',
      'No fim, a TV mostra o estrago. Curta as melhores páginas pelo celular.',
    ],
  },
];

export const jogoPorId = (id) => JOGOS.find((jogo) => jogo.id === id);

/** Quantas opções existem de cada parte da cara de um jogador (os desenhos estão em caras.js). */
export const PARTES_DA_CARA = { olhos: 9, boca: 9, enfeite: 12 };

/** Reações que o celular manda para a TV. */
export const REACOES = ['😂', '🔥', '👏', '💀', '🤡', '❤️'];

/** Cores e pincéis do desenho. O traço guarda só o número de cada um. */
export const TINTAS = ['#141414', '#e8364f', '#ff8a1f', '#ffd400', '#3fae49', '#2b8be0', '#8a4fd3', '#ff7fb0', '#8a5a3b', '#fff6dc'];
export const PINCEIS = [10, 24, 60];

/** Tamanho máximo de cada texto, em letras, e de cada desenho. */
export const LIMITES = { apelido: 12, resposta: 80, mentira: 45, frase: 60 };
export const LIMITE_DO_DESENHO = { tracos: 500, numeros: 12_000 };
