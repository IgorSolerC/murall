# Um matiz por família de cor

Pedido do dono em 07/dez/2026 (nota "Padronização de cores e HUEs", Dev Murall): numa anotação verde maximizada, oito
verdes diferentes brigam entre si (a faixa da finalizada, os cards, os tópicos, a fita do título, o botão aceso, o ícone
do grupo e o fio dos Detalhes). "Não estou falando que tudo tinha que ser a mesma cor", mas tudo o que é de uma cor
(cartolinas, ícones, colunas do Kanban, grupos, cards) deve ter **o mesmo matiz**. No meio do trabalho: o card na "Cor da
cartolina" e o card "Verde" são diferentes ("padronize isso também") e "padronize todas as cores, não só o verde".

Laboratório em `.angular/cores-lab/` (servidor 4828 sobre o `ng serve` de 4825): `node foto.mjs nome` com `LADO`,
`ESCURA`, `PAUTA`, `CEL`, `NOTA`, `ABA` (o grupo) e `EVAL=$(cat medir.js)`, que mede as cores de cada peça.

## 0. O que é verdade aqui

- **A cartolina manda.** O matiz de cada família (em OKLCH) é o da cartolina dela, que já é o mesmo nas três versões
  (clara, pastel, escura): vermelho 27°, laranja 58°, amarelo 95°, verde 146°, azul 234°, lilás 300°, rosa 0°. Tudo o
  que é da família fica a no máximo 5° dele; muda a luz e o croma, nunca o matiz.
- **Dois motivos para o desvio**, medidos na anotação da foto:
  1. **Tintas fixas desalinhadas.** O verde dos ícones (cartela, 133°), o da finalizada (153°), o da etiqueta verde
     (155°) e o do card Verde (133°, puxado para o amarelo de propósito em 25/nov) contra a cartolina (146°). Nas outras
     famílias: o azul dos ícones (247°) e do card Azul (254°–256°), o laranja do card (50°–68°), o amarelo dos ícones e
     da tinta (84°–86°), o rosa dos ícones (351°).
  2. **Misturas com o creme em sRGB.** A fita do título (`color-mix` da cartolina com o bege, 128°), os tópicos (a
     cartolina translúcida sobre o papel, 118°–134°) e o pé da finalizada: o papel é amarelado, e a mistura em sRGB
     puxa o matiz para ele. A troca é `oklch(from var(--stock) L C h)`: a luz e o croma escolhidos, o matiz da
     cartolina inteiro (o site já usa assim nas pastas, `_pasta-enfeites.scss`).
- **Só aparência.** Nada muda no que se guarda (os ids das cores, `stock`, `categoryLooks`, as colunas do Kanban, o texto
  `[!nota|verde]`), na sincronização ou na API. Uma anotação compartilhada mostra para cada um as cores da versão do
  site de cada um; não há dado novo.
- **O que fica de fora, de propósito:** as tintas dos vereditos (DESIGN.md, "Harmonia de cor": foram tiradas do matiz das
  cartolinas para não ficarem tom sobre tom), o verde-água do card Dica (uma família própria, 170°, sem cartolina), o
  pardo, os cinzas, o branco e o preto (sem matiz), as paletas da pixel art e os papéis desenhados (aparência congelada).

## 1. Condições do dono → como cumpre

| Condição | Como cumpre |
| --- | --- |
| Reaproveitar, sem repetir | A cor da finalizada vira `--verde-feito` (e `--verde-feito-claro`) em `styles.scss`, no lugar das cópias em nove arquivos; a tabela dos cards da cartolina sai da mesma tabela dos papéis que se escolhem (era uma cópia, e só o verde tinha saído diferente); os tons derivados da cartolina são `oklch(from var(--stock) …)`, o jeito que o site já usa. |
| Compartilhados e sincronização | Só CSS e as tintas da cartela; nenhum dado. |
| Todos os lugares | A cartela aparece nos ícones dos grupos, orelhas, abas, tags, colunas do Kanban, Gastos, perfil (as cores dos murais) e filtros; o verde da finalizada nas fichas, na leitura, nos Detalhes, no Dicionário e nas Novidades; os cards nas anotações, no Visual, no PDF e no canvas. Fotos de cada um. |
| Performance | Nada roda em JS; `oklch(from …)` é calculado uma vez pelo navegador, como o `color-mix` de antes. |
| Pauta ligada e desligada | A leitura muda só nas cores; conferir as duas. |
| Impeccable | Plano com o colorize; `craft-floor.md` antes de editar; crítica no fim. |
| Uma por vez | Três rodadas, cada uma com specs, `/code-review medium`, commit e push. No fim, a crítica e `/code-review high`. |

