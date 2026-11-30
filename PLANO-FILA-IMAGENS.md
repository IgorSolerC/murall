# Fila para trazer muitas imagens na galeria de pixel arts

Pedido do dono (cartão do Dev Murall, 30/nov/2026): "Importar múltiplas imagens ao mesmo tempo na galeria de pixel
arts às vezes não gera efeito nenhum. Com um número grande (a partir de ~50), as imagens nunca aparecem e a página
não dá indício nenhum de que algo está ocorrendo. Seria legal ter um indicador de carregamento, dizendo quantas
faltam. Tudo em forma de fila, para um input muito grande não explodir nada. Não quero falhas silenciosas."

Impeccable no começo e no fim; uma rodada por vez, cada uma com /code-review medium; /code-review high no fim.

## O que acontecia (reproduzido na build de produção, puppeteer, `.angular/fila/`)

O `takeFiles` (pages/pixel-arts-page.ts) lia **todas** as imagens antes de mostrar qualquer coisa, e:

1. **O aviso sumia no meio.** O "Lendo 333 imagens…" é um bilhete comum (5,2 s). 333 imagens de 1152 px levam
   uns 40 s para ler numa máquina rápida (minutos numa lenta, ou com os arquivos no OneDrive): depois dos 5 s, a
   página fica parada, sem nada na tela, até tudo acabar. É o "nenhum indício" do cartão.
2. **Nada chega antes do fim.** As pequenas esperam todas as grandes, e as grandes esperam a folha.
3. **A memória cresce sem teto.** A grande que o site acha ampliada fica guardada inteira até a resposta (uma de
   2048 px são 16 MB; 333 delas, 5 GB): no aparelho do dono, o navegador desiste (a imagem que não cabe vira "não
   abriu", ou a aba morre).
4. **A folha das grandes trava a página.** Com 120 ou 333 imagens, ela monta as duas prévias de todas de uma vez
   (a página ficou presa mais de 4 s nos testes) e vira uma lista sem fim.
5. **Falhas caladas:** soltar outra leva enquanto uma é lida não fazia nada (`if (this.reading()) return`); sair da
   galeria no meio perdia tudo sem dizer; e o navegador sem espaço para guardar a galeria (`writeJson` engole o
   erro) deixava as obras só até recarregar.

A nuvem não é o gargalo: a sincronização espera 5 s sem mudanças antes de enviar, então uma leva inteira vai num
envio só no fim (como hoje). Os tetos da galeria (500 obras, 2,5 mi de letras) continuam e são ditos.

## Decidido sem perguntar (o dono pode reverter)

- **D1. A fila anda por lotes.** Os arquivos entram numa fila e são lidos um por vez, em lotes de até 24 imagens
  ou de até 192 MB de pixels guardados (o que vier primeiro). Cada lote chega à galeria assim que fica pronto: as
  obras aparecem enquanto o resto é lido. Entre uma imagem e outra a página respira (o indicador anda, dá para
  rolar e clicar).
- **D2. Uma leva pequena é a mesma de hoje.** Até 24 imagens são um lote só: a mesma folha, o mesmo "Só as
  pequenas", o mesmo Cancelar (não traz nenhuma), o mesmo aviso e um Desfazer só. Nada aprovado muda.
- **D3. A folha das grandes pergunta por lote.** Com mais de um lote, o subtítulo diz "lote 2 de 14" e a folha
  ganha "Nas próximas, sem perguntar" (as grandes dos lotes seguintes vão com o palpite do site, ou do tamanho
  dela sem palpite). Cancelar (ou Esc) para a fila: o que já chegou fica, o resto não vem, e o aviso diz.
- **D4. O indicador é o bilhete.** O aviso de sempre (`Toasts`, ui/toast.ts) ganha um bilhete de andamento que
  fica enquanto a fila anda: "Trazendo 333 imagens", a régua de fita-crepe (a das cotas) com o quanto já foi, "120
  chegaram · faltam 213" e o botão Parar. Os outros avisos aparecem por cima dele, sem tirá-lo. Some enquanto a
  folha das grandes está aberta (ela diz o lote) e no fim vira o aviso de sempre, com o Desfazer de tudo o que chegou.
- **D5. Nada some calado.** O aviso do fim conta o que ficou de fora e por quê (não é imagem, não abriu, grande
  demais, toda transparente, a galeria encheu, você parou, você saiu da galeria); com alguma de fora, o "Ver quais"
  abre a folha com o nome de cada arquivo e o motivo. Soltar outra leva no meio entra na fila (o total cresce).
  Sair da galeria no meio para a fila e o aviso diz quantas chegaram; fechar a aba no meio pergunta antes
  (`beforeunload`). A galeria cheia para a fila na hora (não lê o resto à toa). O navegador sem espaço para guardar
  é dito no aviso.

## Rodadas

1. **A fila** (`core/import-queue.ts`): lotes, leitura uma a uma com respiro, memória com teto, chegar por
   lote, Parar, outra leva entra na fila, sair da página para a fila, galeria cheia para na hora; `PixelGallery`
   cria várias numa gravação só (`createMany`). Testes da fila e da página.
2. **O bilhete de andamento** (`Toasts.progress`, ui/toast.ts) e a folha por lote (subtítulo e "Nas próximas, sem
   perguntar"). Testes.
3. **Nada calado**: a folha "Ver quais" com cada arquivo e o motivo; o `beforeunload`; o aviso de quando o
   navegador não guarda. Testes.
