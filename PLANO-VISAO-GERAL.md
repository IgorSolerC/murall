# Visão geral dos Gastos e o Guardado repensado

Pedido do dono (01/dez/2026, com duas fotos): (1) unir as abas 3, 6 e 12 meses numa só, **Visão geral**; (2) um filtro de
meses nela, para ver o intervalo que quiser; (3) o Guardado sai da vista do mês, onde fica no máximo "Guardado 7.435,
rende 74/mês"; (4) a taxa de rendimento **fica salva e soma sozinha ao guardado todo mês**; (5) a peça "é confusa, é
feia e tem muitos botões. Repense com bastante amor".

Impeccable `shape` (este plano), sem rodada de escolha (a estrutura é minha). Uma rodada por vez, cada uma com testes,
`/code-review medium`, build, BUILD, Novidades, commit e push. No fim: crítica do Impeccable e `/code-review high`.

## 1. A aba e o intervalo

Duas divisórias: **Mês** e **Visão geral**. Na Visão geral, o nome do período na pasta ("Jul a dez de 2026") vira um
botão que abre, embaixo da pasta (onde abre a cartela do Filtrar, uma por vez), o **planner**:

```
 [3 meses] [6 meses] [12 meses] [Este ano] [Tudo]
 2025   ago  set  out  nov  dez
 2026   jan  fev ▓mar▓▓abr▓▓mai▓ jun  jul …
 2027   jan  fev …                              (os que vêm, apagados: previstos)
```

- **Tudo à vista**: uma linha por ano, doze meses cada (no celular, 6 por linha), do primeiro mês com lançamento até o fim
  do ano que vem. O intervalo é uma passada de marca-texto, contínua.
- **Escolher**: arrastar de um mês a outro, ou tocar no primeiro e depois no último (o mesmo duas vezes: só ele). Passar
  o mouse antes do segundo mostra o intervalo; Esc desiste. No teclado, as setas andam pelos meses (um ponto de parada).
- **Os prontos** rolam com o tempo (6 meses é sempre até hoje) e o último fica lembrado neste aparelho
  (`meu-mural:gastos-periodo:v1`, sai no logout). O intervalo escolhido à mão mora no endereço (`?vista=geral&de=&ate=`),
  e Voltar volta. As setas da pasta andam um mês, com o mesmo tamanho; "Até hoje" traz o fim para este mês.
- Os endereços de antes (`?vista=3|6|12`) continuam abrindo. Teclas: M, V (Visão geral), e 3, 6 e 1 abrem com o pronto.
- Com mais de 12 meses, o mês a mês fica denso: a inicial de cada mês, o ano embaixo de janeiro, e os números na dica.
- Marcado, na Visão geral, é o mês de hoje (não há mês aberto). As Parcelas são as do fim do intervalo, como eram.

## 2. O rendimento salvo, que soma sozinho

Hoje há uma taxa só, e mudá-la reescreve o passado inteiro. Passa a ter **história**: `SpendingState.taxas`, uma por
começo de validade (`id`, `from` 'AAAA-MM' ou '' = desde sempre, `taxa`, `at`).

- **Virou o mês, rendeu**: no dia 1º entra o rendimento do que havia no fim do mês de antes, pela taxa daquele mês.
- **Mudar a taxa vale da próxima virada em diante; o que já rendeu fica.** A primeira vale desde sempre. Corrigir no
  mesmo mês em que pôs corrige (não nasce outra); voltar à de antes no mesmo mês apaga a que nasceu.
- **Dado de antes**: `guardado.taxa` vira a taxa de base ao ler (`sanitizeSpending`), sem perder a hora; idempotente.
- **Entre aparelhos**: uma a uma, a mais nova ganha, o apagado fica apagado (`removed`), como os acertos. O id sai do mês
  (`taxa-2027-01`): dois aparelhos que mudam no mesmo mês caem na mesma. A build já trava o site velho.
- **Onde se muda**: engrenagem › Guardado › **Rendimento ao mês** (antes do acerto), com a do ano, quanto entra na
  próxima virada e, com mais de uma, a lista delas (apagar com Desfazer). Não se mexe mais nela em cima do gráfico.
