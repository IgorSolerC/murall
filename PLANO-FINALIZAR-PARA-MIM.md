# Finalizar para mim (02/dez/2026)

Pedido do dono (cartão "Funcionalidade de Finalizar para mim"): hoje uma anotação só se finaliza por inteiro, para
todos. Numa anotação compartilhada para edição, ou num grupo compartilhado, ele quer poder finalizar **só para ele**:
nos grupos de estudo, quem já revisou uma matéria marca como finalizada, e isso confunde quem ainda não revisou.

1. **Finalizar para você** ou **Finalizar para todos**. Finalizada para você, ela fica finalizada só no seu mural.
2. Quando **todo mundo que pode editar** a finalizou para si, ela fica **finalizada para todos** sozinha.
3. Nos **Detalhes** da anotação: quantas pessoas finalizaram e quantas faltam, com o rosto de quem finalizou.
4. Ao finalizar numa compartilhada, uma pergunta: **"Finalizar para você ou para todos?"**, com **Para você** em
   destaque.

Processo pedido (o texto de sempre, ver a memória "Condições de toda feature"): este plano antes; uma feature por vez,
cada uma refinada com `/code-review medium` antes da próxima; Impeccable no começo e no fim; `/code-review high` no
final e os consertos. Commit e push a cada feature, BUILD +1, Novidades (ler NOVIDADES.md), build de produção antes do
commit, a suíte inteira **uma vez só**, no fim.

> **Se outra IA for terminar:** leia CLAUDE.md da raiz, este plano inteiro e a seção 6 (Andamento). Cada feature diz
> os arquivos, as funções e os testes. Os nomes de função citados existem no código em 02/dez (BUILD 1219).

---

## 1. Como é hoje

- **O dado:** `Review.doneAt?: string` (ISO), só nas anotações (`core/review.ts`: `isDone(r)`, `withDone(r, done, now)`).
  Finalizada sai do mural, a não ser com "Mostrar finalizadas", e leva o carimbo (`ui/done-stamp.ts`).
- **Quem finaliza:** tudo passa por `NoteDone` (`core/note-done.ts`):
  - `finishAsking(id, done)`: o check da ficha (botão de hover, `ui/review-card.ts:1958`), o menu da anotação
    (`ui/note-menu.ts:175`) e a tira das dependências (`ui/kanban-deps.ts:190`); pergunta antes se há dependência
    aberta no Kanban (`KanbanDeps.allowFinish`).
  - `set(id, done, { quiet })`: grava, bate o carimbo, mostra o bilhete com Desfazer. A leitura chama direto
    (`ui/review-reader.ts:2181`).
  - `offerLinked`: a tarefa marcada que aponta para outras anotações oferece finalizá-las.
  - `restore(id, doneAt)`: o Desfazer do "abrir de novo".
  - Fora do `NoteDone`: o Kanban (`core/kanban-actions.ts`: mover para a coluna de feito finaliza; `app.ts:658`), a
    edição em massa (`core/note-bulk.ts:356`), os pedidos da API/MCP (`core/api-requests.ts:353`,
    `core/api-requests-kanban.ts:165,329`).
- **Compartilhadas** (`core/shared-notes.ts`, `core/shared-store.ts`): na nuvem a anotação é **um conteúdo só** que
  todos editam (`sharedContent`), mais o que é de cada um (`Personal`: fixada, grupo, pasta, tags; numa de grupo só a
  fixada). O `doneAt` está no conteúdo: finalizar hoje é para todos. Duas pessoas ao mesmo tempo se juntam por
  `mergeNote(o, a, b)`: o `doneAt` nunca briga (os dois finalizaram, fica a data mais antiga).
- **Quem pode editar:** `canWrite(papel)` (dono, gestor, editor). Numa anotação de grupo compartilhado, vale o papel
  mais alto entre o da anotação e o do grupo: `SharedGroupsStore.accessOf(entry, meCode)` devolve `members` (pessoas
  da anotação e do grupo, cada uma com o papel mais alto) e `me`. O dono da anotação vem à parte (`entry.dono`).
