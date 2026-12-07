# Widget Questão (múltipla escolha)

Pedido do dono em 06/dez/2026: um widget de questão de múltipla escolha para estudar com provas e questionários feitos
por AI. Parâmetros: a pergunta (longa, com markdown), as alternativas (cada uma com o texto, se é certa e uma explicação
do porquê) e se há **uma** certa ou **várias** (verdadeiro ou falso: marcar todas as certas). Com uma certa, a folha não
deixa marcar duas. Estética do card do texto (callout), limpa, sem papelaria.

## 0. O que é verdade aqui

- **Quem usa**: o dono estudando por anotações que uma AI prepara (pelo MCP) e às vezes ele mesmo, na folha do widget.
  Modo do Impeccable: **Operate** para montar (a folha), **Read** para responder (a peça no texto).
- **O momento**: abrir a anotação de estudo, ler a questão, escolher, apertar **Responder**, ler por que cada uma é ou
  não é. Em seguida, a próxima questão. Errou: **Tentar de novo**.
- **Mundo visual**: o do card do texto (papel sobre papel, 25/nov): a folha da cor com a faixa de cima, a folha clara
  colada por cima com o miolo. Sem fita, sem rasgo, sem carimbo. O que é novo: as alternativas e o retorno do acerto.

## 1. As condições do dono → como cumpre

| Condição | Como |
|---|---|
| Reaproveitar | a peça veste os mixins do card (`cartao-folha`, `cartao-miolo`, `cartao-topo`, as folgas em linhas da pauta) e as cores do `[data-jeito]`; o texto da pergunta, das alternativas e das explicações é o `RichText` de verdade (todo o markdown); o encaixe na pauta é `snapToLines`; a folha é a `widget-sheet` com um campo novo; a linha é a de todo widget (`{{nome: a \| b}}`), lida pelo Visual, pelo PDF, pela cópia e pela busca como os outros |
| Compartilhados | o widget é **só texto** numa linha da anotação: junta e sincroniza como qualquer linha. A resposta é de quem lê, guardada na conta dele (seção 4b), nunca na anotação compartilhada |
| Todos os lugares | a seção 6 |
| Performance | a peça vem num `@defer` (pedaço à parte); as explicações só se desenham depois de Responder; tudo `OnPush` e signals; nenhuma escuta global |
| Pauta ligada e desligada | as folgas do card (`--cartao-*`), que a folha lisa e a pautada já dizem; a peça fecha linhas inteiras (`snapToLines`); fotos com e sem pauta |
| Impeccable | este plano; a crítica no fim |
| Uma por vez | seção 7; `/code-review medium` em cada rodada, `high` no fim |

## 2. Como se escreve (uma fonte só: `contrato/api-v1/widget-questao.ts`, lida pelo site e pela API)

    {{questao: Qual é a **capital** do Brasil? | uma | certa: Brasília | por quê: Capital desde 1960. | errada: São Paulo | por quê: A maior cidade, mas não a capital. | errada: Salvador}}

- A 1ª parte sem chave é a **pergunta**. `uma` (o padrão, não se escreve) ou `várias` (verdadeiro ou falso).
- Cada alternativa é `certa: texto` ou `errada: texto`; o `por quê: texto` logo depois dela é a explicação dela.
- Quebra de linha na pergunta ou numa explicação: `\n` (uma barra de verdade se escreve `\\`). Assim a pergunta longa,
  com um trecho para ler e uma lista, cabe na linha do widget.
- Ler é tolerante: sem acento, `correta`/`verdadeira`/`v` = certa, `incorreta`/`falsa`/`f` = errada, `explicação:` =
  por quê, `multipla`/`v ou f` = várias. O que não se entende não estraga o resto. Escrever é sempre do mesmo jeito.
- Até 12 alternativas (A a L). Com `uma`, só a primeira certa vale (a folha não deixa escrever duas).

## 3. A peça

- **Faixa** (a folha da cor do jeito Pergunta, amarela de recado): o ícone de dúvida, "Questão N" (o número é a ordem
  das questões no texto, por contador do CSS) e, na direita, o que se pede: "Uma certa" ou "Marque as certas".
- **Miolo** (a folha clara): a pergunta; as alternativas, cada uma uma fileira com a letra num círculo (uma certa) ou num
  quadradinho (várias), tocável inteira; e o pé com **Responder** (apagado até escolher, com uma certa).
- **Respondida**: a certa ganha o verde e o visto; a escolhida errada, o vermelho e o X; a certa não marcada (várias),
  o contorno verde tracejado "faltou marcar". A explicação aparece embaixo de cada uma que tem. No pé, o que deu ("Acertou!",
  "Errou: a certa é a B", "2 de 3 certas") e **Tentar de novo**.
- **Na peça do Visual** (editável): mostra a chave (as certas marcadas) e não responde; mexer é na folha.
- Teclado: as alternativas são `radio`/`checkbox` de verdade (setas, Espaço), o foco visível, o resultado num `aria-live`.
- Com a pauta: a faixa tem as duas linhas do card, cada alternativa fecha linhas inteiras, a peça toda também.

## 4. A folha (campo novo `question` em `ui/question-field.ts`, dentro da `widget-sheet`)

