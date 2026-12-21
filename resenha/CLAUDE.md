# Resenha

Party game de respostas e votação para 3 a 12 pessoas. O PC ligado na TV mostra a partida e cada um joga pelo navegador do celular. A especificação completa está em `PLANO.md`; em caso de dúvida, ela manda.

## Como trabalhar aqui
- Responder em português. Textos do jogo, comentários e nomes no código também em português.
- As etapas 0 a 8 do `PLANO.md` estão prontas. As ideias da seção "Depois" só entram se forem pedidas.
- Em mudanças novas: rodar `npm test` e `npm run bots -- 11`, fazer um commit e mostrar como conferir.
- Onde o plano não decidir algo, escolher a opção mais simples, avisar e anotar em "Decisões fora do plano".
- Nome, textos e visual são próprios. Não copiar nada da Jackbox.

## Comandos
- `npm install`: instala as dependências (só na primeira vez)
- `npm start`: sobe o servidor em http://localhost:3000 (`PORT` muda a porta)
- `npm test`: roda os testes
- `npm run bots -- 11`: partida inteira e acelerada com 11 bots, com servidor próprio
- `npm run bots -- 10 ABCD`: 10 bots entram na sala ABCD do servidor aberto, no ritmo normal
- `VELOCIDADE=20` acelera todas as fases (só para testes)

## Tecnologia
- Node.js 22 ou mais novo, com módulos ES (`import`), Express e Socket.IO.
- HTML, CSS e JavaScript puros no navegador, sem etapa de build.
- Estado em memória: sem banco de dados e sem login.
- `qrcode` para o QR da sala. Testes com `node:test`.

## Organização
- `server/index.js`: rede (Express e Socket.IO)
- `server/sala.js`: salas, conexões e o que cada tela pode ver (`visaoTv` e `visaoCelular`)
- `server/jogo.js`: máquina de estados, lógica pura, sem rede nem relógio próprio
- `server/pontuacao.js`: cálculo dos pontos, lógica pura
- `server/baralho.js`: sorteio dos prompts sem repetir
- `server/endereco.js`: endereço que vai no QR
- `public/`: `tv.html` (rota `/`), `jogar.html` (rota `/jogar`), `css/`, `js/` (`comum.js` serve às duas telas, `sons.js` só à TV), `fonts/`
- `data/prompts.json`, `scripts/bots.js`, `tests/`

## Regras do jogo
- 3 a 12 jogadores. Quem passar disso é plateia e só vota.
- Rodadas 1 e 2: jogadores embaralhados em círculo; o prompt `i` vai para `i` e `i+1`, então cada um responde 2. São 90 s para responder, até 80 caracteres.
- Um duelo por vez, com respostas anônimas. Todos votam menos os dois autores, em 20 s. Depois revela autores, votos e pontos.
- Final: todos respondem o mesmo prompt e cada um distribui 3 votos, nunca em si.
- A fase avança assim que todos responderem ou votarem.
- Pontos do duelo: 1000 × (votos recebidos ÷ votos totais). A rodada 2 vale o dobro.
- Unanimidade com pelo menos 3 votos: +500. Final: 500 por voto.
- Sem resposta: o adversário ganha 500 fixos. Se os dois falharem, pula o duelo.

Fases, controladas só pelo servidor:
`LOBBY → RESPONDER → DUELO_VOTO → DUELO_RESULTADO → PLACAR → (rodada 2) → FINAL_RESPONDER → FINAL_VOTO → PODIO`

## Cuidados obrigatórios
- Nunca enviar ao cliente a autoria das respostas antes da revelação.
- Validar tudo no servidor: tamanho, voto duplicado, voto em si mesmo, fase errada.
- Texto de jogador entra na página com `textContent`, nunca com `innerHTML`.
- Quem recarregar ou bloquear o celular volta com os mesmos pontos (ID no `localStorage`).
- Apelidos repetidos não são aceitos.

