# Plano: o ateliê no nível do Aseprite (30/nov/2026)

Este plano é para quem for implementar, sem precisar da conversa em que nasceu. Comece por "Onde parou". O que está
errado e o que falta, com as linhas do código, está em [VARREDURA-ATELIE-ASEPRITE.md](VARREDURA-ATELIE-ASEPRITE.md)
(as letras C, I e D abaixo são as de lá). As linhas citadas são as de 30/nov e podem ter andado.

## 1. O pedido do dono e as condições

Depois da varredura, o dono marcou como **críticos**: a animação, o Alt + clique fora da tela pegar o transparente e o
atalho do tamanho do pincel ("são coisas críticas": a mão de quem vem do Aseprite). Como **importantes**: o contorno
automático com direção e cor, e mudar a opacidade das camadas.

As condições dele (o texto que ele manda antes de toda feature), e o que cada uma pede aqui:

| # | Condição | Como este plano cumpre |
| --- | --- | --- |
| 1 | Estética, uso intuitivo e fácil, reaproveitar o que existe, sem repetir código; criar só o que é novo de verdade | Seção 4: cada rodada diz a peça que reaproveita. Peça nova só onde não há parecida (a linha do tempo dentro das camadas, o codificador de GIF, o tocador) |
| 2 | Compartilhados: não quebrar a sincronização nem o uso por várias pessoas ao mesmo tempo | Seção 3, D1 e D2: tudo da obra vai dentro do arquivo, que é imutável e ganha id novo a cada salvar; nenhum campo novo na sincronização |
| 3 | Testar em todos os lugares em que o componente é usado | Seção 5: a lista dos lugares, e cada rodada diz quais conferir |
| 4 | Impeccable no começo e no fim | Começo: `shape` deste plano (30/nov, seção 3 e 4) e, em cada rodada de tela, o contexto e o `craft-floor.md` antes de editar. Fim de cada rodada: a crítica da parte mexida. Fim de tudo: a crítica do ateliê inteiro. Sem rodada de escolha: quem implementa decide a estrutura e diz em uma linha por quê |
| 5 | Planejar tudo antes; uma feature por vez, cada uma com `/code-review medium` antes da próxima | Seção 6 (as rodadas) e o fechamento de cada uma (seção 7) |
| 6 | `/code-review high` no fim, corrigindo o que achar | Rodada 15 |

## 2. Onde parou

**A rodada G está feita** (BUILD 1378, 14/dez/2026; a grade sob medida e "Só na zona", pedida à parte pelo dono e passada à
frente das outras; seção 6). Do fechamento: o /code-review achou que o `.aseprite` baixado de uma obra de antes levava a grade de
16 × 16 (corrigido em `pixel-files.ts`, `shownGrid`); ficaram de lado três miúdos: a reta do Shift + clique usa a zona do clique,
uma grade escolhida que vira 8 × 8 no canto deixa de acompanhar o desenho, e o começo maior que a zona dá a volta sem avisar. A
crítica (28/40) pediu o desenho acima da folha no celular, os ícones próprios no Exibir e o motivo do Mudar a grade parado; tudo
feito.

**A rodada 1 está feita** (BUILD 1379, 14/dez/2026): o conta-gotas fora da folha pega o transparente (o esquerdo na frente, o
direito no fundo, também no dedo), e a barra de estado diz. A prévia e o aviso da animação por cima da mesa não contam como
"fora" (achado do /code-review). Sem crítica do Impeccable: nada novo na tela além da palavra na barra de estado, que já existia.
**A próxima é a rodada 2** (o tamanho do pincel), que começa por reproduzir o atalho no teclado ABNT2 e no numérico.

## 3. Decisões

