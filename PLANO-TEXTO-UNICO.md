# Um texto só: a leitura, o Visual e a cartolina com a mesma folha (08/dez/2026)

Este plano é para quem for implementar, sem precisar da conversa em que nasceu. Comece por "Onde parou".

## 1. O pedido do dono

"Padronização de paddings, tamanhos, espaçamentos e visualizações de textos." Hoje a **tela de edição Visual**, as
**anotações minimizadas em cartolinas** e as **anotações maximizadas** têm cada uma a sua letra, o seu respiro, a sua
altura de linha, o seu tamanho de peça, às vezes até a sua fonte. A leitura maximizada "está perfeita, não mude nada
nela". O pedido:

1. **Tirar a pauta** das anotações: o interruptor dos Ajustes e todo o código que ficar morto depois.
2. **Padronizar** as três telas: os mesmos respiros, efeitos e desenhos.
3. A única coisa que pode mudar é o **tamanho da letra**; os espaços, os widgets e o resto, **proporcionais** a ela.

A meta (uma tarefa futura): o Editar da anotação maximizada deixa o texto editável **no lugar**, sem nada se mexer.
Para isso o campo que se edita e o texto da leitura têm de ser idênticos, pixel por pixel.

**O teste final**: um laboratório com a anotação maximizada em que o EDITAR torna o texto editável ali mesmo, em vez
de abrir o editor. A tarefa só termina quando o dono testar e aprovar. Pedido do meio (08/dez): a anotação do
laboratório tem **pelo menos um de cada widget e de cada formatação**, para ele conferir que nada falha.

Condições do dono (as de sempre):

| Condição | Como este plano cumpre |
| --- | --- |
| Estética e uso intuitivo; reaproveitar, sem repetir código | Uma folha só (`folha-da-nota` em `ui/_formatado.scss`), dita por uma unidade; as três telas incluem a mesma. Nada de regra nova por tela: o que hoje é número solto de cada tela vira a conta da folha |
| Compartilhados (notas, kanbans…) | Só apresentação: o texto guardado, a sincronização e as notas compartilhadas não mudam. Os interruptores da pauta são por aparelho (não sincronizam); o que já está guardado com eles é ignorado ao ler |
| Componente de várias telas | Lista da seção 5: cada lugar conferido com foto e com a medição (`.angular/texto-unico/`) |
| Performance (murais de milhares de fichas, aparelhos fracos) | Só CSS e variáveis; nenhum observador novo. Sai o gradiente da pauta. A ficha mantém a altura da caixa do texto, então o mural não se rearranja e o forno não reassa nada |
| Pauta ligada e desligada | A pauta deixa de existir: a regra vira "uma folha só" |
| Impeccable no começo e no fim | Crítica de antes (seção 3, medida); crítica final com as fotos de depois |
| Uma feature por vez, `/code-review medium` em cada | Rodadas 1–5, cada uma fechada com medição, fotos, review, commit e push |
| `/code-review high` no fim | Rodada 7 |

## 2. Onde parou

