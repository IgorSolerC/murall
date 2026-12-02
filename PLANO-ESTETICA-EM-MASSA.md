# A estética em massa: pastas e cartolinas (01/dez/2026)

Pedido do dono (cartão "Permitir edição estética em massa de cartolinas e pastas"): marcar várias pastas (como no
print, nas pixel arts) e dar a todas a mesma estética (cor, enfeite, adesivos…); e o mesmo com anotações, análises
etc.: no menu das marcadas, um botão no lugar das amostras de cor, que abre um menu só para a cartolina de todas (cores,
papéis, estampas, rabiscos, estragos, manchas, decorações; nunca título nem texto).

## 1. O brief (Impeccable, shape)

- **Quem e quando:** o dono, arrumando o mural: quer que um conjunto tenha a mesma cara, sem abrir uma por uma.
  Modo Operate.
- **A regra que vale para as duas:** a da folha "Editar as marcadas" (PLANO-SELECAO.md): **só muda o que se mexe**. O que
  as marcadas têm igual aparece escolhido; o que difere diz "Várias" e fica como está em cada uma até alguém escolher.
  Dá para pôr a mesma estampa em dez cartolinas sem mexer na cor de nenhuma.
- **O momento:** ver todas as marcadas mudando ao vivo, juntas, antes de aplicar.
- **Antimetas:** outra folha de pasta, outro estojo, uma segunda regra de "aplicar"; teto ou "+N" na prévia; linha ou
  botão novo na parede de quem não está marcando.

| condição do dono | como se cumpre |
|---|---|
| reaproveitar | a folha Customizar (`FolderSheet`), o estojo (`CardKit`) e a folha Card padrão, os mesmos arquivos; nada copiado |
| compartilhados | pastas: campo a campo, por `NoteFolders.save`; cartolinas: parte a parte, as mesmas `LOOK_GROUPS` da junção; só de ler fica de fora e o bilhete diz |
| todos os lugares | pastas: Anotações, Wishlist e pixel arts; cartolinas: os murais (anotações e análises), Kanban e Flashcards |
| Impeccable e reviews | este plano, o craft-floor antes de editar, a crítica no fim; `/code-review medium` por rodada e `high` no fim |

## 2. Pastas (rodada 1)

- **Onde:** com pastas marcadas, a tira ganha **Customizar…** (nas três paredes) e o menu de uma pasta marcada,
  **Customizar as N pastas marcadas…** Com uma pasta só, abre a folha de sempre, com o nome.
- **A folha é a mesma** (`ui/folder-sheet`), para uma ou para várias. Com várias: "Customizar 6 pastas", sem o Nome; na
  mesa, todas elas ao vivo, numa grade que rola; as etiquetas Cor, Enfeite, Adesivos e Vista, cada uma com o valor de
  todas ou "Várias", e "Deixar como está" na parte mexida. Adesivos diferentes: o primeiro toque troca os de todas; há
  o "Tirar de todas".
- **Os dados:** `FolderLookPatch` (core/folder-looks.ts): só os campos escolhidos. `patchFolderLook(look, patch)` põe por
  cima do visual **de agora** de cada pasta (o que outra pessoa mudou no meio, noutro campo, fica). A folha de uma pasta
  passa a usar as mesmas duas funções.
- **Gravar:** `NoteFolders.customizeMany(ids, patch)`: uma gravação só (um documento de grupo só por grupo), só nas de
  `movable`; o Desfazer volta, pasta a pasta e campo a campo, só o que ninguém mudou no meio.

## 3. Cartolinas (rodada 2)

- **Onde:** na linha **Cartolina** da folha "Editar as marcadas", no lugar das amostras: um botão de papel com as cores
  de agora e "Editar a cartolina…". Vale onde a folha vale (murais, Kanban, Flashcards), também com pastas marcadas
  (as de dentro) e para uma marcada só. Os canvas ficam de fora (não são cartolina), e a linha diz.
- **A folha** (`ui/card-look-sheet`): o leiaute da Card padrão do Kanban (a mesma folha de estilo), com o estojo à
  direita. À esquerda, a parede: a ficha grande de uma delas e, embaixo, **todas** em miniatura (`MiniCartolina`, só as
  perto da tela montam); tocar numa a põe na grande. Em cima do estojo, o que vai mudar em todas, em etiquetas que saem no
  × ("Cor: Azul ×", "Estampa: Poá ×"); e o "Só a cartolina" do editor. O pé: "Pronto". Nada é gravado ali: a escolha
  volta para a linha da folha (com o traço de marca-texto e o resumo) e vai no **Aplicar**, com um Desfazer só.
- **O estojo** (`CardKit`) ganha duas entradas que o editor e o Card padrão não usam (ficam idênticos): `mixed`, as
  partes em que as marcadas diferem (nada colado, "Várias"), e `touched`, a parte em que a pessoa mexeu.
- **As partes** (`LookPart`, core/card-look.ts): cor, papel, estampa e cada ajuste dela, rabisco e os dele, estrago
  destrutivo e estético (cada um por si), manchas e decorações. `withLookParts(r, change)` troca só elas; uma régua
  da estampa só muda quem tem estampa, e fica a estampa (e o sorteio) de cada uma. As manchas e decorações que a lista já
  tinha ficam com o sorteio de cada ficha: nada do que está aprovado muda por tabela.
- **Sem repetir:** os dezesseis sinais do estojo viram `KitLook` (`ui/kit-look.ts`), usado pela Card padrão e pela
  folha nova.
- **Compartilhadas:** só com quem escreve (as de só ler nem aparecem na folha); parte a parte, como a junção (`LOOK_GROUPS`); o Desfazer volta cada grupo da
  aparência só se ele ainda está como a folha deixou.
- **Kanban com card padrão:** como pintar no editor: fica como a pessoa deixou até mudar de coluna.

## 4. Nada novo guardado

Nem na API, nem na nuvem, nem no navegador: os campos são os de sempre. A limpeza de sair da conta não muda. A visita não
marca nada (só o dono), e as peças que ela monta não importam nada que escreve: o Customizar em massa entra por
`FolderActions`.

**Milhares de uma vez** (pedido do dono, no meio da rodada 1): `ui/window-grid.ts` só monta as miniaturas à vista; o que mora
em cada pasta é lido uma vez (`notesAt`, `itemsAt`); `markedTops` numa passada; gravar e desfazer numa gravação só. Medido
com 1.900 pastas e 4.000 notas: abrir 0,4 s, trocar a cor 46 ms, salvar 0,9 s (`.angular/pptr/estetica-massa-pastas-2k.mjs`).

## 5. Rodadas

1. **Pastas em massa** (dados, folha, as três paredes).
2. **Cartolinas em massa** (dados, estojo, folha, a linha da folha de editar).
3. **Fechamento**: crítica do Impeccable, `/code-review high`, DESIGN.md, Novidades (M4, em ajustes).

## 6. Andamento

- [x] Rodada 1 (BUILD 1207)
- [x] Rodada 2 (BUILD 1208)
- [x] Rodada 3 (BUILD 1209)