| # | Decisão | Por quê |
| --- | --- | --- |
| D1 | **O que é da obra vai no arquivo, nos campos que o Aseprite já tem**: opacidade e mesclagem no bloco da camada (0x2004), a trava no `LAYER_FLAG.editavel` (já existe em `core/aseprite/ase-chunks.ts:8`), os frames, a duração, as células ligadas e as tags nos blocos deles. O que só o Murall tem (o frame da capa) vai no bloco do Murall (0x4D55, `murall-chunk.ts`), que o `.aseprite` baixado não leva | Um formato só (PLANO-ASEPRITE.md, A4); o que se faz aqui abre no Aseprite e volta |
| D2 | **Nenhum campo novo na sincronização; `SYNC_SCHEMA` fica em 67.** O arquivo da pixel art é imutável e cada salvar faz um id novo (PLANO-ASEPRITE.md, A1); a nota compartilhada só troca o endereço no texto, como a imagem colada. Duas pessoas no mesmo widget nunca escrevem o mesmo arquivo, e o conflito é o do texto, que já funciona. A obra da galeria já guarda `size: [w, h, frames]` | Condição 2. Cada rodada que mexe no arquivo tem um teste de que salvar numa nota compartilhada continua trocando só o endereço |
| D3 | **O que é do jeito de trabalhar fica no aparelho**: a roda do pincel, o tamanho do pincel, o papel cebola, o último contorno, a trava da transparência, ficam em `StudioView` (`core/pixel-studio-view.ts`, `meu-mural:atelie:vista:v1`, gravado por `writeJson`, sai no logout, lido campo a campo) | A regra do logout do CLAUDE.md já vale para essa chave; nenhuma chave nova |
| D4 | **Onde a animação toca (o dono, 30/nov):** sozinha **só no que está aberto em tamanho grande** (a nota, a análise e a ficha abertas no leitor, também lado a lado; o ampliar; a obra aberta na galeria; o ateliê). Em todo o resto (capas de cartolina, pasta e disco, miniaturas da galeria, quadro livre, cartões da parede) fica parada no frame da capa e **toca enquanto o mouse está em cima**; no celular, **enquanto o dedo segura** (o toque curto continua fazendo o que faz hoje, como abrir a ficha). Com "reduzir movimento" do aparelho, nada toca sozinho; o mouse em cima ainda toca. O PDF e o forno das fichas usam o frame da capa | Pedido do dono. O segurar no celular é escolha deste plano: o toque curto já abre as coisas, e não pode mudar |
| D5 | **Versões antigas do site**: o site de antes abre o arquivo novo e mostra o frame 1 (como hoje mostra os `.aseprite` com animação), e salvar nele não perde os frames, a opacidade nem as travas (PLANO-ASEPRITE.md, A5: o que ele não edita passa byte a byte). Testar isso com o arquivo de antes e o de depois | Duas pessoas (ou dois aparelhos) com versões diferentes na mesma nota compartilhada |
| D6 | **Visita**: a pixel art da visita é a mesma peça do dono (`ui/pixel-art.ts`, `pixel-thumb.ts`): o tocador entra nessas peças e a visita ganha junto. Peça nova que a visita monte entra em `PECAS` de `scripts/visita-mesmas-pecas.test.mjs` | Regra "Visita: as mesmas peças do dono" do CLAUDE.md |
| D7 | **A linha do tempo é a parte das Camadas crescida**, não uma parte nova: cada fileira (olho, cadeado, nome) ganha as células dos frames à direita, como no Aseprite. Com um frame só, fica como é hoje | Não ter duas listas das mesmas camadas; a doca, a pega, a divisória e o recolher (Shift+L) já servem |
| D8 | **Ctrl segurado é o Mover** (como no Aseprite), e o copiar arrastando passa a ser Ctrl+Alt (como no Aseprite). Os menus, a folha dos atalhos e as Novidades dizem | C4. É o único atalho de hoje que muda; avisar |
| D9 | **GIF sem dependência nova**: um codificador pequeno em `core/aseprite/gif.ts` (LZW), como o `zlib.ts` é feito com o que o navegador tem. Acima de 256 cores, as cores passam pelo `medianCut` que já existe (`core/pixel-tools.ts:420`) | Custo zero e nada de pacote para manter |

## 4. O que se reaproveita (condição 1)