- **Detalhes:** `ui/reader-details.ts` (`ReaderDetailsData`), montado em `ui/review-reader.ts` (`details`, `who`). A
  linha "Quem vê" já desenha os rostos (`.rostos`/`.rosto`, emoji na cartolina ou a inicial); a linha Tarefas já tem
  o medidor de gomos (`taskSegments`). A data mostra "finalizada em …" em `date.notes`.
- **A pergunta:** `Confirm.choose({ title, text, confirm, secondary, cancel, icon, tone })` (`ui/confirm.ts`) devolve
  `'confirm' | 'secondary' | null`; `confirm` é o botão principal, `tone: 'neutro'` tira o vermelho.

## 2. Decisões (minhas, ditas aqui)

- **D1. Onde mora "quem finalizou": no conteúdo compartilhado**, num campo novo da anotação:
  `doneBy?: Record<codigo, ISO>` (o código `K7QF-M2XA` da pessoa e quando ela finalizou para si). Precisa estar no
  conteúdo (e não no `Personal`) porque todo mundo vê quem finalizou (Detalhes) e porque "todos finalizaram" é uma
  conta sobre todos. Saneado em `sanitizeNote` (códigos pelo `normalizeCode`, no máximo 61 entradas, datas ISO).
  Só existe nas compartilhadas; numa anotação só sua nunca é gravado.
- **D2. `doneAt` continua sendo "finalizada para todos"**, explícito, como hoje. Nada muda para quem não compartilha,
  para a visita, para o mural público, para o espelho da API.
- **D3. "Finalizada para mim" no Review é derivado, nunca gravado:** `Review.doneMine?: string`, posto pelo
  `SharedStore` ao montar a anotação do mural (`wallNote`, `shared-store.ts:217`, com `meCode`) a partir de
  `doneBy[eu]`, e tirado em `sharedContent`/`withoutPersonal` (nunca vai para a nuvem; `sameShared` não o vê).
  - `isDone(r)` passa a ser `!!(r.doneAt || r.doneMine)`: **o meu mural** (sair do mural, Mostrar finalizadas,
    filtros, índice, carimbo) trata a finalizada para mim como finalizada, sem mudar nenhuma dessas peças.
  - `isDoneForAll(r)` (novo) = `!!r.doneAt`, para o que é de todos (ver D7, D9).
  - `doneDate(r)` (novo) = `r.doneAt ?? r.doneMine`: o dia do carimbo e da linha "finalizada em".
  - Auditoria: os 54 usos de `.doneAt` em `src/app` (grep `\.doneAt`, lista na seção 5) viram `isDone`,
    `isDoneForAll` ou `doneDate`, um a um.
- **D4. Quem conta:** as pessoas que **podem editar agora** (`canWrite`): o dono, os gestores e os editores, contando o
  grupo (`accessOf`). Leitor não conta e não finaliza para si (como hoje, em que o leitor não finaliza nada). Uma
  marca de quem saiu ou virou leitor fica guardada, mas não conta (ninguém apaga a marca de outra pessoa: dois
  aparelhos "limpando" brigariam).
- **D5. A pergunta só aparece quando faz diferença:** compartilhada em que eu escrevo **e** com pelo menos mais uma
  pessoa que escreve. Anotação só minha, compartilhada só com leitores, ou eu leitor: o check de sempre, sem pergunta.
  - `Confirm.choose`, `tone: 'neutro'`, ícone `ICON.feito`:
    - título **"Finalizar para você ou para todos?"**
    - texto: "Para você, ela sai só do seu mural; as outras 3 pessoas que editam continuam vendo aberta. Quando todas
      finalizarem, ela fica finalizada para todos." (o número de verdade; "a outra pessoa" com uma só)
    - principal (`confirm`, em destaque): **Para você**; `secondary`: **Para todos**; `cancel`: Cancelar.
  - Se só falta eu (todas as outras já finalizaram para si), a pergunta não aparece: finalizar para mim já é finalizar
    para todos (D6), e o bilhete diz isso.
