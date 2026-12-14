# Ajustes de 09/dez (testando o laboratório do Editar na leitura)

O que o dono do projeto pediu enquanto testava o laboratório, na ordem em que pediu, com o que já foi feito e o que
falta. Quem pegar daqui: leia "Contexto" e "Como trabalhar" antes de mexer, e marque cada item quando terminar.

## Contexto

- **O laboratório**: a branch `lab/editar-na-leitura`, na worktree `D:/Projetos/murall-lab-editar`, servida em
  `http://localhost:4851` (ng serve na worktree, porta 4851, recarrega sozinho ao salvar). Nele, o botão Editar da
  anotação maximizada troca o texto da leitura pelo editor Visual **no mesmo lugar** (`.texto-no-lugar` em
  `src/app/ui/review-reader.ts`, com `editarNoLugar`, `voltaAoLugar`, `salvarNoLugar`, `cancelarNoLugar` e
  `saiDoLugar`), com a régua do Visual presa embaixo e, na ponta dela, o Cancelar e o Salvar (`.pe-no-lugar`).
  O plano maior é `PLANO-TEXTO-UNICO.md` (a leitura, o Visual e a cartolina desenham o texto igual: ver CLAUDE.md,
  "O texto das anotações: uma folha só"). O laboratório só vai para o main com o ok do dono.
- **O que vai onde**: o que conserta uma peça que o main também tem (widgets, a ficha colada, a pauta) vai no main
  (`D:/Projetos/AvaliadorGamesSolo`, branch `main`) e é copiado para o laboratório; o que só existe no Editar no lugar
  vai só no laboratório.
- **A anotação de teste**: a "Laboratório" (um de cada: textos, listas, cards, todos os widgets), que o próprio site
  monta com `?semente` no endereço (`http://localhost:4851/?semente#/anotacoes`). Os dados dessa origem são só do
  laboratório; **não recarregue nem mexa na aba em que o dono está testando**: abra outra aba ou use o Chrome sem
  janela (os scripts abaixo).
- **Scripts de medida** (em `D:/Projetos/AvaliadorGamesSolo/.angular/pulos/`, fora do git; rodam com `node`, usam o
  Chrome instalado via puppeteer-core, sem janela, contra o laboratório):
  - `medir.mjs` (`ETAPAS=abrir,abrir,editar,cancelar`): toda mudança de altura dos blocos do texto em cada etapa.
    Vazio = nada chacoalha.
  - `medir-volta.mjs` (`ROLA=900`, `SAIDA=cancelar|salvar`): rola no Editar, sai, e mostra as posições da linha do
    alto, quadro a quadro, na leitura. Uma posição só, igual à de antes = imperceptível.
  - `animacoes.mjs`: as animações e transições que rodam ao abrir, no Editar e no Cancelar.
  - `margem-foto.mjs`, `quadros-editar.mjs`, `foto-notas.mjs`: fotos 2x (leitura × Editar) para conferir de perto.
  - `margem-editar.mjs` (`LARGURA=1280`): onde fica a lista na leitura e no Editar, e quem corta o que sai à esquerda.

## Como trabalhar (regras do dono)

- **Um commit por item**, no nome do usuário (sem `Co-Authored-By`), e `git push` logo depois. Mensagem em português,
  no estilo das anteriores (`git log`): o pedido do dono entre aspas, a causa, o conserto, o que foi medido, o teste.
- **Outra sessão mexe no mesmo checkout do main** (há arquivos modificados que não são seus: `news-list.ts` com uma
  linha de 08/dez, páginas de calendário, gastos e estudos, `styles.scss`…). Ponha no índice só os seus trechos e
  confira `git diff --cached` antes do commit.
- **No main, todo commit**: sobe `BUILD` em `src/app/core/build.ts` (está em 1335); acrescenta uma linha na entrada
  1.66.3 de `src/app/core/news-list.ts` (melhoria ou correção) e troca o `id` dela por um novo; roda
  `npx ng build` (build de produção) antes. Pode subir o orçamento de CSS em `angular.json` quando precisar, sem
  gambiarra para diminuir o peso.
- **Teste novo** para cada conserto (um spec ao lado do arquivo), que falha sem o conserto. Rode só os specs
  tocados: `npx ng test --watch=false --browsers=ChromeHeadless --include src/app/ui/arquivo.spec.ts` (com janela,
  o Chrome coberto dá timeouts em massa). A suíte inteira (~9 min) só uma vez, no fim.
