# Plano: pastas clean, só a Cartolina com grão e o ateliê que não fecha (14/dez/2026)

Três cartões do dono, nesta ordem de prioridade (pedido: "Priorize a de deixar as pastas clean"):

1. **Deixar as pastas mais "Clean".** Ficar com as silhuetas artesanais e largar as texturas e a fidelidade
   completa (o DESIGN.md passa a dizer isso): pasta e miniaturas 100% lisas, cantos das miniaturas e da pasta mais
   redondos, miniaturas sem texto (pílulas finas no lugar), miniaturas em ordem uniforme e sem serrilhado.
2. **Só o papel Cartolina com a textura de cartolina.** Os outros papéis partem da Lisa.
3. **O ateliê de pixel art não fecha ao cancelar o seletor de imagem.**

## O que se descobriu no código

- **A pasta é uma peça só** (`ui/folder-card.*`), usada nas Anotações (o seu mural, a visita e os grupos
  compartilhados: `pages/wall-board.html`), na Wishlist (`pages/wishlist-page.ts`), na galeria de pixel arts
  (`pages/pixel-arts-page.html`) e na folha Customizar… (`ui/folder-sheet.html`, a prévia e as opções). A cópia
  que anda com o ponteiro ao arrastar é um clone dela. Mudar a peça muda todos esses lugares.
- **O grão da pasta** é `--paper-grain` no `.fundo` (e na aba, que herda), na `.frente` e em quatro enfeites de
  `ui/_pasta-enfeites.scss` (a fita da Faixa no canto, a ponta do Canto dobrado, as faixas e a etiqueta).
- **As miniaturas** são `app-mini-cartolina`: a cartolina inteira (papel, estampa, rabisco, estrago, decorações e
  o título a caneta) desenhada a 4x e reduzida a 25% (`transform: scale(.25)`), dentro de uma caixa
  `overflow: hidden` girada (`boca.tortas`) dentro da pasta girada. **O serrilhado vem daí**: o recorte de uma
  caixa girada em volta de uma camada com transform é feito sem suavização pelo Chrome (a escada aparece nas
  bordas de cima, ver `.angular/shots/pastas-clean/z-antes-1x-00.png`). Sem a camada reduzida e sem o recorte,
  a borda é a de uma caixa com canto redondo, que o navegador suaviza.
- **A ordem**: `boca.capa` espalha de beirada a beirada (com uma, ela fica à esquerda; com duas, à esquerda e à
  direita) e `boca.tortas` dá a cada uma um desnível e um giro diferentes (-4°, 2°, -2°).
- **O grão dos papéis**: `paperStyle` (core/paper-art.ts) põe `--grao: none` só na Lisa; todo outro papel fica
  com a fibra da cartolina por baixo (`--grao-img`, em `.cartolina, .papel` de styles.scss). O reforço das claras
  (`--grao-realce`, em `accentStyle`) segue a mesma regra. Quem não tem papel guardado (as fichas antigas) é
  Cartolina (`textureOf(paper ?? 'cartolina')`).
- **O ateliê**: o `<input type="file">` dispara `cancel` quando a janela do Windows fecha sem arquivo, e esse
  evento **sobe** (bubbles). Ele chega ao `(cancel)` do `<dialog>` do ateliê, que é o do Esc: `onCancel` →
  `close()`. O mesmo vale para toda folha com um seletor de arquivo dentro (a capa no editor, a Wishlist, o
  widget…). A folha da pixel art e a Customizar… já se protegem (`e.target !== dialog`); as outras não.

## Decisões

- **D1. Silhuetas, não texturas** (o princípio novo, no topo do DESIGN.md, dentro de "The two hands"): a mão
  artesanal desenha a forma (o recorte da pasta, a aba, a frente que abre, a inclinação, o papel colado, a fita);
  a superfície é cor lisa. Grão, fibra, título a caneta e desenho em miniatura saem onde a peça é pequena ou
  repetida. O grão fica onde ele *é* a escolha (o papel Cartolina).
- **D2. Pasta lisa.** Sai o grão do fundo, da aba, da frente e dos enfeites. Os enfeites ficam (são construção:
  costura, pesponto, etiqueta, faixas, cantoneiras…), só lisos.
- **D3. Cantos da pasta.** O fundo de 4/6px para 7/10px, a aba de 6 para 9px, a frente de 3/3/6/6 para
  5/5/10/10; os enfeites que copiam o canto da frente (costura, canto dobrado com adesivos, cantoneiras, lombada,
  pesponto, gravado) passam a ler o mesmo valor (`--frente-raio-*`), para não sobrar um canto quadrado por
  dentro de um redondo. O tracejado da marcada e o anel do foco acompanham.