- **D6. Todos finalizaram → finalizada para todos, sozinha.** Duas vias, as duas dando o **mesmo valor**
  (`doneAt` = a data mais recente das marcas de quem conta), para que dois aparelhos que façam isso ao mesmo tempo
  gravem a mesma coisa e a junção não brigue:
  1. quem dá a última marca grava o `doneAt` na mesma gravação;
  2. **o acerto ao chegar** (`settleDone`): ao receber da nuvem uma compartilhada sem `doneAt` em que todos que contam
     já têm marca (duas pessoas deram a última marca ao mesmo tempo; um editor virou leitor; alguém saiu), quem escreve
     nela grava o `doneAt`. Só com a lista de pessoas completa: numa de grupo, só depois de os grupos chegarem
     (`SharedGroupsStore.synced()`), senão uma lista pela metade finalizaria cedo.
  - Quem entra depois numa já finalizada para todos não a reabre (o `doneAt` é explícito). Quem entra numa ainda aberta
    passa a contar ("2 de 5").
- **D7. Abrir de novo:**
  - finalizada **só para mim** → abre só para mim (tira a minha marca), direto, sem pergunta. Bilhete com Desfazer.
  - finalizada **para todos**, numa compartilhada que pede a pergunta (D5) → **"Abrir de novo para você ou para
    todos?"**, Para você em destaque:
    - Para você: tira o `doneAt` e a minha marca; quem conta e não tinha marca ganha uma com a data do `doneAt` (quem
      tinha finalizado "para todos" continua vendo finalizada; só eu vejo aberta).
    - Para todos: tira o `doneAt` e **todas** as marcas (senão o acerto de D6 finalizaria de novo na hora).
  - O Desfazer de cada um devolve exatamente o que estava (o `doneAt` e o `doneBy` de antes, como o `restore` de hoje).
- **D8. A junção (`mergeNote`) não briga por isso:** `doneBy` se junta chave a chave, como as tags
  (`mergeTagSets`): a marca que um lado pôs entra; a que um lado tirou (e estava na base) sai; os dois puseram, fica a
  data mais antiga. Entra em `HANDLED` (senão vira "outros" e pode virar conflito). O `doneAt` segue a regra de hoje.
  Casos que o teste cobre: dois finalizam para si ao mesmo tempo; um finaliza para si e outro reabre para todos; dois
  dão a última marca ao mesmo tempo (os dois `doneAt` iguais).
- **D9. Kanban:** o quadro do **grupo compartilhado** é de todos: mover para a coluna de feito é finalizar **para
  todos**, sem pergunta (o bilhete diz "finalizada para todos"), e o cartão segue `isDoneForAll` (finalizada só para
  mim continua na coluna dela no quadro do grupo, para todos). No **seu** quadro (compartilhada solta), o cartão segue
  `isDone` e mover para a coluna de feito faz a pergunta de D5, como o check.
- **D10. Em massa e tarefas com link** (`note-bulk.ts`, `offerLinked`): uma pergunta só para o lote, se pelo menos
  uma das anotações pede (D5); a resposta vale para as compartilhadas dele, as outras finalizam como hoje.
