# Pastas que contam as pendentes (15/dez/2026)

Pedido do dono (Dev Murall): "Possibilidade de marcar pastas como 'Mostra não finalizadas'. Deverá mostrar quantas notas
não-finalizadas tem dentro." Ele guarda revisões de provas, exercícios e tarefas em pastas que não pedem um Kanban
inteiro; quer ver no próprio botão da pasta quantas faltam, e que fique claro quando todas estiverem finalizadas, sem
brigar com a customização da pasta e sem poluir.

## Decisões

- **D1. Mora no visual da pasta** (`NoteFolder.look.pending: true`, core/folder-looks.ts), como a vista padrão: só o que
  foi escolhido é guardado, a pasta de sempre não guarda nada. Assim reaproveita tudo o que o visual já tem: o
  saneamento, a junção campo a campo dos grupos compartilhados (`mergeFolders`), o mural público (as pastas levam o
  `look`), o Desfazer campo a campo (`revertedFolderLook`) e a edição de várias (`FolderLookPatch`). Só nas pastas das
  anotações (`viewsOfGroup` = as vistas das notas): na Wishlist e na galeria não há o que finalizar, e o saneamento tira.
- **D2. A conta é a de quem olha.** `FolderInfo.open` e `FolderInfo.finished` (core/wall-view.ts, no mesmo laço que já
  conta as anotações da pasta, mas só as que estão direto nela: as de uma subpasta, a subpasta é que conta; o dono, 15/dez): finalizada é `isDone` (numa compartilhada, a que você
  finalizou para você conta como sua); a anotação só no Kanban, que a pasta não mostra, não conta. Não depende de
  "Mostrar finalizadas": a pasta com tudo finalizado diz que acabou mesmo com elas escondidas (antes dizia "Vazia").
  Na visita, a conta é a das anotações que a visita vê (o `WallState` é o mesmo).
- **D3. A pílula na linha da conta.** É o único lugar da frente que nenhum enfeite usa: o Pontilhado e o Pesponto
  costuram a aba, os adesivos e o Canto dobrado ficam no canto de cima, a Etiqueta ocupa o nome. Com a conta ligada e
  alguma anotação dentro, a linha "4 notas · 2 pastas" dá lugar a uma pílula:
  - pendentes: o círculo tracejado (o "em andamento" do site) e "3 pendentes", no `--forte` da pasta com a letra clara
    (todo detalhe sai da cor da pasta, DESIGN.md "Pastas customizadas"; na grafite, o contrário);
  - todas finalizadas: o visto e "Tudo feito", no verde de feito do site (`--verde-feito`, o da fita das finalizadas).
  Sem nenhuma anotação, a linha de sempre ("Vazia", "2 pastas"). O leitor de tela ouve tudo: "Pasta Provas, 3 de 8
  notas pendentes" ou "todas as 8 notas finalizadas".
- **D4. Ligar em dois lugares, o mesmo campo.** No menu da pasta, logo depois do Customizar…, "Contar as pendentes",
  uma caixinha de marcar (`MenuItem.checked`): o jeito direto. Na folha Customizar, a etiqueta "Pendentes" com as duas
  escolhas (no molde da Vista), com a prévia ao vivo na mesa e valendo também para várias pastas marcadas.
- **D5. Aba velha.** O campo é novo dentro do `look` de um item com id: o `keepsUnknown` da configuração do mural e o dos
  grupos compartilhados devolvem o que a aba velha não conhece. Teste mostrando isso. Campo novo não sobe o
  `SYNC_SCHEMA`; o público se reenvia sozinho quando a configuração muda (não sobe o `PUBLIC_RULES`).

## Condições do dono → como cumpre

| Condição | Como |
|---|---|
| Reaproveitar, sem repetir | o campo no `look` (D1), a conta no laço do `folderInfo`, a folha e o menu que já existem, a opção no molde da Vista |
| Compartilhados | junção campo a campo que já existe; a conta é de quem olha (finalizada para você conta) |
| Todos os lugares | a parede das anotações (dono e visita), a folha Customizar (uma e várias), o menu; Wishlist e galeria não têm |
| Performance | duas somas a mais num laço que já passa por cada anotação da aba; nada por pasta |
| Pauta ligada/desligada | não toca no editor nem nas anotações |
| Impeccable | este plano; crítica e conferência no fim; fotos 2x das pastas nas onze cores |
| Uma por vez com /code-review | R1 dados e conta + desenho; R2 menu e folha; /code-review high no fim |

## Rodadas

1. **R1** `folder-looks.ts` (`pending`, patch, chave, desfazer), `wall-view.ts` (`open`, `finished`), `folder-card` (a pílula,
   o que o leitor ouve), testes (saneamento, conta, aba velha, desenho).
2. **R2** menu da pasta (`wall-board.ts`), folha Customizar (`folder-sheet.*`), testes; novidade, BUILD.
