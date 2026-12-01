# Investir e resgatar nos Gastos

Pedido do dono (01/dez/2026, cartão "Adicionar investir e resgatar investimento no tracker de gastos"): duas categorias
novas, **Investimento** (uma saída, mas boa) e **Resgate** (uma entrada, mas ruim), tratadas de um jeito próprio no mês a
mês. No desenho dele: a parte investida da coluna em azul listrado, embaixo; o que entrou por resgate em vermelho, por
cima da faixa verde do que entrou. "Pode mudar a ideia, a exibição, as cores. Mas quero que dê pra ver isso."

Impeccable `shape` no começo (sem rodada de escolha: a estrutura é minha), crítica no fim; uma rodada por vez, cada uma
com /code-review medium; /code-review high no fim.

## O que muda (modo Operate)

O mês a mês responde "gastei mais do que recebi?". Com as duas categorias, a resposta honesta é outra:

- **Investir não é gastar.** A coluna continua do tamanho do que saiu (o saldo é o mesmo), mas o pedaço investido fica
  embaixo, à parte, numa hachura azul: dá para ver quanto da coluna foi dinheiro guardado.
- **Resgatar não é ganhar.** A faixa verde vai só até o que entrou de verdade, com o risco verde onde chegou; o resgate
  continua a faixa num rosado, com um risco vermelho no alto. A coluna que passa do risco verde gastou mais do que
  recebeu; se ela fica abaixo do vermelho, foi o resgate que cobriu.

Coluna, de baixo para cima: **investido** (hachura azul) · fixos e parcelas (kraft escuro, sem o investido) · uma vez
(kraft claro). As três partes somam o que saiu; nada é contado duas vezes (um investimento todo mês é investido, não
"fixo").

Cores: o azul é a `--caneta-azul` do site (a caneta do colega, o Indispensável), em listras de 45° sobre um azul claro,
como a hachura vermelha da falha no Uso das APIs (`dias.ts`): a mesma receita vira o mixin `gk.hachura` e as duas usam.
O resgate é o `--red-deep` do saldo negativo: rosado a 13% (a mesma força da faixa verde) e o risco de 2.5px.

Legenda: "investido" e "resgate" só aparecem quando há. Dica (passar o mouse): "entrou R$ X · resgate R$ Y · investiu
R$ Z · saldo R$ W", sem frases. O nome da coluna para o leitor de tela diz o mesmo.

Só com entradas na tela (o filtro tirou as saídas), a coluna é o que entrou e o resgate é o pedaço de cima dela, no
rosado.

## As categorias

- Ids fixos `investimento` (saída, cartolina verde-escura, ícone do gráfico pelo nome) e `resgate` (entrada, vermelha,
  ícone do cofrinho pelo nome: "resgate" entra nos sinônimos dele), nas categorias de sempre (`DEFAULT_CATEGORIES`).
- Não se apagam, como os Outros: o mês a mês as reconhece pelo id, e uma criada de novo teria outro id. Renomear pode.
- Na linha de anotar já funcionam: "tesouro 500 #investimento" (ou #invest), "resgate tesouro 1000". A ajuda (?) ganha
  uma linha.

## Condições do dono → como cumpre

| Condição | Como |
| --- | --- |
| Estética e uso intuitivo | o desenho dele (azul embaixo, vermelho em cima da faixa), com as tintas do site; legenda só quando há |
| Reaproveitar, sem repetir | `totals` e `spentBy` fazem as contas (com os reembolsos); a hachura vira mixin do kit, usado também pelo Uso das APIs; `isFixedCategory` serve à loja e às configurações |
| Compartilhados / sincronização | Gastos são de uma conta só, sem compartilhar. Categorias novas nascem com a data de sempre (`BORN`): a junção entre aparelhos e o "nada mudado" (`spendingToSync`) continuam iguais; sem SYNC_SCHEMA novo |
| Várias telas | `app-spending-columns` está no Saldo do mês (`compact`) e no dos vários meses: testar os dois, no computador e no celular; as categorias aparecem na fita, no editor, nos filtros, no Para onde foi, na engrenagem e na API (envelopes) |
| Impeccable | `shape` agora; crítica no fim |
| Uma por vez | rodada 1 (categorias e contas), rodada 2 (o gráfico), cada uma com /code-review medium |
| Fim | /code-review high |

## Rodadas

1. **As categorias e as contas.** `INVESTMENT` e `REDEMPTION` em core/spending.ts, nas de sempre; `isFixedCategory`
   (loja e engrenagem); `redeemed` em `totals`; em `periodMonths`, `invested` e o `planned` sem o investido; "resgate"
   nos sinônimos do cofrinho; a linha na ajuda. Testes: as contas (com reembolso), não apagar, a ajuda lida de verdade.
2. **O mês a mês.** As marcas na coluna e na faixa, a legenda, a dica e o nome; o mixin `hachura` (o Uso das APIs igual
   ao de antes). Testes de componente; fotos 2x das duas vistas, computador e celular. DESIGN.md.

Fechamento: crítica do Impeccable, /code-review high, Novidades (entrada de ajustes de hoje), BUILD, build de produção,
suítes, commit e push.
