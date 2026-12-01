# Guardado: o dinheiro investido nos Gastos

Pedido do dono (01/dez/2026, "Módulo de investimentos no tracker de gastos"): saber, por alto, quanto dinheiro tem
guardado. Todo lançamento de **Investimento** soma, todo **Resgate** tira; dá para acertar o valor à mão quando quiser
(um investimento que rendeu muito, ou o que já estava investido antes do site, que não é de mês nenhum). Uma taxa de
rendimento ao mês faz o valor crescer; um gráfico mostra quanto havia em cada mês e prevê os meses e anos que vêm,
com uma quantia hipotética posta todo mês.

"Uma vaga sensação de quanto dinheiro eu tenho guardado, e não uma conta exata." Tudo nesta peça é estimativa, e ela
diz isso com o "≈", não com frases.

Impeccable `shape` no começo (este plano; sem rodada de escolha: a estrutura é minha), crítica no fim; uma rodada por
vez, cada uma com /code-review medium; /code-review high no fim. **Nenhum código antes de o dono aprovar este plano.**

## Investir e resgatar nos totais (pedido de 01/dez, depois do plano)

O mês a mês já mostra o gasto sem o investido (24b9272f, BUILD 1195, da outra sessão). O dono pediu para tirar o
investido também da média e do Saiu do Saldo, **com uma opção na engrenagem**: os gastos sempre 100% reais, ou
investimento sem contar como gasto e resgate sem contar como entrada.

- **Engrenagem › Geral**, uma linha nova "Investimentos nos totais", com o seletor de duas opções das configurações
  do mural (`kit.segmentos`/`kit.segmento`, como "Ordem das abas"): **À parte** (o padrão) e **100% reais**.
- **À parte:** os lançamentos de Investimento e de Resgate (e um reembolso ligado a eles) saem do que soma: Entrou,
  Saiu e Saldo (do mês e do período), o "por dia", o saldo dia a dia, a média, o Para onde foi, a tabela das
  categorias, os Maiores gastos, as Parcelas e o canhoto "sobra" dos Extras. Continuam na fita (são lançamentos), no
  mês a mês (que os desenha à parte, nas listras) e, depois, no Guardado. **Se o filtro escolhe a categoria
  Investimento ou Resgate, ela conta** (filtrou para ver justamente isso).
- **100% reais:** tudo como era antes de hoje; no mês a mês, o número embaixo da coluna volta a ser o que saiu, sem o
  `*` (a linha do investido embaixo dele continua).
- **Um lugar só:** `withoutSavings(entries, keep)` em `core/spending.ts` tira os dois do livro, e a página passa a ter
  o livro "que conta" (`counting`) ao lado do inteiro: tudo o que soma lê do primeiro; a fita e o mês a mês, do
  segundo. Nenhuma conta muda por dentro.
- **Embaixo do mês a mês, um número só** (pedido no meio da rodada: "não é claro o que ela quer me falar"): o
  saldo do mês, com o sinal, verde ou vermelho, nas duas vistas; à parte, sem investir e resgatar, 100% reais, com
  eles. Saem o gasto com `*`, o investido embaixo dele e o saldo pequeno.
- **A dica do mouse vira uma conta** (pedido: "amontoado, pequeno e confuso"): o mês por extenso e uma grade de
  nomes e valores alinhados, Entrou, Saiu, o fio, Saldo; o investido e o resgate dentro do que entrou e saiu (100%
  reais, recuados) ou depois do saldo (à parte).
- **Dado:** `SpendingSettings.real?: true` (sem nada: à parte), no `settings` do livro, que vai na conta; a opção se
  junta pela hora dela (`realAt`, achado do /code-review), para não brigar com a data de início; `setStart` passa a manter os outros campos. A API continua com os valores reais (o espelho não muda).
- **Testes:** as contas nos dois modos (com reembolso de um investimento e com o filtro na categoria), a página
  (Saldo, média e Para onde foi mudam; o mês a mês perde o `*`), a engrenagem (escolher grava e vale na hora), a junção
  com e sem o campo, e trocar a data de início sem perder a opção.

