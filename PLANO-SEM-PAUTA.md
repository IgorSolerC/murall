# A folha sem pauta (02/dez/2026)

Este plano é para quem for implementar, sem precisar da conversa em que nasceu. Comece por "Onde parou".

## 1. O pedido do dono

Nota "Remover pautas das anotações e análises" (grupo Dev Murall): o PDF de uma anotação é mais bonito do que a
anotação maximizada, e as linhas da pauta deixam tudo poluído. Tirar a pauta **do editor de texto** e **da nota
maximizada**, e acertar o espaçamento de tudo o que existe: umas coisas ficavam apertadas, outras largas demais, só
para caber nas linhas. Exemplos dados: "Procedimentos de Deploy ViaPonto" (listas numeradas fundas, código, marca-texto,
links, imagem) e "Conversa 1: Primeiras palavras" (cards que fecham, títulos de carimbo dentro deles, spoilers).

Condições do dono (as de sempre):

| Condição | Como este plano cumpre |
| --- | --- |
| Estética e uso intuitivo | A folha vira papel liso, com o ritmo do PDF (respiro entre blocos, não linhas iguais). A letra à mão, o papel e as peças ficam |
| Reaproveitar, sem repetir código | Os botões de respiro que a cartolina e o PDF já dão ao RichText (`--titulo-antes`, `--titulo-depois`, `--tarefa-respiro`, `--corpo-respiro`, `--texto-desce`) passam a ser ditos pela folha sem pauta; nada de regra nova por peça |
| Compartilhados | Só CSS de apresentação: o texto guardado, a sincronização e as notas compartilhadas não mudam |
| Todos os lugares | Lista na seção 4: leitura, leitura lado a lado, editor Markdown, Visual, tela cheia, nota inteira colada, folha do widget, folha de conflito. A cartolina do mural e o PDF não mudam (conferir) |
| Performance | Sai um `repeating-linear-gradient` por folha; nada novo em JS |
| Impeccable no começo e no fim | Crítica de antes (seção 3) e crítica final com as fotos de depois |
| Uma feature por vez, `/code-review medium` em cada | Rodadas 1–3, cada uma fechada com fotos e review |
| `/code-review high` no fim | Rodada 4 |

## 2. Onde parou

Feito (BUILD 1217). Os pedidos que vieram no meio: números e pontos das listas em cinza como no PDF
(`marcadores-claros`), a nota aberta sem a tachinha, e a pauta como escolha de cada pessoa nos Ajustes (Pauta no
editor, Pauta na leitura; neste aparelho, como o Jeito de escrever). Com a pauta ligada, tudo volta como era.

## 3. A crítica de antes (Impeccable, fotos em `.angular/shots/sem-pauta/antes-*`)

- A pauta azul de ponta a ponta compete com o texto: cada linha de texto tem um risco embaixo, inclusive as vazias,
  e o olho lê "formulário", não "documento". No Visual (0,32 de opacidade) pesa ainda mais.
- Ritmo monótono: tudo ocupa linhas inteiras. A linha em branco entre seções é uma linha cheia (31px), igual ao
  espaço entre itens de lista; o título não tem mais ar em cima que embaixo, então não "abre" a seção.
- O texto comum desce 5–6px na linha (`--texto-desce`) para sentar no risco. Sem o risco, ele fica mais perto da
  linha de baixo: no card da Conversa, "ROMAJI" fica colado em cima e longe do spoiler, que parece de outro bloco.
- Peças medidas em linhas da pauta: o cabeçalho do card ocupa duas linhas (folga grande em cima e embaixo do título
  curto); a sobra da barra de rolar do código completa linhas inteiras; widgets crescem até a próxima linha.
- O que já funciona sem pauta e serve de régua: a cartolina do mural (respiros próprios) e o PDF (linha em branco de
  0,8em, título com mais ar em cima, código e card com folgas em em).

## 4. Onde a folha pautada de uma nota aparece

| Lugar | Arquivo | O que muda |
| --- | --- | --- |
| Leitura (ficha aberta/maximizada, também a dupla) | `ui/review-reader.scss` (`.text`, `.lendo .text`) | sem pauta, respiros |
| Folha de conflito (as duas versões do texto) | `ui/conflict-sheet.scss` (`.texto-formatado`) | igual à leitura |
| Nota inteira colada noutra nota | `ui/linked-card.ts` (`.folha`) | sem pauta |
| Folha do widget aberta | `ui/widget-sheet.scss` (`.folha-aberta`) | sem pauta |
| Editor Markdown (e a tela cheia) | `ui/rich-editor.ts` (a folha do textarea) | sem pauta |
| Editor Visual (e o lugar dele enquanto carrega) | `ui/visual-editor/visual-editor.scss`, `ui/rich-editor.ts` | sem pauta, respiros |
| Cartolina do mural, PDF, Pra depois, cartas de estudo | — | não mudam (não são a folha da nota) |

## 5. Rodadas

1. **A leitura sem pauta.** Sai o risco; `--texto-desce` 0; respiros como os do PDF, na medida da letra à mão.
   Fecha com fotos das duas notas (computador e celular) e `/code-review medium`.
2. **O editor sem pauta.** Markdown e Visual, a tela cheia e o lugar do Visual enquanto carrega; os mesmos respiros no
   Visual, para o que se escreve parecer com o que se lê. Fotos e `/code-review medium`.
3. **As folgas das peças.** O que era medido em linhas da pauta (cabeçalho do card, sobra da barra, widgets) com
   folgas próprias; os outros lugares da seção 4. Fotos e `/code-review medium`.
4. **Os pedidos do meio.** Marcadores cinza (leitura, editor Visual, folhas), sem tachinha na nota aberta, os dois
   interruptores nos Ajustes (`rulingEditor`, `rulingReader` em `core/settings.ts`), que ligam a classe `pautada` em
   cada folha (`formatado.folha-pautada`).
5. **Fechamento.** Crítica final do Impeccable, PDF conferido, DESIGN.md, Novidades, BUILD, build de produção, suíte
   uma vez, `/code-review high`, commit e push.

## 6. A crítica do fim (Impeccable, fotos em `.angular/shots/sem-pauta/r4-*`)

- O texto respira sem a pauta: a meia linha entre parágrafos e o título com mais ar em cima separam as seções do
  Deploy ViaPonto sem a escada de linhas vazias de antes; a Conversa 1 fica com os cartões no mesmo ritmo do PDF.
- Os números e pontos em cinza deixam a hierarquia das listas aninhadas (1., 1.1.) legível sem competir com o texto.
- Sem a tachinha, a faixa da nota aberta é só o nome e os botões; a tela cheia ficou mais limpa.
- O que fica: o editor Visual mantém linhas inteiras entre parágrafos (o que se escreve não pula enquanto se digita);
  a pauta é por aparelho, como o Jeito de escrever.
