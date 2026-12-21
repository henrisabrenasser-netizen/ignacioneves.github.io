import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarDesenho } from '../server/jogos/telefone.js';
import { agir, iniciado, pularAte } from './apoio.js';

const novo = (pessoas, opcoes) => iniciado('telefone', pessoas, opcoes);
const TRACO = [0, 1, 10, 10, 500, 500];

/** Todos fazem a etapa atual, com um conteúdo que diz quem fez e em qual etapa. */
function todosFazem(jogo) {
  const { fase, modo } = jogo;
  const etapa = modo.etapa;
  jogo.jogadores.forEach((p, i) => {
    if (fase === 'DESENHAR') agir(jogo, p, 'desenhar', { tracos: [[0, 0, i, etapa, 9, 9]] });
    else agir(jogo, p, 'escrever', { texto: `${p.id} na etapa ${etapa}` });
  });
}

for (const [total, etapas] of [[3, 3], [4, 3], [5, 5], [12, 5]]) {
  test(`${total} pessoas: ${etapas} páginas, cada uma de uma pessoa diferente`, () => {
    const jogo = novo(total);
    for (let i = 0; i < etapas; i += 1) {
      const antes = jogo.jogadores.map((p) => jogo.modo.celular(p));
      if (jogo.fase === 'DESENHAR') assert.equal(new Set(antes.map((v) => v.frase)).size, total);
      if (jogo.fase === 'DESCREVER') assert.equal(new Set(antes.map((v) => v.desenho)).size, total);
      todosFazem(jogo);
    }
    assert.equal(jogo.fase, 'ALBUM');
    for (const { dono, paginas } of jogo.modo.albuns) {
      assert.equal(paginas.length, etapas);
      assert.equal(paginas[0].autor, dono);
      assert.equal(new Set(paginas.map((p) => p.autor)).size, etapas);
      paginas.forEach((pagina, i) => assert.equal(Boolean(pagina.tracos), i % 2 === 1));
    }
    let telas = 0;
    while (jogo.fase === 'ALBUM') { telas += 1; jogo.pular(0); }
    assert.equal(telas, total * etapas);
    assert.equal(jogo.fase, 'PODIO');
  });
}

test('cada um recebe o que a pessoa anterior da roda fez', () => {
  const jogo = novo(5);
  todosFazem(jogo);
  const { roda } = jogo.modo;
  roda.forEach((pessoa, i) => {
    const anterior = roda[(i - 1 + roda.length) % roda.length];
    assert.equal(jogo.modo.celular(pessoa).frase, `${anterior.id} na etapa 0`);
  });
  todosFazem(jogo);
  roda.forEach((pessoa, i) => {
    const anterior = roda[(i - 1 + roda.length) % roda.length];
    const tracos = jogo.modo.desenho(jogo.modo.celular(pessoa).desenho, pessoa);
    assert.equal(tracos[0][2], jogo.jogadores.indexOf(anterior));
  });
});

test('quem não entrega não quebra a corrente', () => {
  const jogo = novo(5);
  jogo.pular(0); // ninguém escreveu: valem as sugestões
  for (const p of jogo.jogadores) assert.ok(jogo.modo.celular(p).frase.length > 5);
  jogo.pular(0); // ninguém desenhou
  for (const p of jogo.jogadores) assert.equal(jogo.modo.celular(p).desenho, null);
  todosFazem(jogo); // inventam uma frase nova
  for (const p of jogo.jogadores) assert.match(jogo.modo.celular(p).frase, /na etapa 2/);
  jogo.pular(0);
  jogo.pular(0);
  assert.equal(jogo.fase, 'ALBUM');
  const vistas = [];
  while (jogo.fase === 'ALBUM') { vistas.push(jogo.modo.tv().paginas.length); jogo.pular(0); }
  assert.deepEqual(vistas, [1, 2, 1, 2, 1, 2, 1, 2, 1, 2]); // páginas em branco são puladas
});

