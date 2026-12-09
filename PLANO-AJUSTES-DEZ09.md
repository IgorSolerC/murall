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
- [ ] **Cancelar e Salvar voltam para onde se estava na edição**: a troca escrita↔leitura tem que ser
      imperceptível (o Editar já guarda a rolagem).
- [ ] **A barra de baixo do Editar (estilo, inserir, desfazer, B, Cancelar, Salvar) cresce e encolhe com as lupas
      do tamanho da letra**: ela não é do texto, fica sempre do mesmo tamanho.
- [ ] **A barra de baixo do Editar fica colada embaixo** também na anotação curta (hoje ela sobe logo abaixo do
      texto e deixa a folha vazia embaixo).
- [ ] **Os seletores da barra que abrem outra janela (T, +, carimbo, o de layout) não abrem**: consertar.
- [ ] **Lag de 2–3 s no Editar**: não se reproduziu (tudo < 50 ms). Se voltar, perguntar qual ação.

## Fim

- [ ] Suíte inteira uma vez, build de produção, laboratório atualizado e empurrado.
- [ ] O ok do dono no laboratório.
