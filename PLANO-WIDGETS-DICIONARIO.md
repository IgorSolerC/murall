# Widgets do Dicionário Japonês

Pedido do dono em 30/nov/2026: uma categoria nova de widgets, **Dicionário**, com dois: a **Palavra** (a definição de
uma ou mais palavras, completa ou simplificada) e o **Treino** (um treino de japonês já montado, que se faz por cima da
anotação). Tudo também pelo MCP, para uma AI fazer todo dia uma anotação de estudo só com certas palavras.

## 0. O que é verdade aqui

- **Quem usa**: o dono e a namorada, estudando japonês em anotações (muitas num grupo compartilhado) e a AI que as
  prepara. Modo do Impeccable: **Operate** para montar, **Read** para o que fica no texto.
- **O momento**: abrir a anotação do dia, ler as palavras, apertar **Treinar**, voltar com o resultado batido no widget.
- **Nada de mundo visual novo**: o verbete em cartão, o papel de arroz, o 判子 e a Klee One do dicionário.

## 1. As condições do dono → como cumpre

| Condição | Como |
|---|---|
| Reaproveitar | o verbete é o `word-entry` de verdade; montar o treino é a folha `word-drill-setup`; treinar é a mesa `word-drill`; escolher é a folha `study-drill-picker` com os filtros `facet-filters` do dicionário; a ordem dos traços é `stroke-order` |
| Compartilhados | o widget é **só texto** na anotação: junta, sincroniza e aparece para os outros como qualquer linha. Nada novo na nuvem; o resultado do treino é de cada um, no aparelho dele |
| Todos os lugares | a lista da seção 6 |
| Impeccable | este plano; a crítica no fim |
| Uma por vez | seção 7; `/code-review medium` em cada, `high` no fim |

