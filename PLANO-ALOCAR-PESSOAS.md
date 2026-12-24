# Alocar pessoas num card do Kanban compartilhado

Pedido do dono em 16/dez/2026 (cartão "Possibilidade de se alocar num card kanban (runrunit)", Dev Murall): num Kanban
de um grupo compartilhado, um botão de pessoa nas etiquetas de hover do card abre a escolha de quem está alocado
(várias pessoas no mesmo card); na aba Kanban do editor maximizado, "Alocar usuários" abre a mesma escolha. No card, os
rostos redondos de quem está alocado, no fundo da cor do perfil de cada um, sem um sobre o outro (o desenho do dono:
uma pílula creme com os rostos, antes das tags; em 17/dez, depois de ver no ar, ele pediu os rostos soltos, sem pílula,
com o vão das tags entre eles).

## O desenho (Impeccable, shape)

- **Quem usa:** o dono e as pessoas de um grupo compartilhado, no quadro do grupo, combinando quem faz o quê. Modo
  Operate: escolher rápido, ver numa olhada.
- **O card (a mão do ofício, PLANO-KANBAN-CARD-LIMPO.md, versão A):** a fileira do pé abre pela importância; logo
  depois vêm as pessoas, os rostos de 20px soltos no card (sem nada em volta), lado a lado com o vão das tags (8px),
  nunca sobrepostos e sem "+N" (regra do dono). O rosto é a foto do perfil num círculo liso, no papel do perfil
  (`PersonPhoto` redonda: sem a borda de papel fotográfico, sem giro, sem fibra). Na tira do "Só os títulos", os
  mesmos rostos na ponta, antes do selo das dependências. Tocar na pílula abre a escolha (como tocar na importância
  abre os ajustes). O leitor de tela ouve "Alocadas: Ana e Bia".
- **O botão de hover:** mais uma etiqueta de tinta do padrão (`ui/_etiqueta-acoes.scss`), separada, com a pessoa
  (`ICON.pessoa`), que acende no azul das etiquetas. Ordem: pessoas, ajustes, seta. Só aparece num quadro de grupo
  compartilhado com mais de uma pessoa e para quem escreve nele.
- **A escolha (a mão limpa, `ui/_janela-limpa.scss`):** a janela de 14px, o título "Alocar usuários" à caneta com o fio
  da cor da anotação, o nome da anotação embaixo. Uma linha por pessoa do grupo: o rosto redondo (32px), o nome e o
  papel (Você, Dono, Gestor, Editor, Leitor) e a caixinha da mão limpa à direita; a linha inteira pega o toque. Você
  primeiro, depois o dono, depois os outros por nome. Com mais de 8 pessoas, o campo de busca limpo no alto do corpo.
  Marcar vale na hora (no quadro) ou no rascunho (no editor, como as dependências: vale ao salvar). Pé: "Pronto".
- **Estados:** grupo só seu ou ninguém mais: nada aparece. Pessoa que saiu do grupo: o código fica guardado, mas não
  aparece no card nem na escolha. Quem só lê: vê os rostos, sem o botão e sem tocar na pílula. Na visita, sem rostos
  (quem visita não vê as pessoas do grupo: é privado).

## Os dados

- `KanbanCard.people?: string[]`: os códigos das contas (`K7QF-M2XA`), sem repetir, até 61 (o dono e os 60 membros).
- `setPeople(b, note, people, at)` em `core/kanban.ts`, no molde de `setDeps`.
- **Junção pessoa a pessoa** em `mergeBoards`: duas pessoas se alocando no mesmo card ao mesmo tempo ficam as duas
  (fica quem está nos dois lados, ou quem um lado pôs depois da base; sai quem um lado tirou). Vale no documento do grupo
  (`SharedGroupsStore.joined`) e nos dois aparelhos.
- **Aba velha:** campo novo, sem subir o `SYNC_SCHEMA`. `joined` passa a devolver o que esta build não conhece nos
  cartões (`keepPart`): a próxima build nova não perde campo na junção de uma aba velha. Teste em `kanban.spec.ts`.
- **Quem pode ser alocado:** `core/kanban-people.ts` (`KanbanPeople`): as pessoas do grupo de cada quadro (o dono e os
  membros, com a foto) e se você pode alocar (escreve no grupo, e há mais alguém). Calculado uma vez por quadro, não por
  card: o quadro passa o mesmo mapa para todas as fichas.
- A conferência de conflitos dos quadros pessoais (`ui/conflict-rows.ts`) não lista as pessoas (só existem no grupo).

## Rodadas (uma por vez, cada uma com `/code-review medium` antes da próxima)

