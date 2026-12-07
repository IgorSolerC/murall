# Refinar a anotação maximizada: o pé, as folhas ao lado e o Mais

Pedido do dono em 07/dez/2026 (nota "Refinar aba de anotações maximizada", Dev Murall). Oito pontos, todos na leitura
maximizada (`ui/review-reader.ts`), nas folhas ao lado (Detalhes, `ui/reader-details`; Comentários,
`ui/comments-panel`) e no Mais (`ui/more-menu.ts`).

## 0. O que está errado hoje (fotos em `.angular/pe-lab/fotos/a-*.png`)

1. **Detalhes à direita.** `.lado.com-capa .lado-titulo` tem `justify-content: flex-end`; o "Comentários" (título da
   própria folha) fica à esquerda.
2. **A emenda das folhas.** Entre a leitura e a folha ao lado, uma sombra em degradê de 6px (`.lado::before`) e, no escuro,
   um fio claro: parece uma sobra de papel, não uma divisão.
3. **O pé.** Quatro vozes numa fileira: "MAIS" e "FINALIZAR" em letra de etiqueta 800, o "Editar" a pincel amarelo, o
   aviso verde em outra caixa; desenhos de 18, 19 e 20px. A barra de cima, com o mesmo papel, tem desenhos de 16px que
   acendem com a mão (`.vista-btn`).
4. **A data nos Detalhes** é o adesivo preto de etiqueta ("1 NOV 2026"), o único adesivo da folha.
5. **O Mais** abre o bilhete de bloco (só dele); o resto do site usa o remendo de feltro (`ui/context-menu.ts`).
6. **O pé dos comentários** tem 84px (a tira de escrever com 50px e folga de 14+18) e o tracejado de 2px; o da leitura,
   54px e 1,5px: os dois tracejados não se encontram.
7. **O pé no celular**: o aviso numa linha só dele, as etiquetas do trilho em caixas de tinta, o Editar amarelo grande.
8. **O nome no celular ao rolar**: a fita pequena divide a barra com seis botões e sobra ~60px ("Dar se…").

## 1. Condições do dono → como cumpre

| Condição | Como cumpre |
| --- | --- |
| Reaproveitar, sem reinventar | O Mais passa a abrir o `ContextMenu` do site (o mesmo remendo do botão direito), e o `MoreMenu` vira só o botão; os botões do pé são os da barra de cima (`.icon-btn`, desenho de 16px, a tinta que acende); o tracejado é o do pé (`_sheet.scss`); a data é texto, como as outras linhas dos Detalhes. |
| Compartilhados e sincronização | Só aparência e o jeito de abrir o menu: nenhum dado novo, nenhuma escrita nova. As ações do Mais são as mesmas (`moreItems`/`onMore`). |
| Todos os lugares | A leitura de anotação, de análise (resenha) e de canvas; dono, visita, compartilhada que só se lê, link solto; claro e escuro; com e sem pauta; computador (sozinha, com folha ao lado, duas lado a lado) e celular. O `ContextMenu` escuro é uma entrada nova (`dark`), os outros menus não mudam. |
| Performance | Só CSS e um menu que já existe montado em outras páginas; nada roda por ficha do mural. |
| Pauta ligada e desligada | O pé e as folhas ficam fora do texto; conferir as duas mesmo assim. |
| Impeccable | Crítica de partida (este diagnóstico), `craft-floor.md` antes de editar, crítica no fim. |
| Uma por vez | Seis rodadas, cada uma com os specs tocados, fotos 2x e `/code-review medium`; no fim, `/code-review high`, build de produção e a suíte uma vez. |

## 2. Rodadas