- **D4. Miniatura lisa com pílulas.** No lugar de `app-mini-cartolina`, na pasta: a cor da cartolina da ficha
  (`--stock-*`, a mesma que `pinningFor` dá no mural), canto de 4px, sombra de papel fina, e quatro pílulas
  (uma de título, mais grossa, e três linhas), na tinta da cartolina a ~22% (clara nas escuras). As larguras são
  fictícias e variam pela posição, para três miniaturas não parecerem carimbadas. A foto da capa continua foto
  (é o conteúdo, não textura) e a pixel art continua o desenho; só ganham o canto novo.
  `app-mini-cartolina` continua nas pastas dos murais do perfil e no estojo, que são outra peça.
  **Mudou (14/dez, pedido do dono):** as larguras seguem o texto de verdade de cada anotação (`core/note-skeleton.ts`),
  e a anotação sem texto mostra só a pílula do título.
- **D5. Ordem uniforme.** Todas na mesma altura e retas; o vão entre elas é sempre o mesmo e o grupo fica
  centrado na boca (com uma, ao meio). O que tem de artesanal é a inclinação da pasta inteira, que fica.
  `boca.capa` ganha a opção de centrar (`$centro`); o perfil fica como está.
  **Mudou (14/dez):** três quadradinhos retos com vão ficaram "meio chatos" (dono). Entre quatro composições, ele
  escolheu a **B, leque em cascata**: o grupo no meio, cada uma por cima da anterior, o mesmo passo e a mesma
  abertura dos dois lados (-5°, 0°, 5°), maiores e encavaladas; com o mouse, o leque abre mais. Junto: a aba desce
  em curva (o ombro) e a frente tem uma luz de cima. É o mixin `boca.leque`; o `$centro` em `boca.capa` saiu.
- **D6. Sem serrilhado.** Sai a camada reduzida e o recorte (D4); a borda fica numa
  caixa de canto redondo, sem `overflow: hidden` na de papel. Conferir a 1x e a 2x.
- **D7. Só a Cartolina com grão.** `--grao` e `--grao-realce` ficam `none` em todo papel que não é Cartolina
  (nem papel guardado = Cartolina). As digitais congeladas dos papéis mudam de propósito (é o item mudado):
  regenerar só `paper:*` com `scripts/freeze-looks.mjs`.
- **D8. Cancelar o seletor não fecha folha nenhuma.** Um ajudante só (`ownCancel(e)`, junto do
  `backdropClose`, em `ui/backdrop-close.ts`): o `cancel` que conta é o do próprio `<dialog>`. Toda folha com
  `(cancel)` passa por ele (as que já faziam a conta à mão também), e um teste de script falha se uma folha nova
  ouvir `(cancel)` sem ele.

## As condições do dono

| Condição | Como se cumpre |
|---|---|
| Estética, uso intuitivo, reaproveitar | Uma peça (`folder-card`) muda em todos os lugares; `boca.capa` ganha uma opção em vez de outro mixin; o ajudante do `cancel` mora com o `backdropClose`; o grão sai pela mesma variável que já existia (`--grao`). |
| Compartilhados | Nada muda nos dados: nenhuma loja, nenhum campo, nenhuma sincronização. A pasta de um grupo compartilhado é a mesma peça. |
| Vários lugares | Fotos das pastas nas Anotações, na visita, na Wishlist, na galeria e na Customizar…; dos papéis no mural, na ficha aberta, no estojo e na faixa; do ateliê aberto pela galeria e pelo widget. |
| Desempenho | A miniatura deixa de montar um `app-paper-art` com SVGs (três por pasta) e passa a ser uma caixa com quatro pílulas: muito mais leve. Os papéis perdem uma camada de fundo. |
| Pauta | Não existe mais (dono, 09/dez). |
| Impeccable | Crítica dupla no começo (A e B), `craft-floor.md` antes de editar, crítica no fim. |
| Uma por vez | Rodadas abaixo, cada uma com `/code-review medium` antes da próxima; `/code-review high` no fim. |

## Rodadas

- **R1. Pastas clean** (DESIGN.md D1, D2–D6). **Feita (BUILD 1368, 1369 e 1372).** Testes: `folder-card.look.spec.ts` (sem grão, cantos, pílulas no
  lugar da mini cartolina, ordem centrada e reta). Fotos 1x/2x, computador e celular, nos lugares acima.
- **R2. Só a Cartolina com grão** (D7). **Feita (BUILD 1370).** Testes: `paper-art` (o `--grao` por papel), digitais `paper:*`.
- **R3. O ateliê não fecha** (D8). **Feita (BUILD 1371).** Testes: o ateliê com um `cancel` vindo do campo de arquivo continua aberto; o
  Esc ainda fecha; o script que exige o ajudante.
- **R4. Fim** (**feita**): crítica do Impeccable, `/code-review high`, Novidades, BUILD.