test('desenhos são validados número por número', () => {
  assert.deepEqual(validarDesenho([TRACO]), [TRACO]);
  for (const ruim of [null, 'x', [], {}, { length: 1 }]) assert.throws(() => validarDesenho(ruim), /Desenhe/);
  for (const traco of [
    null, 'abc', [0, 0], [0, 0, 1], [0, 0, 1, 2, 3], [10, 0, 1, 1], [0, 3, 1, 1], [-1, 0, 1, 1],
    [0, 0, 1001, 0], [0, 0, 1.5, 0], [0, 0, '1', 0], [0, 0, NaN, 0], [0, 0, null, 0],
  ]) {
    assert.throws(() => validarDesenho([traco]), /não chegou direito/, JSON.stringify(traco));
  }
  assert.throws(() => validarDesenho(Array(501).fill(TRACO)), /grande demais/);
  assert.throws(() => validarDesenho([[0, 0, ...Array(12_000).fill(1)]]), /grande demais/);
});

test('cada um manda uma página só, e a plateia só curte', () => {
  const jogo = novo(5);
  jogo.entrar('fora', 'Plateia');
  assert.throws(() => agir(jogo, 'fora', 'escrever', { texto: 'oi' }), /só curte/);
  assert.throws(() => agir(jogo, 'p1', 'escrever', { texto: 'x'.repeat(61) }), /até 60/);
  assert.throws(() => agir(jogo, 'p1', 'desenhar', { tracos: [TRACO] }), /agora/);
  agir(jogo, 'p1', 'escrever', { texto: 'oi' });
  assert.throws(() => agir(jogo, 'p1', 'escrever', { texto: 'oi' }), /já mandou/);
});

test('curtida vale 100, uma por pessoa, nunca na própria página', () => {
  const jogo = novo(3);
  jogo.entrar('fora', 'Plateia');
  while (jogo.fase !== 'ALBUM') todosFazem(jogo);
  const [pagina] = jogo.modo.tv().paginas;
  const autor = jogo.pessoa(pagina.autor.id);
  const outro = jogo.jogadores.find((p) => p !== autor);
  assert.throws(() => agir(jogo, autor, 'curtir', { pagina: pagina.chave }), /própria/);
  assert.throws(() => agir(jogo, outro, 'curtir', { pagina: '1.9.9' }), /já passou/);
  agir(jogo, outro, 'curtir', { pagina: pagina.chave });
  assert.throws(() => agir(jogo, outro, 'curtir', { pagina: pagina.chave }), /já curtiu/);
  agir(jogo, 'fora', 'curtir', { pagina: pagina.chave });
  assert.equal(autor.pontos, 200);
  assert.equal(jogo.modo.tv().paginas[0].curtidas, 2);
});

test('um desenho só é entregue a quem pode ver', () => {
  const jogo = novo(5);
  const { modo } = jogo;
  todosFazem(jogo);
  todosFazem(jogo);
  assert.equal(jogo.fase, 'DESCREVER');
  const [eu, outra] = jogo.jogadores;
  const meu = modo.celular(eu).desenho;
  assert.ok(modo.desenho(meu, eu));
  assert.throws(() => modo.desenho(modo.celular(outra).desenho, eu), /não está disponível/);
  assert.throws(() => modo.desenho(meu, null), /não está disponível/); // a TV só vê no álbum
  for (const ruim of [null, undefined, '', '1.0.0', '1.99.1', '9.0.1', 'x', {}, '1.0.1.1', '1.00.1']) {
    assert.throws(() => modo.desenho(ruim, eu), /não está disponível/);
  }
  pularAte(jogo, 'ALBUM');
  const chave = `${jogo.partida}.0.1`;
  assert.throws(() => modo.desenho(chave, null), /não está disponível/); // está na página 0
  jogo.pular(0);
  assert.ok(modo.desenho(chave, null));
  assert.throws(() => modo.desenho(`${jogo.partida}.0.3`, null), /não está disponível/);
});

test('quem sai no meio não trava a roda', () => {
  const jogo = novo(5);
  jogo.remover('p2', 0);
  while (jogo.fase !== 'ALBUM') todosFazem(jogo);
  assert.equal(jogo.modo.albuns.length, 5);
  pularAte(jogo, 'PODIO');
});
