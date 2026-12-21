# Resenha

Jogo de festa para 3 a 12 pessoas. A TV mostra a partida e cada um joga pelo navegador do celular, sem instalar nada. Quem passar de 12 entra como plateia e só vota.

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
4. Abra `http://localhost:3000` no navegador do PC e clique em **Tela cheia**.
5. Cada pessoa aponta a câmera do celular para o QR e escolhe um apelido.
6. Com todo mundo na lista, clique em **Começar**.

Deixe o terminal aberto a noite toda. Fechar o terminal encerra a sala, e os prompts que já saíram podem se repetir. Para outra partida, clique em **Jogar de novo** no pódio.

### Como funciona a partida

| Parte | O que acontece |
| --- | --- |
| Rodada 1 | Cada um responde 2 perguntas em 90 segundos. Depois as respostas se enfrentam em duelos, e todos votam menos os dois autores. |
| Rodada 2 | Igual, valendo o dobro. |
| Final | Todos respondem a mesma pergunta, e cada um distribui 3 votos. |

- **Duelo:** 1000 pontos divididos conforme os votos.
- **Unanimidade** com pelo menos 3 votos: mais 500 (1000 na rodada 2).
- **Adversário não respondeu:** 500 pontos fixos, sem votação.
- **Final:** 500 pontos por voto.

### Controles do anfitrião

Mexa o mouse na TV para os botões aparecerem.

| Botão | Para que serve |
| --- | --- |
| Pausar | Para o relógio. Ninguém responde nem vota até você continuar. |
| Pular | Encerra a fase na hora, valendo o que já foi enviado. |
| Jogadores | Mostra quem está sem conexão e permite expulsar. Expulse quem foi embora, senão o jogo espera essa pessoa até o fim do tempo. |
| Som | Liga e desliga os efeitos. |

## Se der problema

**O QR não abre no celular.** Confira, nesta ordem:

1. O celular está no mesmo Wi-Fi do PC, e não no 4G/5G nem na rede de visitantes?
2. O firewall liberou o Node? No Windows, procure "Permitir um aplicativo pelo Firewall" e marque **Node.js** em redes privadas.
3. O endereço embaixo do QR é o certo? Se o PC tem mais de uma rede, o terminal lista os outros endereços. Para trocar, veja `PUBLIC_URL` no plano B e use, por exemplo, `http://192.168.0.15:3000`.
4. Nada resolveu? O Wi-Fi deve bloquear um aparelho de ver o outro. Use o plano B.

**O celular bloqueou, recarregou ou caiu.** É só abrir a página de novo: a pessoa volta com os mesmos pontos.

**A pessoa trocou de celular ou de navegador.** Expulse o apelido antigo em **Jogadores** e entre de novo. No meio da partida, ela fica na plateia até a próxima.

**"A porta 3000 já está em uso."** O jogo já está aberto em outro terminal. Feche o outro.

**Sem som.** O navegador só libera o som depois de um clique na página. Confira também se o áudio do PC está saindo pela TV.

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

- [ ] `npm run bots -- 11` termina com "Partida completa sem erros"
- [ ] Teste com 2 ou 3 celulares de verdade, Android e iPhone
- [ ] PC ligado na TV, na tomada e sem suspender
- [ ] Plano B testado

## Testar sem os amigos

Uma partida inteira e acelerada, sem abrir nada (uns 20 segundos):

```bash
npm run bots -- 11
```

Para ver na TV ou jogar junto, deixe o jogo aberto, troque `ABCD` pelo código da sala e rode em outro terminal:

```bash
npm run bots -- 10 ABCD
```

Os testes automáticos:

```bash
npm test
```

## Mudar as perguntas

Edite `data/prompts.json` e abra o jogo de novo. `normais` são as dos duelos e `finais` as da última rodada. Onde estiver `{jogador}`, entra o apelido de alguém da sala. O `npm test` avisa se algo ficou repetido ou comprido demais.