- **D11. Detalhes:** linha nova **"Finalizada"** (ícone `ICON.feito`), só numa compartilhada que pede a pergunta
  (D5), logo abaixo de "Quem vê":
  - os rostos de quem finalizou (a mesma pintura da linha Quem vê: extrair o `@for` dos rostos para um
    `<ng-template>` dentro de `reader-details.html`, usado pelas duas linhas; "você" entra com a sua foto);
  - o medidor de gomos das Tarefas (`taskSegments(done, total)`), com "2 de 4";
  - embaixo, em miúdo, quem falta: "faltam Ana e Bia" (`namesOf`); todos: "todos finalizaram em 3 DEZ";
    finalizada para todos sem todas as marcas: "finalizada para todos em 3 DEZ".
  - Ao leitor de tela: "Finalizada por 2 de 4 pessoas: você e Caio. Faltam Ana e Bia."
  - Na visita e no link público a linha não aparece (como "Quem vê": é das pessoas da compartilhada).
- **D12. Bilhetes:** "“Prova 2” finalizada para você. Faltam 2." · "“Prova 2” finalizada para todos." (também quando a
  sua marca foi a última: "Todos finalizaram “Prova 2”.") · "“Prova 2” aberta de novo para você." Todos com Desfazer.
- **D13. O que fica de fora:** o MCP/API (`finalizar_nota`, `reabrir_nota`, pedidos do Kanban) continua finalizando
  para todos nesta rodada; dar a eles o "para mim" é a Feature 5, opcional (mexe no contrato e na API).

## 3. Condições do dono → como cumpre

| Condição | Como este plano cumpre |
|---|---|
| Estética e uso intuitivo | Uma pergunta só, no `Confirm` de sempre, com Para você em destaque; Detalhes com os rostos e os gomos que já existem; sem marca nova na ficha (finalizada para mim é a finalizada de sempre no meu mural). |
| Reaproveitar, sem repetir código | `Confirm.choose`, `NoteDone`, `mergeTagSets` como molde, `accessOf`, `taskSegments`, os rostos de "Quem vê", `namesOf`, `isDone` (que já está em todo lugar). Nada de componente novo. |
| Compartilhados e várias pessoas ao mesmo tempo | `doneBy` junta chave a chave sem conflito (D8); o "todos finalizaram" grava um valor determinístico (D6) e se acerta ao chegar; quem não escreve não grava nada; a lista de pessoas só vale completa. |
| Todos os lugares onde aparece | Seção 4: ficha (hover), menu, leitura, tira de dependências, Kanban (do grupo e o seu), em massa, tarefas com link, Detalhes, filtros, índice, Mostrar finalizadas, lado a lado, visita. |
| Performance | Nada roda por ficha a mais: `doneMine` é posto uma vez ao montar a anotação (onde o `Personal` já é posto); o "quem conta" só nos Detalhes aberto e no clique; o acerto (D6) só ao chegar uma compartilhada da nuvem. |
| Impeccable no começo e no fim | Contexto + `craft-floor.md` antes da Feature 2; crítica final com avaliadores isolados (como nos planos anteriores). |
| Uma por vez, `/code-review medium` em cada | Seção 5; o resultado de cada review vai na seção 6. |
| `/code-review high` no fim | Fechamento. |
| Logout apaga tudo (CLAUDE.md) | Nenhum armazenamento novo: `doneBy` vai dentro da anotação compartilhada que já é guardada e limpa. |
| Visita com as mesmas peças | A linha dos Detalhes não aparece na visita, como "Quem vê"; nenhuma peça da visita passa a importar algo que escreve. |

## 4. Onde aparece (conferir cada um no fim)

Ficha do mural (botão Finalizar no hover, carimbo, sair do mural), "Mostrar finalizadas", menu da anotação (botão
direito), leitura (botão Finalizar/Reabrir e a leitura lado a lado), tira das dependências, Kanban do grupo e o seu,
seleção de várias (Finalizar em massa), tarefa com link para outra anotação, Detalhes, filtros e índice das
Anotações, a folha de conflito (`ui/conflict-rows.ts`, `conflict-sheet.ts`: "se está finalizada"), a visita e o perfil
(`colleague-wall-page.ts`, `profile-walls.ts`, `profile-edit-page.ts`: seguem `isDoneForAll`).

