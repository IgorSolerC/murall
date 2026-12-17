# Marca-páginas nas anotações

Pedido do dono em 09/dez/2026 (cartão "Adicionar marcar pagina…" do Dev Murall), feito a partir de 16/dez. O problema:
lendo uma anotação longa, fecha-se para ver outra coisa e, na volta, não se sabe mais onde estava.

## O que é (o brief do Impeccable, modo Operate)

- **Quem e quando:** quem lê uma anotação comprida na leitura (maximizada, lado a lado, visita), no computador e no
  celular, e precisa largar e voltar. O que importa é achar de novo a linha, de relance, sem pensar.
- **A peça:** uma fita que sai da beirada esquerda da folha, na altura da linha marcada, com a ponta em V (o desenho
  do Paint do dono). Na mão limpa (DESIGN.md, "Silhouettes, not textures"; pedido do dono em 16/dez, que achou o cetim
  "bem feio"): cor lisa com uma luz de cima, cantos de fora redondos, sombra curta; a cor é a forte do card puxada 30%
  para a tinta dele (o tom da fita do nome da nota), e no escuro a tinta clara do card escuro. Cores da mesma tabela dos cards do texto
  (`$papeis-dos-cards`, `CALLOUT_PAPERS`): Vermelho (padrão), Laranja, Amarelo, Verde, Verde-água, Azul, Lilás, Rosa,
  Pardo, Cinza.
- **Sem ruído:** nada aparece até o mouse passar por uma linha; aí a fita dela surge apagada, na margem, como um
  convite ("Marcar esta linha"). Um clique marca (a fita entra, na cor de antes). Um clique na fita que já está lá abre
  o bilhete dela: a cor, uma nota curta, quem vê e Apagar.
- **Achar de volta (o que resolve o problema):** a fita mais perto que ficou fora da tela aparece em pé, pendurada no
  alto da folha (ou subindo do pé), presa na beirada e não numa linha; um toque rola até a linha.
- **Teclado:** o "Marcar onde estou" do Mais marca a primeira linha à vista e põe o foco na fita (o Enter abre o
  bilhete; Esc fecha só ele; as setas andam pelas cores).
- **Celular (sem mouse):** as fitas marcadas estão sempre lá, estreitas, na beirada; marca-se pelo remendo "Marcar"
  que já aparece ao selecionar um trecho (junto de Citar e Nova nota). O mesmo remendo serve no computador e no teclado.

### Fora (de propósito)

- Nada na cartolina do mural, no "Ver só a cartolina", no PDF, no Visual enquanto se escreve e nas análises (só
  anotações de texto; o canvas e o Dicionário não têm linhas).
- Quem visita vê as públicas e o bilhete delas só para ler; não marca (como o estudo: o progresso é de quem lê).

## Os dados

`Review.bookmarks?: Bookmark[]` (só nas anotações, em `sanitizeNote`), até 60 por anotação:

```ts
interface Bookmark {
  id: string;        // 'b' + 6 a 24 letras
  line: number;      // a linha do texto (a do data-l da leitura)
  text: string;      // a linha como estava (sem as marcas de lista/tarefa/título), até 120 letras: acha a linha de novo
  color?: string;    // a palavra da cor (CALLOUT_PAPERS); sem ela, vermelho
  note?: string;     // a nota curta, até 140 letras
  public?: true;     // sem o campo, só quem marcou vê (o que falha cai no privado)
  at: string;        // quando mudou por último (a junção fica com a mais nova)
}
```

- **Achar a linha** (`placeOf`, puro): a linha guardada, se ainda tem o mesmo texto; senão a de mesmo texto mais perto;
  senão a mesma linha (ou a última). A mão que escreve também acerta: salvar um texto novo
  (`rebaseBookmarks`, pelo diff de linhas de `core/merge3.ts`) leva cada fita para onde a linha dela foi.
- **Junção** (`mergeBookmarks`, como o `mergeDoneBy`): fita a fita pelo id; a apagada de um lado sai; mudada dos dois,
  a mais nova (`at`). Nunca briga, nunca abre a folha de conflito. Ligada em `ficha-merge.ts` (a conta) e em
  `mergeNote` (as compartilhadas).
- **Quem vê:** na sua anotação, todas moram nela; o mural público (`publicDoc` do cloud-sync) leva só as públicas.
  Na compartilhada, as públicas vão no conteúdo (todos que a têm veem, e quem visita o mural de cada um), e as
  privadas vão no lugar de cada pessoa (`Personal.bookmarks`, o `lugares` do mural privado), como a fixada: o conteúdo
  nunca leva a privada de ninguém. Quem só lê a compartilhada marca para si (privada); pública, só quem escreve.