## A peça (modo Operate)

Uma peça nova na colagem dos Gastos, **Guardado**, logo depois do Saldo, nas duas vistas (mês e vários meses). Ela
responde a duas perguntas: **quanto tenho** e **quanto vou ter**.

```
GUARDADO                                                          [Acertar]
≈ R$ 52.300          RENDE ≈ R$ 520/mês

   ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╱┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄
  ╱▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│ hoje
 jun                   dez                                           dez 2031

Rende [ 1,0 ]% ao mês ≈ 12,7% ao ano    + [ R$ 500 ] por mês
[6 meses] [1 ano] [2 anos] [5 anos] [10 anos]
EM 5 ANOS ≈ R$ 136.400 · APORTADO R$ 82.300 · RENDEU R$ 54.100
```

- **O número grande** é o guardado de hoje (≈, em reais inteiros). Ao lado, **RENDE ≈ R$ X/mês** (o guardado vezes a
  taxa). Com o mês aberto no futuro, o número é o daquele mês na previsão, com o nome **PREVISTO**, como o "Saldo
  previsto".
- **A curva:** um ponto por mês. Até o mês de hoje, a linha cheia com a área embaixo nas listras verdes do investido
  (as mesmas do mês a mês: investir é bom e é verde em toda a página). Depois de hoje, a previsão: a mesma linha,
  tracejada, sem área. O traço de "hoje" é o do saldo dia a dia. Um eixo de tempo só, honesto: com 10 anos de previsão
  o passado fica estreito, e está certo assim.
- **Os acertos** são pontinhos na linha (o miolo do papel com a borda de tinta), no mês em que foram feitos.
- **Passar o mouse** (ou tocar) num mês: a mira e a dica do saldo dia a dia, "dez/26 R$ 52.300 · investiu R$ 500 ·
  resgate R$ 1.000 · acerto R$ 40.000"; na previsão, "dez/31 R$ 136.400 · aportado R$ 82.300 · rendeu R$ 54.100".
  Só números. Tocar num mês do passado abre o mês, como as colunas do mês a mês.
- **Os botões, embaixo** (a régua da peça, como o "Sem os fixos" e o "Ajustar" das outras):
  - **Rende [__]% ao mês**, com "≈ X% ao ano" ao lado (quem pensa em CDI pensa ao ano). Vale para o passado e para a
    previsão: é uma taxa só, como no pedido.
  - **+ [R$ __] por mês**: o aporte hipotético, só da previsão. Começa no que o livro já investe todo mês (os fixos de
    Investimento do mês de hoje), ou vazio.
  - **O horizonte**: 6 meses, 1, 2, 5 e 10 anos, com a `tinta-pequena` de `aria-pressed` (a do "Por dia / Maiores" da
    fita).
  - Embaixo de tudo, os três números do fim da previsão: **EM 5 ANOS**, **APORTADO**, **RENDEU**.
- **Acertar** (no canto, um botão de tinta com o lápis) abre a engrenagem na parte nova **Guardado** (ver abaixo), com o
  campo do valor já em foco.

### As contas (estimativa, e de propósito simples)

- **Um mês fecha assim:** guardado do mês de antes × (1 + taxa) + o que foi investido no mês − o que foi resgatado. O
  aporte não rende no mês em que entra (conservador, e mais fácil de conferir de cabeça).
- **Um acerto manda.** No mês dele, o guardado é o valor do acerto mais o que foi investido e menos o que foi resgatado
  **depois** do dia dele (o do mesmo dia já está no valor que a pessoa viu na corretora). Sem rendimento nesse mês. Dois
  acertos no mesmo mês: vale o do dia mais tarde.
- **Investido e resgatado** são os do livro inteiro, pelas contas de sempre (`spentBy`/`totals`, com os reembolsos),
  parcelas e fixos incluídos, cada um no mês da linha dele. Até o mês de hoje inteiro (um fixo do dia 20 já conta no
  dia 5: é por alto).
