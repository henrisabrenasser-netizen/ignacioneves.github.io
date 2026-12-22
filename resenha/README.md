# Resenha

Cinco jogos de festa para 3 a 12 pessoas. A TV mostra a partida e cada um joga pelo navegador do celular, sem instalar nada. Quem passar de 12 entra como plateia: não joga, mas vota e reage.

| Jogo | Como é | Pessoas | Tempo |
| --- | --- | --- | --- |
| **Na Lata** | Responda besteira e vença no voto | 3 a 12 | uns 12 min |
| **Caô** | Invente uma mentira e ache a verdade no meio das outras | 3 a 12 | uns 8 min |
| **Infiltrado** | Todos sabem a palavra secreta, menos quem está fingindo | 4 a 12 | uns 10 min |
| **É a Sua Cara** | "Quem daqui...?" e todo mundo aponta | 3 a 12 | uns 4 min |
| **Telefone Rabiscado** | Telefone sem fio que alterna frase e desenho | 3 a 12 | uns 10 min |

## Como jogar na noite

### Uma vez só, antes da festa

1. Instale o **Node.js** (versão LTS) em [nodejs.org](https://nodejs.org).
2. Abra o terminal dentro da pasta `resenha`. No Windows: abra a pasta, clique na barra de endereço, digite `cmd` e aperte Enter.
3. Baixe as dependências:

   ```bash
   npm install
   ```

### Na hora de jogar

1. Ligue o PC na TV e conecte o PC no **mesmo Wi-Fi** dos celulares.
2. No terminal, dentro da pasta `resenha`:

   ```bash
   npm start
   ```

3. Se o Windows perguntar sobre o firewall, marque **Redes privadas** e permita.
4. Abra `http://localhost:3000` no navegador do PC e clique em **Tela cheia**. Esse clique também liga o som.
5. Cada pessoa aponta a câmera do celular para o QR, escolhe um apelido e monta uma cara.
6. Escolha o jogo e comece, pela TV ou pelo celular de quem entrou primeiro.

Deixe o terminal aberto a noite toda. Fechar o terminal encerra a sala, e as perguntas que já saíram podem se repetir. No fim de cada jogo dá para repetir ou escolher outro, com as mesmas pessoas. Quem vence ganha uma coroa ao lado do nome.

### Quem manda na partida

A primeira pessoa que entrou comanda pelo celular, no botão **Menu**. Se ela ficar 20 segundos sem conexão, a próxima da fila assume até ela voltar. Os mesmos botões ficam na TV: mexa o mouse para aparecerem.

| Botão | Para que serve |
| --- | --- |
| Pausar | Para o relógio. Ninguém joga até alguém continuar. Na TV, a barra de espaço faz o mesmo. |
| Pular | Encerra a parte atual na hora, valendo o que já foi enviado. Na TV, a seta para a direita faz o mesmo. |
| Escolher outro jogo | Larga a partida e volta ao menu. |
| Ajustes (só na TV) | Liga e desliga efeitos, música e narrador, e mostra quem está na sala. |
| Expulsar | Tira alguém da sala. No celular fica em **Menu**; na TV, em **Ajustes**. |

Se alguém ficar sem conexão, o jogo não trava: quando só faltar essa pessoa, o relógio cai para 12 segundos.

### Pontos

| Jogo | Quanto vale |
| --- | --- |
| Na Lata | 1000 por disputa, divididos conforme os votos. A rodada 2 é em grupo e vale o dobro. Unanimidade com 3 votos ou mais dá 500 a mais. Na final, 500 por voto. |
| Caô | 1000 por achar a verdade e 500 por pessoa que cair no seu caô. O último fato vale o dobro. |
| Infiltrado | 500 por infiltrado acusado, 1500 para quem escapar, 750 para quem for pego e acertar a palavra. |
| É a Sua Cara | 500 para quem apontar a mesma pessoa que a maioria, 250 para quem foi apontado. A última vale o dobro. |
| Telefone Rabiscado | 100 por curtida nas suas páginas. |

## Se der problema

**O QR não abre no celular.** Confira, nesta ordem:

1. O celular está no mesmo Wi-Fi do PC, e não no 4G/5G nem na rede de visitantes?
2. O firewall liberou o Node? No Windows, procure "Permitir um aplicativo pelo Firewall" e marque **Node.js** em redes privadas.
3. O endereço embaixo do QR é o certo? Se o PC tem mais de uma rede, o terminal lista os outros endereços. Para trocar, veja `PUBLIC_URL` no plano B e use, por exemplo, `http://192.168.0.15:3000`.
4. Nada resolveu? O Wi-Fi deve bloquear um aparelho de ver o outro. Use o plano B.

**O celular bloqueou, recarregou ou caiu.** É só abrir a página de novo: a pessoa volta com os mesmos pontos.

**A pessoa trocou de celular ou de navegador.** Expulse o apelido antigo e entre de novo. No meio da partida, ela fica na plateia até a próxima.

**"A porta 3000 já está em uso."** O jogo já está aberto em outro terminal. Feche o outro.

**Sem som.** O navegador só libera o som depois de um clique na página. Confira também em **Ajustes** e veja se o áudio do PC está saindo pela TV.

**O narrador não fala.** Ele usa a voz em português do próprio PC. Se **Ajustes** disser que não há voz, instale o pacote de voz em português no sistema ou abra o jogo no Chrome ou no Edge.

## Plano B: jogar pela internet

Serve para quando o Wi-Fi bloqueia os celulares ou alguém está longe. O endereço é temporário e muda toda vez.

1. Instale o `cloudflared` (uma vez só). No Windows:

   ```bash
   winget install --id Cloudflare.cloudflared
   ```

   No Mac:

   ```bash
   brew install cloudflared
   ```

2. Abra um terminal novo e deixe este comando rodando:

   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```

3. Copie o endereço que aparece, parecido com `https://quatro-palavras-em-ingles.trycloudflare.com`.
4. Em **outro** terminal, na pasta `resenha`, feche o jogo se ele estiver aberto (Ctrl+C) e abra de novo informando esse endereço.

   No Windows (`cmd`), são dois comandos:

   ```bash
   set PUBLIC_URL=https://o-endereco-que-voce-copiou.trycloudflare.com
   ```

   ```bash
   npm start
   ```

   No Mac ou Linux, é um só:

   ```bash
   PUBLIC_URL=https://o-endereco-que-voce-copiou.trycloudflare.com npm start
   ```

5. Na TV, continue abrindo `http://localhost:3000`. O QR já vai apontar para o endereço novo.

Quem tiver o endereço e o código consegue entrar na sala, então não poste os dois em lugar público.

## Antes da festa

- [ ] `npm run bots -- 11` termina com "Tudo certo, nenhum erro"
- [ ] Teste com 2 ou 3 celulares de verdade, Android e iPhone
- [ ] PC ligado na TV, na tomada e sem suspender
- [ ] Plano B testado

## Testar sem os amigos

Os cinco jogos inteiros e acelerados, sem abrir nada (cerca de um minuto):

```bash
npm run bots -- 11
```

Só um deles (`na-lata`, `cao`, `infiltrado`, `sua-cara` ou `telefone`):

```bash
npm run bots -- 11 cao
```

Para ver na TV ou jogar junto, deixe o jogo aberto, troque `ABCD` pelo código da sala e rode em outro terminal:

```bash
npm run bots -- 10 ABCD
```

Os testes automáticos:

```bash
npm test
```

## Demonstração no celular

Há uma versão que roda inteira no navegador, com a TV e o celular na mesma página e 5 bots no lugar dos amigos. Para montar:

```bash
npm run demo
```

O resultado fica em `demo/pronta/` e pode ser publicado em qualquer hospedagem de arquivos. Para jogar com gente de verdade, use o passo a passo do começo.

## Mudar as perguntas

Edite os arquivos de `data/` e abra o jogo de novo. O `npm test` avisa se algo ficou repetido ou comprido demais.

| Arquivo | O que tem |
| --- | --- |
| `prompts.json` | Perguntas do Na Lata: `normais` e `finais`. Onde estiver `{jogador}`, entra o apelido de alguém da sala. |
| `fatos.json` | Fatos do Caô. `____` marca o pedaço que falta; `verdade` é a resposta, `iscas` são mentiras prontas e `fonte` aparece na revelação. |
| `palavras.json` | Categorias e palavras do Infiltrado. |
| `quem.json` | Perguntas do É a Sua Cara. |
| `frases.json` | Sugestões para começar o Telefone Rabiscado. |