Rodada 0 feita (medição e crítica de antes). Rodada 1 feita (BUILD 1318): a pauta saiu, e a leitura, o Visual e a
cartolina medem 0px de diferença do antes, no computador e no celular (`medidas/r1-*`, `compara.mjs --px`); o mixin
`folha-pautada` do kit de papel (sem uso) saiu junto. Rodada 2 feita (BUILD 1319): `folha-da-nota` na unidade
`--folha` e o segundo tamanho `folha-estreita`; a leitura mede 0px de diferença no computador e no celular
(`medidas/r2*`). De propósito: a folha do widget aberta passa ao ritmo da leitura (1,8rem, era 1,75) e, no editor
da anotação, à letra dela (com o `--e-texto`); a de conflito, a 1,12rem / 1,14. Rodada 3a feita (BUILD 1320): o Visual (e o que aparece
enquanto ele chega) na `folha-da-nota`, com o padding da leitura; a linha em branco marcada `vis-em-branco`. O texto
corrido, a linha em branco e os títulos medem igual à leitura (fora 1px de arredondamento), no computador e no
celular. Rodada 3b feita (BUILD 1321): as listas e as tarefas com o ar da leitura entre os itens (`vis-ar-*`), a
lista pendurada onde a folha tem margem (`--vis-pendura`), a caixinha 3px acima; e o que a prova por pixels achou no
texto corrido: as ligaduras da letra (o ProseMirror as desliga) e a última palavra do link de lembrete presa ao
desenho (`.elo-fim`). Pixel a pixel (`pixels.mjs`), do começo da nota até a citação, o Visual é a leitura, fora o
spoiler aberto (D4), também com a lista pendurada. Rodada 3c feita (BUILD 1322): os cards com as folgas da leitura
(`--cartao-topo-*`, `--cartao-miolo-*`), o canto da folha clara no papel (`::before`, sem degradê), o desenho e a
setinha numa caixa como o `<lucide-icon>` (`vis-desenho-caixa`, 18px e 16px na unidade de 1rem); o Vazio sem título
sem a linha de cima até o cursor entrar nela (`vis-sem-topo`, `vis-no-topo`); o ar entre os cards e na conversa
(`vis-fala-1`, `vis-fala-mesma`, `vis-cartao-entre`…, pela mesma regra da leitura, `falaNaConversa` em
`core/callouts.ts`); na Fala, o nome em cima do balão (`vis-fala-quem`) e o balão do tamanho do que diz (`--fala-sobra`,
medido por `medeFalas`); a citação de várias linhas com um risco só (`ui/visual-editor/citacoes.ts`). O que só a
página sabe (o balão, o risco) é medido depois de ela se desenhar por `ui/visual-editor/medida.ts` (o quadro seguinte,
ou um setTimeout se a janela estiver coberta; nunca no meio de uma composição). Pixel a pixel, no computador, do
começo da nota até a tabela, o Visual é a leitura, fora o spoiler aberto e os cards que começam fechados (a leitura
não mostra o de dentro, D4); no celular sobram 5 pixels soltos de serrilhado (o número "2.2." da lista, a ponta do
risco da citação, duas beiradas de desenho, um canto da Fala), nenhum de lugar. A leitura e a cartolina, 0px do antes.
Rodada 3d feita (BUILD 1323): a linha em branco logo depois da divisória fica onde a leitura a põe (lá, vazia, o ar
da divisória passa por ela e se junta com o de baixo; aqui ela desconta o dela quando o de baixo tem um ar maior); as
divisões das colunas a lápis só na tabela do cursor (`vis-tabela-ativa`), fora dela a tabela é a da leitura; e os
widgets na unidade da folha (D5, como ficou abaixo). O código e os cinco jeitos da tabela já saíam iguais. Pixel a
pixel, a nota de amostra inteira: no computador, o Visual é a leitura (0,14%: o relógio dos contadores, a imagem
animada, o granulado do papel da ficha colada e as pixel arts animadas); no celular, 0,25% (os mesmos e os botões que
a leitura mostra sempre no toque, D4). Na folha de 1,14rem com a razão 1,14 (a ferramenta com `FOLHA` e `COLUNA`),
cada widget é o da folha de 1rem × 1,14, e o Visual é a leitura até o fim da caixa dela. A leitura, 0px do antes.
Depois da 3d (BUILD 1324), a pedido do dono: a anotação aberta não recolhe mais as tarefas feitas (só a cartolina).
Rodada 4 feita (BUILD 1325): o texto da ficha (a anotação, a resenha inteira, nas fichas do mural, do Kanban, do
Calendário e na colada) e o pedaço de cartolina da folha do widget na `folha-da-nota` com `--folha: 0,912rem` e a
razão 0,912 (`ui/review-card-texto.scss`: o resto do estilo da ficha é uma constante, que não passa pelo Sass); os
títulos maiores da leitura maximizada, a caixinha 3px acima na unidade de 1rem, e a caixa na altura de antes
(11,2rem, D6). Pixel a pixel (`pixels.mjs`, a cartolina sem o zoom da "Ver só a cartolina" e com as feitas e os cards
abertos), na unidade de 1rem e na de 0,912rem, a cartolina é a leitura (0,04%: o relógio, o tocador e os links que a
ficha fora do mural não resolve, D4). Fotos 2x no mural, na cartolina clara e na preta, no computador e no celular.
Rodada 5 feita (na branch `lab/editar-na-leitura`, só do laboratório): sozinha, a sua anotação se edita ali mesmo. O
Editar troca o texto pelo Visual (o `app-rich-editor` com `naLeitura`: sem as abas, a Ajuda e a tela cheia, sem o papel
do campo), e o pé da leitura vira o da escrita (a mesma faixa de 54px, a régua à esquerda, Cancelar e Salvar à direita,
presa embaixo; no celular a régua sobe para cima do teclado). O sumário lê os títulos do Visual; o widget no Visual não
pendura as listas dele (como o `.widget` da leitura). Com `?semente` no endereço e sem conta, o mural ganha a
"Laboratório: um de cada" (a amostra do PDF, mais os cards Nota, Info, Feito e Perigo e a Nota em tira). Pixel a pixel,
a anotação aberta antes e depois do Editar, a nota inteira: 0,063% no computador (o spoiler e os relógios), 0,24% no
celular (os botões do toque e o relógio). Nenhuma linha se mexe.
Rodada 6 feita (BUILD 1326): a trava de D7 (`ui/texto-unico.spec.ts`: a mesma nota na anotação aberta, no Visual e na
cartolina, com as regras de verdade de cada uma, na mesma unidade e coluna; cada linha no lugar da régua até menos de um
pixel, pela beirada da primeira letra; o código e a tabela inteiros), a regra no CLAUDE.md da raiz, a ferramenta em
`scripts/texto-unico-pixels.mjs` e a crítica final (`.impeccable/critique/`, 23/40 antes das correções). Da crítica,
o laboratório ganhou (lab/editar-na-leitura): fechar, minimizar ou trocar de nota com o texto por salvar pergunta antes,
e a nota aberta de novo começa lendo; Esc cancela e Ctrl+S salva; o Cancelar e o Salvar na ponta da régua do pé, numa
faixa só; as caixinhas e os números das listas inteiros na margem também no Visual; a prova por pixels passa a
fotografar a margem (0,055% no computador, 0,21% no celular). Em aberto, para o dono: um sinal de que se escreve além do
pé, e guardar o rascunho fora da memória (recarregar a página o perde).
Próxima: rodada 7 (o fechamento), e o dono testa o laboratório.

