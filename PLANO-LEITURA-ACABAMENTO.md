# O acabamento da leitura maximizada (07/dez/2026)

Pedido do dono: deixar a anotação maximizada "impecável e finalizada", para virar a referência do site inteiro. Seis
pontos, uma rodada cada, cada uma com `/code-review medium`; no fim, crítica do Impeccable, `/code-review high`, a suíte
uma vez e o commit da última. O dono pediu: "Implemente até o final e não me pergunte nada".

## O que está errado hoje (visto no laboratório `.angular/maxi-lab`, 4829 sobre o ng serve de 4825)

1. **O trilho** (Detalhes, Comentários, Ao lado): três etiquetas de tinta preta soltas na parede, a 12px da folha e
   74px abaixo do topo dela, na mesma cor no claro e no escuro, cada uma com uma cor de mão (amarelo, azul, lilás), e a
   acesa vira um bloco da cartolina inteira (rosa berrante). Não conversa com nada da leitura.
2. **Fechar / Comentar** da folha de comentários: o Fechar é a "ação a caneta" (pincel sublinhado) e o Comentar o botão
   de tinta antigo (letra de pincel mostarda, 44px). O pé da leitura, ao lado, fala outra língua: letra de etiqueta 700
   0,82rem em maiúsculas, desenhos de 16px, 38px, canto de 8px, o discreto a 70% e o principal num fundo leve da tinta.
3. **Os comentários**: a foto é um polaroide quadrado e torto (o preto do "Você" vira um bloco), enquanto os rostos dos
   Detalhes, na mesma leitura, são discos na cartolina; os nomes todos sublinhados a 2px pesam a coluna; o "EDITADO"
   tem o peso da data; o remendo de feltro das reações é creme no escuro; o "Seguir" e o "Tentar de novo" ainda são os
   botões antigos.
4. **A Questão**: o marca-texto da errada, no claro, é o rosa magenta (`rgb(240 97 186 / .45)`), não o vermelho.
5. **As cartolinas neutras** (cinza, branco, cinza escuro, preto): a fita do título, os tópicos, o traço do tópico, o
   fio das folhas ao lado e o dos Comentários saem rosados. A causa: o Chrome converte essas cores (croma ~0,01) para
   OKLCH com o matiz `none`, e `oklch(from var(--stock) … h)` lê `none` como 0°, o magenta. O traço ganhava ainda o
   croma fixo de 0,035 do `tons.fio`.
6. **Novo**: com a anotação maximizada aberta, o fundo fica levemente desfocado.

## As decisões

1. **O trilho vira uma janela da leitura.** Uma fileira de pé numa janela pequena do papel da folha (creme no claro,
   grafite na leitura escura), com o canto de 14px e a sombra das janelas, a 14px da folha (o vão da folha ao lado) e
   alinhada ao topo dela. Os botões falam a voz do pé (`ui/_botoes-do-pe.scss`, a peça nova que o pé da leitura e os
   comentários passam a usar): o desenho de 16px sobre o nome em letra de etiqueta, a tinta a 70%, que acende com a mão
   no mesmo fundo leve da tinta para os três (uma mão só, sem cor própria). O aceso é o do sumário "Nesta nota": o
   fundo leve na cor da cartolina e o traço de 3px no `tons.fio` à esquerda, a tinta inteira. O número de comentários
   é um disco de tinta com a letra do papel (segue o tema). Deitado (celular, duas anotações) fica como está: só os
   desenhos, que já são os do pé. O dicionário sozinho usa a mesma fileira de pé (mixin, sem a cópia de hoje).
   Não é um botão que aparece com o mouse sobre um card: a regra das etiquetas do CLAUDE.md não se aplica, e ele sai
   dos mixins de `_etiqueta-acoes.scss`.