- **Limite aceito:** as privadas de uma compartilhada moram no lugar, e os lugares de dois aparelhos se juntam pelo
  mais novo inteiro (como a fixada, a pasta e as tags de hoje): duas fitas privadas postas na mesma compartilhada em
  dois aparelhos antes de um sincronizar ficam só as do último. Toda mudança de fita grava com a hora de agora
  (`updatedAt`), senão o lugar e a sincronização da conta não a veem como nova.
- **Aba velha:** o campo é novo, não sobe `SYNC_SCHEMA`; a aba velha grava sem perder o campo (`keep-unknown`). Nada
  novo no navegador além do que já sai na limpeza do logout (as anotações e os lugares).
- Copiar a anotação (`note-copy`) não leva as fitas; a API e o MCP passam o campo adiante sem mexer.

## Condições do dono → como cumpre

| Condição | Como |
|---|---|
| Estética, intuitivo, reaproveitar | Cores e papéis da tabela dos cards; remendo da seleção para o celular; bilhete na mão limpa (`_janela-limpa.scss`); linhas pelo `data-l` que a leitura já põe (`ui/mark-changes.ts`); diff de `merge3`. Novo só a fita e a camada dela. |
| Compartilhadas | Junção fita a fita sem conflito; privadas fora do conteúdo; leitor marca para si. Teste com duas pessoas marcando ao mesmo tempo. |
| Todos os lugares | A leitura é a mesma peça em todo lugar (mural, lado a lado, link, visita, Kanban): uma camada só dentro da `.body`. Conferir maximizada, lado a lado, visita, claro e escuro, computador e celular. |
| Performance | Nada no mural nem na cartolina; na leitura, a camada só mede as linhas marcadas (poucas) e o hover lê uma linha por quadro (rAF). |
| Impeccable | Este brief no começo; `critique` no fim. |
| Uma por vez + `/code-review` medium | Rodadas abaixo, cada uma revisada antes da próxima; `/code-review high` no fim. |

## Rodadas

1. **Dados** — `core/bookmarks.ts` (tipo, sanitizar, achar, rebase, junção, só as públicas), `sanitizeNote`, as duas
   junções, `Personal`, o mural público, a cópia, o rebase ao salvar (ReviewStore e SharedStore). Specs puros + aba
   velha + compartilhada.
2. **Marcar** — `ui/marca-paginas.ts` na `.body` da leitura: as fitas, a fantasma do hover, o clique que marca, o
   remendo "Marcar" da seleção; a visita mostra as públicas.
3. **Editar** — o bilhete da fita (cor, nota curta, quem vê, Apagar) e a nota no hover da fita.
4. **Achar** — as fitas fora da tela na quina de cima/baixo, o toque que rola até a linha.
5. **Fim** — Novidades, crítica do Impeccable, `/code-review high`, build de produção, suíte uma vez, commit e push.

**Feito em 16/dez/2026 (BUILD 1417, Novidades 1.67.0):** as cinco rodadas, a fita refeita na mão limpa a pedido do dono e
o "Marcar onde estou" (da revisão high). Fica de fora, aceito: a fita numa linha reescrita nos dois aparelhos ao mesmo
tempo pode cair uma linha ao lado (o rebase acha pela linha e pelo texto).

**Crítica do fim (16/dez, BUILD 1418):** a crítica do Impeccable (28/40) achou a nota digitada que se perdia ao trocar de
fita pelo teclado, o foco que caía no nada depois de Apagar, as fitas na ordem de criação para o Tab, o hover que
remontava todas as linhas a cada quadro e a medida a cada transição da janela; tudo consertado. Ficam para o dono
decidir: tocar na margem marcar também no celular, e o alvo de toque da fita no celular.

**Tocar na margem (16/dez, BUILD 1419, pedido do dono):** tocar na margem esquerda ao lado de uma linha marca, também
no celular, em dois toques: o primeiro mostra o convite (a fantasma meio apagada, que some em 4 s), o segundo na mesma
linha marca; com o mouse a fantasma já aparece ao passar, e um clique marca. Na linha marcada, abre o bilhete. Só vale o
vão em volta do texto (o alvo contém o texto e o toque fica à esquerda dele): nada no texto, numa tarefa, num link, no
sumário ou na capa, e nada quando o toque solta uma seleção.