## 3. A crítica de antes (Impeccable, medida)

Medido com `.angular/texto-unico/mede.mjs` (a anotação com tudo de `ui/pdf-sheet.samples.ts`, nas três telas) e
`compara.mjs` (cada linha, o vão até a de cima e a altura, em "em" da letra de cada tela). Resultado em
`.angular/texto-unico/medidas/antes-*` (json, png e `antes-compara.txt`).

| Medida (em "em" da letra) | Leitura maximizada | Visual | Cartolina |
| --- | --- | --- | --- |
| Letra | 1,14rem × e-texto (17,1px) | a mesma | 1,04rem × e-texto (15,6px) |
| Linha de texto | 1,34 | 1,63 | 1,43 |
| Linha em branco entre parágrafos | 0,99 | 1,63 (uma linha inteira) | 1,47 |
| Antes de um título | 1,92–1,98 (e o título no tamanho dele) | 1,63, ou **0** entre dois títulos | 0,77–1,47 |
| Entre itens de lista e tarefas | 0,35–0,47 | **0** | 0–0,51 (só as tarefas) |
| Card: faixa até o miolo | 0,99 | 1,46 | 1,34 |
| O terceiro título (de carimbo) | 1,57 antes, 1,05 de altura | 5,72 / 1,63 | 4,58 / 1,41 |