- Cada mês do Guardado passa a dizer o que rendeu (`yielded`) e o que o acerto mudou (`adjusted`): guardado do começo +
  investiu − resgatou + rendeu ± acertos = o do fim.

## 3. No mês: uma tirinha

Uma tira de papel de uma linha depois do Saldo: **Guardado ≈ R$ 7.348 · Rende ≈ R$ 73/mês**. Nada além. Tocar nela abre a
Visão geral. Sem investimento, resgate ou acerto, não aparece.

## 4. A peça na Visão geral

Larga (duas colunas), com um botão só. Responde, nesta ordem: quanto tenho, como cheguei aqui, aonde vou chegar.

```
GUARDADO                                                          [✎ Ajustar]
≈ R$ 7.348     RENDE 1% AO MÊS    EM 1º DE JAN + R$ 73

JUL A DEZ DE 2026                    PONDO R$ 1.000 POR MÊS
10 mil ┈┈┈┈┈┈┈┈┈┈┈┈┈                                        246 mil
 5 mil ┈┈┈┈┈┈┈╱▒▒▒▒▒                                  95 mil  ▓▓
         ╱▒▒▒▒▒▒▒▒▒▒                 7 mil  14  21   36   ▒▒   ▒▒
jul ago set out nov dez              hoje 6 meses 1 ano 2 anos 5 anos 10 anos
INVESTIU   RESGATE   RENDEU          ▒ posto  ▓ rendeu
```

- **À esquerda, o que houve**, nos meses do filtro: a curva de sempre (listras do investido), agora com os valores no
  papel e os meses embaixo, sem previsão esmagando o passado; embaixo, o que foi investido, resgatado, o que rendeu e os
  acertos do intervalo. Tocar num mês o abre.
- **À direita, o que vem**: todos os horizontes de uma vez, em colunas (o que você pôs em listras, o que rendeu em verde
  cheio por cima), cada uma com o valor escrito. Saem os cinco botões.
- **Uma lacuna só para brincar de "e se"**: "Pondo R$ 1.000 por mês" é um texto com o valor sublinhado a lápis; tocar
  nele edita, e as colunas crescem. Vazio volta ao que o livro já investe.
- **A taxa e o valor de verdade** são ajustes: moram no Ajustar (a engrenagem). Sem taxa, no lugar dela fica o convite
  "Pôr quanto rende", que abre lá.
- Saem: o horizonte guardado, a previsão tracejada da curva (a curva fica mais simples), o "previsto" do mês futuro.

## O que se reaproveita

`spending-curve` (ganha a escala e os nomes do eixo, opcionais: **o Saldo fica idêntico**), `gk.saldo/numero/contas/
dica-ficha/papel-grafico/listras-investido/tinta-pequena`, `kit.cartela` e as teclas da pasta, a engrenagem e
`spending-lists.scss`, `periodMonths` e as contas do período, o Desfazer dos acertos. Novos: `ui/spending-planner.ts`,
`ui/spending-forecast.ts`, `ui/spending-saved-line.ts`.

## Condições → como cumpre

| Condição | Como |
| --- | --- |
| Estética e uso intuitivo | o intervalo se pinta no planner; o Guardado com um botão e uma lacuna, tudo à vista |
| Reaproveitar | a lista de cima; nada do Saldo, da tabela ou dos filtros muda por dentro |
| Compartilhados / sincronização | os Gastos são de uma pessoa, fora da visita; `taxas` junta uma a uma, com testes nos dois sentidos e com o livro velho |
| Várias telas | Mês e Visão geral; 1, 6, 12 e 36 meses; passado, hoje e futuro; 1500, 900 e 390 px; sem investimento, só acerto, sem taxa |
| Logout | a taxa mora no livro; a chave do período com teste em `browser-reset.spec.ts` |
| Impeccable, code-review | `shape` agora, crítica no fim; medium por rodada, high no fechamento |

## Rodadas

1. O rendimento salvo (dados, contas, engrenagem).
2. A Visão geral e o planner (com o mês a mês denso).
3. A tirinha do mês e a peça repensada.
4. Fechamento: crítica, `/code-review high`, DESIGN.md, memória.