## 2. Rodadas

### Rodada 1: a anotação da foto (o verde e os tons da cartolina)

1. **Tons da cartolina pelo matiz dela** (`review-reader.scss`): a fita do título (capa e fita pequena), os tópicos (o em
   que se está, os que estão na tela, a faixa do sumário ao lado) e o fio dos Detalhes passam a `oklch(from var(--stock)
   …)`. Vale para toda cor de cartolina de uma vez.
2. **O fio dos Detalhes** (o enfeite na cor da cartolina antes do título da folha ao lado): mais forte (mal se via na
   pastel) e com mais folga dos lados.
3. **O verde da finalizada** vira `--verde-feito` (146°) e `--verde-feito-claro`, usados em todo lugar que tinha a
   cópia: a fita das fichas, o pé da leitura, os Detalhes, o Dicionário, as Novidades, o Pomodoro e a etiqueta verde.
4. **O pé da finalizada:** o fundo verde opaco no matiz certo e o fio de cima verde, no lugar do cinza.
5. **O card Verde e o da cor da cartolina verde são um papel só**, 10% mais forte (luz 0,93 → 0,915, croma 0,04 →
   0,052), e a tabela da cartolina passa a ser gerada da tabela dos papéis.
6. **O verde da cartela** (ícones, grupos, tags, Kanban, perfil): 133° → 146°.

### Rodada 2: as outras famílias

Os mesmos acertos nas tintas fixas de cada família, mantendo luz e croma: azul (cartela, card Azul, etiqueta azul,
escuros), laranja (card, cartela, tinta), amarelo (cartela, tinta, a coluna do Kanban), rosa (cartela, card). Um teste
(`scripts/matizes.test.mjs`, no `test:ci`) lê as cartolinas de `styles.scss`, a cartela, os papéis dos cards, as
etiquetas e as cópias da cartela (Kanban, perfil) e falha se alguma cor de uma família sair mais de 5° do matiz da
cartolina dela, ou se uma cópia da cartela divergir da cartela.

### Rodada 3: a leitura escura e o fechamento

A leitura escura (o fundo dos tópicos e do pé, `review-reader-escuro.scss`), as fotos de todos os lugares da lista
acima no claro e no escuro, no computador e no celular, com e sem pauta; DESIGN.md (a regra do matiz); a crítica do
Impeccable e `/code-review high`.

## 3. Onde parou (07/dez, para quem continuar)

- **Rodada 1:** feita, commit 0febefc1 (BUILD 1281).
- **Rodada 2:** feita (BUILD 1282, Novidades 1.66.1, id `2026-12-07-cada-cor-num-tom`). Matizes das famílias (OKLCH, da
  cartolina clara): vermelho 27, laranja 58, amarelo 95 (escuros a 91), verde 146, azul 234, lilás 300, rosa 0; ±5°.
  Tokens `--verde-feito`, `--verde-feito-claro`, `--tinta-verde`, `--tinta-laranja`; `$papeis-dos-cards` gera as
  `--cartolina-*`; a cartela re-matizada (com as cópias do Kanban e do perfil, e o Cofre); etiquetas, Detalhes,
  Dicionário, estudos, Gastos, tags, selos, Questão, voz, canvas.
  - Pedido do dono no meio dela ("TUDO padronizado", com a foto de uma pasta verde): **as pastas de cor**
    (`_pasta-enfeites.scss`: frente, fundo e fios; o verde estava a 139°, o azul a 240°, o vermelho a 32°), **os
    post-its** (`core/notebook.ts`), as cores escritas em `rgb()` que o teste não lia (o laranja da voz, o azul-petróleo
    do marca-texto no escuro e da Questão, o vermelho da errada, as linhas do índice e do caderno da comparação, os
    verdes dos Gastos, o verde velho dos Detalhes) e o Cofre (o verde e o azul).
  - `scripts/matizes.test.mjs` agora lê também o `rgb()`, tem o teste das pastas e não trata mais as pastas de cor nem os
    post-its como material.
  - Ficam como material, de propósito: manilha, kraft, grafite, o metal das cantoneiras, madeira, ouro, neon, vinil,
    os papéis desenhados das fichas (aparência congelada), as paletas da pixel art, os temas de código, os temas do
    perfil (veludo, feltro de sinuca), o grão do papel e o papel envelhecido do rascunho.