## Decisões fora do plano
- **Etapa 0:** o projeto fica em `resenha/`, dentro do repositório do site, que já existia. Por isso não houve `git init`. Nada fora desta pasta deve ser alterado.
- **Etapa 0:** o jogo precisa do servidor Node, então não funciona pelo GitHub Pages, que só serve arquivos estáticos.
- **Etapa 1:** o código da sala não usa vogais (para não formar palavras) nem letras fáceis de confundir.
- **Etapa 1:** apelido tem até 12 letras. "Zé", "ze" e "ZÉ" contam como o mesmo apelido.
- **Etapa 1:** quem entra com a partida em andamento é plateia até a próxima partida. As 12 primeiras pessoas a chegar jogam.
- **Etapa 1:** `server/endereco.js` escolhe o IP do Wi-Fi e ignora placas virtuais. `PUBLIC_URL` troca o endereço do QR.
- **Etapa 2:** a rodada 2 dobra tudo no duelo, inclusive o bônus de unanimidade. Os 500 por falta de resposta são fixos nas duas rodadas.
- **Etapa 2:** o voto da plateia vale igual ao de um jogador. Na final, dá para pôr mais de um voto na mesma resposta (com 3 jogadores é a única forma de usar os 3).
- **Etapa 2:** tempos que o plano não define: resultado do duelo 10 s, placar 12 s, resposta da final 90 s, voto da final 45 s.
- **Etapa 2:** se só um respondeu, não há votação: a TV vai direto para o resultado.
- **Etapa 2:** os duelos vão para a TV em ordem embaralhada. Na ordem do círculo, dois duelos seguidos teriam um autor em comum e daria para adivinhar.
- **Etapa 2:** a fase espera todo mundo que está na sala, mesmo quem caiu, até o fim do relógio. Se alguém foi embora, o anfitrião expulsa. Quem é expulso perde as respostas que ainda não apareceram, e pode entrar de novo.
- **Etapa 2:** durante a pausa ninguém responde nem vota. Se sobrar menos de 2 jogadores, a partida volta ao lobby.
- **Etapa 2:** `server/baralho.js` sorteia os prompts sem repetir. É um só para todas as salas e dura enquanto o servidor estiver aberto.
- **Etapa 3:** na votação, a TV mostra só a quantidade de votos. Mostrar quem falta votar entregaria os autores por eliminação.
- **Etapa 3:** quando o tempo está acabando, o celular envia sozinho o que já foi escrito (ou os 3 votos já escolhidos).
- **Etapa 3:** a hora do celular não importa. O servidor manda quanto falta e o navegador só conta.
- **Etapa 4:** o script de bots também entra numa sala aberta, para dar para testar a TV sozinho.
- **Etapa 5:** o rascunho da resposta também fica no `localStorage`, então recarregar o celular não apaga o que estava sendo escrito.
- **Etapa 5:** ao desbloquear o celular, a conexão é refeita na hora, porque a antiga costuma estar morta sem o navegador perceber.
- **Etapa 5:** "Jogar de novo" aparece no pódio e volta ao lobby com as mesmas pessoas e os pontos zerados.
- **Etapa 5:** se o servidor for fechado, a sala acaba (estado em memória). A TV abre uma sala nova e os celulares voltam para a entrada.
- **Etapa 6:** 181 prompts normais (26 com `{jogador}`) e 25 finais, todos com até 70 caracteres. Uma partida com 11 pessoas gasta 22 normais e 1 final. O tom foi liberado pelo "ok" geral, sem revisão prévia dos 20 exemplos.
- **Etapa 7:** o visual é de cartaz de lambe-lambe: papel em degradê, letra preta condensada, colado num muro verde-escuro. Os lados do duelo têm a mesma cor na TV e no celular.
- **Etapa 7:** as fontes (Sofia Sans Extra Condensed e Barlow, licença livre OFL) ficam em `public/fonts/`, para funcionar sem internet.
- **Etapa 7:** na TV, 1rem acompanha a tela (80rem por 45rem) e nada rola. Texto de jogador vai dentro de `caixa()`, que acha a maior letra que cabe.
- **Etapa 7:** no pódio, a TV mostra antes, por 10 s, quem escreveu o quê na final. O celular espera 14 s para dizer a colocação e não estragar a surpresa.
- **Etapa 7:** os controles da TV somem após 3 s sem mexer o mouse. O som é gerado no navegador e só funciona depois do primeiro clique na página.