## 2. Como se escreve (uma fonte só: `contrato/api-v1/widgets-dicionario.ts`, lida pelo site e pela API)

    {{palavra: 来る#JP0039, 行く | resumo | cobrir: tradução | sem: romaji}}
    {{treino: Escrita do dia | treinar: escrever | palavras: 来る#JP0039, 行く | dicas: som, romaji | quantas: 10}}

- Uma palavra é `texto#id` (o que o site escreve) ou só o texto, a leitura ou o romaji (à mão ou pela AI). O id ganha.
  O texto vai junto para a busca do mural, para quem lê o markdown e para sobrar o nome se o id sumir.
- `palavra`: a 1ª parte são as palavras (até 60). Depois, em qualquer ordem: o jeito (`verbete`, `resumo`, `lista`,
  `tracos`), `cobrir: tradução` ou `cobrir: japonês`, `sem: frases, descrição…`.
- `treino`: o título (a parte sem chave), `treinar:` (escrever, pt-jp, jp-pt), `palavras:` (até 500) **ou** `de:`
  (aprendidas, favoritas, todas), `escrita:` (com kanji, sem katakana), `dicas:`, `mostrar:`, `quantas:`, `ordem: lista`,
  `lista: aberta` ou `lista: sem`, e o jeito (`folha`, `ema`, `faixa`).
- Ler é tolerante (sem acento, em qualquer ordem, chave repetida vale a primeira); escrever é sempre na mesma ordem e
  omite o que é padrão. O que não se entende não estraga o resto.
- **Com palavras escolhidas, o treino é exatamente elas**, de quem quer que leia: não passa pelas marcas nem pelos
  filtros. Com `de: aprendidas`, são as aprendidas **de quem treina**, no dia em que treina.

## 3. O widget Palavra

- **Escolher**: a folha do "Escolher as palavras" (uma ou várias), com a busca e os **filtros do dicionário** (JLPT,
  classe, tema, aprendidas…), que o Treino também ganha. Um widget novo já abre nela, como a Nota.
- **Jeitos**: **Verbete** (o cartão inteiro), **Resumo** (a faixa e o sentido), **Lista** (uma linha por palavra, o
  vocabulário do dia) e **Traços** (a ordem dos traços se desenhando, caractere por caractere; tocar desenha de novo).
- **Mostra** (caixinhas, só as do jeito): leitura, romaji, gramática, conjugações, frases, descrição, origem, ligadas,
  números, marcas (uso, JLPT, 済 e fita).
- **Cobrir**: nada, a tradução ou o japonês. Um papel tampa, o toque mostra (no PDF fica tampado: uma folha de exercício).
- **Interação**: ouvir, marcar aprendida e favorita (as marcas são de quem lê), abrir a lousa, as conjugações e as
  ligadas, tudo por cima da anotação (`ui/word-desk.ts`).
- Palavra que não existe: um papelzinho "Não achei no dicionário: …", sem esconder as outras.

## 4. O widget Treino

- **Montar**: a folha "Montar o treino" do dicionário, com o pé **Pronto** e duas linhas a mais (a ordem e outra
  quantia). Escrever o título e escolher o jeito é na folha do widget. Um novo já abre nela.
- **Jeitos**: **Folha** (papel de arroz com 練習, o resumo do treino e a lista de palavras que abre), **Ema** (a
  plaquinha de madeira dos templos, onde o estudante escreve o pedido antes da prova) e **Faixa** (uma linha só).
- **Treinar** abre a mesa do dicionário por cima de tudo; o boletim volta com "Voltar à anotação". Quem lê não edita.
- **O resultado** (ideia daqui): ao terminar, o carimbo 済 com "18 de 20 · hoje" fica no widget, deste aparelho e de
  quem treinou (`meu-mural:dicionario:treinos:v1`, sai na limpeza do logout). Refazer bate por cima.
- Sem palavras (nenhuma aprendida, ids que sumiram): o botão apagado e o porquê.

## 5. A AI (MCP e API)

- `buscar_no_dicionario`: procura e filtra (texto, JLPT, classe, tema, escrita; aprendidas, favoritas, aprendidas desde
  um dia), e devolve cada palavra com a linha pronta do widget. O dicionário é público: qualquer chave. As marcas, só
  com `estudos:ler`, do espelho (o site manda só as marcas; nada de abrir o mural).
- `montar_widget_do_dicionario`: recebe as palavras e as opções e devolve a **linha pronta**, quais achou, quais não
  achou e quais não se treinam. É a garantia de que a AI não escreve uma linha que não funciona.
- Os dados do dicionário na API são um arquivo gerado do CSV (`scripts/dicionario-api.mjs`); um teste falha se ficar
  para trás.
- O guia (`guia_do_murall`) explica os dois widgets e o passo a passo da anotação diária.

## 6. Onde aparece (conferir em todos)

Leitura, ficha do mural (o toque no resto abre a leitura), análise, Kanban, flashcard (verso), nota colada inteira,
card e item de lista, canvas (perto, de longe, miniatura), editor Markdown (Inserir, prévia, tirinha) e Visual (peça,
jeitos, Editar), visita, compartilhada, lado a lado, PDF, celular, "Copiar como texto", busca do mural.

## 7. As rodadas

1. **Palavra**: a linguagem, a categoria nos menus, o widget, a escolha com filtros.
2. **Treino**: montar, fazer, o resultado.
3. **AI**: os dados, o espelho das marcas, as duas ferramentas, o guia.
4. **Fechamento**: crítica do Impeccable, `/code-review high`, DESIGN.md.

## 8. Onde está

- Tudo feito: rodadas 1 (Palavra, BUILD 1170), 2 (Treino, 1171), 3 (AI, 1172) e 4 (fechamento, 1173).
- O fechamento corrigiu: o carimbo que ficava depois do Desfazer do fim, o título com chaves que o canvas recusava, o filtro
  desconhecido que voltava zero palavras calado, o id sem `#` escrito à mão, e textos. Conferidos: PDF, visita, lado a lado,
  Kanban, flashcard e análise, no computador e no celular; o `/mcp` de ponta a ponta (`api/test/mcp.suite.ts`).
- **Sugestões da crítica, para o dono decidir**: cobrir de novo depois de mostrar; "Mostrar tudo" na Lista coberta; um
  caminho para o dicionário no treino de quem ainda não tem aprendidas.
- Palavra nova no CSV: rodar `node scripts/dicionario-api.mjs` (o teste de word-refs.spec.ts falha sem isso).
- Fotos: `.angular/pptr/wdic.mjs`, `wdic-ed.mjs`, `wdic-fluxo.mjs`, `wdic-lugares.mjs` (`<porta> <rótulo>`, servem a dist).