## 5. As features (uma por vez)

### Feature 1 — O dado e a junção (core, sem tela)

- `core/review.ts`: `doneBy` e `doneMine` no `Review` (comentados); `sanitizeNote` saneia `doneBy` (D1);
  `isDone` com `doneMine`; `isDoneForAll`, `doneDate`; ajudantes puros: `withDoneFor(r, me, done, now)` (põe ou tira a
  minha marca), `doneCount(r, writers)` → `{ done: string[]; missing: string[] }`, `allDone(r, writers)` e
  `settledDoneAt(r, writers)` (a data de D6 ou null). `withDone(r, false)` passa a tirar também o `doneBy` (reabrir para
  todos, D7).
- `core/shared-notes.ts`: `withoutPersonal`/`sharedContent` tiram `doneMine`; `mergeNote` junta `doneBy` (D8,
  `mergeDoneBy(o, a, b)` ao lado de `mergeTagSets`), `HANDLED` com `doneBy`. `writersOf(state, dono)` (novo): os
  códigos que contam (D4), a partir do `accessOf`.
- `core/shared-store.ts`: `wallNote` põe `doneMine` com o `meCode`; `settleDone` ao aplicar o que veio da nuvem
  (D6), só para quem escreve e com a lista completa.
- Auditoria dos `.doneAt` (D3). Por arquivo, em 02/dez: review-reader (10), review-card (10), kanban-actions (8),
  note-done (6), api-requests-kanban (6), wall-view (5), review (3), note-bulk (3), picker-filters (2), kanban-deps
  (2), conflict-rows (2), mural (2), api-requests (2), e um em review-editor, profile-walls, note-menu, note-index,
  kanban-props, kanban-note, conflict-sheet, wall-board, profile-edit-page, colleague-wall-page, note-links,
  note-import, kanban, kanban-deps (core), api-mirror, api-mirror-kanban.
- Testes: `review.spec.ts` (sanear `doneBy`, os ajudantes), `shared-notes.spec.ts` (a junção: os casos de D8;
  `sharedContent` sem `doneMine`; `sameShared` igual com e sem `doneMine`), `shared-store.spec.ts` (`doneMine` do
  código certo; o acerto de D6 com e sem os grupos chegados; leitor não grava).

### Feature 2 — A pergunta (Para você / Para todos)

- `core/note-done.ts`: `finishAsking` decide se pergunta (D5) e chama `set(id, done, { scope: 'mim' | 'todos' })`;
  `set` com `scope` grava pelo `withDoneFor` (e o `doneAt` quando a marca é a última, D6); reabrir conforme D7;
  bilhetes de D12; Desfazer com o estado inteiro de antes. A leitura (`review-reader.ts:2181`) passa a ir pelo mesmo
  caminho que pergunta. `offerLinked` e `note-bulk` com uma pergunta para o lote (D10).
- Testes: `note-done.spec.ts` (pergunta só quando D5 diz; Para você, Para todos, Cancelar; a última marca finaliza
  para todos; reabrir para mim / para todos; Desfazer), `note-bulk.spec.ts`, e um teste da leitura e da ficha
  clicando o botão de verdade e respondendo a pergunta.

### Feature 3 — Detalhes: quem finalizou

- `ui/reader-details.ts/.html/.scss`: `finished: { people: DetailsPerson[]; done: number; total: number; line: string;
  sub: string; label: string } | null` em `ReaderDetailsData`; os rostos num `<ng-template>` dividido com "Quem vê";
  os gomos de `taskSegments` (a barra contínua com mais de 10, como nas Tarefas).
- `ui/review-reader.ts`: o `computed` que monta a linha (D11) com `writersOf` e as fotos que o `who` já junta;
  a linha da data deixa de dizer "finalizada em" quando a linha nova já diz.