- **Medir antes e depois** no laboratório (scripts acima) e olhar as fotos: o dono quer a troca leitura↔Editar
  imperceptível, sem nada que se mexa sozinho.

## Feitos

- [x] Card Vazio sem título: tocar nele abre a linha do título; o texto fica no meio (BUILD 1327–1328).
- [x] Questão sem o vão grande embaixo do Responder (BUILD 1329).
- [x] Botões de edição do card, da Fala e do código embaixo do bloco, na cartela dos widgets; a Fala não sai da
      tela (BUILD 1330).
- [x] Card com ar dentro (títulos, linhas em branco, listas, divisória) sem buracos, e do mesmo tamanho na leitura
      e no Visual (BUILD 1331).
- [x] Editar guarda a rolagem da leitura (laboratório, cf62e3b5).
- [x] Avisos de som, imagem e vídeo que não abrem: da altura que o widget teria, todos como o do som (da largura da
      linha, tracejado), ícone e texto no meio (BUILD 1332).
- [x] A tela nunca chacoalha sozinha (BUILD 1333): a pauta dos widgets (`ui/line-snap.ts`) e a ficha colada
      (`ui/linked-card.ts`) acertavam a altura um quadro depois; a questão e a ficha colada vinham de novo a cada vez
      (`ui/note-widget.ts`, agora guardadas e pré-carregadas); a foto chegando tinha um lugar de outra altura
      (`ui/glued-media.ts`). Medido com `medir.mjs`: abrir, abrir de novo, Editar e Cancelar sem nenhuma altura mudar.
- [x] Questão respondida aparece na hora, ao abrir e no Editar (BUILD 1333, junto).
- [x] Listas dentro da anotação colada (widget Nota) ficam dentro da folha dela no Editar (BUILD 1334: a nota
      colada herdava o `--lista-pendura: 1` da leitura; quem zera agora é o `:host` de `ui/note-widget.ts`).
- [x] A ficha da anotação colada não faz mais a entrada das fichas do mural ao abrir e no Editar (BUILD 1335: ela
      passava pelo véu, `ui/veil.ts`; agora `data-sem-veu` em `ui/linked-card.ts`, lido em `ui/paper-layer.ts`).
- [x] Cancelar e Salvar voltam com a mesma linha no mesmo lugar da tela (laboratório, 3037af26: `saiDoLugar` em
      `ui/review-reader.ts`; medido com `medir-volta.mjs`, uma posição só em todos os quadros).
- [x] No Editar, as caixinhas, marcadores e números que penduram na margem não são mais cortados (laboratório,
      3037af26: `.texto-no-lugar .vis-folha.vis-cresce > .ProseMirror { overflow-x: visible }` em
      `ui/visual-editor/visual-editor.scss`; o `overflow-clip-margin` não vale com o corte num eixo só).
- [x] O Editar aparece bem mais rápido (BUILD 1336). Medido do clique até a pintura, numa janela de verdade, no
      laboratório (`.angular/pulos/inp-editar.mjs`, Event Timing; `trace-editar.mjs` diz cada layout e quem o pediu):
      em desenvolvimento, o primeiro 584 → ~400 ms e os seguintes 312 → 128 ms; na build de produção, ~160 ms o
      primeiro e ~100 ms os seguintes. A causa: cada peça lia a página e logo escrevia (a pauta de cada widget em
      `ui/line-snap.ts`, depois de cada desenho do app no primeiro 1,5 s; as fichas coladas em `ui/linked-card.ts`; o
      espaço da letra do Visual, medido com um `<span>` no `ngOnInit`), e cada leitura depois de uma escrita refazia o
      layout da página inteira (o site tem 67 container queries: até um `getComputedStyle` refaz o layout). Agora as
      peças leem todas e depois escrevem todas: nas fases `earlyRead`/`write` do Angular depois do desenho e, fora dele,
      num quadro só (`ui/medir-junto.ts`, `medirNoQuadro`); o espaço da letra é medido no canvas e o último medido já
      entra na montagem (`larguraDoEspaco` em `ui/visual-editor/visual-editor.ts`); a régua pergunta pelas fontes no
      aviso do observador (`ui/fit-tools.ts`); o `scrollerOf` do alto preso vai na fase de ler (`ui/rich-editor.ts`).
      O que sobra: ~40 ms de script (montar o Visual e os widgets) e o layout do próprio Visual (~30 ms). Os ~2 s que o
      dono viu não se repetiram aqui (o mais lento foi 1,3 s com a CPU 4× mais lenta, no primeiro); se continuar lento
      na janela dele, medir lá com o `inp-editar.mjs`.