- **Nunca abaixo de zero:** resgatar mais do que havia deixa o guardado em zero.
- **A previsão** começa no guardado de hoje: cada mês, × (1 + taxa) + o aporte hipotético. **Aportado** = guardado de
  hoje + meses × aporte; **rendeu** = o resto. Ela não soma os fixos de Investimento que o livro prevê (eles já estão no
  aporte de partida; somar os dois contaria duas vezes).
- **Data de início:** a curva começa no mês dela (ou no primeiro mês com guardado, o que vier depois); o que veio antes
  continua contando no valor, como as parcelas e os fixos.
- **Filtros não mudam o Guardado.** É o saldo do livro inteiro, não um pedaço do que saiu: filtrar por Comida não tem
  o que dizer sobre ele. Por isso a peça não leva a etiqueta "Relativo ao filtrado" (a exceção à regra de toda peça
  nova ler de `filterEntries`, escrita no comentário da peça e no DESIGN.md).

### Quando aparece

- Com qualquer lançamento de Investimento ou Resgate, ou um acerto. Sem nada disso, a peça não aparece (nada de peça
  vazia); o caminho para quem já tinha dinheiro investido é a engrenagem (Guardado) e a ajuda (?), que ganha uma linha:
  "**tesouro 500 #investimento** soma ao guardado; o valor de verdade se acerta na engrenagem".
- Sem taxa (vazia ou 0), a curva é só o que entrou e saiu, e a previsão é uma reta (com aporte) ou plana.

## A engrenagem: a parte Guardado

Uma entrada nova no índice (`SECTIONS` de `ui/spending-config.ts`): **Guardado** — "O valor de verdade, quando quiser".

- **Quanto tem hoje**: o valor (R$, o campo de dinheiro dos limites das categorias, `moneyInput`/`parseMoney`) e o
  dia (o campo de dia da data de início, começa em hoje), e **Acertar**.
- Embaixo, os acertos feitos, o mais novo primeiro: dia e valor, cada um com o X de apagar (com Desfazer, como os
  outros apagados dos Gastos). Editar é apagar e acertar de novo: são poucos.
- Um acerto antes da data de início vale (é o "já tinha antes do site").

## Os dados

| Dado | Onde | Junção entre aparelhos |
| --- | --- | --- |
| Os acertos (`id`, dia, valor, `at`) | `SpendingState.acertos`, no livro (`meu-mural:gastos:v1`) | um a um, o mais novo ganha; apagado fica apagado (`removed`), como os lançamentos |
| A taxa e o aporte hipotético | `SpendingState.guardado` (`{ taxa?, aporte?, at }`), no livro | o mais novo ganha, **com a hora dele** (não dentro de `settings`: mudar a taxa num aparelho e a data de início no outro não pode perder uma das duas) |
| O horizonte da previsão | `meu-mural:gastos-horizonte:v1`, só neste aparelho (como a divisão do Para onde foi) | não vai; sai no logout |

- **Taxa** em centésimos de ponto percentual (1,05% → 105), de 0 a 100% ao mês; aporte em centavos, até `AMOUNT_MAX`.
- **Sincronização:** acertos e `guardado` entram em `sanitizeSpending`, `mergeSpending` e `spendingToSync` (um livro só
  com um acerto já vai para a conta) e contam como conteúdo em `localHasContent` (`core/cloud-sync.ts`): entrar na
  conta com um acerto de ninguém pergunta antes, como pede o CLAUDE.md. Um livro sem os dois tem a mesma impressão de
  antes; sem SYNC_SCHEMA novo (a build trava o site velho, como na data de início).
- **Logout:** os dois moram na chave do livro, que a limpeza já apaga; o horizonte é chave nova com `meu-mural:`,
  gravada por `writeText`, com teste em `browser-reset.spec.ts`.
- **Backup e API:** os Gastos não vão no backup JSON nem na visita (mural privado). A API e o MCP não veem o Guardado
  nesta tarefa (fica para um pedido próprio, se ele quiser perguntar "quanto tenho guardado?" pelo Claude).

## O que se reaproveita

