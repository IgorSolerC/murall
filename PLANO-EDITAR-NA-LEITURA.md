# Uma tela só para ler, criar e editar anotações

O plano inteiro, do que falta do laboratório (`PLANO-AJUSTES-DEZ09.md`) até a tela única. Quem pegar daqui: leia
"Contexto" e "Como trabalhar", depois a rodada em aberto. Marque cada item quando terminar, com o BUILD e o que foi
medido.

## O pedido (dono do projeto, 09/dez)

> Refazer a tela de edição/criação de anotações. Hoje a leitura maximizada e a edição são duas telas completamente
> separadas. Quero juntá-las; a branch do LAB já começou.

1. **Temporariamente**, a cartolina sendo editada ao vivo deixa de aparecer (o código fica: talvez volte noutra tarefa,
   feito à parte). A tela de edição é a do laboratório, só com o campo de edição principal. A prévia continua nas abas
   **Cartolina, Kanban e Flashcard**.
2. **Imperceptível**: ao clicar em Editar, o texto fica parado, a rolagem também, e o modo de edição começa.
3. Os botões **Lado a lado, Comentários e Detalhes** viram, no modo de edição, o lugar de **Anotação, Cartolina,
   Kanban, Flashcards e Lado a lado**.
4. **Grupo, Pasta, Tags, Data, Capa e Publicidade** (Quem vê), junto com o **título**, ficam no alto da anotação, onde
   hoje ficam o título, o subtítulo e os tópicos.
5. No modo de edição, sem **ouvir a nota** e sem **ver a cartolina minimizada**.
6. Tudo o que se faz hoje nas abas Cartolina, Kanban, Flashcard e Anotação continua possível, no estilo novo.

Considerações do dono: estética e uso intuitivo; reaproveitar peças e padrões, sem reinventar; o compartilhado não pode
quebrar (duas pessoas ao mesmo tempo); peça usada em vários lugares é testada em todos; desempenho em murais de
milhares de fichas e em aparelhos fracos; Impeccable no começo e no fim; uma
feature por vez, cada uma fechada com `/code-review medium` antes da próxima; no fim, `/code-review high`.

## Contexto

- **O laboratório**: a branch `lab/editar-na-leitura`, na worktree `D:/Projetos/murall-lab-editar`, servida em
  `http://localhost:4851` (ng serve, recarrega ao salvar). Lá, o Editar da anotação maximizada troca o texto da leitura
  pelo Visual **no mesmo lugar** (`.texto-no-lugar` em `src/app/ui/review-reader.ts`: `editarNoLugar`, `voltaAoLugar`,
  `salvarNoLugar`, `cancelarNoLugar`, `saiDoLugar`), com a régua presa no pé e o Cancelar e o Salvar na ponta dela
  (`.pe-no-lugar`). Hoje só a sua anotação, sozinha (`editaNoLugar`: sem a outra ao lado), e só o texto: o resto
  (nome, grupo, cartolina, Kanban, flashcard) ainda abre o editor de sempre pelo "Detalhes" do Mais (`detalhes-editor`).
- **O editor de sempre**: `src/app/ui/review-editor.{html,ts,scss}` (~4.600 linhas), um diálogo com a faixa do nome, as
  abas Escrever, Cartolina, Kanban e Flashcard (`setMode`), a fileira de etiquetas (`props()`: Grupo, Pasta, Tags,
  Data, Capa, Quem vê, e a `parte` que cada uma abre), o palco com a ficha ao vivo (`app-review-card` com `preview`,
  "Ficha inteira"), o `app-kanban-props` com o `app-kanban-preview`, o `app-flashcard-tab` com o
  `app-flashcard-preview`, o estojo (`app-card-kit`, `@defer (on idle)`) e o pé (Apagar, Ao lado, Cancelar, Pregar e a
  setinha do Feed). Também edita as **análises** (resenhas) e o **canvas**, que ficam fora desta tarefa.
- **A leitura**: `src/app/ui/review-reader.ts` (~3.500 linhas) e os `.scss` dela. No alto, a barra (as lupas, o escuro,
  Ouvir, Minimizar, Ver só a cartolina, o X); a capa (o nome na fita, o subtítulo depois do ":"); o sumário "Nesta nota"
  (na tela estreita, uma fileira de tópicos embaixo da capa; na larga, `sum-lado`, uma coluna à direita do texto); o
  texto; o pé (Mais, Detalhes, Finalizar, Editar); e o trilho (`.trilho`, `etq-trilho`: Detalhes, Comentários, Ao lado)
  que abre a folha ao lado (os Detalhes e os comentários, PLANO-LEITURA-UNIFICADA.md, D5–D7).
- **O que vai onde**: o que conserta uma peça que o main também tem vai no main e é copiado para o laboratório; o que é
  da tela única vai só no laboratório. O laboratório vai para o main **só com o ok do dono**.
- **A anotação de teste**: a "Laboratório: um de cada", montada com `?semente` (`http://localhost:4851/?semente#/anotacoes`).
  Não recarregue nem mexa na aba do dono, e **não mude ajustes guardados numa aba da mesma origem** (as lupas e o
  escuro passam para a aba dele): meça num Chrome à parte.
- **Scripts de medida** (`D:/Projetos/AvaliadorGamesSolo/.angular/pulos/`, fora do git, `node`, puppeteer-core, sem
  janela, contra o laboratório): `medir.mjs` (`ETAPAS=abrir,editar,cancelar`: toda mudança de altura; vazio = nada
  chacoalha), `medir-volta.mjs`, `animacoes.mjs`, `zoom-regua.mjs` (a régua e o texto com as lupas), `inp-editar.mjs`
  (do clique à pintura), `margem-foto.mjs`, `quadros-editar.mjs`, `foto-notas.mjs` (fotos 2x leitura × Editar).

## Como trabalhar (regras do dono)

- **Uma feature por vez**: cada rodada termina com medição, fotos 2x (computador e celular,
  claro e escuro), `/code-review medium`, as correções dele, commit e push. Só então a próxima.