- [x] O callout com o cursor não passa mais por cima da barra de cima da anotação (BUILD 1337): o bloco do cursor e
      a tirinha dos botões dele têm `z-index: 3` (para ficar por cima das linhas de baixo), e o sumário preso no alto
      tem 2; o texto do Visual (`.vis-folha > .ProseMirror` em `ui/visual-editor/visual-editor.scss`) agora é um
      empilhamento próprio (`isolation: isolate`), e o 3 só vale entre as linhas. O ampliar dos widgets sobe em
      popover, fora dele. Teste em `cartoes.spec.ts`.
- [x] A Fala e os cards fechados não mudam mais de tamanho no Editar (BUILD 1338; fotos do dono: a Fala fechada
      abria, ocupava a linha toda e empurrava tudo para baixo). O card que fecha na leitura (`dobra` "-") fica fechado
      no Visual até o cursor entrar nele (`dobrados` em `ui/visual-editor/cartoes.ts`): a linha de cima fecha o papel
      (`vis-cartao-fim`), as de dentro ficam na página sem altura e invisíveis (`vis-dobrada`, em `cartoes.scss`), e o
      pé sai; a Fala se mede pela primeira linha de dentro, e fica do tamanho do que diz. Com o cursor dentro (tocar,
      as setas), ele abre. D4 de `PLANO-TEXTO-UNICO.md` atualizado. No laboratório (`ui/review-reader.ts`): o cursor
      do Editar não cai numa linha de card (abriria o card), e a âncora da troca usa o topo do card inteiro. Medido no
      laboratório, comparando o topo de cada bloco na leitura e no Editar em sete pontos da nota de exemplo: os blocos
      ficam no mesmo lugar (as diferenças que sobram são de caixas que se desenham com outra borda nas duas, a tabela
      e o bloco de código, sem empurrar os vizinhos; conferido em foto). Testes em `cartoes.spec.ts`.
- [x] A barra de baixo do Editar não cresce mais com as lupas (laboratório 51870add): o zoom saiu do lugar inteiro
      (`.texto-no-lugar`, com a régua dentro) e vai só na folha do Visual, pela entrada `zoomDoTexto` do RichEditor
      (no `.visual`). Medido com `zoom-regua.mjs` em +2: a régua fica em 54 px (antes 64,8) e o Salvar em 38 px (antes
      45,6); o texto cresce igual ao da leitura (0,2 px). Teste em `review-reader.edit-beside.spec.ts`.

## A fazer (laboratório)

> Daqui em diante, o que falta segue em `PLANO-EDITAR-NA-LEITURA.md` (Parte A), junto com a tela única.

- [ ] **A barra de baixo do Editar fica colada embaixo também na anotação curta**: hoje, com pouco texto, ela sobe
      logo abaixo do texto e deixa a folha vazia embaixo. Ela tem que ficar no pé da janela, como numa nota longa.
      Os estilos estão em `ui/review-reader.scss` (`.texto-no-lugar`, `.lendo .body:has(> .texto-no-lugar)`) e no
      `dock` de `ui/rich-editor.ts`.
- [ ] **Os seletores da barra que abrem outra janela (T de estilo, + de inserir, carimbo, o de tabela/layout) não
      abrem** no Editar no lugar. Investigar em `ui/rich-editor.ts` (os menus da régua, o `docked` e o
      `reveal(menu)` perto da linha 3200) por que o menu não aparece aqui (cortado por um `overflow`, atrás de outra
      camada, ou fechado na hora pelo clique). Conferir que abrem no Editar no lugar, no computador e no celular.
- [ ] O contador (widget) refaz a entrada dele (o carimbo e os números caindo) a cada troca leitura↔Editar: com a
      troca imperceptível, ele não deveria animar de novo (`animacoes.mjs` mostra).

## Fim

- [ ] Suíte inteira uma vez (headless), build de produção, laboratório atualizado e empurrado.
- [ ] O ok do dono no laboratório.