2. **Os botões dos comentários são os do pé.** Fechar = o discreto (sem desenho), Comentar / Responder / Salvar = o
   principal, com o desenho de enviar (ou o de salvar) de 16px; desativado, a 40%. "Seguir" vira o principal e "Tentar
   de novo" o discreto. Mesma altura (38px; 44px no toque).
3. **Os comentários, revistos:** a foto vira o rosto dos Detalhes (o disco na cartolina, sem moldura nem giro; 34px na
   raiz, 26px nas respostas, o fio sai do meio dele); o nome sem o sublinhado grosso (um fio de 1px a 35%, inteiro com
   a mão); "editado" a 60% e minúsculo depois de um "·"; o remendo das reações e o Responder ficam (o remendo ganha o
   feltro grafite na leitura escura, como o Mais).
4. **O vermelho da errada** no matiz do vermelho (28°), forte o bastante para ler vermelho sobre o creme (e o teste
   `scripts/matizes.test.mjs` passa a pegar o rosa ali).
5. **Neutras na cor do card Citação.** `ui/_tons-da-cartolina.scss` lê o matiz de `--tom-h` (o `h` da cor quando não
   dito) e multiplica o croma fixo do fio por `--tom-vivo`. As quatro neutras dizem `--tom-h: 80` (o matiz do card
   Citação, o card das neutras: 79°–84°) e `--tom-vivo: 0`; toda `[data-cor]` volta aos valores de sempre, para uma ficha
   colorida colada numa cinza não herdar o cinza. Na leitura escura, `--sum-cor` das neutras é o `--cartolina-escuro-
   tinta` do Citação com o matiz dito.
6. **O fundo desfocado:** o `::backdrop` da leitura (o `dialog.reader` modal) ganha `backdrop-filter: blur(3px)` junto
   do escurecido que já tem. Desfoque estático: o mural atrás não se mexe enquanto a leitura está aberta, então o
   navegador compõe uma vez. Sem blur com `prefers-reduced-transparency` e no celular (a folha cobre a tela).

## Condições do dono → como cumpre

| Condição | Como cumpre |
| --- | --- |
| Reaproveitar, sem repetir código | A voz do pé vira mixin (`_botoes-do-pe.scss`) usado pelo pé, pelo trilho e pelos comentários; os rostos dos comentários copiam a receita dos Detalhes num mixin; a fileira de pé do dicionário usa o mesmo mixin do trilho; as neutras corrigem na fonte (`_tons-da-cartolina.scss`) |
| Compartilhados / sincronização | Só aparência: nada do que se guarda muda (cor, comentários, respostas da Questão) |
| Componente em várias telas | Trilho: leitura sozinha, com folha ao lado, duas lado a lado, dicionário sozinho, visita, celular. Comentários: só na leitura (dono e visita). Questão: leitura clara/escura, Visual, ficha colada, PDF. Tons: leitura, Detalhes, Comentários, fita pequena, sumário largo e em fichas |
| Performance | Só CSS; o blur é estático, sem animação atrás, e sai no celular e com transparência reduzida |
| Pauta ligada e desligada | O trilho e os comentários ficam fora do texto pautado; a Questão e o sumário conferidos com e sem pauta |
| Impeccable | Contexto e crítica no começo (este plano), `craft-floor.md` antes de editar, crítica e detector no fim, DESIGN.md |
| Uma por vez com `/code-review medium`; `/code-review high` no fim | Rodadas 1–6, nessa ordem: 5, 4, 1, 2, 3, 6 |

## Rodadas

1. Neutras (item 5) + teste no `review-reader.views.spec.ts` (o matiz pintado das neutras fica neutro).
2. O vermelho da Questão (item 4) + o teste.
3. `_botoes-do-pe.scss` e o trilho novo (item 1) + specs do trilho.
4. Os botões dos comentários (item 2) + spec.
5. Os comentários revistos (item 3) + spec.
6. O fundo desfocado (item 6) + spec; crítica final, DESIGN.md, Novidades, build, suíte, commit.