| Precisa de | Usa o que já existe |
| --- | --- |
| A grade 3 × 3 das direções do contorno | A âncora da folha "Tamanho da tela" (`ANCHORS`, `.ancora`, radiogroup de 3 × 3 em `pixel-studio.html`): vira uma peça só, usada pelas duas (a âncora escolhe um; o contorno marca vários) |
| As folhas (contorno, propriedades da camada, duração do frame) | O molde da folha do tamanho (`<dialog class="sheet tamanho">`, `openSize`/`closeSize`) |
| A régua da opacidade da camada | A régua da opacidade da referência (`.opacidade`, `setRefOpacity`, `opacityBefore`: um passo no desfazer por arrasto). Vira uma peça só para as duas, sem copiar o CSS |
| Os nomes das mesclagens | Os 19 modos já desenhados em `core/aseprite/blend.ts`: acrescentar só a lista dos nomes em português ali |
| O cadeado da camada | O olho da fileira (o mesmo botão, o mesmo lugar, o mesmo desenho de ícone), e o `blockedByHidden` vira o modelo do `blockedByLock` |
| A trava da transparência | A `label.chave` da barra de opções, como "Pixel perfeito" e "Cheia" |
| Ctrl segurado | O mesmo `held` do Alt (conta-gotas) e do Espaço (mão) em `onKey`/`onKeyUp`/`onBlur` |
| Trazer a imagem do tamanho que é | O detector de ampliação da galeria (`guessScale`, `undoScale`, `offersReduce` em `core/pixel-import.ts`) e o pedaço que flutua do colar (`Float`, `placeFloat`, Enter assenta): a imagem entra solta, para pôr no lugar |
| A prévia do contorno | `PixelThumb`, como a folha das paletas mostra "o desenho já pintado nela" |
| Os menus novos (Propriedades, frames, tags) | `ContextMenu` e as seções da barra de menus (`barMenus`) |
| A linha do tempo | A parte das Camadas, as docas, a `Divisoria` e o "…" do cabeçalho (PLANO-ATELIE-LAYOUT.md) |
| Compor um frame | `composeFrame`/`drawSheet` (`core/aseprite/compose.ts`), já com opacidade e mesclagem |
| Tocar só o que está perto da tela | `ui/near-screen.ts` (`appPerto`, `NearPool`) |
| Baixar GIF e folha de sprites | Mais dois cartões na folha Baixar (`ui/pixel-download-sheet.ts`, que já diz "um formato novo é mais um cartão") e dois itens no menu Arquivo |

## 5. Onde a pixel art aparece (condição 3)

Toda rodada que muda como a obra se desenha confere, com fotos 2× no computador e no celular:

- **O ateliê**, aberto pelos três caminhos: a folha do widget (`ui/pixel-sheet`, `pixel-field.ts`), a galeria
  (`pages/pixel-arts-page`) e a escolha de capa (`ui/cover-picker.ts`).
- **O widget nas anotações** (`ui/pixel-art.ts`, `note-widget.ts`): no leitor, no editor Visual, lado a lado, numa
  nota compartilhada, na visita e no PDF (`pdf-sheet`, a regra do PDF da memória).
- **A galeria**: `pixel-tile`, `pixel-thumb`, `pixel-draft-tile`, `pixel-picker`, as folhas de trazer
  (`pixel-import-sheet`, `pixel-drop-sheet`) e de baixar (`pixel-download-sheet`).
- **As capas**: `pixel-cover`, `pixel-cover-fill`, `record-cover`, `folder-card`, `area-bar`, `shelf-pieces`,
  `audio-track`.
- **O quadro livre** de perto e de longe (`free-board/thumbs.ts`, a miniatura do canvas).
- **O forno das fichas** e **Ajustes › Imagens** (`settings-page`).

## 6. As rodadas

Ordem: primeiro o que a mão sente a cada minuto e o que estraga o desenho sem avisar; depois a camada; por fim a
animação, em partes. Cada rodada é uma feature, fecha como manda a seção 7, e só então a próxima começa.

### Rodada G. A grade sob medida e "Só na zona" (a metade da I11)

Pedido do dono em 14/dez/2026: o tamanho da grade maior do jeito que ele quiser, e o balde, a varinha e as outras
ferramentas presas à zona da grade em que começaram, como o "parar na grade" do Aseprite, valendo nos dois programas e
guardado **em cada pixel art**.

- **Onde mora.** O tamanho e o começo vão no cabeçalho do arquivo, nos campos da grade do Aseprite (bytes 36 a 43): o
  `.aseprite` baixado abre lá com a mesma grade, e o de lá abre aqui com a dele. O "Só na zona" o Aseprite não guarda
  em arquivo nenhum (lá é uma opção do programa): vai no bloco do Murall (`zona`). Nada novo na sincronização (D2).
