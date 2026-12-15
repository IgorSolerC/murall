# A tela única para tudo o que ainda abre o editor de sempre

O plano para levar à tela única (a leitura que escreve no lugar, `PLANO-EDITAR-NA-LEITURA.md`) tudo o que ainda abre o
`ReviewEditor`, até ele sair do código. Quem pegar daqui: leia "O que ainda abre o editor de sempre", "Decisões" e "Como
trabalhar", depois a rodada em aberto. Marque cada item quando terminar, com o BUILD e o que foi medido.

## O pedido (dono do projeto, 14/dez)

> Depois quero que faça um grande planejamento de como implementar o novo editor para tudo que está faltando.

Em resposta à lista do que ficou no editor de sempre ao fim do `PLANO-EDITAR-NA-LEITURA.md` (BUILD 1365): o canvas, a
compartilhada que só se lê, o "Ver o progresso" de uma carta, a "Nova carta" de um baralho, a nova pelo link ao lado do
editor, as análises, os pendentes e os desejos.

Valem as considerações finais do dono, as mesmas da tarefa anterior: estética e uso intuitivo e fácil; reaproveitar
peças e padrões, sem reinventar (o novo só quando não se parece com nada que existe); o compartilhado não pode quebrar
(duas pessoas no mesmo item ao mesmo tempo); a peça usada em vários lugares é testada em todos eles; desempenho em murais
de milhares de fichas e em aparelhos fracos; o Impeccable no começo e no fim; uma feature por vez, cada uma fechada com
`/code-review medium` antes da próxima, e `/code-review high` no fim.

## O que ainda abre o editor de sempre (levantado no código em 14/dez, main 66eae1d4)

| # | Caminho | Onde começa | O que o editor faz lá |
|---|---|---|---|
| 1 | **Editar uma análise** (jogos, livros, filmes, séries, animes, músicas) | o Editar da leitura (`editHere` → `edit.emit`, porque `editaNoLugar` exige `isNote`), o menu da ficha (`desk.editReview` → `app.editReview` → `editor().openAt`) | a obra na faixa (com Trocar), a fileira de etiquetas (Data, Horas nos jogos e Páginas nos livros, Dificuldade, Capa, Quem vê; Artista e Vinil na música), "Como foi?" (`app-status-picker`), "Que nota?" (`app-score-picker` por categoria, com o peso, a média ao vivo), os bônus (`app-bonus-picker`), a nota final na mão, o veredito (`app-verdict-picker`), "O que achou?" (o `RichEditor`), a aba Cartolina, o pé (Apagar, Ao lado, Cancelar, Salvar e a setinha do Feed) |
| 2 | **Nova análise** | `newReview` fora das Anotações (`editor().open(…, mural.reviewKind())`) | a busca da obra (`app-game-search`) e, escolhida, o mesmo de 1; o "Salvar pra depois" (`saveForLater`: vira pendente) |
| 3 | **Mais uma vez da obra** (a rejogada, releitura, reassistida) | `writeRevisit` (o Mais da leitura), `besideRevisit` (a ficha ao lado do editor) | o de 2 com a obra presa (`revisitRoot`, sem Trocar) |
| 4 | **Terminar um pendente** | `openDraft` (Pra depois) | o de 2 com a obra do pendente (`fromDraft`); pregar tira o pendente; "Tirar dos pendentes" (`removeDraft`) |
| 5 | **Um desejo que vira análise** | `openWish` (Wishlist) | o de 2 com a obra do desejo (`fromWish`); pregar tira o desejo |
| 6 | **Detalhes do canvas** | o Detalhes da página do canvas (`canvas-page.ts` `details` → `desk.editReview`; `escrever` devolve false para o canvas) | a aba "Canvas": o nome e a fileira (Grupo, Pasta, Tags, Data, Quem vê); sem texto, sem Cartolina, sem Kanban e sem Flashcards (PLANO-CANVAS.md, 3.3 e 4.1) |
| 7 | **A compartilhada que só se lê** | o Editar dela (`escrever` devolve false sem `canWrite`) | `readOnly`: o nome e o texto travados; só o Kanban e a carta, que são de cada um (`onlyPlace` ao salvar) |
| 8 | **"Ver o progresso" de uma carta** | o menu da carta nos Flashcards (`study-page.ts`, `part: 'progresso'`) | a aba Flashcard com o progresso aberto (`flashcard().showProgress()`) |
| 9 | **"Nova carta" de um baralho** | os Flashcards (`study.pending` → `newNoteIn` → `editor().openInCategory`) | a anotação nova já na aba Flashcard, no baralho pedido |
| 10 | **A nova pelo link da ficha ao lado do editor** | `besideNewNote` (a leitura posta ao lado do editor de sempre) | troca o que o editor tinha pela nota nova do link (`openNote`) |
| 11 | **O editor embutido do lado a lado** | `editHere` com duas abertas quando a do lado não escreve no lugar (análise, canvas, só-leitura): `editingHere`, `<app-review-editor #editorLado [embedded]>` | o editor inteiro dentro de um dos lados |