- **Hierarquia.** Na leitura, o título tem mais ar em cima que embaixo e abre a seção; no Visual, "Dia 1" e "Antes
  de ir" ficam colados, sem respiro nenhum, e o título de carimbo ocupa uma linha inteira da antiga pauta.
- **Ritmo.** O Visual ainda escreve em linhas inteiras (a régua da pauta continua lá sem a pauta): a linha em
  branco é do tamanho de uma linha de texto, os itens de lista se encostam, os cards abrem mais folgados. O que se
  escreve não se parece com o que se lê, e trocar de um para o outro faz tudo pular.
- **Proporção.** A cartolina tem respiros próprios, pensados antes da folha lisa: a linha mais alta que a da
  leitura (1,43 contra 1,34), a linha em branco inteira, os títulos com pouco ar. Os números são em rem soltos, e não
  acompanham a letra.
- **O que já funciona e é a régua:** a leitura maximizada (a ★ Final de 02/dez).
- **Sobras da pauta:** `folha-pautada`, `--texto-desce`, `--cod-desce` na pauta, a pauta do Markdown, a do Visual
  (`.vis-pautada`), os dois interruptores. `line-snap.ts` e `bar-on-ruling.ts` nasceram para a pauta, mas seguem
  agindo na folha lisa (levam a altura dos widgets e da tabela que rola para linhas inteiras): **não são código
  morto** e tirar mudaria a leitura. Ficam, com o comentário dizendo o que fazem hoje.

## 4. As decisões

**D1. Uma folha só, dita por uma unidade.** `formatado.folha-lisa` vira `formatado.folha-da-nota`: quem usa diz só a
unidade da folha, `--folha` (um comprimento, 1rem na leitura maximizada). Dela saem a letra
(`1,14 × --folha × --e-texto`), o ritmo (`1,8 × --folha`) e todos os respiros que hoje são rem soltos (o card, a
Fala) ou frações do ritmo. A leitura maximizada fica com `--folha: 1rem` e sai **igual, pixel por pixel** (a
medição prova: zero linhas diferentes). O `--e-texto` (a correção de cada família de letra) mexe só na letra, como
hoje.

**D2. O tamanho de cada tela é o `--folha` dela**, e é a única diferença:

| Tela | Letra hoje | `--folha` |
| --- | --- | --- |
| Leitura maximizada (computador) | 1,14rem | 1rem (a régua) |
| Visual, no painel do editor | 1,14rem | 1rem (a mesma letra da leitura: o que se escreve é o que se lê) |
| Visual em tela cheia | 1,3rem | 1,14rem (1,3 / 1,14) |
| Cartolina do mural e a resenha inteira | 1,04rem | 0,912rem (1,04 / 1,14) |
| Folha do widget, nota colada, folha de conflito | as de hoje | a letra de hoje dividida por 1,14 |

**D3. O celular da leitura fica como está.** A leitura do celular usa 1,06rem num ritmo de 1,66rem (não exatamente
proporcional à do computador: 1,566 contra 1,579). Como a leitura não muda, o celular é o segundo tamanho da folha
(`folha-da-nota` aceita a letra e o ritmo do celular), e o Visual do celular usa esse mesmo tamanho: a leitura e o
Visual continuam idênticos também ali.

**D4. O que difere de propósito** (e só isto):
- O PDF (`ui/pdf-sheet.ts`): outro meio, o papel impresso, com o ritmo dele. Não muda.
- O Markdown (o `<textarea>`): é o texto cru, sem formatação; só perde a pauta.
- Os números e pontos das listas penduram na margem só onde há margem (a leitura maximizada do computador); a
  cartolina e o editor sem margem os põem dentro, como hoje (falta de espaço de verdade).
