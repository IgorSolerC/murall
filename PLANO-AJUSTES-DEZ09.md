# Ajustes de 09/dez (testando o laboratório)

O que o dono pediu enquanto testava o laboratório (`lab/editar-na-leitura`), na ordem em que pediu. Cada item vai no
main (commit, BUILD, Novidades 1.66.3) e é copiado para o laboratório. Marque aqui quando estiver feito.

## Feitos

- [x] Card Vazio sem título: tocar nele abre a linha do título; o texto fica no meio (BUILD 1327–1328).
- [x] Questão sem o vão grande embaixo do Responder (BUILD 1329).
- [x] Botões de edição do card, da Fala e do código embaixo do bloco, na cartela dos widgets; a Fala não sai da
      tela (BUILD 1330).
- [x] Card com ar dentro (títulos, linhas em branco, listas, divisória) sem buracos, e do mesmo tamanho na leitura
      e no Visual (BUILD 1331).
- [x] Editar guarda a rolagem da leitura (laboratório, cf62e3b5).

## Em andamento

- [x] **Avisos de som, imagem e vídeo que não abrem** (BUILD 1332):
  - da altura que o widget teria (só a altura chacoalha o texto);
  - todos como o do som: da largura da linha, tracejado;
  - ícone e texto no meio do aviso.

## A fazer

- [x] **A tela nunca chacoalha sozinha** (medido com `.angular/pulos/medir.mjs`: abrir, abrir de novo, Editar,
      Cancelar, nenhuma altura muda). Causas achadas: a pauta dos widgets (snapToLines) e a ficha colada
      acertavam a altura um quadro depois; a questão e a ficha colada vinham de novo a cada vez; a foto chegando
      tinha um lugar de outra altura (a polaroide sem a faixa, a capa em pé esticada, a guardada no aparelho sem
      lugar nenhum). O pedido: todo widget com tamanho constante, do primeiro quadro ao último (o dono via a
      última linha, "Num dia só…", subir uns pixels por menos de 1 s).
- [x] **Questão respondida demora ~1 s para aparecer** ao abrir a anotação e ao entrar no Editar, e chacoalha a
      tela. Tem que ser instantânea e leve.
- [x] **Listas dentro da anotação anexada (widget Nota) saem para fora** (BUILD 1334: no Editar, a lista da nota colada herdava o `--lista-pendura` da folha; quem zera agora é o próprio widget): as caixinhas e os marcadores ficam
      fora da folha.
- [x] **Animação estranha das anotações anexadas ao entrar no Editar**: tirar (BUILD 1335: a ficha colada passava pelo véu das fichas do mural, ui/veil.ts; agora `data-sem-veu`). O contador ainda refaz a entrada dele (o carimbo e os números caindo) a cada troca: entra no item da troca imperceptível.
- [x] **Cancelar e Salvar voltam para onde se estava na edição** (laboratório, 3037af26: medido, a linha numa posição só em todos os quadros): a troca escrita↔leitura tem que ser
      imperceptível (o Editar já guarda a rolagem). **Escrito no laboratório, sem commit**: `saiDoLugar()` em
      `ui/review-reader.ts` (a primeira linha à vista no Visual, `ancoraDaEscrita`, volta ao mesmo lugar da tela na
      leitura, `linhaDaLeitura`: pela ordem se as contas batem, senão pelo texto; acerta antes da primeira pintura e a
      cada quadro por 1 s, até quem lê rolar). Falta medir com `.angular/pulos/medir-volta.mjs` (ROLA=900/2200,
      SAIDA=cancelar|salvar: a linha tem que ter uma posição só em todos os quadros) e commitar no laboratório.
- [ ] **A barra de baixo do Editar (estilo, inserir, desfazer, B, Cancelar, Salvar) cresce e encolhe com as lupas
      do tamanho da letra**: ela não é do texto, fica sempre do mesmo tamanho.
- [ ] **A barra de baixo do Editar fica colada embaixo** também na anotação curta (hoje ela sobe logo abaixo do
      texto e deixa a folha vazia embaixo).
- [ ] **Os seletores da barra que abrem outra janela (T, +, carimbo, o de layout) não abrem**: consertar.
- [ ] **Clicar em Editar demora ~2 s até o modo edição aparecer**: tem que ser instantâneo (pedido de novo em 09/dez,
      depois do "lag de 2–3 s", que não tinha se reproduzido: nas medidas headless tudo < 50 ms). Medir no
      laboratório do clique até o Visual pintado (o `@defer` do RichEditor e do Visual, o ProseMirror montando o texto
      todo, os widgets); provável: o pedaço do editor baixado só no primeiro Editar e o Visual montado de uma vez.
      Carregar antes (num momento calmo, ao abrir a anotação) e montar sem travar.
- [x] **No Editar, o que fica à esquerda do texto (caixinhas, marcadores, números) some** (laboratório, 3037af26: o clip-margin não vale num eixo só; ficou `overflow-x: visible` em `.texto-no-lugar .vis-folha.vis-cresce > .ProseMirror`, conferido na foto) (no computador, onde as
      listas penduram na margem). Causa: `overflow-x: clip` em `.vis-folha.vis-cresce > .ProseMirror`
      (`ui/visual-editor/visual-editor.scss`) corta o que pendura. **Escrito no laboratório, sem commit**:
      `overflow-clip-margin: calc(var(--lista-pendura, 0) * 2em)`. Falta conferir a foto
      (`.angular/pulos/margem-foto.mjs` → lista-leitura.png e lista-editar.png) e commitar no laboratório (é só do
      laboratório: no main a lista não pendura no Visual).

## Fim

- [ ] Suíte inteira uma vez, build de produção, laboratório atualizado e empurrado.
- [ ] O ok do dono no laboratório.
