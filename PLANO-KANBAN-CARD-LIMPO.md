# Card do Kanban limpo: tags, importância, observação e dependências

Pedido do dono em 14/dez/2026 (cartão "Melhorar estética dos cards do kanban", Dev Murall): as informações de tag,
importância, observação e dependências "são mostradas de forma extremamente feia… muito poluído, gasta espaço
desnecessário, e vai completamente contra a nova filosofia de design". Repensar por inteiro.

Crítica do Impeccable no começo: 18/32 (`.impeccable/critique/2026-12-14T22-27-45Z__src-app-ui-kanban-note-ts.md`).
Fotos de antes: `.angular/kanban-limpo/antes/` (script `.angular/kanban-limpo/fotos.mjs`).

## O que estava errado

- Cinco materiais num card só (tag kraft com fibra e ilhós, etiqueta de bloco listrada, a mesma para o status, o selo
  listrado das dependências, a fita da finalizada), cada um no seu ângulo (−2°, +1°, +1,5°, as tags ±1,3°).
- O pé pendurado metade fora da ficha; com observação, uma segunda fileira pendurada; 16px de folga na ficha e mais 16px
  na anotação só para ele caber.
- A palavra "MÉDIO" repete os tracinhos; o Crítico é um bloco vermelho, a coisa mais alta do quadro.
- As tintas da importância pintadas direto na cartolina não passam de 3:1 em quase nenhuma (medido: laranja na laranja
  2,7:1, vermelho na vermelha 2,7:1, médio na rosa 2,8:1). Cor de importância no card só dá com um papel por baixo, que é
  o adesivo de novo.
- A observação é uma frase da pessoa, mas saía em caixa alta condensada e cortava no meio da palavra.
- As tags com teto e "+1" (contra a regra do dono: nada de teto/+N).

## A direção (DESIGN.md: "Silhouettes, not textures", "Order over scatter", a mão limpa)

O card fica com uma voz só, a dos Detalhes da leitura, que já mostram esses mesmos dados na mão limpa:

```
Possibilidade de compartilhar grupos…      ← o nome (como era)
🔒 16 DE OUT DE 2026                        ← a linha da data (como era)
“Testes!”                                   ← a observação: a frase, entre aspas, como nos Detalhes
■ FEATURE  ■ PLANEJAMENTO       ⛓ 0/1  ▂▄▆  ← as tags na legenda dos Detalhes; o selo e os tracinhos à direita
```

- **Tudo dentro da ficha, em fluxo.** Nada pendurado; saem as duas folgas de 16px.
- **Nada torto, nada listrado, nada com sombra própria.** A ficha é a única que se inclina (a da coluna, 40%).
- **A importância são só os cinco tracinhos** (`kk.escala`, os mesmos da tira e da aba Kanban do editor), na tinta da
  ficha; o nome vai no `title` e no leitor de tela. Os acesos dizem o quanto importa; sem cor (que não passa no papel).
- **A observação** é a linha miúda dos Detalhes: Barlow, sentença, entre aspas, 80% da tinta, uma linha com reticências.
- **As dependências**: o desenho e a conta na voz da linha da data (a mesma da conta das tarefas, `tarefas-conta`), em
  verde quando todas estão finalizadas (`--verde-feito`, `--verde-feito-claro` na escura). Vale nos Detalhes também.
- **As tags** no card do quadro são a legenda dos Detalhes (`app-wish-tags`, o quadradinho na cor da tag), todas, sem
  teto. A ficha do mural continua com as tags kraft: não muda por tabela.

## Rodadas (uma por vez, cada uma com `/code-review medium` antes da próxima)

| # | O quê | Onde |
|---|---|---|
| 1 | O pé da ficha: observação, tags, selo e tracinhos dentro da ficha, numa voz | `ui/kanban-note.*`, `ui/review-card.ts` (as tags do card do quadro), `ui/kanban-deps.scss` (o selo) |
| 2 | "Só os títulos": a tira com o nome inteiro primeiro; a observação na linha de baixo do nome; o selo e os tracinhos na voz nova | `ui/kanban-note.*` |
| 3 | A tira das dependências (o popover do selo) na mão limpa: sem fita crepe, sem fibra, sem giro, canto de 14px | `ui/kanban-deps.scss` |

No fim: crítica do Impeccable de novo, `/code-review high`, fotos 2x no computador e no celular, build, suíte uma vez.

## Condições do dono → como cumpre

| Condição | Como |
|---|---|
| Reaproveitar, sem reinventar | A legenda das tags (`WishTags`), os tracinhos (`kk.escala`), as aspas e a linha miúda dos Detalhes, a conta da linha da data. Nada de componente novo. |
| Compartilhados | Só desenho: nenhum dado muda, nada no formato do quadro; o quadro de um grupo compartilhado e a visita usam a mesma peça. |
| Todos os lugares | `KanbanNote` aparece no quadro, no palco da aba Kanban do editor (`ui/kanban-preview.ts`) e na visita (`ui/visit-kanban.ts`); o selo das dependências também nos Detalhes da leitura. Fotografar os quatro. |
| Performance | Menos DOM que antes (sem as etiquetas e os filtros de sombra); as tags na legenda não têm `filter`. |
| Pauta ligada e desligada | Não toca o editor (a pauta não existe mais, ver memória de 09/dez). |
| Impeccable | Crítica no começo (18/32) e no fim; `craft-floor.md` antes de editar. |
| Uma por vez | As três rodadas acima, cada uma revisada antes da próxima. |

## Depois: três versões, o dono escolheu a A (14/dez, BUILD 1383)

O primeiro pé (legenda das tags e a importância do outro lado) não agradou: as cores das tags com pouco contraste na
cartolina do mesmo matiz, a importância caindo em lugares estranhos quando a fileira quebrava, e o desvio da fita da
finalizada só enfeiava. Três versões no quadro de verdade (A: fileira que abre com a importância e tags em pílulas creme;
B: sinal no canto e `#tags` na tinta; C: lombada da importância e etiquetas cheias). O dono escolheu a **A**, refinada:

- a importância (os tracinhos e o nome) e as dependências na voz da linha da data, na tinta da ficha, sem fundo;
- a fileira começa sempre pela importância, então ela não muda de lugar quando as tags quebram a linha;
- as tags em pílulas creme `#f7f4ec` com o ponto da cor (sem cor, o ponto `#b9b2a5`): o creme é igual em toda
  cartolina, então a cor aparece até na tag da cor da ficha; o leitor de tela ouve "Tags: …" numa linha só;
- nada desvia da fita da finalizada; o "Só os títulos" fica como estava (os tracinhos na ponta da tira, na tinta).