- **Commit** no nome do usuário, sem `Co-Authored-By`, push logo depois; mensagem em português no estilo do `git log`
  (o pedido entre aspas, a causa, o conserto, o medido, o teste).
- **Outra sessão usa o mesmo checkout do main**: só os seus trechos no índice; `git diff --cached` antes do commit.
- **No main, todo commit**: sobe `BUILD` (`src/app/core/build.ts`), uma linha nas Novidades
  (`src/app/core/news-list.ts`, id novo), `npx ng build` antes. No laboratório, o BUILD segue o do main.
- **Teste novo** que falha sem o conserto; rode só os specs tocados
  (`npx ng test --watch=false --browsers=ChromeHeadless --include …`). A suíte inteira (~9 min) uma vez, no fim.
- **As regras do CLAUDE.md da raiz** valem aqui: os botões de hover pelo `_etiqueta-acoes.scss`; a visita monta as
  mesmas peças (`scripts/visita-mesmas-pecas.test.mjs`: a leitura é peça da visita, então nada do que escreve entra
  nela por import, só pela página do dono e por entradas da peça); o texto numa folha só (`texto-unico.spec.ts`);
  sair da conta apaga tudo (rascunho guardado no navegador entra em `wipeBrowser`).

## Parte A: o que falta do laboratório (de `PLANO-AJUSTES-DEZ09.md`)

- [x] A barra de baixo do Editar não cresce mais com as lupas (laboratório 51870add): o zoom vai só na folha do
      Visual (`zoomDoTexto` do RichEditor). Régua em 54 px e Salvar em 38 px com +2 (antes 64,8 e 45,6).