Os testes do editor de sempre: 13 specs, 162 casos (`review-editor.audience` 16, `.beside` 13, `.canvas` 3, `.defaults`
13, `.flashcard` 29, `.labels` 17, `.music` 6, `.preview` 9, `.props` 38, `.remove` 5, `.save-key` 5, `.scroll` 3, o
principal 5), e o `kanban-wall.ui.spec.ts`, que o monta. Nenhum caso sai sem o equivalente na leitura (R0 faz a tabela).

## Contexto

- **A tela única de hoje** (`src/app/ui/review-reader.ts`, ~4.600 linhas): `editarNoLugar`, `salvarNoLugar`,
  `cancelarNoLugar`, `saiDoLugar`, `criar`/`criaJa` (a nova), `escrever` (o Editar de fora); a cabeça (a fita do nome
  `capa-fita`, o subtítulo, `app-linha-da-nota` com as partes de `app-parte-da-nota`); o trilho da escrita e a folha ao
  lado (`app-escrita-lado`: Cartolina com `app-card-kit`, Kanban com `app-kanban-props`, Flashcards com
  `app-flashcard-tab`); o pé da escrita (a régua do Visual, Mais, Cancelar, Salvar com a setinha `app-feed-menu pe`).
- **O rascunho**: `src/app/ui/nota-rascunho.ts` (`NotaRascunho`: o nome, o grupo, a pasta, as tags, a data, a capa, quem
  vê, `announces`/`wasAudience`, `startFrom`/`startNew`, `saveNote` com a base de quando se começou, o grupo
  compartilhado na nuvem). O `ReviewEditor` e a leitura usam o mesmo (R1 da tarefa anterior).
- **O editor de sempre**: `src/app/ui/review-editor.{ts,html,scss}` (2.003 + 610 + 1.082 linhas). A parte das análises:
  `save()` (monta a `Review` com `scores`, `weights`, `bonuses`, `hoursPlayed`, `status`, `difficulty`, `verdict`,
  `finalOverride`, `revisitOf`, os campos da cartolina e da arte), `missingScores`/`noneCounts`/`focusFirstMissing`, a
  busca (`app-game-search`, `swapGame`), `saveForLater`/`removeDraft`/`cancelDraft`, a música (`artistValue`,
  `musicGame`, o vinil).
- **A leitura de uma análise** (o que fica parado ao escrever): a `.top` com a capa grande (`app-cover-sleeve`, ou o
  `app-record-cover` na música) e a faixa do status, as `.words` (de quem, quem vê, o dia, as horas, o ano), o
  `.judgement` (`app-judge-label` com o veredito, `app-skulls`), os bônus (`app-bonus-sticker`) e o `app-boletim`
  embaixo; depois o texto.
- **O laboratório**: uma branch nova, `lab/tela-unica-em-tudo`, numa worktree própria (`D:/Projetos/murall-lab-tudo`),
  servida em `http://localhost:4852` com `?semente`. A semente ganha uma análise de cada mural (com bônus, nota na mão,
  veredito e rejogada), um pendente, um desejo, um canvas e uma compartilhada só de leitura.
- **Scripts de medida** (`.angular/pulos/`, fora do git): os da tarefa anterior (`medir.mjs`, `rola-lado.mjs`,
  `r-titulo.mjs`, `r-seta.mjs`, `smoke-prod.mjs`) apontados para o laboratório novo.

## Como trabalhar (regras do dono)

- **Uma feature por vez**: cada rodada começa com a crítica do Impeccable (`critique` da peça que muda) e termina com o
  `polish`, a medição, fotos 2x (computador e celular, claro e escuro), a medida "nada rola de lado" de 1440 a 320px em
  cada estado, `/code-review medium`, as correções dele, commit e push no laboratório. Só então a próxima.
- **Commit** no nome do usuário, sem `Co-Authored-By`, push logo depois; mensagem em português no estilo do `git log`.
- **Outra sessão usa o mesmo checkout do main**: só os seus trechos no índice; `git diff --cached` antes do commit.
- **No main, todo commit**: sobe `BUILD` (`src/app/core/build.ts`), uma linha nas Novidades (`src/app/core/news-list.ts`,
  id novo; ajustes do mesmo dia numa entrada), `npx ng build` e a fumaça da produção (`smoke-prod.mjs`) antes.
- **Teste novo** que falha sem o conserto; só os specs tocados no meio; a suíte inteira (~9 min) uma vez, no fim.
- **As regras do CLAUDE.md da raiz**: os botões de hover pelo `_etiqueta-acoes.scss`; a visita monta as mesmas peças
  (a leitura é peça da visita: nada que escreve entra nela por import, só pelo que a página do dono dá, e
  `scripts/visita-mesmas-pecas.test.mjs` tem de passar); o texto numa folha só (`texto-unico.spec.ts` quando o texto da
  anotação for tocado); a aba velha grava sem perder o que não conhece (campo novo guardado ganha o teste em
  `keep-unknown.spec.ts`); sair da conta apaga tudo (nada novo guardado no navegador sem entrar em `wipeBrowser`).
- **O que é de uma peça do main** (um conserto que o main também tem) vai no main e é copiado para o laboratório; o que é
  da tela única vai só no laboratório, que vai para o main **com o ok do dono**, em levas: R1–R3 (as anotações, D8–D10)
  podem ir antes das análises.

## A direção (o brief, pelo Impeccable `shape`)