1. **As folhas ao lado**: título à esquerda (Detalhes como Comentários); a emenda vira um tracejado vertical, o mesmo do pé
   (1,5px, a tinta a 25%), no claro e no escuro, sem a sombra. *Trocado no mesmo dia* (o dono: "remova todos esses
   tracejados"; "separar o comentário/detalhamento da folha inteira… 2 janelas muito próximas, mas separadas"): a folha
   ao lado é uma janela própria, da altura da leitura, a 14px dela, cada uma com a sua sombra; os tracejados do pé, da
   tira de escrever, das linhas dos Detalhes e dos comentários viram o fio fino de 1px (a tinta a 11%); as duas janelas
   têm o canto de 14px (o dono: "um border radius mais redondo"); no celular, a folha da tela toda fica como era.
2. **O pé no computador** (e a altura do dos comentários): fileira de 54px, como a barra de cima. Tudo numa voz só (letra
   de etiqueta 700, 0,82rem, maiúsculas) e desenhos de 16px; os discretos na tinta a 70% que acende com a mão, como a
   barra; o Editar é o principal, na tinta inteira, sobre um fundo leve da tinta (sem o amarelo). O aviso de finalizada
   na mesma voz, em verde, com o pé no verde fraco (a D aprovada). O pé dos comentários: a tira de escrever fechada com
   a altura de um botão, o mesmo fio e os mesmos 54px.
3. **O pé no celular**: uma fileira só, só desenhos (o Mais, os Detalhes e os Comentários sem caixa, do tamanho dos da
   barra), o Finalizar e o Editar (o lápis); o aviso de finalizada fica na fileira, curto ("✓ Finalizada", o dia no
   leitor de tela). Com duas anotações lado a lado o trilho deitado é o mesmo. *Feito*: o trilho deitado (abaixo de
   900px e com duas anotações) é dos botões do pé, sem a etiqueta de tinta; abaixo de 381px, o aviso é só o visto; na
   visita, "Anotação de Bia" cede com reticências.
4. **O Mais no remendo do site**: `MoreMenu` abre o `ContextMenu` (o nome da anotação no alto, as levas, o apagar no fim)
   preso ao botão; `ContextMenu` ganha `dark` (o feltro grafite, a costura clara) para a leitura escura. *Feito*: o `MoreMenu` é o botão e o
   `ContextMenu` (aberto em cima do botão); o ligar e desligar (o Lado a lado) é o `checked` novo do menu
   (menuitemcheckbox, com o tique); as setas param nas pontas, como em todo menu do site.
5. **A data dos Detalhes** sem o adesivo: "1 de nov de 2026" no texto da linha, e o "finalizada em…" embaixo, como já é.
   *Feito*: a data por extenso, a de toda linha dos Detalhes; o `tapeDate` saiu (o "todos finalizaram em" da
   compartilhada também era o adesivo em maiúsculas, e virou a data por extenso).
6. **O nome no celular ao rolar**: a fita pequena sai da fileira dos botões e desce para uma tira por baixo da barra
   (por cima do texto, sem mudar a altura de nada), da largura da folha. *Trocado*: a tira por baixo cobriria a fileira dos
   tópicos, que no celular fica presa no alto; em vez dela, com a capa fora da tela, o trio do zoom sai da barra e a fita
   fica com o lugar dele (de ~60px para ~200px, com a letra de 1,08rem); no alto, o zoom volta.
7. **A capa com o nome comprido** (o dono: "fica horroroso quando é muito grande"): a fita de duas linhas vira um bloco
   enorme quase vazio. Repensar a fita para o nome que quebra (a letra menor, a quebra equilibrada, a fita por linha).
   *Feito*: uma fita por linha (`.capa-fita`, o pedaço da linha com `box-decoration-break: clone`), cada uma com o papel
   da cartolina e as pontas rasgadas pela máscara de bordas (o mesmo recorte do `fita-do-nome`), a caixa da letra
   aparada nas maiúsculas e na linha de base e as linhas equilibradas; o vão entre as fitas é de 0,4rem em qualquer
   tamanho de letra. A fita de uma linha ficou na mesma altura, linha de base e lugar (medido). Sem a máscara de bordas
   (o Firefox), a fita de antes.

Varredura: depois das sete, procurar por conta própria inconsistências e melhorias na leitura (pedido do dono).
*Feito*: no meio dela, o dono pediu o celular sem o minimizar ("praticamente ninguém usa"): até 600px a barra fica sem o
"só a cartolina" (e, no link, sem o minimizar). Achado: o "Anotação de Bia" da visita era o único texto do pé na letra
do corpo, o nome do perfil saía em minúsculas e o Fechar ficava colado a ele; agora na voz do pé, com o Fechar na
ponta direita. O resto conferido em fotos (escuro com Detalhes, duas lado a lado, celular no claro e no escuro, o Mais
no celular). A fita pequena na segunda anotação da dupla é o foco do teclado (de propósito), não um defeito.

Fechamento: fotos 2x de cada lugar, crítica do Impeccable, `/code-review high`, build de produção, a suíte uma vez,
Novidades e BUILD.