| # | O quê | Onde |
|---|---|---|
| 1 | Os dados: o campo, `setPeople`, a junção pessoa a pessoa, a aba velha em `joined`, `KanbanPeople` | `core/kanban.ts`, `core/shared-groups-store.ts`, `core/kanban-people.ts`, `ui/conflict-rows.ts` |
| 2 | O quadro: o rosto redondo, a escolha, o botão de hover, os rostos no card e na tira, o "Alocar usuários" do botão direito | `ui/person-photo.ts`, `ui/kanban-people-sheet.*`, `ui/kanban-note.*`, `pages/kanban-page.*` |
| 3 | O editor: a parte "Alocadas" na aba Kanban com "Alocar usuários", o rascunho (vale ao salvar, só o que mudou aqui), a prévia, a nova anotação | `ui/kanban-props.*`, `ui/kanban-rascunho.ts`, `ui/kanban-preview.ts`, `core/kanban-store.ts`, `app.ts` |

No fim: crítica do Impeccable, `/code-review high`, fotos 2x (computador e celular), build de produção, suíte uma vez.

## Condições do dono → como cumpre

| Condição | Como |
|---|---|
| Reaproveitar | `PersonPhoto` (com a variante redonda), as etiquetas de `_etiqueta-acoes.scss`, a janela e a caixinha de `_janela-limpa.scss`, o campo limpo, a pílula creme das tags, `mergeFields`/`setDeps` de molde, `keepPart`. Novo só a escolha, que não existia. |
| Compartilhados | A junção pessoa a pessoa (ninguém perde a alocação do outro), cada toque grava só a pessoa tocada (não a lista inteira), o editor só aplica o que mudou nele, e a aba velha não apaga o campo. |
| Todos os lugares | `KanbanNote` no quadro (fichas e tira), no palco do editor (`kanban-preview`) e na visita (sem rostos); o botão direito da ficha; a aba Kanban do editor. Testar todos. |
| Performance | O mapa das pessoas é um só por quadro; cada ficha só procura os códigos dela. Sem filtros nem sombras novas no card. |
| Pauta | Não mexe no texto das anotações. |
| Impeccable | Este desenho no começo; crítica no fim. |
| Uma por vez | As três rodadas acima. |

## Crítica do fim (Impeccable, 17/dez)

Fotos em `.angular/shots/alocar-*` (script `.angular/pptr/alocar.mjs`, nuvem de mentira com um grupo de quatro pessoas),
computador e celular a 2x: o card, a mão em cima, a janela, a tira e a aba Kanban do editor.

- **Certo:** a pílula dos rostos é a das tags (o desenho do dono), na mesma fileira e na mesma altura; os rostos lisos
  no papel de cada perfil, sem um sobre o outro; a etiqueta de pessoa é igual às vizinhas e acende no azul; a janela é a
  da mão limpa, você primeiro, o papel de cada um embaixo do nome; no editor, a lista segue a das dependências.
- **Consertado:** o papel de cada pessoa (`.papel`) pegava a textura global de `.papel` do site: virou `.funcao`.
- **Aceito:** na tira do "Só os títulos", com o mouse em cima, as etiquetas cobrem a ponta (os rostos e a importância),
  como já cobriam a importância antes; no toque, ficam só os desenhos.

## Pela API e pelo MCP (24/dez, BUILD 1440)

Pedido do dono: alocar pessoas nas tarefas do Kanban pelo MCP.

- **Ler:** `pessoas` no quadro (o grupo: código, nome, papel e `eu`) e em cada cartão (os alocados), em `ver_contexto` e
  `ver_kanban`. Só nos grupos em que a conta é dono ou gestor, como o resto do Kanban (`core/api-reach.ts`: `teams`, `boards`).
- **Escrever:** `alocar_pessoas` (`PATCH /ext/v1/kanban/:grupo/cartoes/:nota/pessoas`), com quem entra e quem sai, nunca a
  lista inteira: o pedido pode esperar dias, e a lista desfaria o que outra pessoa mudou. O Desfazer volta só o que ele mudou.
- **Uma operação à parte** (`cartao.alocar`), e não um campo de `cartao.mover`: a aba velha deixa esperando a operação que
  não conhece, mas aplicaria o mover sem o campo novo, calada.
- **O espelho** confere de novo quando mudam o Kanban ou as pessoas de um grupo compartilhado: eles moram no documento do
  grupo, e o mural não muda de rev. O quadro guardado sem `sabe_pessoas` vai sem impressão, e o site o manda de novo.
- **"Ninguém" não é "não sei"** (BUILD 1441, no mesmo dia: um gestor foi recusado com "não é de grupo compartilhado"). Uma aba
  de antes do deploy manda o quadro sem `pessoas`, e a API gravava a lista vazia, por cima até da que uma aba nova já tinha
  mandado. Agora `pessoas` vem `null` enquanto não se sabe, a recusa é 409 `pessoas-nao-chegaram` (recarregar o Murall), e a
  aba velha não apaga as pessoas guardadas (`keepPeople`, em `api/src/domain/mirror.ts`).