**Quem e quando.** O dono, logo depois de terminar (ou largar) um jogo, um livro, um filme: a opinião está fresca, e
pregar a ficha tem de levar menos de um minuto (PRODUCT.md). Também lendo uma análise antiga e querendo mudar a nota, o
status ou uma frase. E o canvas, a carta e a compartilhada, que hoje caem numa tela que não é a dele. Modo Operate: dar
a nota e escrever são a tarefa.

**O resultado.** Uma folha só para ler e escrever qualquer ficha. A análise, como a anotação, acorda para a escrita no
lugar: o que a leitura mostra (a obra, o status, o dia, as horas, a nota, os bônus, o veredito, o boletim) é o que se
mexe, no mesmo lugar. Prova: nada pula ao entrar no Editar (`medir.mjs` vazio), as fotos iguais fora do que a escrita
mostra de propósito, e os 162 casos do editor de sempre com o equivalente na leitura.

**A mão.** A mão limpa do DESIGN.md ("The two hands") para a máquina da escrita (as etiquetas, as partes, o pé, os
segmentos), a mão do ofício para o que é conteúdo e já está na leitura (a capa colada, a etiqueta do julgamento, os
adesivos dos bônus, o boletim). Nada de peça nova onde já existe uma: `app-score-picker`, `app-status-picker`,
`app-bonus-picker`, `app-verdict-picker`, `app-difficulty-picker`, `app-game-search`, `app-parte-da-nota`,
`app-linha-da-nota`, `app-escrita-lado` e o pé da escrita mudam de lugar, e se vestem na mão limpa só onde moram na
escrita.

## Decisões

- **D1. O editor de sempre sai.** Ao fim, nenhum caminho abre o `ReviewEditor`: ele, o `editor-lado` embutido na leitura
  e o `<app-review-editor>` do `app.html` saem do código (R13). As peças que ele montava ficam (D-acima, "A mão"). O
  palco da prévia ao vivo (a ficha sendo feita, "Ficha inteira"), que o plano anterior deixou guardado atrás de uma chave
  (D6 dele), sai junto; a tarefa que o trouxer de volta parte da história do git (o commit de R13 diz qual) e do
  `app-review-card` com `preview`, que continua.
- **D2. Um rascunho para toda ficha.** O que o `ReviewEditor.save()` monta para a análise vai para o rascunho, ao lado do
  que a `NotaRascunho` já tem: a obra (`game`, a troca, a rejogada presa), o status, as notas e os pesos, os bônus, a nota
  na mão, o veredito, as horas, a dificuldade, o artista e o vinil, a origem (`fromDraft`, `fromWish`). Um rascunho só
  (`NotaRascunho` vira `FichaRascunho`, com a parte da análise num arquivo dela, `ui/analise-rascunho.ts`, para a anotação
  não carregar o que não usa), um salvar só (`saveReview` ao lado de `saveNote`, com a base de quando se começou e a
  troca da original na rejogada, `swap`), uma pergunta de descartar só. O `ReviewEditor` passa a usá-lo primeiro (R4),
  sem mudar nada à vista, para os 162 casos provarem a mudança antes de a leitura escrever.
- **D3. A cabeça da análise escrevendo.** A fita é o nome da obra, que não se digita: clicar nela (ou no lápis, depois do
  fim do nome, como na anotação) abre a busca (`app-game-search`) num papel solto por cima, com o nome atual na caixa
  (trocar a obra); na rejogada, a fita fica presa e o lápis sai. A linha das etiquetas (`app-linha-da-nota`, com o
  conjunto de partes da análise) traz, à esquerda: **Status** (o `app-status-picker` na parte), **Data** (com a palavra
  do status: "Concluído em", "Jogado até", `dayLabel`), **Horas** nos jogos e **Páginas** nos livros (a parte das horas de hoje; os outros murais não contam), **Dificuldade** (o
  `app-difficulty-picker`; só nos murais que têm), **Capa**; na música, **Artista** (a aba dela no mural) e **Vinil** (o
  que toca); **Quem vê** na ponta direita. Lendo, a linha é a de hoje das `.words` (não muda); escrevendo, ela é a mesma
  linha da anotação, no mesmo lugar das `.words` (o que a escrita acrescenta ocupa o lugar do que a leitura tira).
