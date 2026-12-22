# A tela da análise, lendo e escrevendo (15/dez/2026)

> Escrevendo, D3 a D6 e D9 foram trocadas em 22/dez por `PLANO-ANALISE-NOVA.md`. A leitura segue como aqui.

O dono, 15/dez: "A tela de criação e visualização de análises está bem terrível. Principalmente a de edição. Repense os
posicionamentos, e não deixe espaços brancos estranhos". Fotos de antes: `.angular/pulos/analise-tela/antes`
(`fotos.mjs`; `medir.mjs` mede as caixas).

## A crítica (Impeccable, 15/dez: 25/40)

A linguagem é do Murall (a fita, o número circulado, as caveiras, os adesivos). O que falha é a composição da escrita:
ela herdou a grade da leitura (a capa de 208px ao lado de uma coluna) sem o conteúdo que enche essa grade.

| # | Onde | O que está errado | Medido (1160×960) |
|---|------|-------------------|-------------------|
| 1 | busca da obra | solta entre a fita e a capa; vão até a capa | 34px + 14px de margem |
| 2 | linha das etiquetas | começa 18px abaixo do alto da capa; o fio embaixo; Quem vê empurrado para a ponta da 2ª fileira; no celular rola e esconde Horas, Capa, Quem vê | — |
| 3 | Dificuldade | duas vezes: a etiqueta e as caveiras "Sem dificuldade" | — |
| 4 | julgamento | o canhoto sozinho; "+ Bônus" descolado dos adesivos | — |
| 5 | boletim escrevendo | 4 blocos empilhados (nome, depois 11 números), 560px de largura numa coluna de 758 | 330px de alto |
| 6 | leitura com o sumário (D7: saiu) | a cabeça e o boletim cedem a coluna do sumário: a meta quebra ("71 / H JOGADAS"), os adesivos em 3 fileiras, e a coluna do sumário fica vazia ao lado da capa | — |
| 7 | fita pequena | a nova, rolada, mostra a fita pequena vazia | — |

## As decisões

- **D1. A busca colada à fita.** Margem de baixo 0 e a capa logo depois (o vão da grade da folha, nada a mais).
- **D2. A linha das etiquetas da análise** (`:host(.quebra)`): sem o fio, sem a margem de cima (a primeira fileira no alto
  da capa), Quem vê no fluxo depois da Capa, e quebra em fileiras também no toque. A da anotação fica como está.
- **D3. A Dificuldade mora nas caveiras.** Na análise ela sai da linha; as caveiras do julgamento abrem a parte dela,
  presa embaixo delas (`LinhaDaNota.mostraSob`), e o foco volta a elas. O mural sem dificuldade não muda.
- **D4. A capa abre a parte da Capa.** A capa da escrita é um botão que abre a mesma parte da etiqueta Capa.
- **D5. O julgamento numa faixa.** O canhoto e as caveiras numa fileira; embaixo, os adesivos e o "Bônus" no mesmo fluxo
  (o botão logo depois do último adesivo). Os vãos são os da leitura (20px).
- **D6. O boletim em fileiras.** Escrevendo, cada nota numa fileira: o nome, os números de 0 a 10 e o peso, na largura
  inteira da coluna, com a régua do boletim da leitura em cima; os números de uma nota ficam embaixo dos da outra (dá
  para comparar de cima a baixo). Onde não cabe (container de menos de 38rem: o celular, o lado a lado), o nome e o peso
  numa linha e os números embaixo, com os vãos mais justos. ~180px no lugar de 330px.
- **D7. A análise sem o sumário.** O dono, 15/dez, no meio da R1: "Remova a coluna de seleção de tópicos (que mostra
  para selecionar os diferentes headers) e use esse espaço". Na análise (lendo e escrevendo), o "Nesta nota" não aparece
  (`temSumario`, só a anotação): a folha fica simétrica, e a cabeça e o boletim ganham a largura. A fita pequena da barra
  continua dizendo o tópico. Cada pedaço da meta não quebra por dentro ("71 h jogadas" junto). Feito na R1.
- **D8. A fita pequena** usa o nome da obra que se escreve, e não aparece vazia.

## Condições do dono → como cumpro

| Condição | Como |
|----------|------|
| Estética, uso intuitivo | a escrita fica com a forma da leitura (a mesma faixa do julgamento, o boletim na mesma régua); controle único para cada coisa |
| Reaproveitar, sem repetir | `app-score-picker` ganha o jeito em fileira por container query (não um componente novo); `LinhaDaNota` ganha `mostraSob`; a parte da Dificuldade é a mesma `ParteDaNota` |
| Compartilhados | nada muda nos dados nem na gravação: só o desenho e onde se abre a parte; a análise não é compartilhada |
| Todos os lugares | `app-score-picker` só é usado no boletim da escrita; `app-linha-da-nota` na anotação (não muda: tudo em `:host(.quebra)`) e na análise; a leitura com e sem sumário, a dupla, o lado a lado, a música (vinil), o livro (páginas), o mural sem dificuldade |
| Performance | só CSS e um método; nada novo por ficha no mural |
| Pauta | não existe mais (09/dez) |
| Impeccable | crítica no começo (25/40); de novo no fim |
| Uma por vez | rodadas abaixo, cada uma com `/code-review medium`, commit e push |
| Fim | `/code-review high`, a suíte uma vez, a build, a fumaça (`smoke-analise.mjs`) |

## As rodadas

- **D9. O desenho do dono (15/dez, no Paint, sobre a foto da R2: "Odiei como está… Implemente-a e refine-a").** Escrevendo:
  a linha das etiquetas logo embaixo da fita, na largura toda; a capa com o boletim ao lado (no lugar das fileiras da D6);
  embaixo da capa, quem fez e o ano, com o canhoto e as caveiras à direita, embaixo do boletim; e os bônus, com o Bônus,
  na largura toda. O julgamento some como caixa e cada pedaço vai à sua vaga. No celular, o boletim não cabe ao lado da
  capa: ali ficam quem fez, o ano e o julgamento, e o boletim vai embaixo dos bônus.
- **D10. O seletor das notas na mão limpa** (o dono, 15/dez: "Use a nova linguagem de design do sistema. Leia o
  design.md"). É maquinaria: números em Barlow, quietos, a escolhida na lavagem de 14% da tinta (o `segmento`), o peso
  mudado na mesma lavagem, reto e sem sombra, e o foco no anel `--focus`. Sai o pincel e o círculo de caneta vermelha (que
  ficam no boletim lido, que é conteúdo).

- **R1. A cabeça da escrita e a análise sem o sumário** (D1, D2, D3, D4, D7, D8). No celular, o julgamento ao lado da capa
  (o canhoto aperta para o ícone do veredito quando a palavra não cabe, o `fit` da ficha) e a linha embaixo. Testes: a linha da análise sem Dificuldade; as caveiras abrem a parte
  e o foco volta; a capa abre a Capa; a busca colada.
- **R2. O julgamento numa faixa** (D5).
- **R3. O desenho do dono e a mão limpa** (D9, D10; a D6 saiu pelo desenho).
- ~~R4~~: a D7 entrou na R1 (o pedido do dono veio no meio dela).
- **Fim.** Fotos (PC, 965px, celular; claro e escuro; leitura, escrita, nova, música), a crítica do Impeccable,
  `/code-review high`, a suíte, a build, a fumaça.

Cada rodada: os specs tocados, as fotos dela, `/code-review medium`, BUILD + 1, a novidade (ajustes do dia), commit e push.
