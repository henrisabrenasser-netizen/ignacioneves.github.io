# PLANO: Resenha, um party game para 11 pessoas

> **Claude Code:** este arquivo é a especificação completa. Execute as etapas da seção 8 em ordem. Ao fim de cada uma, rode os testes, mostre como conferir e espere meu "ok". Onde o plano não decidir algo, escolha a opção mais simples e me avise. Responda em português.

## 1. O jogo
Party game no estilo de respostas e votação. A tela do PC (ligada na TV) mostra a partida; cada pessoa joga pelo navegador do celular. Nome, textos e visual são próprios: não copiar nada da Jackbox.

- **Jogadores:** 3 a 12 (meu grupo: eu + 10 amigos = 11). Quem passar disso entra como plateia e só vota.
- **Duração:** 20 a 30 minutos.
- **Idioma:** português do Brasil.

## 2. Regras
**Rodadas 1 e 2**
1. Há um prompt por jogador. Embaralhe os jogadores em círculo; o prompt `i` vai para os jogadores `i` e `i+1`. Assim cada um responde exatamente 2 prompts.
2. Tempo para responder: 90 s. Máximo de 80 caracteres por resposta.
3. Um duelo por vez na TV: as duas respostas, anônimas. Todos votam menos os dois autores. Tempo: 20 s.
4. Depois do voto, revela autores, votos e pontos.

**Rodada final:** todos respondem o mesmo prompt. Cada um distribui 3 votos, sem votar em si.

**Pontuação**
- Duelo: 1000 × (votos recebidos ÷ votos totais).
- Rodada 2 vale o dobro.
- Unanimidade, com pelo menos 3 votos: +500.
- Final: 500 por voto recebido.
- Sem resposta: o adversário ganha 500 fixos. Se os dois falharem, pula o duelo.

Avançar a fase assim que todos responderem ou votarem, sem esperar o relógio.

## 3. Tecnologia
- Node.js LTS, Express e Socket.IO.
- HTML, CSS e JavaScript puros, sem etapa de build.
- Estado em memória, sem banco de dados e sem login.
- `qrcode` para mostrar o QR da sala.
- Testes com `node:test`.

```
server/  index.js, sala.js, jogo.js (máquina de estados), pontuacao.js
public/  tv.html, jogar.html, css/, js/
data/    prompts.json
tests/   jogo.test.js, pontuacao.test.js
scripts/ bots.js
```

## 4. Fases (controladas só pelo servidor)
`LOBBY → RESPONDER → DUELO_VOTO → DUELO_RESULTADO → PLACAR → (rodada 2) → FINAL_RESPONDER → FINAL_VOTO → PODIO`

`jogo.js` deve ser lógica pura, testável sem rede.

## 5. Telas
**TV (`/`):** código de 4 letras, QR, lista de quem entrou, botão Começar, prompt e cronômetro, quem falta responder, duelo, placar e pódio. Letras grandes, legíveis do sofá.

**Celular (`/jogar`):** entrar com código e apelido, campo de resposta, botões grandes de voto, "aguarde" com o que está acontecendo.

**Controles do anfitrião na TV:** pausar, pular, expulsar, jogar de novo.

## 6. Cuidados obrigatórios
- Se o celular bloquear ou recarregar, o jogador volta com os mesmos pontos (ID salvo no `localStorage`).
- Nunca enviar ao cliente a autoria das respostas antes da revelação.
- Validar tudo no servidor: tamanho, voto duplicado, voto em si mesmo, fase errada.
- Escapar o texto dos jogadores (sem `innerHTML` com conteúdo deles).
- Apelidos repetidos não são aceitos.

## 7. Prompts
`data/prompts.json` com pelo menos 150 prompts normais e 20 finais, sem repetir na mesma noite.

- Humor brasileiro, universitário e cotidiano.
- Curtos e abertos, que rendam muitas respostas diferentes.
- Alguns usam `{jogador}`, trocado pelo apelido de alguém da sala.
- Me mostre 20 exemplos para eu aprovar o tom antes de escrever o resto.

## 8. Etapas
| # | Entrega | Pronto quando |
| --- | --- | --- |
| 0 | Projeto, `git init`, `CLAUDE.md` com as decisões deste plano | `npm start` abre uma página |
| 1 | Sala e lobby | Dois celulares aparecem na TV |
| 2 | `jogo.js` e `pontuacao.js` com testes | Testes passam para 3, 11 e 12 jogadores |
| 3 | Partida completa, visual simples | Jogo do início ao pódio |
| 4 | `scripts/bots.js` simulando jogadores | `npm run bots -- 11` termina uma partida sozinho |
| 5 | Reconexão e controles do anfitrião | Recarregar o celular não perde nada |
| 6 | Prompts | 150 + 20 aprovados |
| 7 | Visual, animações, sons gerados no navegador | Legível na TV e bom no celular |
| 8 | `README.md` com "como jogar na noite" | Sigo o passo a passo sem ajuda |

Fazer um commit ao fim de cada etapa.

## 9. Como rodar na noite
**Mesma rede Wi-Fi (padrão):** `npm start`. O servidor detecta o IP local e a TV mostra o QR. No Windows, permitir o Node em redes privadas quando o firewall perguntar.

**Se o Wi-Fi bloquear ou alguém estiver longe:** usar um túnel temporário da Cloudflare, `cloudflared tunnel --url http://localhost:3000`, e fazer o QR apontar para o endereço gerado (variável `PUBLIC_URL`).

## 10. Antes da festa
- [ ] Partida com 11 bots sem erro
- [ ] Teste real com 2 ou 3 celulares (Android e iPhone)
- [ ] PC ligado na TV e sem suspender
- [ ] Plano B do túnel testado

## Depois (não fazer agora)
Modo desenho, modo blefe, temas de prompts, hospedagem permanente.
