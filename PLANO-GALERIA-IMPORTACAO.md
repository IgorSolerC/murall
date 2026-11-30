# Galeria de importação (30/nov/2026)

Cartão do Dev Murall: na folha que abre ao trazer muitas imagens para a galeria de pixel arts, poder descartar uma
imagem específica; a folha mais bonita e inteligente, como uma galeria, com 3 escolhas por imagem e um painel ao lado
com a imagem selecionada em tamanho grande.

## As escolhas de cada imagem

- **Descartar**: não vem para a galeria.
- **Importar original**: cada pixel vira um ponto (no teto de 256 × 256, como sempre).
- **Importar reduzida**: para a pixel art ampliada (cada quadradinho volta a ser um ponto, o passo que o site achou,
  ajustável) ou a imagem maior que 256 (os pixels por ponto deixam a obra pequena). **Só aparece quando reduzir faz
  sentido**: o site achou a ampliação, ou a imagem passa de 256 × 256. A de 65 a 256 sem ampliação já está no tamanho
  dela: nada a reduzir.
- Já vem escolhida: reduzida quando o site achou a ampliação; senão, original.

## Quando a folha abre

- Só num lote com alguma imagem que se pode reduzir (há o que decidir). As outras levas chegam direto, como antes,
  com o Desfazer.
- Aberta, a folha mostra **todas** as imagens do lote (as pequenas também), para qualquer uma poder ser descartada.
  O "Só as pequenas" sai: cada uma se descarta sozinha.
- O resto da fila não muda: Parar aqui, "Nas próximas, sem perguntar" (elas vão como o site achar), a espera por
  outra folha ou pelo ateliê, o Desfazer da leva.

## Como ela fica (rodada 2)

- A ficha de fichário de sempre, mais larga. À esquerda, a **grade** das imagens do lote (o molde da grade do
  "Escolher a pixel art": o desenho manda, o nome miúdo), cada uma mostrando como vem e, embaixo, a escolha dela;
  a descartada fica apagada. Com a mão em cima, a etiqueta de tinta padrão (ui/_etiqueta-acoes.scss) com o
  Descartar (ou Trazer de volta).
- À direita, **o painel da selecionada**: a imagem grande (como vai ficar; a descartada, apagada), o nome, o tamanho
  como veio e as escolhas em cartões (os de ui/_trazer-cartao.scss, com a prévia e, na reduzida, os pixels por ponto).
- Teclado: as setas andam pela grade, Delete descarta ou traz de volta.
- Celular: o painel em cima, e as imagens numa faixa que rola de lado logo abaixo da grande.
- Pé: Cancelar/Parar aqui e "Importar N" (N = as não descartadas); nenhuma: "Nenhuma para importar" (com fila
  depois: "Seguir sem estas").

Nada novo guardado nem compartilhado (a galeria de pixel arts é de uma conta só).