- Na escrita, o que a leitura esconde aparece: o spoiler (tarja translúcida) e o card fechado. O card fechado, só
  quando o cursor entra nele: até lá, ele fica fechado e do tamanho da leitura (a Fala, do tamanho do que diz), para a
  troca da leitura pelo Editar não empurrar nada (pedido do dono em 09/dez, BUILD 1338). No laboratório, o Editar
  abre o spoiler; o resto não se mexe. As tarefas feitas não estão mais aqui: a anotação aberta as mostra
  todas, como o Visual (pedido do dono em 08/dez: "Esse lance de '2 tarefas feitas' não quero que ocorra mais nas
  anotações maximizadas, apenas nas cartolinas minimizadas no mural"); a conta das feitas é só da cartolina.
- Na escrita, o título por escrever do card diz o que vai ali, apagado e sem ocupar lugar: o nome do jeito, ou
  "Título (opcional)" no Vazio, também no que fecha na leitura, cuja linha de cima fica à vista (pedido do dono em 09/dez:
  "No modo edição desses callouts sem título, pode escrever como place holder 'Titulo (Opcional)'"). E o Vazio sem
  título, que na leitura não tem a linha de cima, a abre com o cursor no card, para se escrever o título (pedido do dono
  em 09/dez: "Ao clicar neles no modo edição, deveria aparecer o título"): o texto dele desce enquanto o cursor está lá.
- O que só a ficha do mural faz: o Copiar do código some, a tabela não rola, o texto que passa esmaece, as tarefas
  feitas recolhem na conta ("2 tarefas feitas").
- A ficha que não é do seu mural (a visita, o "Ver só a cartolina" da leitura) não sabe dos links: o link para outra
  anotação e o de lembrete aparecem sem resolver (sem o tom do que não existe, sem o calendário).
- No celular, a ficha é a mesma de toda tela (a leitura do computador × 0,912); a leitura do celular é o segundo
  tamanho (D3).
- No toque (celular), a leitura mostra sempre o Ampliar da tabela e o Copiar do código; no Visual eles não existem
  (a tabela se escreve ali mesmo, e o código também).
- Na leitura (a sua e a da visita), tocar no nome de uma coluna ordena a tabela (29/dez, BUILD 1442): a setinha fica no
  respiro da célula, fora da conta, e a tabela tem o mesmo tamanho com ela ou sem ela. Só na vista, sem mexer no texto:
  o Visual, a cartolina e o PDF mostram a ordem escrita.
- O que se mexe sozinho: o relógio dos contadores, as imagens e as pixel arts animadas, o granulado do papel.

**D5. Os widgets na unidade da folha.** O tamanho dos widgets (Pequeno, Médio, Grande) é medido na letra; o que hoje
estiver em rem ou px dentro deles e não acompanhar a letra passa para a unidade da folha. Nada de medir o espaço
que sobra (a regra de 29/out continua: dois widgets iguais, do mesmo tamanho na mesma tela).
Como ficou (3d): o widget é o da folha de 1rem em escala, com tudo dentro (os botões, as molduras, o que está em
px). A folha que diz uma unidade diferente de 1rem diz também a razão, `--folha-escala` (a tela cheia do Visual,
1,3/1,14; a folha de conflito, 1,12/1,14; a cartolina, na rodada 4, 0,912), e `formatado.widget-na-unidade` (no host de
`ui/note-widget.ts`) dá `zoom` nela e devolve à de 1rem, por dentro, a letra, a linha e cada medida da folha
(`$medidas-da-folha`: medida nova da folha entra nessa lista). Sem a razão, nada muda. O desenho do jeito do card e a
setinha (18 e 16px na unidade de 1rem) são medidas da folha (`--cartao-desenho`, `--cartao-seta`), na leitura e no
Visual. Tolerância: a letra é desenhada no tamanho de verdade, então o arredondamento dela não é proporcional (o
furigana, o texto de um SVG, a lista de palavras ficam ~1,10; o título da Questão com código na linha, ~1,17), e a
peça que ocupa linhas inteiras pode, numa beirada, pegar uma linha a mais ou a menos.

**D6. A cartolina não muda de altura.** A caixa do texto da ficha guarda a altura de hoje (11,2rem, as 8 linhas de
1,4rem); com a linha nova cabem mais linhas nela. Assim o mural não se rearranja e o forno (que assa pelo
tamanho da ficha) não reassa nada.

**D7. Nunca mais diferentes** (pedido do dono em 08/dez: "Quero que isso tudo seja feito de tal forma que nunca mais
a cartolina, editor visual e anotação maximizada tenham chance de serem diferentes. Faça print dos 3 com cores de
fundo iguais e tamanhos de fonte iguais e identifique pela diferença dos pixels se esta tudo certo"). Três travas:
- **Uma folha só.** As três telas desenham o texto pelas mesmas regras (`folha-da-nota` e os mixins de
  `ui/_formatado.scss`); cada uma diz só a unidade (`--folha`) e o que D4 deixa. O Visual tira do texto as mesmas
  contas da leitura (os ares das listas, a última palavra do lembrete…) pelas mesmas funções de `core/`.
- **A prova por pixels** (`pixels.mjs`): a mesma nota nas três, na mesma largura de coluna, no mesmo fundo liso, na
  mesma unidade (1rem), sem giro, sem esmaecer, com a letra cinza (sem o serrilhado colorido, que é do
  rasterizador e não do desenho), fotografadas e comparadas pixel a pixel com a leitura. O que difere sai numa
  foto em vermelho e numa lista de faixas com o nome da linha. Cada rodada de agora em diante termina com ela, e a
  meta é zero pixel diferente fora de D4 (o spoiler, as feitas, o card fechado, abertos de propósito na escrita).
- **A trava na suíte.** Um spec (`ui/texto-unico.spec.ts`, na rodada 6) monta as três com a nota de amostra, a
  mesma unidade e a mesma largura, e compara o lugar e a altura de cada linha: um px fora quebra o teste, para
  quem mexer numa delas sem mexer nas outras. E a regra vai para o CLAUDE.md da raiz, como as do hover e da visita.

## 5. Onde o texto de uma anotação aparece

| Lugar | Arquivo | Rodada |
| --- | --- | --- |
| Leitura maximizada (sozinha, lado a lado, duas notas, com sumário, escura, análise) | `ui/review-reader.scss` (`.lendo .text`) | 1, 2 (sem mudar) |
| Visual: painel do editor, tela cheia, celular, enquanto carrega | `ui/visual-editor/*.scss`, `ui/rich-editor.ts` | 1, 3 |
| Visual nos outros editores (comentários, cartas de estudo, Kanban, modelos) | quem usa `app-rich-editor` | 3 (conferir) |
| Cartolina do mural (completa e compacta), "Ver só a cartolina", resenha inteira, visita, perfil | `ui/review-card.ts` (`.nota-texto`, `.texto-inteiro`) | 4 |
| Folha do widget, nota inteira colada, folha de conflito | `ui/widget-sheet.scss`, `ui/linked-card.ts`, `ui/conflict-sheet.scss` | 1, 2 |
| Markdown | `ui/rich-editor.ts` | 1 (só a pauta) |
| Ajustes (os interruptores) | `pages/settings-page.html`, `core/settings.ts` | 1 |
| PDF | `ui/pdf-sheet.ts` | não muda (conferir) |

## 6. Rodadas

0. **Medição e crítica de antes.** Feita (seção 3).
1. **Sem pauta.** Saem os dois interruptores (`rulingEditor`, `rulingReader`, `pautaEditor`, `pautaLeitura`), o
   mixin `folha-pautada`, as classes `pautada` (leitura, Visual, Markdown, widget, nota colada, conflito), o
   `--texto-desce` e o que só servia a ele, o `--cod-desce` da pauta, a cor da pauta. Os comentários de
   `line-snap.ts` e `bar-on-ruling.ts` dizem o que fazem hoje. Prova: a leitura, o Visual e a cartolina medem igual
   a antes (a pauta já vinha desligada).
2. **A folha numa unidade.** `folha-da-nota` com o `--folha` (D1, D3); a leitura e as folhas do widget, da nota
   colada e do conflito passam a dizer a unidade. Os valores mortos do `.text` fora da maximizada saem. Prova: a
   leitura mede igual, no computador e no celular, com e sem sumário, escura, lado a lado.
3. **O Visual igual à leitura**, em partes (cada uma com medição, review, commit e push):
   - 3a. O texto corrido: parágrafo, linha em branco, os três títulos, sutil, citação, divisória.
   - 3b. As listas e as tarefas: o respiro entre itens, o corpo, as numeradas de dentro, as feitas.
   - 3c. Os cards e a Fala, e o risco da citação de várias linhas (na leitura, um risco só esticado na citação
     inteira; no Visual, hoje, um por linha).
   - 3d. O código, a tabela (os cinco jeitos) e os widgets (D5). Feita.
   Prova: com a mesma largura de coluna, `compara.mjs` dá **zero** de diferença entre a leitura e o Visual, e
   `pixels.mjs` **zero pixel** (fora o que D4 lista). Os outros editores conferidos em foto.
4. **A cartolina.** Feita. `.nota-texto` e `.texto-inteiro` na `folha-da-nota` com `--folha: 0,912rem` (D2, D6), os mesmos
   efeitos da leitura (cards pastel, H3 cinza, divisória fina). Prova: `compara.mjs` dá a leitura × 0,912, e
   `pixels.mjs` (as três na mesma unidade e no mesmo fundo) zero pixel diferente fora de D4 e do que só a ficha faz;
   fotos nas cartolinas claras e escuras, completa e compacta, na visita.
5. **O laboratório.** (Feita.) Numa worktree à parte (`lab/editar-na-leitura`, nada disso vai para a `main` antes do ok): a
   anotação maximizada em que o EDITAR troca o texto pelo Visual no mesmo lugar, com a régua do Visual no pé da
   folha e Salvar/Cancelar. A nota de teste tem um de cada: bloco, marca na linha, widget em cada jeito, card em cada
   tipo e a Fala, tabela nos cinco jeitos, listas aninhadas, tarefas com corpo, código com linguagem, link de nota,
   de lembrete e para fora, imagem colada do aparelho. Um script prova que nenhuma linha se mexe ao apertar Editar:
   a foto de antes e a de depois do Editar, pixel a pixel (`pixels.mjs`), no computador e no celular.
6. **Crítica final** (Feita.) (Impeccable, com as fotos de depois), DESIGN.md, Novidades. A trava de D7: o
   `ui/texto-unico.spec.ts` na suíte e a regra no CLAUDE.md da raiz.
7. **Fechamento.** `/code-review high`, build de produção, suíte uma vez, commit e push. Depois, o dono testa o
   laboratório; a tarefa termina com o ok dele.

## 7. Ferramentas

- `node .angular/texto-unico/mede.mjs <porta> <prefixo> [cel]` (env `SO=leitura,visual,cartolina`): mede e fotografa.
- `node .angular/texto-unico/compara.mjs <prefixo> visual cartolina`: as três lado a lado, em em.
- `node .angular/texto-unico/compara.mjs --px antes-leitura.json depois-leitura.json`: a leitura não mudou?
- `node scripts/texto-unico-pixels.mjs <porta> <prefixo> [cel]` (env `SO=visual,cartolina`, `PENDURA=1`): as três
  fotografadas nas mesmas condições e comparadas pixel a pixel com a leitura (D7); `medidas/<prefixo>-px-dif-*.png`
  mostra o que difere.
- Servidor: `texto-unico` em `.claude/launch.json` (ng serve na 4843).