| Peça | Como entra |
| --- | --- |
| O gráfico do saldo dia a dia (`ui/spending-summary.ts`: SVG, área, linha, mira, dica, traço de hoje, eixo) | sai para uma peça só, `ui/spending-curve.ts`, usada pelo Saldo (dia a dia) e pelo Guardado (mês a mês + previsão tracejada). **O Saldo fica idêntico** (aparência congelada: fotos antes e depois, iguais pixel a pixel) |
| As listras verdes do investido (`gk.hachura`, as tintas da versão 8 do mês a mês) | a área do guardado |
| `_spending-kit.scss` (`peca`, `peca-titulo`, `valor`, `tinta-pequena`, `dica`, `eixo-nome`, `papel-grafico`) | tudo da peça |
| `spentBy`, `totals`, `rowsIn`, `periodMonths` (`invested`, `redeemed`) | as contas de cada mês; nenhuma conta nova de "quanto saiu" |
| `moneyInput`/`parseMoney`, o campo de dia da data de início | os campos do acerto e do aporte |
| A folha da engrenagem (`_config-folha.scss`, índice `SECTIONS`) | a parte Guardado |
| O "Ajustar" das peças, que abre a engrenagem na parte dela | o Acertar |
| O `go` das colunas do mês a mês | tocar num mês do passado |

Novo de verdade: só `core/guardado.ts` (as contas puras: a série do passado e a da previsão) e `ui/spending-saved.ts`
(a peça).

## Condições do dono → como cumpre

| Condição | Como |
| --- | --- |
| Estética e uso intuitivo | uma peça com dois números, uma curva e três botões; as tintas e as listras que a página já usa para investir; sem frases, só números e o "≈" |
| Reaproveitar, sem repetir | a tabela de cima; o gráfico do Saldo vira peça e serve aos dois |
| Compartilhados / sincronização | os Gastos são de uma pessoa só, sem compartilhar e fora da visita. Entre os aparelhos dela: acertos um a um com `removed`, taxa e aporte com hora própria; testes de junção nos dois sentidos e com um livro velho (sem os campos) |
| Várias telas | `spending-curve` no Saldo do mês (hoje, passado, futuro) e no Saldo do período; a peça Guardado no mês (hoje, passado, futuro, sem investimento) e em 3, 6 e 12 meses; 1500, 900 e 390 px; a engrenagem com a parte nova nas duas vistas |
| Impeccable | `shape` (este plano) agora; crítica no fim; DESIGN.md |
| Uma por vez | as sete rodadas abaixo, cada uma com /code-review medium antes da próxima |
| Fim | /code-review high e correções |
| Logout | chave do livro já limpa; a chave do horizonte com teste em `browser-reset.spec.ts` |

## Rodadas

1. **Investir e resgatar nos totais** (a seção de cima): `withoutSavings`, `settings.real`, a página com o livro que
   conta, o `*` do mês a mês só à parte, a linha na engrenagem, o canhoto dos Extras.
2. **Os dados e as contas do Guardado** (sem tela). `acertos` e `guardado` no livro (sanitize, merge, `spendingToSync`,
   `localHasContent`); `core/guardado.ts`: a série do passado (com acertos, taxa, zero no piso, data de início) e a da
   previsão (aportado e rendeu). Testes: as contas com e sem taxa, acerto no meio do mês e no mesmo dia de um aporte,
   dois acertos no mês, resgate maior que o guardado, parcelas e fixos de investimento, reembolso de um investimento,
   junção nos dois sentidos, livro velho sem os campos, logout.
3. **A curva vira peça.** `ui/spending-curve.ts` saído do Saldo, sem mudar nada nele: os testes do Saldo passam como
   estão e as fotos 2x antes/depois são iguais (mês de hoje, passado, saldo negativo, só saídas).
4. **A peça Guardado.** Os números, a curva com o passado e a previsão tracejada, os acertos na linha, a dica, tocar
   para abrir o mês, a taxa, o aporte e o horizonte (a chave local); nas duas vistas da colagem. Testes de componente;
   fotos 2x no computador e no celular (com o caso DONO de `.angular/gastos-distill/pecas2.mjs` e um livro que só tem
   acerto).