- [x] **A1. O pé do Editar é o pé da leitura** (laboratório 710286e6; pedido do dono em 09/dez: "a barra de baixo do
      modo de edição leva o scroll da página inteira junto… Use o modo de visualização como base"). A régua morava
      dentro do que rola, presa com sticky: a rolagem passava por trás dela e os botões seguiam as margens do texto. Agora
      o RichEditor deixa a régua num molde (`reguaFora`, `regua()`) e a leitura a desenha no próprio pé
      (`.foot.escrevendo`), fora do que rola, com o Cancelar e o Salvar no lugar do Finalizar e do Editar. A anotação
      curta fica certa de graça (o pé é o da ficha). Os menus abrem para cima e a régua é a medida deles
      (`container: folha`); no celular, presa no teclado, ela leva o Pronto.
- [x] **A2. Os seletores da régua abrem** (laboratório d6775399). Com a régua no pé, Formatar, Inserir, Templates,
      a grade da tabela, os painéis (link, lembrete) e os widgets abrem por cima, sem rolar o texto, no computador e no
      celular (`.angular/pulos/a2-seletores.mjs`, `a2-inserir.mjs`). O que sobrava: o Esc com a grade da tabela aberta
      saía do Editar (ela é `.menu` com `role="group"`, e o Esc da leitura só procurava `role="menu"`).
- [x] **A3. O carimbo do contador não bate de novo na troca** (laboratório 9fd12d17; `ui/countdown.ts`, `trocouDeLugar`): o contador que entra
      com os mesmos parâmetros logo depois de um igual sair só trocou de lugar. Ao abrir a anotação, ou quando a data
      chega com ele na tela, o carimbo ainda bate.
- [x] **A5. Os laços que recomeçam na troca** (laboratório a280344a): o piscar do contador (`pisca`, 1 s) alinha
      a fase ao relógio da página (`--fase-pisca` em `ui/countdown.ts`) e o carretel e o disco da música (`carretel` 2,6 s,
      `disco-gira` 1,8 s) guardam a fase real (`currentTime - delay`) por 1,5 s ao sair (`ui/audio-track.ts`, `ui/_vinyl.scss`),
      continuando do mesmo ângulo na troca sem virar o selo de cabeça para baixo quando nunca tocaram.
- [x] **A6. O ar em cima de um título que vem depois de um card é maior escrevendo** (laboratório a280344a).
      Causa: na leitura, a linha em branco entre `.cartao` e `.titulo`/`.divisoria` tem `min-height: 0` e colapsa
      `--cartao-depois` com a margem do título; no Visual, o `<br>` do ProseMirror impedia esse colapso e somava os dois
      (~6,4 px). Conserto: `.vis-depois-cartao.vis-em-branco:has(+ :is(.titulo, .divisoria))` desconta
      `margin-bottom: calc(-1 * var(--cartao-depois, 0px))` (`ui/visual-editor/cartoes.scss`). Casos `#`, `##` e `###`
      adicionados em `ui/texto-unico.spec.ts` (batendo no pixel em leitura, Visual e cartolina) e conferidos em print 2×.
- [x] **A7. Card dentro de card quebra no Visual** (laboratório a280344a). Suporte a cards aninhados em qualquer
      profundidade (`pilhaCartao`/`cartoes` em `core/rich-doc.ts`, `ui/visual-editor/schema.ts`, `cartoes.ts`, `cartoes.scss`,
      `listas.ts`, `citacoes.ts`, `keymap.ts` e `--cp-*` em `src/styles.scss`), com gradiente de camadas de papel
      (`papelCamadas`), dobra/Enter/desfazer respeitando níveis e saída Markdown `> > `. Também corrigida a divisória
      `> ---` dentro de card (traço movido para `::after`, pois `border-image: ... fill` cobria o `background`). Conferido
      que os números da tabela usam `--t-tinta` (`#1b1916`) nos dois modos. Prova: casos em `ui/texto-unico.spec.ts`
      (batendo no pixel), `ui/visual-editor/cartoes.spec.ts`, `core/callouts.spec.ts` e print 2× (`cru: 0`).
- [x] **A8. A Fala com linhas dentro fica da largura toda por um quadro ao entrar no Editar** (laboratório a280344a). `medeFalas` (`ui/visual-editor/cartoes.ts`) agora também roda via `queueMicrotask` na montagem do
      `EditorView` (antes da primeira pintura), aplicando `--fala-sobra` já no primeiro quadro. Prova: teste em
      `ui/visual-editor/cartoes.spec.ts` e print 2× no laboratório (`--fala-sobra: 380.6875px`).
- [x] **A9. Tema escuro ignorado no modo de edição** (achado pelo dono em 09/dez; laboratório a280344a). No
      `@scope (.leitura-escura)` de `src/styles.scss`, só `.cartao` e `.cartao-corpo` da leitura escureciam; os cards do
      Visual (`.vis-cartao-topo`, `.vis-no-cartao`, `.vis-cartao-pe`, `.vis-cartao-pe-miolo`), os aninhados (`--cp-*`,
      `--c-miolo-pct`/`--c-miolo-base`), `.vis-fala-quem`, a divisória dentro de card (`::after` com `currentColor` +
      `mask`) e as tarefas feitas (`.vis-item.feita`, `.vis-feita`) agora escurecem igual à leitura, mantendo tabelas de
      papel próprio (`.tabela-rolo > .tabela-papel`) claras sem pintar faixa branca no card. Conferido em print 2×.
- [x] **A10. Template único de erro em todos os widgets** (pedido do dono em 09/dez; laboratório a280344a).
      Extraído o padrão tracejado do widget de imagem para `ui/_widget-falha.scss` (100% de largura horizontal, altura
      vertical igual à do widget original, borda tracejada em `currentColor`, ícone + título + detalhe centralizados) e
      aplicado em `ui/pixel-art.ts`, `ui/linked-card.ts`, `ui/countdown.ts` e `ui/word-widget.ts/.scss` (junto de
      `ui/glued-media.ts` e `ui/audio-track.ts`). Conferido em print 2× no escuro.
- [x] **A11. Varredura de bugs no modo de edição — menus (`reguaFora`), tema escuro e celular** (laboratório a280344a). Corrigidos:
      1. **Foco, teclado e fechamento dos menus projetados no pé (`ui/rich-editor.ts`)**: com `reguaFora`, `.regua` e
         seus `.menu` ficam em `.foot.escrevendo`, fora de `app-rich-editor`; 8 buscas com `host.nativeElement.querySelector`
         retornavam `null` (menus nunca recebiam foco, `onMenuFocusOut` não disparava ao clicar fora, setas/Home/End/Esc
         não funcionavam e a grade `Inserir › Tabela` não focava). Criado `reguaEl()` buscando pelo `#reguaId` e
         `fecharPaineis()`, chamado em `ReviewReader.alternaParte`/`abreParte` para nunca sobrepor menu do pé com
         `ParteDaNota`.
      2. **`.parte-solta` ilegível no modo escuro (`ui/linha-da-nota.scss`)**: redefinia `--ink`/`--paper`, mas não
         `--papel-ficha` nem `--campo-papel`, deixando texto preto (`#151515`) sobre fundo grafite (`#1f1d1b`).
      3. **Botão `Pronto` da régua presa no celular e `Pôr` dos painéis no escuro (`ui/rich-editor.ts`,
         `ui/review-reader-escuro.scss`)**: `background: var(--ink); color: var(--hi)` virava tique amarelo em fundo
         creme claro no escuro; ajustado para amarelo (`--hi`) com tinta escura (`#151515`).
      4. **Cores fixas de tema claro nos menus, painéis e controles do editor (`ui/rich-editor.ts`,
         `ui/code-langs-menu.ts`, `ui/table-looks.ts`, `ui/markup-guide.ts`, `ui/review-reader-escuro.scss`,
         `ui/visual-editor/controles.scss`, `pecas.scss`, `visual-editor.scss`)**: busca de linguagem de código (era
         branca com texto claro no escuro), bordas/divisórias/hovers/placeholders `rgb(21 21 21 / …)` trocados por
         `color-mix(in srgb, var(--ink) …)` e `--campo-papel: #2b2825` escopado só em `.leitura-escura .foot.escrevendo`
         (sem afetar widgets de papel próprio no corpo, como `word-widget`/`word-entry`); `@mixin cartela` de
         `.vis-peca-controles` fixa `--ink: #151515` para `.vis-passos-nome` e `.vis-ciclo-conta` não sumirem sobre o
         papel claro da cartela.
      Prova: 123/123 specs em `review-reader.cabeca.spec.ts` + `rich-editor.spec.ts` (com 2 testes de regressão novos),
      prints 2× desktop e celular (claro e escuro) e `ng build` limpo.
- [x] **A12. Sidebar de tópicos ("Nesta nota") puxava de volta ao rolar manualmente** (achado pelo dono em 09/dez;
      laboratório a280344a). `medeSumario` em `ui/review-reader.ts` chamava `caixa.scrollTo` a cada mutação do
      texto (ex.: tick de 1s de um contador) mesmo sem mudança de tópico, e `.sum-dentro` não tinha
      `overscroll-behavior: contain`. Agora o sumário só acompanha quando o tópico ativo (`aqui()`) muda e o usuário não
      rolou a sidebar manualmente (`wheel`/`touchstart`/`keydown` em `.sum-dentro` libera até o texto rolar de novo ou
      escolher um tópico); `overscroll-behavior: contain` em `ui/review-reader.scss` impede o scroll encadear para o
      texto. Teste de regressão em `ui/review-reader.cabeca.spec.ts`.
- [x] **A4. Os testes da leitura que falhavam no laboratório** (laboratório aac41057): os dois do `edit-beside` mediam durante a entrada do
      diálogo (o `settle` agora espera as animações); o do menu do Mais ganhou o "Detalhes" do laboratório
      (`f00cc1b0`). E dois do `rich-editor.grows.spec.ts` que falhavam conforme a ordem: o lugar que rola ficava embaixo
      do relatório do Jasmine, que cresce com os specs de antes (agora preso no alto da janela).
- Nota de infraestrutura: no karma, as fontes do `@fontsource` não carregam (`./media/*.woff2` não é servido); os
  testes de medida usam a letra de sobra. Não muda o que eles provam (comparam a leitura com a escrita na mesma letra).

### A crítica do começo (R0)

Guardada em `.impeccable/critique/2026-12-09T17-49-31Z__src-app-ui-review-reader-ts.md`: lab 24/40, ReviewEditor 25/40.
O que ela pede e onde entra:
- [x] Menus da régua que não abriam (P0): A1 e A2.
- [x] O estado "escrevendo" e "não salvo" no pé, e o cursor nunca fora da tela (P1): **R5**; o "não salvo" é o pontinho
      do Salvar, no acabamento do **Fim** (BUILD 1375).
- [x] O Pronto do celular discreto e só com o teclado aberto (P1; os dois ✓ já não aparecem juntos): **R5**; a setinha
      quieta no lugar do ✓, no acabamento do **Fim** (BUILD 1375).
- [x] "Detalhes" com dois sentidos, o Cancelar do editor aberto pela leitura que cai no mural, a folha ao lado que fica
      aberta ao entrar na escrita (P1): **R1** (o Cancelar) e **R4** (o trilho).
- [x] D3 redesenhado: a V1 (a linha com âncoras, tudo na borda do texto) escrevendo sem caixa e com o nome na fita (a
      E3), e os tópicos só ao lado; escolhas do dono em 09/dez nas fotos `d3c-*`, `d3d-*` e `d3e-*`.
- [x] D4: "Ao lado" separado por um vão (é ação, não lugar); Kanban e Flashcards sem grupo levam ao Grupo; no celular,
      um botão "Ficha" (ou o pé) em vez de cinco ícones. D5: a barra do alto não encolhe no computador (lugares
      desabilitados). D7: Esc em camadas. **Nas rodadas delas.**
- [x] O ReviewEditor, que fica para análises e canvas, na mão limpa (P2): **Fim**. Trocado pelo
      `PLANO-TELA-UNICA-EM-TUDO.md`, que leva à leitura o que ainda abre nele, até tirá-lo.

## Parte B: a tela única (o brief, pelo Impeccable `shape`)

**Quem e quando.** O dono, no computador e no celular, lendo uma anotação e querendo mudar algo nela (uma palavra, a
pasta, a cor da cartolina, a coluna do Kanban), ou criando uma nova. Modo Operate: escrever é a tarefa; a tela some
atrás do texto.

**O resultado.** Ler e escrever são a mesma folha. Editar não abre nada: a folha acorda para a escrita no lugar, e tudo o
que o editor de sempre fazia está a um toque, sem sair dela. Prova: `medir.mjs` vazio no Editar e no Salvar/Cancelar;
as fotos 2x iguais fora do que a escrita mostra de propósito.

**A direção.** A leitura maximizada é a casa; o editor vira o jeito "escrevendo" dela, não outra tela. Nada de peça
nova onde já existe uma: a fileira de etiquetas, o estojo, as peças do Kanban e do flashcard e a folha ao lado são as
que já existem, mudadas de lugar. O que a escrita acrescenta ocupa o lugar do que a leitura tira, para nada empurrar o
texto.

### Decisões

- **D1. Uma tela só.** Para anotações (as suas, que você pode escrever), o Editar e o "Nova anotação" abrem a leitura
  escrevendo (`ReviewReader`). O `ReviewEditor` fica para as análises e o canvas, e o código da prévia ao vivo fica nele
  (D6). Visita, anotação de outra pessoa e só-leitura (`owner() !== null`, `!writable()`) não mudam.
- **D2. O estado do que se escreve, num lugar só.** O nome, o grupo, a pasta, as tags, a data, a capa, quem vê, a
  cartolina (papel, estampa, rabisco, estrago, adesivos), o Kanban (coluna, importância, status, dependências, mural) e o
  flashcard saem do `ReviewEditor` para uma peça de rascunho (`ui/nota-rascunho.ts` ou parecido: sinais, o "mudou?",
  o montar a anotação e o salvar com a base de quando se começou). O `ReviewEditor` e a leitura usam a mesma peça:
  um salvar só, uma pergunta de descartar só, e o compartilhado passa pelo mesmo caminho de hoje (a base `prev`, a
  junção e o conflito).
- **D3. A cabeça: o nome, o subtítulo e a linha das etiquetas, presos à coluna do texto** (o pedido 2 com o 4). O dono,
  09/dez, em três voltas: não ao lado ("tem que funcionar até no modo lado-a-lado"), embaixo do título, o título
  editável, "algo que claramente é clicável"; depois, pelo Impeccable e sem quebrar o DESIGN.md; e na terceira, "essa
  parte de cima… jogadas no meio do nada, confusas, não centralizadas com nada… Repense essa fatia toda", aceitando que
  "o título/subtítulo podem aparecer diferente na tela de edição… alterar… num durex rotacionado pode ser difícil".
  Escolheu a **V1, a linha com âncoras**, de três (fotos em `.angular/pulos/d3c-*.png`, `d3c-versoes.mjs`; a V2, ficha
  com rótulos 3×2, e a V3, gaveta com resumo e botão Ficha, ficaram de fora). Depois, "odiei esses retângulos feios"
  do modo edição: dos três jeitos sem caixa (`d3d-*.png`: E1 linhas, E2 setinhas, E3 a fita), **a E3**; e os tópicos
  só ao lado (`d3e-*.png`).
  - **Tudo numa borda só.** As letras do nome, do subtítulo e de cada etiqueta começam na borda esquerda do texto da
    nota (a de "Um roteiro…"); o fundo dos campos sobra 12px para fora dela. A linha das etiquetas vai até a borda
    direita da coluna do sumário (larga) ou do texto (sem sumário, estreita), e um fio de 1px (10% de tinta) fecha a
    fatia antes do texto.
  - **A linha das etiquetas existe nos dois modos, no mesmo lugar**: Grupo (com a cor), Pasta, Tags, Data e, escrevendo,
    Capa, à esquerda; **Quem vê sozinho na ponta direita**. Na leitura, quieta: o ícone e o valor, 66% de tinta; as vazias
    não aparecem. Escrevendo, **sem caixa nenhuma** (nem aguada, nem contorno, nem sublinhado): o valor em tinta cheia, o
    ícone a 70% e a setinha de abrir; as vazias com o verbo ("Pôr capa") a 58%. Só o mouse por cima (9%) e a aberta (14%)
    ganham o fundo da mão limpa, e o foco o anel de sempre. Alvo de 40px (44 no toque). A parte que cada uma abre é a de
    hoje (`parte`), num papel solto por cima (popover), sem empurrar nada. Quando a linha não cabe (estreita, celular, o
    lado a lado), ela rola de lado e a borda direita se apaga; Quem vê vai no fim.
  - **O nome se escreve na própria fita (a E3)**: a fita da leitura, com o cursor de texto nela, e um lápis solto (70% de
    tinta, sem fundo) depois da ponta. O subtítulo se escreve no lugar dele, sem caixa; vazio, "Subtítulo" apagado. Nada
    muda de tamanho entre ler e escrever. Enter no nome vai ao subtítulo; no subtítulo, ao texto.
  - **A cabeça rola com o texto** (o dono, 09/dez): descendo na nota, o nome, o subtítulo e as etiquetas saem da tela
    junto com o alto da folha; escrevendo, só se mexe neles voltando lá em cima. Nada disso fica preso na barra (a fita
    pequena da barra do alto continua só como hoje, para dizer qual é a nota).
  - Na escrita, sem Ouvir e sem Ver a cartolina (D5).
  - **Os tópicos só ao lado** (o dono, 09/dez: "Pode deixar de mostrar o tópico nesses casos que não cabe mostrar do
    lado"): na tela larga, a coluna "Nesta nota" de hoje; onde ela não cabe ao lado (estreita, celular, o lado a lado),
    a faixa de tópicos do alto sai, lendo e escrevendo (nos dois, para o texto não pular ao entrar no Editar).
  - Muda a leitura de hoje (a linha quieta, a borda única e o fim da faixa de tópicos no alto): **ok do dono em 09/dez,
    pelas fotos**.
- **D4. O trilho na escrita.** No lugar de Detalhes, Comentários e Ao lado: **Anotação, Cartolina, Kanban, Flashcards e
  Ao lado**, as mesmas etiquetas de tinta (`etq-trilho`), a acesa marcando onde se está, com o pontinho de hoje (a coluna
  do Kanban, o flashcard ligado, a cartolina enfeitada). Anotação é o texto sozinho. Cartolina, Kanban e Flashcards
  abrem a folha ao lado (a dos Detalhes e dos comentários, D6 da leitura unificada), com a peça de hoje e a prévia
  dela: o estojo e a ficha (pedido 1: a prévia vale lá), o `kanban-props` e a coluna, o `flashcard-tab` e a frente e o
  verso. O texto fica onde está. Onde o trilho não cabe (a tela estreita e o celular), as cinco vão na barra do alto,
  só com o desenho, no lugar de Ouvir e Ver a cartolina (D5); a folha ao lado vira a folha de baixo, como os Detalhes
  no celular.
- **D5. A barra do alto na escrita**: sem Ouvir a nota e sem Minimizar e Ver só a cartolina (pedido 5). As lupas, o
  escuro e o X ficam (o X pergunta antes se há algo por salvar, como hoje).
- **D6. A prévia ao vivo sai da escrita, sem apagar** (pedido 1): o palco com a ficha (`app-review-card` com
  `preview`, "Ficha inteira", `previewScale`) não entra na tela única. No `ReviewEditor` ele fica atrás de uma chave
  documentada (para a tarefa futura de reimplantar à parte), e os testes dele continuam.
- **D7. O pé da escrita** é o de hoje do laboratório (a régua, Cancelar, Salvar, presa embaixo; no celular, em cima do
  teclado). O Salvar grava tudo (texto, etiquetas, cartolina, Kanban, flashcard) e diz "Pregar no mural" / "Pregar só pra
  mim" na anotação nova, com a setinha do Feed (`app-feed-menu`) como hoje. Apagar a anotação vai no Mais (o
  `ContextMenu` da leitura), e Ctrl+S, Esc e a pergunta de descartar valem para tudo o que mudou, não só o texto.
- **D8. Criar** é a mesma tela, escrevendo desde o começo: a fita vazia com "Nome da anotação" apagado e o cursor nela;
  Enter na fita leva ao texto (como `toText()` hoje). O grupo e a pasta de onde se criou já vêm escolhidos (o `from`
  de `newNote`). Sem nome, o Salvar avisa na própria fita.
- **D9. Lado a lado escrevendo**: cada lado escreve no seu lugar (hoje, com duas abertas, a segunda abre o
  `ReviewEditor` embutido, `editor-lado`). O Ao lado do trilho da escrita abre o seletor de sempre.
- **D10. Desempenho**: nada muda nas fichas do mural; o estojo, o Kanban e o flashcard só montam quando a etiqueta
  abre (`@defer`), e o rascunho não toca no store a cada tecla. Medir o Editar (`inp-editar.mjs`) e a primeira
  abertura de cada folha ao lado com a CPU 4× mais lenta.

### Fora desta tarefa

As análises (resenhas) e o canvas continuam no `ReviewEditor`. A prévia ao vivo volta só numa tarefa própria. Nada muda
na visita, nas fichas do mural, no PDF nem no Markdown.

## Rodadas

Cada rodada: um commit (ou poucos, um por item), testes novos, medida antes e depois, fotos 2x, `/code-review medium`
e as correções antes da próxima. Marque aqui com o BUILD.

- [x] **R0. Começo.** (feitas: a crítica, a Parte A com `/code-review medium` (o Esc conta só o `.menu` do pé) e D3 fechado com o dono em três voltas de fotos (`d3-*`, `d3b-*`, `d3c-*`): a V1) Crítica do Impeccable (`critique`) do laboratório escrevendo e do `ReviewEditor` hoje, guardada
      em `.impeccable/critique/`; as medidas de base (`medir.mjs`, `inp-editar.mjs`, fotos 2x); fechar
      D3 com o dono pelas fotos. A Parte A inteira (A1–A4), um commit por item.
- [x] **R1. O rascunho num lugar só (D2)** (laboratório 90d1720d). `ui/nota-rascunho.ts` (`NotaRascunho`): quem é, nome e
      capa, quem vê, grupo, pasta, tags, data, texto, cartolina (`cardFields`, usada também pela prévia do editor), a
      anotação montada (`look`), o "mudou?" (`state`) e o salvar (`saveNote`: as perguntas, a base, os links, o grupo
      pela nuvem). O editor chama os sinais dele pelos nomes de sempre. Fica para a R3: um `startFrom(review)` no
      rascunho, usado pelo `open` do editor e pela leitura (hoje o `open` põe campo por campo). Kanban e flashcard: R4.
      Texto original da rodada: Tirar do `ReviewEditor` o estado e o salvar para a peça de rascunho, sem
      mudar nada na tela. Prova: todos os `review-editor*.spec.ts` passam sem mudar; um spec novo da peça (montar,
      "mudou?", salvar com a base, conflito numa compartilhada).
- [x] **R2. O miolo das partes como peça (D3)** (laboratório 835a7b41). O que cada etiqueta abre (Grupo, Pasta, Tags,
      Data, Capa e Quem vê) sai do `ReviewEditor` para `ui/parte-da-nota.ts` (`ParteDaNota`), que lê e escreve no
      `NotaRascunho` de quem usa; as contas da data vão para o rascunho e a tira de papel para `ui/_tira.scss`. A fileira
      fica com cada um (o editor, a de papel de sempre; a leitura, a sem caixa da R3). Prova: os 204 specs do editor, do
      rascunho, da peça e da folha da pasta passam, e as partes abertas no editor saem iguais pixel a pixel antes e depois,
      no computador e no celular.
- [x] **R3. A cabeça da escrita (D3, D5)** (laboratório 23539441). O nome na fita e o subtítulo se escrevem no lugar (a
      E3, com o lápis solto; Enter no nome abre o subtítulo, nele vai ao texto); a linha das etiquetas embaixo deles
      (`ui/linha-da-nota.ts`), nos dois modos no mesmo lugar, sem caixa, com Quem vê na ponta e o fio, rolando de lado
      quando não cabe; cada etiqueta abre a parte da R2 num papel solto por cima do texto (o Esc fecha só ela). Salvar com
      a cabeça mudada grava pelo rascunho (`NotaRascunho.startFrom`); a faixa de tópicos do alto sai (D3); Ouvir, Minimizar
      e Ver só a cartolina somem escrevendo. Prova: o alto do texto igual lendo e escrevendo a 1440, 720 e 390 px (o
      ProseMirror rolava a linha do cursor no Editar, e essa rolagem volta); a anotação compartilhada mostra o grupo
      travado como hoje (`review-reader.cabeca.spec.ts`). Revisão pós-R3 (laboratório a280344a): anotação sem texto
      agora monta o Visual e a régua ao editar; apagar o nome principal com subtítulo não salva `": subtítulo"`; data inválida
      recebe `tentou` e fica marcada ao salvar; limite `TEXT_MAX` validado; voz (`VozFita`) e popups fecham ao entrar no
      Editar; clique fora fecha `.parte-solta`; `min-height: 54px` na linha evita pulo sem etiquetas e sem conta;
      `teclaNoLugar` e `editaNoLugar` protegidos (5 testes novos em `review-reader.cabeca.spec.ts`). Fica para a R4: a troca
      de grupo e o Kanban/flashcard.
- [x] **R4. O trilho da escrita e a folha ao lado (D4, D6)** (laboratório b36fe13c). Anotação, Cartolina, Kanban,
      Flashcards e Ao lado; a folha ao lado com o estojo e a ficha, o Kanban e a coluna, o flashcard e a frente e o
      verso. Prova: tudo o que os specs `review-editor.flashcard`, `canvas`, `preview` cobrem para anotações, feito pela
      tela única; o estojo e a estética em massa (que também usam o `card-kit`) conferidos.
      Feito: a folha ao lado (`escrita-lado.ts`, num pedaço à parte), o lugar no quadro no rascunho (`kanban-rascunho.ts`,
      o mesmo do editor das análises), as partes na barra do alto abaixo de 900px (também no celular). O movimento, pelo
      pedido do dono (13/dez, "super clean e gostoso"), em `folha-ao-lado-motion.ts`: só translate; a primeira vez a
      folha se monta escondida (já na chegada do mouse na etiqueta) e anda depois do quadro pesado; fechando, volta para
      trás da anotação à vista e só então sai; reabrir no meio volta pelo mesmo caminho. O estojo deixou de rolar de lado
      (a coluna do `card-kit`). Fica para a R5: a fileira de assuntos ainda rola por dentro, e o "Voltar para o texto"
      quebra em duas linhas a 320px.
- [x] **R5. As peças da folha ao lado na mão limpa (o dono, 13/dez).** O pedido, com prints do estojo, das cores, do
      Kanban e dos Flashcards abertos na folha ao lado: "modernizar essas telas. Colocar os botões, ícones, estrutura e
      etc para o novo padrão de estética do sistema"; e, com o print da Estampa rolando de lado: "Não é para essas telas
      serem scrolláveis horizontalmente. Coloque nos planos para refinar muito essas telas". O padrão é a mão limpa do
      DESIGN.md ("The two hands", a tabela medida da leitura maximizada): são máquina, não conteúdo. Elas ainda usam a mão
      de papel (as linhas 8 e 9 do "What still contradicts it").

      **Nada rola de lado, nunca.** A folha, o estojo e cada peça cabem na largura que têm (360 a 430px no computador, a
      tela inteira no celular, de 320px): o que não cabe numa linha quebra para a seguinte, encolhe o nome ou vira menu.
      Nenhuma fileira rola de lado, nem por dentro (a régua de assuntos da Estampa e da Decoração, que hoje rola e se
      arrasta, vira o menu de feltro de um valor só, ou fichas que quebram linha). A prova é um teste:
      `.angular/pulos/r4-largura.mjs` vira spec (cada parte, cada aba do estojo, cada estado, a 1440, 1180, 790, 390 e
      320px, claro e escuro) e falha se um elemento da folha passar da borda dela ou rolar de lado (fora o que é o texto
      da nota: o bloco de código e a tabela da prévia rolam dentro da ficha, como no mural).

      O que vira o quê:
      - **As abas do estojo** (Cor, Papel, Estampa, Rabisco, Estrago, Mancha, Decoração, hoje orelhas de papel pardo com
        o desenho em cima do nome): abas quietas na voz dos controles (desenho Lucide de 16px e o nome em Barlow
        Condensed), a escolhida com a lavagem de 14% ou o tom da cartolina (`_tons-da-cartolina.scss`: `fundo` e `fio`,
        como o aceso do trilho). Sem orelha nem trapézio (não é pasta). As sete cabem sempre: em duas linhas onde uma não
        dá, ou só o desenho com o nome no leitor de tela abaixo de um tanto.
      - **As cores e os papéis**: amostras com 8px de canto numa grade que se ajusta à largura, a escolhida com o anel de
        tinta e o visto (não só a borda), o nome no leitor de tela e no `title`. O título da seção no rótulo de caixa alta
        (0,72rem, 60%) com o valor escolhido ao lado em Barlow ("COR DA CARTOLINA  lilás"), sem o tom apagado de hoje.
      - **Estampa, Rabisco, Estrago, Mancha e Decoração**: as réguas (tamanho, alinhamento, opacidade) numa grade que
        quebra (duas por linha na folha, uma no celular), o rótulo legível (hoje some no papel), a escolha da tinta
        (Automática, Preta, Branca) em segmentos; as opções numa grade de desenhos com o nome embaixo, sem nome cortado
        ("XADREZ ESCOCÊS" em duas linhas, não "UADRICULADO" cortado na borda).
      - **Etapa e Importância do Kanban**: um grupo de segmentos quietos (38px, 8px de canto), o escolhido com a lavagem
        de 14% e o desenho na cor dele (a bolinha da etapa, as barrinhas da importância); nada de contorno tracejado nem
        de borda de rabisco.
      - **Os campos** (Observação, a Frente e o Subtítulo da carta): o campo limpo (6% de tinta, 10px de canto, o anel de
        1,5px no foco, Barlow 1rem), no lugar da linha de caderno e da caixa de contorno.
      - **Os botões** (Pôr dependência, Novo baralho, Escrever, Imagem, Link, Só a cartolina): a voz dos controles,
        quietos (`pe.quieto`), o + e os desenhos em Lucide; nada tracejado, nada de papel. O baralho escolhido é um chip
        (pílula, o tom da cartolina a 40%), como os tópicos.
      - **Mostrar no mural**: o interruptor sem o amarelo (amarelo é foco e seleção): ligado em tinta, desligado a 20%.
      - **Deixar de ser flashcard**: a ação que desfaz vai sozinha no fim, quieta em `red-deep` com o desenho, como o
        Apagar do menu de feltro; sem a caixa vermelha.
      - **A estrutura**: cada seção com o rótulo em caixa alta e um fio de 1px (8–11% de tinta) entre elas, na grade de
        8px; a prévia (a ficha, a coluna, a carta) em cima, numa faixa só dela, e as escolhas embaixo, na mesma largura e
        nas mesmas margens da cabeça da folha. Celular: alvos de 44px e a folha de baixo.

      **Refinar muito: três rodadas, uma por folha**, cada uma com o seu commit, a sua crítica do Impeccable (`critique`
      antes, `polish` depois, as duas guardadas em `.impeccable/critique/`), fotos 2x de cada aba e de cada estado
      (vazia, sem grupo, com carta, sem baralho, a ficha enfeitada, o escuro), a 1440, 1180, 790, 390 e 320px, olhadas de
      perto antes de seguir, e `/code-review medium`:
      - [x] **R5a. O estojo e a prévia da ficha** (as sete abas e o que cada uma abre). Feito no laboratório (b7d1b37f):
        as abas da máquina em dois grupos que quebram linha, os rótulos na tinta de quem mostra o estojo (`--kit-tinta`,
        `--kit-fundo`), as cores lisas sem textura nem borda e os papéis de canto redondo (o dono, 13/dez), as opções
        quietas com o nome comprido quebrando, os assuntos em fichas que quebram linha, os ajustes limpos e a Tinta num
        segmento; no escuro, a prévia fica nas cores da ficha (o dono, 13/dez). O teste de largura passa por cada aba de
        280 a 620px (`card-kit.spec.ts`). Fica para a R5b, junto com o resto da folha, o Voltar para o texto a 320px.
      - [x] **R5b. O Kanban** (a coluna, a etapa, a importância, a observação, as dependências, o mural). Feito no
        laboratório (38fbe335): a etapa e a importância em segmentos quietos (`limpa.segmento`, a escolhida em 14% de
        tinta, com o desenho da coluna e a escala na cor dela), sem o `.colado` do site (que entortava e crescia a
        escolhida); campos limpos, rótulos e fios de 1px, o interruptor em tinta (`limpa.interruptor`), o Deixar em
        red-deep (`aba.desfaz`). A Edição em massa e o Organizar ficam como eram (`imp-opcao` não muda). O Voltar para o
        texto a 320px numa linha (40px). Teste de largura em `review-editor.props.spec.ts` (280, 386, 620px).
      - [x] **R5c. Os Flashcards** (o baralho, a frente, o verso, o mural, o deixar de ser). Feito no laboratório
        (38fbe335): os baralhos em pílulas com o ponto da cor (o escolhido no tom dele), o Novo baralho limpo, a foto e
        os campos da frente em 6% de tinta, o Deixar quebrando a linha na folha estreita. Teste de largura em
        `review-editor.flashcard.spec.ts`. Fotos de R5b e R5c em `.angular/pulos/r5` e `r7` (1440 a 320px, claro e
        escuro): nada rola de lado nem passa da borda.

      As peças são compartilhadas: o `card-kit` (com `kit-look`, a Estética em massa e o editor das análises), o
      `kanban-props` e o `_kanban-kit.scss` (Editar em massa, Organizar) e o `flashcard-tab` (o editor das análises). A
      mudança vai nas próprias peças e mixins, valendo em todos esses lugares de uma vez (nada de uma cópia só para a
      folha ao lado), e o teste de largura passa nesses lugares também. Prova: os specs dessas peças e de quem as usa
      passam; `scripts/matizes` e a etiqueta de ações sem falha nova; fotos antes e depois de cada lugar que usa as peças.
      Muda o que já foi aprovado em outros lugares (a Estética em massa, o Organizar): o ok do dono pelas fotos antes de
      seguir.
- [x] **R6. Salvar, Cancelar e o resto (D7).** O Salvar grava tudo pelo rascunho; descartar pergunta por qualquer
      mudança; Apagar e Finalizar no Mais; Ctrl+S e Esc. Prova: specs da leitura escrevendo, incluindo uma
      compartilhada mudada por outra pessoa no meio (o conflito aparece, nada se perde). Feito no laboratório
      (38fbe335): o Mais do pé da escrita com Salvar e finalizar (salva antes; o que falta fica à vista e não finaliza) e
      Apagar; o Mais fechado (um popover montado) não segura o Esc. Specs em `review-reader.escrita-lado.spec.ts`: o
      Mais, o nome apagado, o Apagar, o Ctrl+S com o nome e o Esc que pergunta, e a compartilhada mudada no meio (a
      versão da outra pessoa fica guardada).
- [x] **R7. Criar na mesma tela (D8).** "Nova anotação" (o botão do alto, a tecla N, o Novo de uma pasta, o "criar" de
      um link sem anotação) abre a leitura escrevendo. Prova: specs de criação com o grupo e a pasta de origem. Feito no
      laboratório (38fbe335): `ReviewReader.criar` e `NotaRascunho.startNew`. Também o card padrão de uma coluna do
      Kanban, o Quadro livre e o lembrete (o pedido deles é tomado ao pregar, `App.landSaved`; Cancelar o larga,
      `novaLargada`). A Nova carta de um baralho e a nova ao lado do editor de sempre continuam nele. Specs em
      `review-reader.criar.spec.ts`.
- [x] **R8. Lado a lado (D9).** Cada lado escreve no lugar; o `editor-lado` some para anotações. Prova: os specs
      `review-reader.edit-beside` e `review-editor.beside` reescritos para a tela única. Feito no laboratório (f43bd679 e
      91560a32): a escrita no lugar conta como editando para tudo o que o editor embutido fazia (a segunda que fica
      sozinha, a anotação que sai, a que só se lê do outro lado, o X de um lado, que pergunta pelo que se escreve nele);
      o Esc com a segunda escrevendo é dela, ou do lado com o foco, e não fecha a leitura; a pergunta de descartar diz de
      qual anotação é; salvar com duas abertas avisa quem usa; a segunda que escreve sozinha tem o Ao lado no trilho. Os
      specs do lado a lado (119) passam; foi para a main na BUILD 1364.
- [x] **R9. O celular.** As cinco na barra do alto, a folha de baixo, a régua sobre o teclado, a fita escrevendo.
      Fotos 2x a 375 px e a 768 px, claro e escuro. Feito: fotos em `.angular/pulos/r7` (a nova, escrevendo, os
      Flashcards). A linha da cabeça rola de lado no celular, como aprovada em D3 (com a borda que se apaga).
- [x] **R10. O compartilhado e a visita.** Duas pessoas na mesma anotação (uma escrevendo, outra salvando), o Kanban e
      os flashcards de um grupo compartilhado; `visita-mesmas-pecas.test.mjs` atualizado (a leitura continua sem
      importar o que escreve: a escrita entra pela página do dono). Feito: `visita-mesmas-pecas` passa sem mudança (a
      escrita mora na leitura do dono, que a visita não monta); a compartilhada que só se lê não escreve no lugar (a
      Parte e o `escrever` conferem o papel); a versão de quem salvou no meio fica guardada (specs do lado a lado e da
      escrita).
- [x] **R11. Tirar o caminho velho das anotações.** `app.html` não abre mais o `ReviewEditor` para anotações; o que
      ficou sem uso sai, fora a prévia guardada (D6). Prova: nenhum spec das análises e do canvas quebra. Feito no
      laboratório (38fbe335): o Editar de fora da leitura (o menu da ficha, o quadro, os Flashcards) abre a anotação já
      escrevendo, com a parte pedida ao lado (`ReviewReader.escrever`); sai o Detalhes do Mais. Continuam no editor de
      sempre o canvas, a compartilhada que só se lê, o progresso de uma carta, a Nova carta de um baralho e a nova ao lado
      do editor (ele segue para as análises, os pendentes e os desejos).

## Fim

- [x] Crítica final do Impeccable (`critique`, depois `polish`) da tela única, com as correções. Em 14/dez: 32/40
      (`.impeccable/critique/2026-12-14T16-27-02Z__src-app-ui-review-reader-ts.md`). As letras com perna cortadas foram
      para o main (BUILD 1374); o resto muda o que se vê e está no laboratório `lab/tela-unica-em-tudo` (0403b298), no main desde a BUILD 1375: as
      partes da linha na mão limpa (`ui/_parte-limpa.scss`), o pontinho do Salvar, o Pronto e a barra do celular.
- [x] `/code-review high` e as correções: oito, todas no main com teste (BUILD 1374).
- [x] Suíte inteira uma vez (sem janela), build de produção, `texto-unico.spec.ts` e `scripts/texto-unico-pixels.mjs`.
      Suíte: 7.173 de 7.177; as quatro que caíram (a junção do IndexedDB, duas das medidas da leitura, a de soltar na
      galeria) passam rodadas sozinhas (84 de 84): dependem da ordem e da carga, não destas mudanças. Os guardas de
      `scripts/` e o cofre passam. Pixels: no computador as três telas têm a mesma altura (8388px) e diferem em 0,15%
      (o Visual) e 0,08% (a cartolina); o Editar no lugar, 0,08% no computador e 0,27% no celular, com a mesma altura. O
      script passou a deixar fechados os cards que começam fechados, como o Editar no lugar os mostra.
- [x] Fotos 2x de cada peça, computador e celular, claro e escuro.
- [x] O laboratório atualizado e empurrado; o ok do dono em 14/dez; o acabamento no main junto com a leva R0–R3 do
      `PLANO-TELA-UNICA-EM-TUDO.md` (BUILD 1375, Novidades). **Plano fechado.**