- A pergunta numa caixa de texto de várias linhas (markdown à vontade).
- **Uma certa / Várias certas** em recortes (o `segments` da folha).
- As alternativas, uma por fileira: a letra, o texto, a marca de certa (rádio com uma certa: marcar uma desmarca a outra;
  caixinha com várias), o lápis da explicação (abre a caixa embaixo) e tirar. **Alternativa** acrescenta. Começa com 4.
- Falta: a pergunta, duas alternativas com texto, a certa (com uma certa). Trocar para "uma" com várias certas deixa a primeira.
- O palco mostra a peça de verdade, que se pode responder ali mesmo.

## 4b. As respostas na conta (pedido do dono no meio da rodada 1)

"Quero que isso sincronize entre dispositivos e deixe de ser tão instável a alterações. O mesmo para os treinos do
dicionário em widget."

- **Um id estável no widget**: `| id: k3f9a2` no fim da linha da Questão e do Treino. A folha põe um no widget novo (e
  no que abre sem), `montar_questao` e `montar_widget_do_dicionario` também. Mexer no texto da questão, no título ou nas
  palavras do treino não perde a resposta. Sem id (escrito à mão), vale a conta do conteúdo, como antes; achado pelo
  id, também se procura pelo conteúdo (a resposta de antes do id continua).
- **Guardadas na conta**: `core/widget-answers.ts` (os dados puros: limpar, juntar, o que vai para a nuvem) e
  `core/widget-answers-store.ts` (o serviço, em `meu-mural:respostas-widgets:v1`). Com conta, vão no mural privado
  (`respostas`), juntadas resposta a resposta, vale a mudada por último (o molde das marcas do Dicionário). O "Tentar
  de novo" é uma lápide com hora, para o apagar também atravessar os aparelhos. Teto de 3.000 (as mais velhas saem).
- **O Treino** passa a guardar o carimbo 済 aí (o `meu-mural:dicionario:treinos:v1` de antes entra uma vez e sai).
- Limpeza do logout: a chave tem o prefixo; teste em browser-reset.spec.ts; `localHasContent` conta as respostas.

## 5. A AI (MCP e API)

- O guia (`guia_do_murall`) explica a linha, com o exemplo.
- `montar_questao`: recebe a pergunta, as alternativas (texto, certa, explicação) e o tipo, confere (duas alternativas,
  a certa, uma só com `uma`) e devolve a **linha pronta**. O canvas aceita a linha como widget, como as do Dicionário.

## 6. Onde aparece (conferir em todos)

Leitura (com e sem pauta, maximizada e não), ficha do mural (responder não abre a leitura; o resto abre), análise,
Kanban, flashcard (verso), nota colada inteira, card e item de lista, canvas, editor Markdown (Inserir, prévia, tirinha)
e Visual (peça, Editar), visita, compartilhada, lado a lado, PDF, celular, "Copiar como texto", busca do mural.

## 7. As rodadas

1. **O widget**: `widget-questao.ts`, o registro (categoria nova **Estudos**), o ícone, a peça respondível, a folha
   com o campo das alternativas, o PDF e a regra do Visual.
2. **As respostas na conta** (seção 4b): o id estável, o serviço sincronizado, a Questão e o Treino nele.
3. **A AI**: o guia, `montar_questao`, o canvas.
4. **Fechamento**: crítica do Impeccable, `/code-review high`, DESIGN.md, Novidades.

## 8. Onde está

- **Rodada 1 (BUILD 1259, Novidades 1.65.0)**: `contrato/api-v1/widget-questao.ts` (ler, escrever, conferir, `montarQuestao`),
  o registro `QUESTION` em `core/widgets.ts` (categoria Estudos), a peça `ui/question-widget.ts` (vem por `import()` no
  `NoteWidget`, como a ficha colada: ela desenha o `RichText`, que desenha o widget), o campo `ui/question-field.ts` na
  folha, o contador `questao` zerado no `RichText` e na `.vis-folha`, as amostras do PDF. No Visual, a peça selecionada
  (`editavel`) mostra a chave; sem selecionar, responde como na leitura. A marca da alternativa é `.alt-marca` (`.marca`
  é o marca-texto do Visual e vazava). As respostas ainda só na memória da página (`ui/question-answers.ts`).
- **Rodada 2 (BUILD 1260, Novidades 1.65.1)**: `contrato/api-v1/widget-id.ts` (o id, `semId`), o `id:` na Questão e no
  Treino (só vale com um id de verdade: "ID: o que é?" continua a pergunta), `WidgetDef.answers` e o valor `wid` na
  folha (posto no widget que abre sem), `core/widget-answers.ts` (puro) e `core/widget-answers-store.ts`
  (`WidgetAnswers`, `answerPlace`: pelo id e, sem, pelo conteúdo; o Tentar de novo é lápide nas duas chaves). O Treino
  (`DrillResults`) virou um adaptador dela; o `meu-mural:dicionario:treinos:v1` entra uma vez e sai. Na nuvem, a parte
  `respostas` do mural privado, sem pressa: uma resposta sozinha espera 45 s ou vai junto do envio já marcado (uma prova
  no ritmo de ler mandaria um envio por questão, até a pausa dos envios demais). `montar_widget_do_dicionario` e
  `montarQuestao` já saem com id. O `api/test/dicionario.test.ts` não rodava em config nenhuma: entrou no node.