5. **Acertar.** A parte Guardado da engrenagem, o botão da peça que abre nela, apagar com Desfazer; a linha na ajuda
   (?). Testes: acertar muda o número na hora, apagar volta, o campo aceita "52.300" e "52300,50".
6. **Reembolso de fixos e parcelas** (a seção de baixo).
7. **Fechamento.** Crítica do Impeccable sobre a página inteira, /code-review high e correções, DESIGN.md (seção
   "Guardado"), memória.

Cada rodada: testes novos, suíte, build de produção, BUILD, Novidades (a entrada de ajustes de hoje, id novo),
commit e push.

## Reembolso de fixos e parcelas (pedido de 01/dez, durante a rodada 1)

"Fazer com que seja possível realizar reembolsos de itens que são recorrentes mensalmente": hoje a lista "É a volta de
um gasto?" do editor (`refundable` em `ui/spending-editor.ts`) pula de propósito os fixos e as parcelas
(`r.fixed || r.part`). O porquê: o reembolso aponta para o lançamento (`refundOf`), e um fixo é um lançamento só para
todos os meses; o "Voltou" apareceria em todo mês dele, e o mapa `refundsByExpense` (que também pula a entrada que é
um fixo ou parcelada) somaria tudo num número só.

- **Aponta para o mês:** o reembolso de um fixo ou de uma parcela guarda também o mês da linha que ele devolve
  (`refundMonth: 'AAAA-MM'`, só nesses; o de um gasto de uma vez fica como é hoje). O Netflix de novembro que voltou
  é o Netflix de novembro, e só ele mostra o "Voltou".
- **A lista:** as linhas dos três meses de sempre, agora com os fixos e as parcelas, cada mês uma opção: "Netflix ·
  R$ 55,90 (05/11) · todo mês" e "Violão 3/10 · R$ 139,90 (12/11)". O que já está escolhido continua aparecendo mesmo
  fora dos três meses (hoje um reembolso antigo some da lista e a escolha não aparece).
- **As contas não mudam:** `totals`, `spentBy` e o mês a mês já descontam o reembolso na categoria do gasto, no mês do
  próprio reembolso. Mudam só os lugares que leem "quanto voltou deste gasto": `refundsByExpense` passa a ter a chave
  do mês para os que repetem (`id` ou `id@AAAA-MM`), e a fita e os Maiores gastos leem a da linha deles.
- **Os outros caminhos:** o filtro "reembolso" e o filtro por lançamento seguem o gasto pelo `refundOf`, sem mudar; o
  Guardado (rodada 2) já desconta o reembolso de um investimento no mês dele. A API continua lendo e escrevendo
  `reembolso_de`; sem o mês, um reembolso de fixo criado pela API conta no mês dele, como hoje.
- **Dado:** campo novo opcional na entrada; livro sem ele igual, sem SYNC_SCHEMA novo (como a data de início).
- **Testes:** a lista com fixos e parcelas (e a escolha antiga fora dos três meses), o "Voltou" só no mês certo, a
  conta de um mês com o reembolso de um fixo, o campo que some ao trocar para saída, a junção.

## Decidi sem perguntar (é só dizer se quiser outro)

1. **A taxa vale também para o passado**, entre um acerto e outro. Sem isso, o "quanto eu tinha em cada mês" seria só a
   soma dos aportes e ficaria cada vez mais longe do real; o acerto corrige quando ele quiser.
2. **A previsão usa só o aporte hipotético**, não os fixos de Investimento que o livro prevê; o aporte começa preenchido
   com eles.
3. **O Guardado não muda com os filtros** e não aparece sem investimento, resgate ou acerto.
4. **O nome é "Guardado"** (a palavra do pedido: "quanto dinheiro eu tenho guardado"); a categoria continua
   "Investimento".
5. **Fora desta tarefa:** a API e o MCP, a taxa diferente por investimento (renda fixa × variável) e mover em lote as
   entradas antigas de uma categoria própria "Investimento" para a de sempre (o que ficou em aberto na tarefa de
   Investir e resgatar).
