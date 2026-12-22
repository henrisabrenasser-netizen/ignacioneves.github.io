# Resenha

Cinco party games para 3 a 12 pessoas. O PC ligado na TV mostra a partida e cada um joga pelo navegador do celular. A especificação original está em `PLANO.md` e descreve o primeiro jogo, o Na Lata. Onde este arquivo disser algo diferente, vale este arquivo.

## Como trabalhar aqui
- Responder em português. Textos do jogo, comentários e nomes no código também em português.
- As etapas 0 a 8 do `PLANO.md` estão prontas. Depois delas, a pedido, entraram mais quatro jogos (blefe e desenho estavam em "Depois"). Hospedagem permanente e temas de prompts continuam fora até serem pedidos.
- Em mudanças novas: rodar `npm test` e `npm run bots -- 11`, fazer um commit e mostrar como conferir.
- Onde o plano não decidir algo, escolher a opção mais simples, avisar e anotar em "Decisões fora do plano".
- Nome, textos e visual são próprios. Não copiar nada da Jackbox.

## Comandos
- `npm install`: instala as dependências (só na primeira vez)
- `npm start`: sobe o servidor em http://localhost:3000 (`PORT` muda a porta)
- `npm test`: roda os testes
- `npm run bots -- 11`: os cinco jogos inteiros e acelerados com 11 bots, com servidor próprio
- `npm run bots -- 11 cao`: só um jogo (ids em `public/js/catalogo.js`)
- `npm run bots -- 10 BCDF`: 10 bots entram na sala BCDF do servidor aberto, no ritmo normal
- `npm run demo`: monta em `demo/pronta/` a versão que roda inteira no navegador, contra bots
- `VELOCIDADE=20` acelera todas as fases (só para testes)

## Tecnologia
- Node.js 22 ou mais novo, com módulos ES (`import`), Express e Socket.IO.
- HTML, CSS e JavaScript puros no navegador, sem etapa de build.
- Estado em memória: sem banco de dados e sem login.
- `qrcode` para o QR da sala. Testes com `node:test`.

## Organização
- `server/index.js`: rede (Express e Socket.IO)
- `server/conexao.js`: o que cada tela pode pedir ao servidor. Serve ao jogo de verdade e à demonstração
- `server/sala.js`: salas, conexões, quem comanda e o que cada tela pode ver (`visaoTv` e `visaoCelular`)
- `server/jogo.js`: núcleo de qualquer partida (pessoas, relógio, pausa, pontos, fases). Lógica pura, sem rede nem relógio próprio
- `server/jogos/`: um arquivo por jogo, cada um uma classe que estende `Modo` (`modo.js`), e `index.js`, que junta todos
- `server/pontuacao.js` (Na Lata), `server/baralho.js` (sorteio sem repetir), `server/conteudo.js` (lê `data/`), `server/texto.js` (limpa e valida o que é digitado), `server/endereco.js` (endereço do QR)
- `public/js/catalogo.js`: nome, regras curtas e limites de cada jogo. Usado pelo servidor e pelas duas telas
- `public/js/tv.js` e `public/js/jogar.js`: o que é comum a todos os jogos em cada tela. O que é de um jogo só fica em `public/js/tv/` e `public/js/celular/`; as peças comuns, no `pecas.js` de cada pasta
- `public/js/comum.js` (as duas telas), `caras.js` (caras e símbolos em SVG), `tracos.js` (desenhos), `sons.js` (efeitos, música e narrador, só na TV)
- `public/css/`: `base.css` (as duas telas), `tv.css`, `tv-jogos.css`, `jogar.css`. Texturas em `public/img/`, fontes em `public/fonts/`
- `data/`: conteúdo de cada jogo. `scripts/cerebro.js` decide o que um bot faz; serve a `scripts/bots.js` e aos testes
- `demo/`: a página com TV, celular e 5 bots, sem servidor. `motor.js` roda o servidor dentro da página, `ponte.js` faz o papel do Socket.IO em cada tela, e `dicas.json` é o que os bots falam no Infiltrado

Para criar um jogo: entrada em `catalogo.js`, classe em `server/jogos/`, telas em `public/js/tv/` e `public/js/celular/`, decisões em `cerebro.js` e testes. `tests/sala.test.js` já joga partidas ao acaso de todos e confere se algum segredo vaza.

## Regras gerais
- 3 a 12 jogadores (4 no mínimo no Infiltrado). Quem passar disso é plateia e só vota.
- As fases são controladas só pelo servidor: `LOBBY → INTRO (regras) → fases do jogo → PODIO`. A fase avança assim que todos agirem.
- Se só faltar quem está sem conexão há mais de 20 s, o relógio cai para 12 s.
- A TV e a primeira pessoa conectada comandam: escolher jogo, começar, pausar, pular, voltar ao menu e expulsar.
- Os pontos zeram a cada partida. O que fica é a coroa de quem venceu.

