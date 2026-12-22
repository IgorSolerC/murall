# A tela de criar análise, refeita (22/dez/2026)

O dono: "As últimas TODAS análises não tiveram veredito, pois ninguém achou o botão. No geral está poluído e meio feio.
Quero que repense essa tela (sem quebrar a tela de anotações!)". Depois, com um desenho montado por ele: "Quero que fique
mais como esta imagem", "A dificuldade deverá ficar lá em cima, como a capa, horas, etc" e, da nota final, "deixe ela mais
moderna e padrão de estética (mas não na cartolina)".

Este plano vale no lugar das partes de escrever de `PLANO-ANALISE-TELA.md` (D3 a D6 e D9) e de
`PLANO-TELA-UNICA-EM-TUDO.md` (D4). A análise lida, a cartolina e a tela de anotações não mudam.

## Por que ninguém achava

O veredito morava dentro de uma janela que só abria tocando no "–" da etiqueta da nota, que parecia um resultado e não um
botão. A dificuldade era uma fila de caveiras apagadas; os bônus, um botão solto; as notas, longe do que elas formam.

## As decisões

- **D1. Uma linha só para os dados curtos.** Como foi?, (Artista, Vinil), Data, Horas, Dificuldade, Capa e Quem vê são a
  `LinhaDaNota`, a mesma peça das anotações, logo embaixo do nome da obra. Vazia, a etiqueta fica apagada com o nome dela;
  escolhida, diz o valor. Não cabendo, quebra em outra fileira (no celular, duas colunas); a das anotações rola como
  sempre. O status e a dificuldade tocados com o mouse ou o dedo já fecham a parte; no teclado, as setas passeiam.
- **D2. A capa com as notas ao lado.** O botão "Pôr capa"/"Trocar capa" fica embaixo dela. Ao lado, "As notas": nome,
  régua de 0 a 10 cheia na cor da cartolina até a escolhida, e o peso, quieto quando é o normal. Os bônus são a última
  linha, com os adesivos colados e o botão que abre o seletor.
- **D3. O fecho.** Um fio, a nota final embaixo da capa e "E o veredito?" embaixo das notas, com os cinco à mostra, um
  toque cada. Não salva nada escondido e não obriga: "Tirar" volta a nenhum.
- **D4. A nota final** é um quadro liso na cor das réguas que a fazem, na altura dos vereditos; "Dar na mão" o troca por um
  campo do mesmo tamanho. A etiqueta de papel com a caneta fica na cartolina e na leitura.
- **D5. O que falta se acende onde está.** Sem obra, a busca abre e diz o que falta; sem status, o "Como foi?" abre com o
  erro; a nota que falta ganha o contorno e o cursor.
- **D6. A prévia da cartolina** (folha ao lado) volta a mostrar o que se escreve: a nota, o veredito, os bônus.

## Onde mora

`ui/analise-no-lugar.*` (capa, notas, fecho; no lugar de `julgamento-no-lugar` e `boletim-no-lugar`), `ui/linha-da-nota.*` e
`ui/parte-da-nota.*` (D1), `ui/score-picker.ts`, `ui/verdict.ts`, `ui/status-picker.ts`, `ui/bonus.ts`. As colunas seguem a
largura da própria peça (container query), então servem à folha ao lado aberta, a duas análises lado a lado e ao celular.

## A prova

`review-reader.analise.spec.ts`: os cinco vereditos com tamanho de toque sem abrir nada, a tela no desenho, o que falta, a
nota na mão, a capa. As das anotações passam sem mudar.