- **D4. O julgamento no lugar.** O boletim (`app-boletim`) escrevendo vira as notas: cada linha dele, no mesmo lugar e na
  mesma ordem, ganha o `app-score-picker` da categoria, com o peso e o "Não tem". A etiqueta do julgamento
  (`app-judge-label`) mostra a média ao vivo; clicar nela abre a parte da nota final ("Dar a nota final na mão" / "Usar a
  média", a média que daria). Os adesivos dos bônus ficam onde estão, com um "Bônus" na ponta da fileira que abre o
  `app-bonus-picker` numa parte; o veredito se escolhe na mesma parte da etiqueta do julgamento (`app-verdict-picker`).
  As caveiras abrem a Dificuldade. A capa grande e a faixa do status não mudam (a faixa abre o Status, como a etiqueta).
  Os erros moram no lugar deles, como a fita sem nome: a nota que falta acende a linha do boletim, o status que falta a
  etiqueta, a hora errada a etiqueta das horas; o Salvar leva o cursor ao primeiro (`focusFirstMissing`, na leitura).
- **D5. Criar a análise.** "Nova ficha" num mural de análises (o botão do alto e a tecla N) abre a leitura escrevendo,
  com a fita vazia e o cursor nela: a fita é a caixa da busca (digitar o nome da obra, os resultados de `app-game-search`
  num papel solto embaixo dela); escolhida, a obra preenche a capa, o "de quem" e o ano, e o cursor vai ao Status. O
  pendente (4) e o desejo (5) abrem a mesma nova com a obra já escolhida; a rejogada (3), com a obra presa. "Salvar pra
  depois" (só a nova) e "Tirar dos pendentes" (o pendente) moram no Mais da escrita. Pregar vai para o mural do tipo
  (`landSaved`: `wallPath`, `goLand`), e a leitura fecha (como a anotação nova, 14/dez).
- **D6. O trilho da análise escrevendo**: **Ficha** (o julgamento e o texto, o lugar da escrita), **Cartolina** (a mesma
  folha ao lado, com o estojo) e **Ao lado**. Sem Kanban e sem Flashcards (que são das anotações). O texto ("O que
  achou?") é o Visual no lugar, como na anotação, com o mesmo convite do editor de sempre.
- **D7. O pé da análise escrevendo** é o da anotação: a régua, Mais (Salvar pra depois, Tirar dos pendentes, Apagar),
  Cancelar, Salvar ("Pregar no mural" / "Pregar só pra mim" na nova) com a setinha do Feed, Ctrl+S e Esc.
- **D8. O canvas escrevendo.** O Detalhes da página do canvas abre a leitura dele (o quadro só de ver, que já existe no
  lado a lado) escrevendo: a fita do nome e a linha (Grupo, Pasta, Tags, Data, Quem vê); o quadro fica parado, com um
  "Editar o quadro" que leva à página dele (onde o quadro se escreve). Trilho: **Canvas** e **Ao lado** (sem Cartolina,
  Kanban e Flashcards, como hoje). Salvar volta para a página do canvas, de onde se veio.
- **D9. A compartilhada só de leitura.** O Editar dela abre a escrita **só do seu lado**: o texto, a fita e a linha
  continuam como lidos (travados, com o cadeado e a frase "Só quem escreve nela muda isso"), e o trilho traz **Anotação,
  Kanban e Flashcards**, que são de cada um. O Salvar grava só o lugar no quadro e a carta (`onlyPlace`), sem tocar na
  anotação nem na nuvem dela. O pé diz "Editar o seu Kanban e carta" no title, e o botão continua "Editar".
- **D10. As cartas.** "Ver o progresso" abre a anotação escrevendo, com a folha dos Flashcards ao lado e o progresso dela
  aberto (`showProgress` pela `EscritaLado`); a carta de outra pessoa (só leitura) cai em D9. "Nova carta" de um baralho é
  a nova anotação (`criar`) com a folha dos Flashcards aberta e o baralho pedido já escolhido (`study.pending` lido pela
  folha, como o editor de sempre lia); Cancelar larga o pedido (`novaLargada` já limpa o `study.pending`).
- **D11. O lado a lado sem o editor embutido.** Com duas abertas, cada lado escreve no seu lugar para todo tipo (análise,
  canvas, só-leitura); o `editingHere`/`editor-lado` sai. A nota nova de um link abre no lado do link, escrevendo (se esse
  lado tem algo por salvar, pergunta antes, `whenFree`); `besideNewNote` e `besideRevisit` saem com o editor (a rejogada
  pedida da ficha ao lado abre no lado dela).
- **D12. A música.** O vinil (`app-record-cover`) fica onde está; escrevendo, a parte **Vinil** escolhe a amostra (a de
  hoje do editor), **Artista** escolhe a aba, e a forma (álbum ou música) vem da obra escolhida, como hoje.
- **D13. Desempenho.** A busca, os pickers e o estojo só montam quando abrem (`@defer`); o rascunho da análise não toca no
  store a cada toque; nada muda nas fichas do mural. Medir o Editar de uma análise (`inp-editar.mjs`) e a primeira
  abertura de cada parte com a CPU 4× mais lenta; o bundle inicial não cresce (a leitura já está nele: o que a análise
  acrescenta vem num pedaço à parte), e cai ao tirar o editor (R13).
- **D14. O que não muda.** A visita e a ficha de outra pessoa (`owner() !== null`), as fichas do mural, o PDF, o
  Markdown, a comparação com amigos e o ranking. Nenhum campo novo é guardado (a análise grava os mesmos campos de hoje):
  se algum aparecer, ele ganha o teste da aba velha e, se for do navegador, a limpeza do logout.

## Pontos que pedem o ok do dono (as fotos de cada um vão com a rodada)

1. D1: o palco da prévia ao vivo sai do código com o editor (volta pela história do git, numa tarefa própria).
2. D4: o boletim que vira as notas no lugar, a média ao vivo na etiqueta do julgamento e o veredito e a nota na mão na
   parte dela (a maior mudança à vista).
3. D5: a fita como a caixa da busca da obra na análise nova.
4. D9: a escrita "só do seu lado" na compartilhada de leitura.

## Rodadas

**No main até a R13** (BUILD 1396, 15/dez): o editor de sempre saiu; tudo se escreve e se cria na leitura. Falta o Fim.

- [x] **R0. Começo.** O laboratório novo (branch, worktree, porta 4852, a semente com uma ficha de cada caso da tabela).
  A crítica do Impeccable do editor de sempre nas análises e da leitura de uma análise, com fotos de antes (os seis
  murais, computador e celular, claro e escuro). A tabela de cobertura: cada um dos 162 casos do editor de sempre com o
  caso que o prova na leitura (os que já existem e os que cada rodada escreve), em `PLANO-TELA-UNICA-EM-TUDO.cobertura.md`.
  Feito em 14/dez: a semente entra com `?semente` no endereço; 54 fotos em `.angular/pulos/tudo` (nada rola de lado);
  a crítica (23/40) em `PLANO-TELA-UNICA-EM-TUDO.critica-r0.md`, que confirma D3, D4, D5 e D7 e pede, além do plano: o pé
  com Cancelar sempre e o que é do caso no Mais (D5), o peso dito de verdade ("Conta 2×") e nada de caveiras vazias na
  leitura (D4), o desejo sem "Como foi?" (D6), e o h2 → h4 da nova. A cobertura achou 90 casos das anotações sem rodada:
  entram na R3b.
- [x] **R1. As cartas (D10).** "Ver o progresso" e "Nova carta" de um baralho na leitura. Prova: o progresso aberto na
  folha; a nova carta pregada no baralho pedido; Cancelar larga o pedido; os casos de `review-editor.flashcard` que
  tratam disso, portados.
  Feito em 14/dez (`review-reader.cartas.spec.ts`, 5 casos): `escrever(r, 'flashcard', true)` abre o progresso pela
  `EscritaLado`; `criar({ parte: 'flashcard' })` abre a folha depois de desenhada, e o cursor volta à fita (na janela
  estreita, fica na folha que cobre o texto); a nova só dos Estudos não pergunta grupo nem tag; o App limpa o pedido ao
  largar a nova e nas outras novas; e, além do plano, a carta pregada dos Flashcards fica neles ("“X” entrou em Y"), sem
  pular para o mural onde ela não está (o editor de sempre pulava). Os outros 24 casos de `review-editor.flashcard` são
  da carta em geral e vão para a R3b.
- [x] **R2. A compartilhada só de leitura (D9).** A escrita só do seu lado. Prova: duas pessoas (uma escreve, a outra só
  lê) mexendo ao mesmo tempo: a do lado só-leitura salva o Kanban e a carta sem gravar a anotação nem derrubar a escrita
  da outra; o cadeado e a frase; os casos de `readOnly` portados.
  Feito em 14/dez (`review-reader.so-leitura.spec.ts`, 5 casos): `escrever` aceita a que só se lê, e `soDoLado` deixa o
  nome, a linha e o texto como lidos (as tarefas não se marcam), com o cadeado e a frase "Só quem escreve nela muda isso.
  O Kanban e o flashcard são seus." logo abaixo da linha; o trilho fica Anotação, Kanban e Flashcards; o Mais só tem o
  Sair/Apagar; sem a setinha do Feed. O Salvar aplica só o lado (`aplicaLado`) e avisa `onlyPlace` quando mudou algo; a
  anotação que chegou de quem escreve nela enquanto isso fica intocada. O Editar do pé leva o title "Editar o seu Kanban e
  flashcard" (o "Você só lê esta anotação" fica para a análise compartilhada, que não tem lado).
- [x] **R3. O canvas (D8).** O Detalhes da página do canvas na leitura. Prova: o nome, o grupo e quem vê salvos; o canvas
  compartilhado com duas pessoas; Salvar volta à página; `review-editor.canvas` portado. Depois de R3, nenhuma anotação
  abre o editor de sempre (a leva que pode ir ao main antes, com o ok do dono).
  Feito em 14/dez (`review-reader.canvas.spec.ts`, 4 casos): `escrever` aceita o canvas; escrevendo, a capa (a fita e a
  linha) aparece sobre o quadro, com as margens do papel, e o quadro fica de beirada a beirada; o trilho é só o Canvas (e o
  Ao lado); o "Editar o quadro" no canto do quadro (e embaixo do aviso, se ele não chegou) leva à página dele, perguntando
  antes se há o que salvar. Vindo do Detalhes da página (`escrever(…, fechaAoSair)`, que o App passa quando a rota é a do
  canvas), o Salvar e o Cancelar fecham a leitura e a página fica; de outro lugar, voltam à leitura. O canvas continua
  abrindo em tela cheia de todo lugar (D4 do PLANO-CANVAS.md): a leitura dele só aparece Ao lado e no Detalhes.
- [x] **R3b. Os casos das anotações, na leitura.** Os 114 casos (90 da R0 e os 24 da carta em geral que saíram da R1) do editor de sempre que provam a anotação (o nome, as
  etiquetas, as perguntas do grupo e da tag, como a nova nasce, o Kanban, a carta, a cartolina, o Apagar, o Ctrl+S, o X que
  pergunta, o limite do texto, o grupo compartilhado que muda na nuvem) refeitos na escrita da leitura, spec a spec
  (`.props`, `.labels`, `.defaults`, `.audience`, `.remove`, `.save-key`, o principal), com o que eles acharem consertado.
  Sem nada novo à vista. Fecha a leva das anotações.
  Feito em 14/dez (BUILD 1384–1386): `review-reader.audience`, `.props`, `.labels`, `.escrita` e `.flashcard` (110 casos), e
  a caixinha da Confirm em `confirm.spec`. Achado e consertado por eles: as tags sugeridas voltam a ser as do mesmo lugar
  (o mural, o Kanban ou os dois); o link para uma anotação que não existe a cria ali mesmo, com o Desfazer; o texto
  comprido demais diz quanto tirar; o Salvar diz o atalho de quem usa (⌘S no Mac); e as prévias da folha ao lado (a ficha,
  a coluna do Kanban e o verso da carta) mostram o texto que se escreve, não o salvo (só com a folha à vista, para a
  escondida não redesenhar a cada tecla).
- [x] **R4. O rascunho da análise (D2).** `FichaRascunho` e `ui/analise-rascunho.ts`; o `ReviewEditor` passa a usá-lo, sem
  nada à vista. Prova: os 162 casos passam sem tocar neles; um spec novo do rascunho (montar, o "mudou?", a rejogada com a
  troca da original, o pendente e o desejo que saem ao pregar).
  Feito em 14/dez (BUILD 1387): `ui/analise-rascunho.ts` (`AnaliseRascunho`, ao lado do `NotaRascunho`, que não carrega
  nada dela): as notas e os pesos, os bônus, a nota na mão, o status, o veredito, a dificuldade, as horas, o pendente e o
  desejo, o "mudou?" (`state`), o que falta (`blocked`), `build` e `saveReview` (a base, a troca da original, o pendente e
  o desejo que saem). O `ReviewEditor` usa os sinais dele com os nomes de sempre; os 184 casos do editor e do quadro passam
  sem tocar neles; `analise-rascunho.spec.ts` com 8 casos. O nome `FichaRascunho` fica para quando a leitura juntar as
  duas partes (R5), para não trocar o nome em toda a leitura à toa.
- [x] **R5. A cabeça da análise (D3).** A fita da obra com a busca, o lápis, a linha com as partes da análise. Prova: nada
  pula no Editar (`medir.mjs`); a linha lendo igual à de hoje; cada parte abre, muda e salva; `review-editor.labels` e
  `.props` (as partes da análise) portados.
  Feito em 15/dez (BUILD 1388), atrás de `ANALISE_NA_LEITURA` (desligado no site até a R7; os specs ligam): o Editar de uma
  análise (fora a música, R9) escreve na leitura. A fita é um botão com o nome da obra que abre `app-game-search` num papel
  solto (`papel-solto` em `_parte-limpa.scss`, o mesmo da parte aberta); a obra escolhida passa por `AnaliseRascunho.pick`
  (a capa da Steam, o artista principal, agora também do editor de sempre); na rejogada, presa. A linha
  (`etiquetasDaAnalise`: Status, Data com a palavra do status, Horas ou Páginas, Dificuldade, Capa, Quem vê) entra no lugar
  das palavras de dia e horas (`.words`), e as partes Status, Horas e Dificuldade moram no `ParteDaNota` (o editor de sempre
  usa as mesmas). O trilho é Ficha, Cartolina e Ao lado; o Salvar grava pelo `saveReview` e abre o que falta.
  `review-reader.analise.spec.ts` com 7 casos. Ficam para as próximas: o `medir.mjs` com a análise (R7, quando ligar), as
  fotos, e as notas, que o boletim escreve na R6.
- [x] **R6. O julgamento no lugar (D4).** O boletim que vira as notas, a média ao vivo, a nota na mão, os bônus, o
  veredito, as caveiras, os erros no lugar. Prova: as notas e os pesos gravados; a nota na mão e a volta à média; os
  erros com o cursor no primeiro; nada rola de lado de 1440 a 320px; os casos de notas, bônus e veredito portados.
  Feito em 15/dez (BUILD 1389), atrás de `ANALISE_NA_LEITURA`: `ui/julgamento-no-lugar.ts` com duas peças.
  `JulgamentoNoLugar` ocupa a etiqueta e a fileira dos bônus: a etiqueta com a média ao vivo abre a parte da nota final (a
  nota na mão, que começa na média, e o veredito); as caveiras abrem a Dificuldade da linha; os adesivos ficam, com um
  "Bônus" que abre o `app-bonus-picker`. `BoletimNoLugar` troca o boletim pelos `app-score-picker` na ordem dele, com o
  peso e o "Não tem". A nota que falta acende a linha dela, e o cursor vai para ela; a nota na mão errada abre a parte, com
  o erro; o Esc fecha só a parte. Mais 7 casos em `review-reader.analise.spec.ts`. A medida de 1440 a 320px fica para a
  R11 (o celular), quando a análise já estiver ligada.
- [x] **R7. O texto, o trilho e o pé da análise (D6, D7).** O Visual no lugar do texto da análise, o trilho com Ficha,
  Cartolina e Ao lado, o pé com o Mais, a setinha do Feed, Ctrl+S, Esc e a pergunta de descartar. Prova:
  `review-editor.audience`, `.save-key`, `.remove` e `.scroll` portados; a cartolina da análise salva pela folha ao lado.
  Feito em 15/dez (BUILD 1390): `ANALISE_NA_LEITURA` ligado; o App já mandava o Editar pela `escrever`, que agora aceita
  a análise (a música fica no editor de sempre até a R9; a nova e a rejogada, até a R8). O texto, o pé (Cancelar, Salvar
  e a setinha do Feed) e o trilho eram os da anotação; o Mais da análise escrevendo tem só o "Remover do mural". A linha
  das etiquetas fica depois de quem fez, no lugar do dia e das horas. Mais 3 casos (o Mais, o Ctrl+S, a cartolina pela
  folha ao lado); os do Feed e da rolagem da anotação valem pelo mesmo pé. Fotos em `.angular/pulos/tudo/r7-*`.
- [x] **R8. Criar a análise (D5).** A nova pela fita que busca, o pendente, o desejo, a rejogada, o Salvar pra depois.
  Prova: pregar leva ao mural do tipo (também de fora dele, `goLand`); o pendente e o desejo saem ao pregar e ficam ao
  cancelar; a rejogada mais antiga que a original troca as duas (`swap`); `review-editor.defaults` e `.spec` portados.
  Feito em 15/dez (BUILD 1391): `ReviewReader.criarAnalise` (a nova do mural com a busca da obra já aberta; o pendente e
  o desejo com a obra e o id deles; a rejogada com a obra presa, a cartolina da original e o Voltar para ela) e
  `NotaRascunho.startNovaAnalise`. O App manda a nova, o pendente, o desejo e a rejogada para a leitura (a música fica no
  editor de sempre, R9). O pé da nova tem o Salvar pra depois (pergunta se o escrito se perde); o Mais tem o "Usar as
  notas da original" na rejogada e o "Tirar da fila" ou "da wishlist". Pregar fecha a leitura e o App leva ao mural
  (`onSaved`), como o editor de sempre. Mais 7 casos em `review-reader.analise.spec.ts`; os de `review-editor.defaults` e
  `.spec` que são da anotação já valiam pela R3b. Fotos `.angular/pulos/tudo/r8-*`; no celular, o Pra depois só com o ícone.
- [x] **R9. A música (D12).** Artista, Vinil e a forma. Prova: `review-editor.music` portado; o vinil toca a amostra
  escolhida.
  Feito em 15/dez (BUILD 1392): a música passa pela trava da análise (`analiseAqui`) e pelo App. Na linha, Artista e Vinil
  (`etiquetasDaAnalise`, `musica`) abrem os mesmos `app-music-fields` do editor de sempre, num pedaço à parte, dentro da
  `ParteDaNota` (que conta o link que não toca por `problemChange`, e ele impede o Salvar, com o Vinil aceso). A obra
  escolhida na busca abre o Vinil já, com o artista e a faixa do catálogo. A capa e o vinil seguem a obra do rascunho
  (`obraAVista`): o vinil toca a amostra escolhida antes de salvar. `review-reader.musica.spec.ts` com 5 casos (os de
  `review-editor.music`). Fotos `.angular/pulos/tudo/r9-*`.
- [x] **R10. O lado a lado sem o editor embutido (D11).** Cada lado escreve no lugar para todo tipo; a nota do link no
  lado dele; a rejogada no lado dela. Prova: `review-editor.beside` portado; duas análises escrevendo, uma em cada lado;
  a mesma ficha não se escreve nos dois lados (o aviso de hoje).
  Feito em 15/dez (BUILD 1393): o `editHere` não abre mais o editor embutido (com a trava ligada, todo tipo escreve no
  lugar; o resto vai ao editor de sempre); o `editingHere`, o `<app-review-editor class="editor-lado">` e o que só ele usa
  saem com o editor, na R13. A nova (`criar`, `criarAnalise`) abre pelo `abreNovaAqui`: com duas abertas, só no seu lado,
  com o que ele mostrava de Voltar; pregada, fica lida ali, e o Cancelar, o Pra depois e o Tirar da fila voltam a ele. O
  lado de dentro cria a nova do link (`criarDoLink`, no grupo e na pasta da anotação do link) e a rejogada nele mesmo
  (`sideCreate`, `sideRevisit`), sem passar pelo App. Mais 4 casos em `review-reader.edit-beside.spec.ts` (o `settle` dele
  não espera as animações sem fim, que a análise tem); os de `review-editor.beside` são do editor e saem na R13.
- [x] **R11. O celular.** O trilho na barra do alto, a folha de baixo, a régua sobre o teclado, os pickers com alvos de
  44px, a busca da obra com o teclado aberto. Prova: fotos 2x a 390 e 320px de cada estado, nada rola de lado.
  Feito em 15/dez (BUILD 1394): fotos 2x a 390 e 320 (jogos, livros, filmes, músicas: escrevendo, a nota final, o
  boletim, o status, o vinil, a busca da obra) em `.angular/pulos/tudo/r11-*` e `r9-*-cel-*`; a 320, a busca da obra
  passava da borda do papel (a coluna do papel solto era `auto`): `papel-solto` tem uma coluna da largura dele. Os
  alvos medidos a 320 com toque (`.angular/pulos/r11-alvos.mjs`): a nota do boletim, as caveiras e o Colar bônus
  passam a 44px no dedo (a nota, de alto: os onze números se encostam na largura da linha). Só a régua do pé rola de
  lado (`ferramentas.rola`, de propósito).
- [x] **R12. O compartilhado, a visita e a aba velha.** A visita e a ficha de amigo iguais às de hoje
  (`visita-mesmas-pecas.test.mjs`, `visit-study.spec.ts`); a aba de antes do deploy salvando uma análise sem perder
  campo; duas abas escrevendo a mesma análise (a versão guardada, não some calado).
  Feito em 15/dez (BUILD 1395): nada a mudar no código, só a prova. A análise salva pelo mesmo `saveReview` com a base de
  quando se começou: a loja guarda nas versões a que chegou no meio (`keep(…, 'editor')`), e o LocalData de uma aba velha
  leva junto o campo que ela não conhece (`keepsUnknownData` das prateleiras). `review-reader.aba-velha.spec.ts` prova as
  duas com o LocalData de verdade. A visita e a ficha de amigo não têm o Editar (a escrita só abre por ele): os specs da
  visita (`visit-study`, `visit-canvas`, `visit-kanban`, `review-reader.visit-beside`) e `visita-mesmas-pecas.test.mjs`
  passam como estavam.
- [x] **R13. Tirar o editor de sempre (D1).** `review-editor.{ts,html,scss}`, o `editor-lado`, o `<app-review-editor>` do
  `app.html`, os caminhos de `app.ts` (`editor()`, `besideNewNote`, `besideRevisit`, `returnTo` do editor, `handOff`), o
  `EditorPart` reduzido ao que a leitura usa; os 13 specs do editor saem, com a tabela de cobertura toda marcada. Prova:
  o build sem o editor, o bundle inicial e o da leitura medidos antes e depois, a suíte inteira.
  Feito em 15/dez (BUILD 1396): saem `review-editor.{ts,html,scss}`, `review-editor-palcos.scss`, os 13 specs dele e os
  dois casos de `kanban-wall.ui.spec` que o montavam; o `<app-review-editor>` do `app.html` (com as duas leituras de
  dentro dele); de `app.ts`, o `editor()`, o `returnTo`, o `onEditorClosed`, o `handOff`, o `besideRevisit` e o
  `besideNewNote` (o `editReview` só chama o `escrever`); da leitura, o `editingHere`, o `editor-lado`, o `openEditors`,
  o `editorSaved`, o `editorClosed`, o `editorAlone` e o `dropEditor`; e a trava `ANALISE_NA_LEITURA`. O `SavedEvent`
  mora em `ui/saved-event.ts`; o `EditorPart` já era só `'progresso'`. A cobertura toda marcada (os 39 que faltavam: os
  do editor saem com ele, dizendo onde a leitura prova o dela; 3 casos novos em `review-reader.analise.spec.ts`). O
  bundle inicial: 3,79 MB → 3,47 MB (1,04 MB → 974 kB na rede); a leitura vem nele. A suíte inteira roda no Fim.

## Fim

- [x] Crítica final do Impeccable (`critique`, depois `polish`) da tela única nas análises, no canvas e nas cartas, com
  as correções.
  Feito em 15/dez (BUILD 1397): 27/40 (`.impeccable/critique/2026-12-15T06-05-01Z__…`). Corrigidos: a linha da análise
  quebra em outra fileira com o mouse (Capa e Quem vê ficavam fora da vista; a da anotação rola como sempre, para o texto
  não pular); o papel solto que abre com o alto por baixo da barra de cima rola até ele (`ui/alto-a-vista.ts`). Mantidos,
  por serem o aprovado: o pé (o Salvar), o peso de cada nota e a etiqueta aberta.
- [x] `/code-review high` e as correções.
  Feito em 15/dez (BUILD 1398): 5 achados, 4 corrigidos com testes. A nova ou a rejogada pedida de um lado (com duas
  abertas) pergunta e descarta só o que se escreve nesse lado (`quandoLivreAqui`); o link do vinil que não toca fica na
  leitura (`musicaComProblema`) e segura o Salvar com a parte fechada, que abre de novo; cada lado tem os seus ids
  (`sxDaEscrita`: `-leitura` e `-leitura-b`); a capa da Steam ou o artista que ainda chegava para ao sair da escrita.
  Fica de fora, por ser de antes: trocar uma nova vazia por outra não larga o pedido da primeira (`largaNova`).
- [x] Suíte inteira uma vez (sem janela), build de produção, fumaça da produção com dados salvos (uma análise criada,
  editada e com a nota mudada; um pendente terminado; um desejo pregado).
  Feito em 15/dez: 7202 de 7204 (os dois que caíram, wall-drag e save-key, são de ordem e carga: rodou junto com a build
  e o puppeteer; sozinhos, 22 de 22). Build de produção ok; fumaças sem erros: `smoke-prod.mjs`, `smoke-analise.mjs`
  (criada, recarregada, a nota de 8 para 7,2, recarregada) e `smoke-fila.mjs` (o desejo e o pendente pregados saem das
  listas e ficam no mural). **O plano está feito.**
- [x] Fotos 2x de cada peça, computador e celular, claro e escuro; a medida "nada rola de lado" em cada estado.
  Feito em 15/dez: `fim-*` em `.angular/pulos/tudo` (jogos e músicas no claro, livros no escuro, 1440 e 390, cada
  parte aberta); nada rola de lado em nenhum estado (`fim-fotos.mjs`, `ESCURO=1` para o escuro).
- [ ] O laboratório atualizado e empurrado; o ok do dono; só então para o main (BUILD, Novidades).