- Impeccable: contexto e `craft-floor.md` antes; fotos 2x de perto, computador e celular (memória "Olhar de perto").
- Testes: `reader-details.spec.ts` (a linha, os rostos, os gomos, o texto do leitor de tela, sem a linha na visita),
  `review-reader.spec.ts` (os números de verdade numa compartilhada de grupo e numa solta).

### Feature 4 — Kanban

- `core/kanban-actions.ts`, `app.ts:658`, `core/kanban.ts`, `ui/kanban-note.ts`, `ui/kanban-props.ts`: D9 (o quadro do
  grupo segue `isDoneForAll` e finaliza para todos; o seu quadro segue `isDone` e pergunta).
- Testes: `kanban-wall.spec.ts`/`kanban-actions` (mover para feito no quadro do grupo e no seu).

### Feature 5 — (opcional) MCP e API com "para mim"

- `contrato/`, `api/`, `core/api-requests.ts`, `core/api-requests-kanban.ts`, `core/api-mirror.ts`: `finalizar_nota` e
  `reabrir_nota` ganham `para: 'mim' | 'todos'` (padrão "todos", como hoje); o espelho diz `finalizadaParaMim`.
  Só se o dono quiser: mexe no contrato público da API.

### Fechamento

Crítica do Impeccable (avaliadores isolados) da pergunta e dos Detalhes, `/code-review high` e os consertos;
Novidades (NOVIDADES.md: é uma ação nova, F4 → entrada `funcionalidade`), DESIGN.md (a linha Finalizada dos Detalhes);
build de produção; a suíte inteira uma vez; commit e push.

## 6. Andamento

- [x] Feature 1 — `doneBy`/`doneMine` e os ajudantes (core/review.ts), `mergeDoneBy`/`writersOf` (core/shared-notes.ts),
  `doneMine` posto em `SharedStore.publish` (`mine`), `SharedDone` (core/shared-done.ts: `writers`, `asks`, o acerto de
  D6; injetado em app.ts), auditoria dos `.doneAt` nas telas (ficha, leitura, mural, links, ordem por finalização,
  tira das dependências, `doneSaid` em ui/done-stamp.ts), cópias (canvas-link, study-copy) sem as marcas, o editor
  guarda o `doneBy`. Testes: core/finalizar-para-mim.spec.ts e "finalizar para mim" em shared-store.spec.ts.
  `/code-review medium`: 6 achados; 1 consertado (`asks` espera os grupos). **Os outros 4 importantes ficam para as
  Features 2 e 4** (só acontecem com uma marca, e nada cria marca antes da Feature 2):
  1. reabrir uma finalizada só para mim (`NoteDone.set(id, false)` → `withDone(false)`) apaga as marcas de todos:
     reabrir com `doneMine` e sem `doneAt` tem de usar `withDoneFor(r, me, false)`;
  2. o Desfazer de "finalizar para todos" (`NoteDone.undo`, `KanbanActions.undoDone`, note-bulk.ts:369) apaga as
     marcas de antes: guardar o `doneBy` e voltar com `withDone(r, false, now, true)`;
  3. Kanban (`kanban-actions.ts` `wasDone`, `kanban.ts:854`) usa `isDone`: passar a `isDoneForAll` no quadro do grupo (D9);
  4. com `doneMine`, `set(id, true)` sai antes (`isDone` já é true): o "para todos" compara com `isDoneForAll`.
  O espelho da API (`api-mirror.ts:96`) não vê o "para mim": Feature 5.
