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

- [ ] **A tela nunca chacoalha sozinha.** Todo widget que se mexe tem tamanho constante, do primeiro quadro ao
      último. Pistas do dono:
  - ainda chacoalha uns pixels por menos de 1 s: a última linha ("Num dia só…") sobe;
  - o dono acha que são os botões do player de vídeo aparecendo.
- [ ] **Questão respondida demora ~1 s para aparecer** ao abrir a anotação e ao entrar no Editar, e chacoalha a
      tela. Tem que ser instantânea e leve.
- [ ] **Listas dentro da anotação anexada (widget Nota) saem para fora**: as caixinhas e os marcadores ficam
      fora da folha.
- [ ] **Animação estranha das anotações anexadas ao entrar no Editar**: tirar.
- [ ] **Cancelar e Salvar voltam para onde se estava na edição**: a troca escrita↔leitura tem que ser
      imperceptível (o Editar já guarda a rolagem).
- [ ] **Lag de 2–3 s no Editar**: não se reproduziu (tudo < 50 ms). Se voltar, perguntar qual ação.

## Fim

- [ ] Suíte inteira uma vez, build de produção, laboratório atualizado e empurrado.
- [ ] O ok do dono no laboratório.
