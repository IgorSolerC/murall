# Gastos enxuto: menos gráficos, sem frases

Pedido do dono (30/nov/2026, cartão "Remover textos que poluem os gráficos do painel de gastos"): tirar as frases que
explicam o que o gráfico já mostra, repensar a tela ("muito poluída de gráficos e vira uma bagunça"), simplificar
(os envelopes não precisam mostrar cada um com o seu valor) e unir o que fala do mesmo assunto.

Impeccable `distill` no começo, crítica no fim; uma rodada por vez, cada uma com /code-review medium; /code-review high
no fim.

## A crítica de hoje (modo Operate)

A tela responde a três perguntas: **quanto sobra**, **para onde foi** e **o que ainda vem**. Hoje são oito peças.

1. **Quatro peças dividem o mesmo total.** Como saiu, Precisava?, Por pessoa e Envelopes partem o mesmo "Saiu", cada uma
   com a sua anatomia (régua em cima, régua ao lado, barrinha, envelope). É a maior fonte de bagunça.
2. **O mesmo número duas vezes.** Parcelado (Pagamento) = Parcelas (Jeito), linha a linha. O ponto mais baixo do saldo
   repete o saldo quando é o último dia. A régua da Quantidade repete a coluna "N gastos".
3. **Duas peças sobre o saldo.** Saldo do mês e Mês a mês; e o mês a mês existe em dois desenhos (faixas no mês, colunas
   nos vários meses).
4. **Frases que leem o gráfico em voz alta**: oito delas (ver a tabela).
5. **Envelopes** ocupam um terço da coluna para dizer "categoria e valor", que uma linha diz.

## A tela nova

**Mês, 8 peças → 4:** a fita · **Saldo** (com o mês a mês) · **Para onde foi** · **Parcelas**.
**Vários meses, 8 → 5:** **Saldo** (largo, com as colunas) · Categorias mês a mês · Maiores gastos · **Para onde foi** ·
**Parcelas**.

| Hoje | Vira |
| --- | --- |
| Saldo: "Dá R$ X por dia até o fim do mês (N dias)." | terceiro número: POR DIA R$ X |
| Saldo: "Saiu R$ X a menos que em outubro (−45%)…" | sai; as colunas embaixo mostram |
| Saldo: "Repetiu: Mercado 2× (R$ 113)." | sai (a fita mostra) |
| Saldo: legenda "saldo dia a dia" e a nota do ponto mais baixo quando é o último dia | saem |
| Mês a mês (faixas) | as colunas dos vários meses, pequenas, dentro do Saldo |
| Resumo do período: três frases (média, mês maior e menor, contra o período de antes) | MÉDIA R$ X; o resto as colunas mostram |
| Como saiu: "84% do que saiu já estava marcado…" | sai |
| Como saiu: Pagamento + Jeito (6 linhas) | uma divisão de 4, sem repetir: À vista, Pix, Parcelado, Todo mês |
| Precisava?: "R$ X foram luxo ou conforto…", a régua da Quantidade, "N gastos", a nota de como marcar | saem (a ajuda do ? ensina a marcar) |
| Por pessoa: "Cada gasto conta em partes iguais…" | sai |
| Envelopes: a faixa, os envelopes, "+38% do costume", o carimbo | linhas com o selo; o limite vira um fio embaixo da linha, vermelho quando passa |
| Carnês: "Ainda vêm R$ X em parcelas depois deste mês." | TOTAL R$ X ao lado do R$ X/mês |
| Carnês: "FALTAM R$ 210 · ATÉ DEZ" | colunas alinhadas: 3/4 · R$ 210 · dez |

### Para onde foi (a peça nova)

Uma linha por divisão, com o nome e a régua dela, todas à vista (Categoria, Precisava?, Pagamento, Pessoas). A escolhida
fica com o nome a marca-texto, como o "Por dia / Maiores" da fita, e abre embaixo as linhas dela: selo, nome, valor e
parte. Nada some da tela: as quatro proporções ficam sempre à mostra, e só o detalhe é um de cada vez.

- Tocar numa linha filtra a fita, como antes (os mesmos filtros). Passar o mouse nela acende o pedaço dela na régua.
- Categoria e Pessoas: quem tem menos de 5% (dois ou mais) se junta em "Menores N", que abre (a regra do "Outros N"
  do Por pessoa, que o dono já aprovou; com outro nome porque há uma categoria Outros). Nunca some a escolhida nem a que passou do limite.
- "Sem os fixos" vale para a peça inteira. "Ajustar" aparece em Categoria e em Pessoas.
- A divisão escolhida fica guardada neste aparelho (`meu-mural:gastos-divisao:v1`, sai no logout).
- Pagamento filtra os dois grupos de uma vez (À vista = pagamento à vista e Tipo uma vez), porque as quatro fatias não se
  sobrepõem e somam 100%. "Tudo no Pix", fixos inclusive, continua no Filtrar.
- Cor segue a coisa, nunca a posição: a cartolina da categoria, as tintas do Precisava?, os tons do Como saiu; pessoas,
  kraft.

## O que se reaproveita

| Peça | Como entra |
| --- | --- |
| `ui/spending-columns.ts` | as mesmas colunas no Saldo do mês (`compact`); sai `spending-months` |
| `_spending-kit.scss` (`peca`, `linha-escolha`, `selo`, `valor`, `papel-grafico`, `dica`, `eixo-nome`) | tudo |
| `tinta-pequena` com `aria-pressed` (a ordem da fita) | escolher a divisão |
| "Outros N" do Por pessoa | Categoria e Pessoas |
| `core/spending-filter.ts` | o clique de toda linha (um filtro parcial por linha) |
| `spentByCategory/Need/Person`, `spendWays` | as contas, sem mudar |