- **Rodada 3:** feita (BUILD 1283, id `2026-12-07-cada-cor-no-escuro`).
  - Medido pelo que se pinta, não pelo `oklch()` pedido: fora do sRGB o navegador corta e o matiz escorrega. O fio dos
    Detalhes (e dos Comentários) ia 5° na amarela e 8°–11° na laranja, amarela e azul escuras; ganhou teto de croma
    (`tons.fio`: 0,135, e 0,2 da luz). Os tópicos na azul iam 5,9°: teto 0,045. `matizPintado` (testing/matiz.ts) e o
    spec da leitura nas 21 cartolinas, clara e escura.
  - Varredura de cor (`.angular/cores-lab/varrer.js`, `paginas.mjs`, `tons.mjs`) em cada nota do laboratório (clara,
    escura, com pauta, Detalhes) e em 13 páginas no computador e 6 no celular: só sobram materiais (pardo do Nota, kraft
    do topo, manilha, logos desenhados, recortes de revista).
  - DESIGN.md: "Um matiz por cor" (The One Hue Rule). Crítica do Impeccable (7/10): a regra do matiz cumprida; o que
    sobra é croma e luz (o amarelo de pouco croma puxa para mostarda, as pastas vermelha e rosa próximas, a fita da
    pastel mais cinza que o card). Ficou para o dono decidir: ele pediu o matiz e disse que a claridade pode variar.
    `/code-review high`: dois pontos do teste novo, corrigidos.
  - Feito o fechamento: memória do projeto e o cartão "Padronização de cores e HUEs" no Feito.

## 4. Parte 2: mostarda, magenta e vermelho (07/dez)

Pedido do dono depois da rodada 3: "Amo a cor amarelo mostarda, quero que todo amarelo puxe para o mostarda";
"o vermelho parece o rosa agora. O rosa devia ir um pouco mais para um magenta, enquanto o vermelho deveria ser bem
vermelho". Escopo confirmado: tudo, inclusive o amarelo de estado (`--hi`: aba, foco, botões acesos, logo).

- Cartolinas: amarelo `#f0bc31` (86°), pastel `#f9e0aa`, escura `#3e2e04`; rosa `#f061ba` (345°), `#f4c7df`,
  `#50173b`; vermelho `#f55e51` (28°, L 0,675 C 0,19: o mais escuro que ainda dá 4,5:1 à letra preta na fita do código; era coral, `#ef7d73`, C 0,14), `#ffbab0`, `#581410`. `--hi` = `#f0bc31`.
- Cada peça amarela e rosa girou para o matiz novo guardando luz e croma (`.angular/cores-lab/rumo.mjs` lista e gira;
  os amarelos bem claros descem até 0,06 de luz para não perder a cor no sRGB); os cremes de papel que já passavam
  ficaram. A pasta vermelha ficou vermelha (`#d86357`/`#ba5045`), no peso das outras.
- A fita do nome (`tons.fita`): as cartolinas claras e fortes (luz 0,5–0,75: vermelha e rosa) clareiam menos e
  guardam o croma; o vermelho clareado e esmaecido virava coral. As outras ficam como eram (`fitas.mjs`).
- Feito: BUILD 1284, id `2026-12-07-mostarda-magenta-vermelho`.
- Mesmo dia, depois: "a cartolina rosa e vermelha ambas 10% mais claras" (luz OKLCH × 1,1). Vermelha `#ff8173`
  (L 0,743; o croma cai a 0,156, o máximo do sRGB nessa luz), rosa `#fe84cc` (L 0,770, C 0,169). As pastéis, as
  escuras e as peças derivadas ficam. BUILD 1285, id `2026-12-07-rosa-e-vermelho-mais-claros`.