## Os jogos
- **Na Lata:** `RESPONDER → (DUELO_VOTO → DUELO_RESULTADO) → PLACAR → rodada 2 → FINAL_RESPONDER → FINAL_VOTO → FINAL_RESULTADO`. Rodada 1: duelos em círculo, cada um responde 2 (90 s), e votam todos menos os autores (20 s). 1000 × votos ÷ total; unanimidade com 3 votos ou mais, +500; adversário sem resposta, 500 fixos. Rodada 2: grupos de 3 a 5, dois por pessoa, todos votam menos em si, vale o dobro. Final: todos respondem a mesma, 3 votos cada, 500 por voto.
- **Caô:** `(ESCREVER → ESCOLHER → REVELAR) × 5`, com `PLACAR` no meio. 1000 por achar a verdade, 500 por pessoa enganada. Quem digita a verdade é avisado para trocar. O último vale o dobro.
- **Infiltrado:** `(PALAVRA → DICAS, uma por pessoa → VOTO → CHUTE, se alguém for pego → RESULTADO → PLACAR) × 3`. 1 infiltrado, ou 2 com 8 pessoas ou mais. 500 por acusação certa, 1500 por escapar, 750 por acertar a palavra depois de pego.
- **É a Sua Cara:** `(APONTAR → REVELAR) × 8`. 500 para quem foi com a maioria, 250 para quem foi apontado. O último vale o dobro.
- **Telefone Rabiscado:** `FRASE → DESENHAR → DESCREVER → DESENHAR → DESCREVER → ALBUM` (3 etapas com menos de 5 pessoas). 100 por curtida.

## Cuidados obrigatórios
- Nunca enviar ao cliente a autoria das respostas, a verdade, a palavra ou quem é o infiltrado antes da revelação.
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
- **Etapa 5:** "Jogar de novo" aparece no pódio e começa outra partida com as mesmas pessoas e os pontos zerados.
- **Etapa 5:** se o servidor for fechado, a sala acaba (estado em memória). A TV abre uma sala nova e os celulares voltam para a entrada.
- **Etapa 6:** 181 prompts normais (26 com `{jogador}`) e 25 finais, todos com até 70 caracteres. Uma partida com 11 pessoas gasta 22 normais e 1 final. O tom foi liberado pelo "ok" geral, sem revisão prévia dos 20 exemplos.
- **Etapa 7:** o visual é de cartaz de lambe-lambe: papel em degradê, letra preta condensada, colado num muro verde-escuro. Os lados do duelo têm a mesma cor na TV e no celular.
- **Etapa 7:** as fontes (Sofia Sans Extra Condensed e Barlow, licença livre OFL) ficam em `public/fonts/`, para funcionar sem internet.
- **Etapa 7:** na TV, 1rem acompanha a tela (80rem por 45rem) e nada rola. Texto de jogador vai dentro de `caixa()`, que acha a maior letra que cabe.
- **Etapa 7:** no pódio, o celular espera 5,5 s para dizer a colocação e não estragar a surpresa da TV.
- **Etapa 7:** os controles da TV somem após 3 s sem mexer o mouse. O som é gerado no navegador e só funciona depois do primeiro clique na página.

A partir daqui, decisões da rodada de melhorias (cinco jogos). Onde contrariam as de cima, valem estas.
- **Melhorias:** a rodada 2 do Na Lata virou briga de grupo. Com 11 pessoas, eram 22 duelos seguidos; agora são 11 duelos e 6 brigas.
- **Melhorias:** a resposta da final tem 60 s, e `FINAL_RESULTADO` virou fase própria, antes do pódio.
- **Melhorias:** quem está sem conexão não segura mais o jogo até o fim do relógio.
- **Melhorias:** o anfitrião é a primeira pessoa conectada e comanda pelo celular. A TV continua podendo tudo.
- **Melhorias:** toda partida abre com as regras em 3 passos, que passam quando todos tocam em "Entendi" ou em 30 s.
- **Melhorias:** no É a Sua Cara vale apontar para si. Nos outros jogos, ninguém vota em si.
- **Melhorias:** os fatos do Caô foram conferidos em buscas na internet, e a `fonte` de cada um aparece na TV. Fato novo só entra com fonte.
- **Melhorias:** no Caô as opções aparecem em maiúsculas, para o jeito de escrever não entregar a verdade.
- **Melhorias:** a cor de cada resposta é a mesma na TV e no celular, pela posição na lista (`fundoDaOpcao`).
- **Melhorias:** desenhos não vão no estado, por serem grandes. A tela pede pela chave no evento `desenho`, e o servidor só entrega o que aquela pessoa já pode ver.
- **Melhorias:** cada jogador monta uma cara (olhos, boca e enfeite). O SVG é marcação fixa em `caras.js`; é o único lugar com `innerHTML`, e texto de jogador nunca passa por lá.
- **Melhorias:** o narrador é a voz do próprio sistema (`speechSynthesis`), e a música é gerada nota a nota. Nada é baixado.
- **Melhorias:** a revelação do Caô e a do É a Sua Cara seguem o relógio do servidor (`tique`), então pausar ou recarregar a TV não perde o ponto.
- **Demonstração:** a versão no navegador foi feita para abrir o jogo no celular sem PC. É uma pessoa contra bots; para jogar com amigos continua valendo o servidor no PC. Ela usa os mesmos arquivos de `server/` e `public/`: mudou o jogo, rode `npm run demo` e atualize a página.
- **Demonstração:** palavra nova em `palavras.json` precisa de duas dicas em `demo/dicas.json` (o `npm test` cobra).