Saem: `spending-ways`, `spending-needs`, `spending-people`, `spending-envelopes`, `spending-months`,
`spending-period-summary`, e de `core`: `monthStrips`, `repeatsIn`, `usualByCategory`, `usualDelta`, `previousPeriod`,
`addWays` (ninguém mais usa; a API tem as contas dela).

## Condições do dono

| Condição | Como cumpre |
| --- | --- |
| Reaproveitar | a tabela de cima; seis peças viram uma e meia |
| Compartilhados | os Gastos são um mural privado, de uma pessoa só; a visita não os mostra. Nenhum dado muda de forma: nem SYNC_SCHEMA, nem backup, nem API |
| Todos os lugares | mês (hoje, passado, futuro, vazio), 3, 6 e 12 meses; 1500, 900 e 390 px |
| Navegador | a chave nova começa com `meu-mural:`, pelos ajudantes, com teste em `browser-reset.spec.ts` |
| Impeccable | distill aqui, crítica no fim, DESIGN.md |

## Rodadas

1. **Para onde foi**: `core/spending-breakdown.ts` (puro) + `ui/spending-breakdown.ts`; sai das duas vistas o que ele
   substitui. A palavra "envelope" sai dos textos da tela (vira categoria).
2. **Saldo com o mês a mês**: `spending-summary` serve as duas vistas e recebe as colunas dentro.
3. **Parcelas** e os textos que sobraram.
4. Crítica do Impeccable, /code-review high, DESIGN.md.

Cada rodada: testes novos, suíte, build de produção, fotos a 2x (computador e celular), /code-review medium, BUILD,
Novidades, commit e push.

## Segundo pedido (01/dez/2026): o filtro muda tudo

"Quero que os gráficos e totais mudem quando realizar algum filtro", com um indicativo de "relativo ao filtrado" em
cada gráfico incompleto; "todas as linhas de todos os gráficos clicáveis" como filtro (mostra apenas isso); e, com
Shift ou Ctrl, somar a parte clicada ao filtro em vez de substituir.

- **Um filtro só, no lançamento** (`filterEntries`): todas as contas de sempre (totais, dia a dia, mês a mês, categorias,
  parcelas) recebem a lista filtrada. Nenhuma conta nova por gráfico. O reembolso acompanha o gasto dele, e com pessoas
  no filtro cada valor é a parte delas (na fita também, mesmo com duas ou mais).
- **Cada gráfico ignora só o próprio grupo** (como a contagem da cartela de filtros já faz): clicou em Comida, a Categoria
  continua inteira com a Comida acesa, para dar para trocar ou somar outra; o resto da tela vira Comida.
- **Clique** = só isso (de novo, tira). **Ctrl, ⌘ ou Shift + clique** = soma ou tira: dentro do mesmo gráfico vale
  qualquer uma; entre gráficos, todas juntas.
- **Clicáveis:** as linhas e os pedaços das réguas do Para onde foi, as Parcelas, as linhas da tabela de categorias, os
  Maiores gastos e o Entrou/Saiu do Saldo. A coluna de um mês continua abrindo o mês.
- **"Relativo ao filtrado ×":** a etiqueta amarela colada na borda de cima da peça (não empurra nada), o amarelo do
  "Filtrada ×" da fita; o X limpa.
- **Saldo filtrado:** só com saídas, o número é SAIU (preto, sem o duplo risco vermelho) e "12% de R$ 4.635,73".
- **Pagamento** vira um grupo só, com as quatro fatias (À vista, Pix, Parcelado, Todo mês), na peça e na cartela.
- Os filtros (e a cartela) valem também em 3, 6 e 12 meses.

## Terceiro pedido (01/dez/2026): a engrenagem

"Uma engrenagem de configuração, para configurações do tracker de gasto no geral. A primeira é a DATA DE INÍCIO… deixar
de mostrar os meses anteriores a este. Use como base as configs do mural de anotações."

- A engrenagem da pasta, no fim, como a do mural; a folha é a mesma (`_config-folha.scss`, tirada de `mural-config.scss`
  e usada pelas duas), com o índice: **Geral**, **Categorias** e **Pessoas** (as duas folhas que existiam viraram partes;
  o "Ajustar" das peças abre na dele).
- **Data de início:** um dia; os meses antes do mês dele não aparecem (as setas param, o endereço e os vários meses
  também). Nada é apagado; parcelas e fixos de antes seguem contando nos meses que aparecem. Um lançamento novo que caia
  antes avisa.
- Guardada no livro (`settings`, com a hora), junta pela mais nova e vai na conta com os Gastos; um livro sem ela tem a
  mesma impressão de antes (não precisa de SYNC_SCHEMA novo: a build trava o site velho, ver a 66).

## Quarto pedido (01/dez/2026): o mês a mês

"É difícil de ler, amassado, não gosto da linha branca dividindo o à vista do fixo. Amo a ideia dele, mas dá pra
melhorar."

- **Amassado:** a peça era baixa (116px), e uma entrada alta num mês mandava na escala. Agora 156px, e quem manda é o que
  saiu: a entrada até 1,3× a maior saída cabe; além disso, a faixa some no alto do papel (o número exato fica na dica).
- **Difícil de ler:** os números ficavam por cima das colunas, batendo no risco e na borda. Agora numa linha embaixo,
  alinhados, com o mês.
- **O que entrou** era um risco vermelho, quando o Entrou é verde no resto da peça. Virou uma faixa verde-clara atrás da
  coluna, com a beira de tinta: a coluna que passa dela gastou mais do que recebeu.
- **A linha branca** saiu: os dois tons de kraft se encostam.