- **A grade de 8 continua a de quem nunca mexeu.** Os arquivos do Murall de antes diziam 16 × 16 no cabeçalho (o padrão
  do Aseprite) sem ninguém ter escolhido, e a tela mostrava 8: 16 × 16 sem a marca `grade` no bloco do Murall se lê como
  8. Quem escolhe 16 ganha a marca; o `.aseprite` que chega de fora vale pelo que diz.
- **A grade escolhida acompanha o desenho** (mudar a tela, recortar, virar, girar); a de 8 de sempre fica no canto.
  Mudar a grade é um passo do desfazer; o "Só na zona", como toda opção de ferramenta, não.
- **Uma regra só:** o que começa numa zona não sai dela. Vale para o Lápis, a Borracha, o Balde, a Linha, o Retângulo, a
  Elipse, a Varinha e a Seleção; o Mover leva o que está escolhido para onde a mão for. A simetria espelha o que coube.
  (No Aseprite só o balde e a varinha param; aqui o dono pediu "etc, etc".)
- **Na tela:** a folha "Grade" no molde do "Tamanho da tela", ao lado do desenho, que já mostra as linhas novas enquanto
  se escolhe; o interruptor "Só na zona" na fita das ferramentas (Shift+Z); a zona debaixo do mouse com a moldura. Mostrar
  ou esconder a grade continua do aparelho (Ctrl+').
- Fica para depois: o modo ladrilhado (a outra metade da I11) e o grudar na grade ao mover (Shift+S no Aseprite).

### Rodada 1. Alt + clique fora da tela pega o transparente (C2)

- O conta-gotas (o segurado no Alt e o I) fora da folha põe o transparente: o botão esquerdo na frente, o direito no
  fundo. Hoje sai sem fazer nada (`press`, `if (!this.inside(c)) return`).
- Fora da folha, com o conta-gotas na mão, a barra de estado diz "transparente", como diz a cor debaixo do mouse.
- Compartilhado: nada (só o ateliê). Lugares: o ateliê pelos três caminhos.
- Testes (`pixel-studio.spec.ts`): Alt + clique fora → frente 0; botão direito → fundo 0; dentro continua igual; o
  toque no celular (o `pendingTap`) também.

### Rodada 2. O tamanho do pincel (C3)

- **Primeiro, reproduzir** o atalho (`-` e `+`/`=`) no navegador, no teclado ABNT2 e no numérico: se falhar em algum
  caso, a causa vem antes do resto.
- O teto de 16 vai a 64 (`BRUSH_MAX`); medir pintar com o pincel de 64 numa tela de 2048 × 2048 antes de fechar.
- **Alt + roda** muda o pincel (a roda sozinha continua o zoom; Ctrl + roda é a pinça do trackpad; Shift + roda anda de
  lado). Conferir no Aseprite 1.3 (Preferências › Editor) qual modificador ele usa e ficar com o dele se for outro.
- O número do pincel (`.pincel-n`) vira um campo que se escreve, com as setas para cima e para baixo.
- O tamanho fica guardado no aparelho (`StudioView`, D3).
- Testes: as teclas, o teto, a roda com o modificador, o campo, a vista lida campo a campo (`pixel-studio-view.spec.ts`).

### Rodada 3. Ctrl segurado é o Mover (C4)

- Ctrl apertado com qualquer ferramenta de pintar: o cursor e a ferramenta viram o Mover até soltar (D8). O copiar
  arrastando passa a Ctrl+Alt. Ctrl + uma letra (Ctrl+Z, Ctrl+C…) continua o atalho de sempre.
- Reaproveita o `held` (seção 4); o `onBlur` solta.
- Atualiza a folha dos atalhos, as dicas dos menus e as Novidades (o atalho mudou).
- Testes: Ctrl + arrasto com o Lápis move a camada; Ctrl+Alt + arrasto copia; Ctrl+Z não pinta nem move.

### Rodada 4. Trazer a imagem do tamanho que ela é (D1 da varredura)

- A folha "Trazer a imagem" ganha a escolha do tamanho: **do tamanho que é** (um pixel por ponto, o padrão quando a
  imagem cabe ou parece pixel art ampliada, que o `guessScale` desfaz) ou **caber na tela** (o de hoje). Nada de
  suavização ao aumentar.
- Do tamanho que é, a imagem entra **solta** (o pedaço do colar), para pôr no lugar e assentar com Enter; maior que a
  tela, a folha oferece aumentar a tela até ela.
- Lugares: o ateliê pelos três caminhos. A importação da galeria não muda (ela já tem original e reduzida).
- Testes: 16 × 16 numa tela de 32 × 32 sai idêntico ponto a ponto; a ampliada 4× volta a 1×; caber na tela continua.

### Rodada 5. A seleção manda nas formas e no balde (D2, D4 e a medida do D3)

- O retângulo e a elipse cheios param na seleção (`paintable` no lugar de `inside`).
- O balde não passa pela beirada da seleção (a mancha para nela, em vez de encher por fora e cortar).
- Medir o balde em 2048 × 2048 e 4096 × 4096 (tempo e memória com o desfazer cheio). Se passar do aceitável (o
  PLANO-ASEPRITE.md mediu 40 ms por traço), o balde passa a trabalhar só nas fileiras que mudam, e o desfazer ganha
  um teto por tamanho além do de 120 passos.
- Testes: forma cheia com seleção; duas manchas que só se ligam por fora; a medida fica anotada aqui.

### Rodada 6. Opacidade e mesclagem da camada (I2, e o D6 da varredura)

- **Propriedades…** no menu da camada (os dois cliques e o F2 continuam renomeando, como hoje): a folha com o nome,
  a opacidade (a régua da seção 4, 0 a 100%, um passo do desfazer por arrasto) e a mesclagem (os 19 nomes).
- O arquivo: salvar escreve a opacidade e a mesclagem também nas camadas que vieram do arquivo (hoje só nas novas,
  `pixel-doc.ts:491`); a da célula continua a dela.
- O conta-gotas pega a cor que se vê (a composta) e acha a cor dela na paleta; a barra de estado diz a mesma.
- Juntar com a de baixo já mistura com a opacidade (`mixDown`): conferir com a mesclagem nova.
- Compartilhado e versões: o teste de D2 e o de D5 (o site de antes salva sem perder a opacidade).
- Lugares: **todos** da seção 5 (a opacidade muda o desenho em toda parte).
- Testes: a folha, o desfazer, ida e volta pelo `.aseprite` (`aseprite.spec.ts`), o conta-gotas numa camada a 0%.

### Rodada 7. Travar a camada e a transparência (I3)

- O **cadeado** ao lado do olho em cada fileira: travada não pinta, não apaga, não move, não junta, não apaga a
  camada; o ateliê diz por quê, como diz da escondida. Grava no `LAYER_FLAG.editavel`.
- **Travar a transparência**: a chave na barra de opções do Lápis, das formas e do Balde: pinta só onde já há ponto.
  Guardada no aparelho (D3).
- Lugares: só o ateliê (a trava não muda o desenho). Compartilhado: o teste de D2.
- Testes: cada ação barrada na travada; a transparência travada com lápis, balde e formas; ida e volta da trava pelo
  `.aseprite`.

### Rodada 8. O contorno com direção, lado e cor (I1)

- Shift+O e Imagem › Contorno… abrem a folha: a **grade 3 × 3** (a da âncora, seção 4) marcando os vizinhos (com
  atalhos prontos: os lados, os lados e as quinas, só embaixo e à direita para a sombra), **por fora ou por dentro**,
  a **cor** (a da frente, a do fundo ou outra pastilha), a **prévia** e Aplicar. A última escolha fica guardada (D3).
- A conta (`outline` em `core/pixel-selection.ts`) ganha a vizinhança e o lado; o padrão é o de hoje (lados, por
  fora), e os testes de hoje continuam passando.
- Na seleção, só dentro dela (como hoje).
- Testes da conta (cada vizinhança, por dentro, a seleção) e da folha (prévia, aplicar é um passo do desfazer).

### Rodadas 9 a 14. A animação (C1), em seis partes

Cada parte vai para o ar sozinha. Até a 13, fora do ateliê a obra continua mostrando o frame 1, como hoje.

- **Rodada 9. Os frames por dentro.** O `PixelDoc` passa a ter os frames (as células de cada camada, a duração), e
  `readDoc`/`writeDoc` os leem e escrevem (hoje os frames de 2 em diante passam crus). As células ligadas continuam
  ligadas. O desfazer, o rascunho (`PlainDoc`, no IndexedDB que o logout já apaga) e as mudanças de tela (`CanvasOp`)
  valem para todos os frames. Na tela, só a troca de frame na barra de estado e as teclas de frame anterior e
  seguinte (conferir as do Aseprite 1.3). Testes de ida e volta com o arquivo de animação do Aseprite.
- **Rodada 10. A linha do tempo** (D7): as células dos frames à direita de cada camada; frame novo, duplicar, apagar,
  mover, a duração (folha do molde da seção 4), as ligadas marcadas. No celular, a folha das Camadas mostra o frame
  de agora com setas.
- **Rodada 11. Tocar e o papel cebola**: tocar e parar (a tecla do Aseprite), em volta; a prévia do painel toca; o
  papel cebola (quantos antes e depois, a força), em Exibir e no cabeçalho da linha do tempo, guardado no aparelho.
- **Rodada 12. As tags**: criar dos frames escolhidos, nome, cor, sentido (para a frente, para trás, vai e volta),
  repetir; tocar só a tag. Gravadas no bloco de tags do arquivo.
- **Rodada 13. Tocar fora do ateliê** (D4): um tocador só (`core/` para o tempo, usado por `ui/pixel-art.ts` e
  `pixel-thumb.ts`), com o frame da capa (escolhido na linha do tempo, guardado no bloco do Murall). Sozinho no que
  está aberto grande, com o mouse em cima ou o dedo segurando no resto, parado com "reduzir movimento", parado longe
  da tela (`near-screen`). A visita ganha pelas mesmas peças (D6). **Todos** os lugares da seção 5, e o PDF com o
  frame da capa (amostra nova em `pdf-sheet.samples.ts`).
- **Rodada 14. Baixar GIF e folha de sprites**: os dois cartões novos na folha Baixar e no menu Arquivo; o GIF pelo
  codificador próprio (D9), com a duração de cada frame e a tag escolhida; a folha de sprites em PNG com o JSON no
  formato do Aseprite (`drawSheet`). Testes: o GIF abre (cabeçalho, quantos frames, as durações), a folha tem o
  tamanho certo.

### Rodada 15. O fim

A crítica do Impeccable no ateliê inteiro e nos lugares da seção 5, `/code-review high` em tudo o que este plano
mudou, corrigir o que aparecer, DESIGN.md (as peças novas) e a memória.

### Depois deste plano (cada um vira rodada própria, com o mesmo fechamento)

Na ordem da varredura: tinta de sombra (I4), balde e varinha com tolerância e 8 direções (I5), laço e seleção
elíptica (I6), girar livre, escalar a obra e aparar (I7), copiar e colar entre obras e com o sistema, com o D7 e o D8
da varredura (I8), pincel da seleção (I9), trocar cor e ajustes (I10), modo ladrilhado (I11; a grade sob medida já foi, na rodada G),
paletas de fora e alfa no seletor, com o D5 da varredura (I12), grupos de camadas (I13). Cada um começa pelo `shape`
dele.

## 7. Como cada rodada fecha

1. Impeccable: o contexto e o `craft-floor.md` antes de editar tela; a crítica da parte mexida no fim.
2. Testes novos do que entrou; `npm run test:ci` na raiz, que já roda os scripts das etiquetas e da visita (e `api/`
   só se mexer lá).
3. `/code-review medium` e corrigir o que ele achar, antes da rodada seguinte.
4. `npx ng build` (o orçamento) e, quando mexer no que se guarda, abrir a `dist` com dados guardados (o smoke).
5. Fotos 2× de cada lugar mexido, no computador e no celular, lidas uma a uma.
6. Novidades (ler `NOVIDADES.md` antes) e o BUILD em `core/build.ts`.
7. Um commit em nome do dono, sem co-autoria, e push.
8. Atualizar "Onde parou" aqui e a memória.