- [x] Feature 2 + 4 juntas (o Kanban saiu no mesmo passo, porque os achados 1–4 acima eram dele e do `NoteDone`) —
  `NoteDone` reescrito: `scopeOf(ids, done)` (a pergunta de D5, síncrona quando não pergunta), `set(id, done,
  { scope })` devolve o `DoneBefore` (o `doneAt` e o `doneBy` de antes) e `putBack(id, before)` é o Desfazer de todos
  (ficha, leitura, menu, links, seleção de várias, Kanban); `restore` saiu. Reabrir só para mim tira só a minha
  marca; reabrir para mim a finalizada para todos deixa as marcas dos outros (D7). **D9 simplificada:** o Kanban
  finaliza e reabre sempre para todos, sem pergunta (nem no seu quadro), e segue `isDoneForAll`. Novidades: entrada
  de funcionalidade 1.62.0. `/code-review medium` (feito à mão): o texto do lote ("Uma delas é…") consertado.
  Testes de ponta a ponta em shared-store.spec.ts (a pergunta, Cancelar, Para todos, a última marca sem pergunta, a
  leitora, reabrir para mim, os dois Desfazer). **Falta conferir de perto** a pergunta na tela (fotos 2x, computador
  e celular) junto da Feature 3. Sabido: uma finalizada só para mim não vira "para todos" direto; abre de novo e
  finaliza para todos.
- [x] Feature 3 — a linha Finalizada (`ReaderDetailsData.finished`; os rostos num `<ng-template #rostos>` dividido
  com Quem vê; os gomos das Tarefas), montada em `ReviewReader.finished` (some na visita e sem a lista inteira de
  quem escreve); "finalizada em" sai da data quando a linha já diz. Conferida na tela (dev mode, dados de exemplo),
  no computador e no celular, junto da pergunta (no celular, "Para você" quebra em duas linhas, como todo `choose`
  com três botões). `/code-review medium` à mão: nada. Testes: reader-details.spec.ts.
- [x] Feature 4 (com a 2)
- [x] Feature 5 (o dono quis) — `finalizar_nota` e `reabrir_nota` com `para: 'mim' | 'todos'` (contrato/api-v1:
  `FinalizarV1`, `conferirOp`; o pedido "para todos" continua `{}`), a nota v1 com `finalizada_para_mim` (no espelho
  só quando há: as notas sem a marca não são mandadas de novo; a API conferindo a forma em domain/mirror.ts), o
  "como vai ficar" (`aplicarNaNotaV1`), `listar_notas` com `finalizadas` contando as duas, o guia e docs/api. No site,
  o pedido aplica por `NoteDone.nextFor` (o mesmo cálculo do check; a finalizada só para a pessoa sempre abre só para
  ela), as palavras do pedido ("Finalizar “X” para você") e a Situação "Finalizada para você" na folha dos pedidos.
  Revisão à mão: nada. Testes: api/test (operacoes, espelho, pedidos, mcp), api-mirror.spec, api-requests.spec e,
  de ponta a ponta, três pessoas num grupo (shared-store.spec.ts). Novidades: ajustes 1.62.1. BUILD 1223.
- [x] Fechamento — crítica do Impeccable (o texto da pergunta contava errado quem continua vendo aberta: agora
  conta só quem ainda não finalizou); `/code-review high` com 5 achados, 4 consertados: o editor grava as marcas
  da anotação viva (`liveShared`), não as de quando abriu; abrir de novo em lote "para todos" a finalizada só para
  você abre só para você (`NoteDone.mineFor`, a mesma regra de `nextFor`); a marca refeita ganha na junção; o corpo
  que não serve em finalizar/reabrir vale como sem corpo. O quinto (a inicial de quem entrou pelo grupo) segue o
  Quem vê. DESIGN.md: "Finalizar para você ou para todos". Novidades sem mudança (consertos do mesmo dia).

**Riscos sabidos:** um site antigo aberto (antes desta build) que grave a anotação deixa o `doneBy` de fora (o
`sanitizeNote` de antes não o conhece) e as marcas de quem finalizou para si somem; o service worker troca o site
em minutos, e o risco é o mesmo de todo campo novo das compartilhadas. O acerto de D6 com uma marca tirada ao mesmo
tempo pode deixar a anotação finalizada para todos com uma marca a menos: vale o `doneAt` (explícito), e a pessoa
reabre se quiser.
