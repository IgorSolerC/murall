# Marca-páginas nas anotações

Pedido do dono em 09/dez/2026 (cartão "Adicionar marcar pagina…" do Dev Murall), feito a partir de 16/dez. O problema:
lendo uma anotação longa, fecha-se para ver outra coisa e, na volta, não se sabe mais onde estava.

## O que é (o brief do Impeccable, modo Operate)

- **Quem e quando:** quem lê uma anotação comprida na leitura (maximizada, lado a lado, visita), no computador e no
  celular, e precisa largar e voltar. O que importa é achar de novo a linha, de relance, sem pensar.
- **A peça:** uma fita que sai da beirada esquerda da folha, na altura da linha marcada, com a ponta em V (o desenho
  do Paint do dono). Na mão limpa (DESIGN.md, "Silhouettes, not textures"; pedido do dono em 16/dez, que achou o cetim
  "bem feio"): cor lisa com uma luz de cima, cantos de fora redondos, sombra curta; a cor é a forte do card puxada 30%
  para a tinta dele (o tom da fita do nome da nota), e no escuro a tinta clara do card escuro. Cores da mesma tabela dos cards do texto
  (`$papeis-dos-cards`, `CALLOUT_PAPERS`): Vermelho (padrão), Laranja, Amarelo, Verde, Verde-água, Azul, Lilás, Rosa,
  Pardo, Cinza.
- **Sem ruído:** nada aparece até o mouse passar por uma linha; aí a fita dela surge apagada, na margem, como um
  convite ("Marcar esta linha"). Um clique marca (a fita entra, na cor de antes). Um clique na fita que já está lá abre
  o bilhete dela: a cor, uma nota curta, quem vê e Apagar.
- **Achar de volta (o que resolve o problema):** a fita mais perto que ficou fora da tela aparece em pé, pendurada no
  alto da folha (ou subindo do pé), presa na beirada e não numa linha; um toque rola até a linha.
- **Teclado:** o "Marcar onde estou" do Mais marca a primeira linha à vista e põe o foco na fita (o Enter abre o
  bilhete; Esc fecha só ele; as setas andam pelas cores).
- **Celular (sem mouse):** as fitas marcadas estão sempre lá, estreitas, na beirada; marca-se pelo remendo "Marcar"
  que já aparece ao selecionar um trecho (junto de Citar e Nova nota). O mesmo remendo serve no computador e no teclado.

### Fora (de propósito)

- Nada na cartolina do mural, no "Ver só a cartolina", no PDF, no Visual enquanto se escreve e nas análises (só
  anotações de texto; o canvas e o Dicionário não têm linhas).
- Quem visita vê as públicas e o bilhete delas só para ler; não marca (como o estudo: o progresso é de quem lê).

## Os dados

`Review.bookmarks?: Bookmark[]` (só nas anotações, em `sanitizeNote`), até 60 por anotação:

```ts
interface Bookmark {
  id: string;        // 'b' + 6 a 24 letras
  line: number;      // a linha do texto (a do data-l da leitura)
  text: string;      // a linha como estava (sem as marcas de lista/tarefa/título), até 120 letras: acha a linha de novo
  color?: string;    // a palavra da cor (CALLOUT_PAPERS); sem ela, vermelho
  note?: string;     // a nota curta, até 140 letras
  public?: true;     // sem o campo, só quem marcou vê (o que falha cai no privado)
  at: string;        // quando mudou por último (a junção fica com a mais nova)
}
```

- **Achar a linha** (`placeOf`, puro): a linha guardada, se ainda tem o mesmo texto; senão a de mesmo texto mais perto;
  senão a mesma linha (ou a última). A mão que escreve também acerta: salvar um texto novo
  (`rebaseBookmarks`, pelo diff de linhas de `core/merge3.ts`) leva cada fita para onde a linha dela foi.
- **Junção** (`mergeBookmarks`, como o `mergeDoneBy`): fita a fita pelo id; a apagada de um lado sai; mudada dos dois,
  a mais nova (`at`). Nunca briga, nunca abre a folha de conflito. Ligada em `ficha-merge.ts` (a conta) e em
  `mergeNote` (as compartilhadas).
- **Quem vê:** na sua anotação, todas moram nela; o mural público (`publicDoc` do cloud-sync) leva só as públicas.
  Na compartilhada, as públicas vão no conteúdo (todos que a têm veem, e quem visita o mural de cada um), e as
  privadas vão no lugar de cada pessoa (`Personal.bookmarks`, o `lugares` do mural privado), como a fixada: o conteúdo
  nunca leva a privada de ninguém. Quem só lê a compartilhada marca para si (privada); pública, só quem escreve.
- **Limite aceito:** as privadas de uma compartilhada moram no lugar, e os lugares de dois aparelhos se juntam pelo
  mais novo inteiro (como a fixada, a pasta e as tags de hoje): duas fitas privadas postas na mesma compartilhada em
  dois aparelhos antes de um sincronizar ficam só as do último. Toda mudança de fita grava com a hora de agora
  (`updatedAt`), senão o lugar e a sincronização da conta não a veem como nova.
- **Aba velha:** o campo é novo, não sobe `SYNC_SCHEMA`; a aba velha grava sem perder o campo (`keep-unknown`). Nada
  novo no navegador além do que já sai na limpeza do logout (as anotações e os lugares).
- Copiar a anotação (`note-copy`) não leva as fitas; a API e o MCP passam o campo adiante sem mexer.

## Condições do dono → como cumpre

| Condição | Como |
|---|---|
| Estética, intuitivo, reaproveitar | Cores e papéis da tabela dos cards; remendo da seleção para o celular; bilhete na mão limpa (`_janela-limpa.scss`); linhas pelo `data-l` que a leitura já põe (`ui/mark-changes.ts`); diff de `merge3`. Novo só a fita e a camada dela. |
| Compartilhadas | Junção fita a fita sem conflito; privadas fora do conteúdo; leitor marca para si. Teste com duas pessoas marcando ao mesmo tempo. |
| Todos os lugares | A leitura é a mesma peça em todo lugar (mural, lado a lado, link, visita, Kanban): uma camada só dentro da `.body`. Conferir maximizada, lado a lado, visita, claro e escuro, computador e celular. |
| Performance | Nada no mural nem na cartolina; na leitura, a camada só mede as linhas marcadas (poucas) e o hover lê uma linha por quadro (rAF). |
| Impeccable | Este brief no começo; `critique` no fim. |
| Uma por vez + `/code-review` medium | Rodadas abaixo, cada uma revisada antes da próxima; `/code-review high` no fim. |

## Rodadas

1. **Dados** — `core/bookmarks.ts` (tipo, sanitizar, achar, rebase, junção, só as públicas), `sanitizeNote`, as duas
   junções, `Personal`, o mural público, a cópia, o rebase ao salvar (ReviewStore e SharedStore). Specs puros + aba
   velha + compartilhada.
2. **Marcar** — `ui/marca-paginas.ts` na `.body` da leitura: as fitas, a fantasma do hover, o clique que marca, o
   remendo "Marcar" da seleção; a visita mostra as públicas.
3. **Editar** — o bilhete da fita (cor, nota curta, quem vê, Apagar) e a nota no hover da fita.
4. **Achar** — as fitas fora da tela na quina de cima/baixo, o toque que rola até a linha.
5. **Fim** — Novidades, crítica do Impeccable, `/code-review high`, build de produção, suíte uma vez, commit e push.

**Feito em 16/dez/2026 (BUILD 1417, Novidades 1.67.0):** as cinco rodadas, a fita refeita na mão limpa a pedido do dono e
o "Marcar onde estou" (da revisão high). Fica de fora, aceito: a fita numa linha reescrita nos dois aparelhos ao mesmo
tempo pode cair uma linha ao lado (o rebase acha pela linha e pelo texto).

**Crítica do fim (16/dez, BUILD 1418):** a crítica do Impeccable (28/40) achou a nota digitada que se perdia ao trocar de
fita pelo teclado, o foco que caía no nada depois de Apagar, as fitas na ordem de criação para o Tab, o hover que
remontava todas as linhas a cada quadro e a medida a cada transição da janela; tudo consertado. Ficam para o dono
decidir: tocar na margem marcar também no celular, e o alvo de toque da fita no celular.

**Tocar na margem (16/dez, BUILD 1419, pedido do dono):** tocar na margem esquerda ao lado de uma linha marca, também
no celular, em dois toques: o primeiro mostra o convite (a fantasma meio apagada, que some em 4 s), o segundo na mesma
linha marca; com o mouse a fantasma já aparece ao passar, e um clique marca. Na linha marcada, abre o bilhete. Só vale o
vão em volta do texto (o alvo contém o texto e o toque fica à esquerda dele): nada no texto, numa tarefa, num link, no
sumário ou na capa, e nada quando o toque solta uma seleção.

## Pente fino (21/dez/2026)

Pedido do dono: "o visual extremamente bugado. As animações não aparecem no lugar certo. Quando você scrolla, ela fica
interpolando até o lugar certo de um jeito extremamente artificial." Reproduzido no navegador e medido na crítica do
Impeccable (o detector e o navegador, em paralelo à revisão de design).

### O que está errado (medido)

1. **A fita de fora da vista corre atrás da rolagem.** Ela fica no texto que rola, em `top: var(--rolagem)`, e o JS a
   devolve ao alto a cada evento de rolagem. O navegador rola o texto num fio próprio e o evento chega um quadro (ou
   mais) depois: a fita desce junto com o texto e volta, a cada quadro (medido: 400 a 600 px de deslize antes de a
   conta chegar). E a que passa a valer só aparece depois da detecção de mudanças, outro quadro.
2. **Tocar na fita de fora da vista anima no lugar errado.** A entrada da fita (220 ms) é tocada no quadro seguinte ao
   clique, com a fita ainda a mais de mil pixels, fora da vista; a rolagem suave chega depois de a animação acabar. O
   olho não vê nada ao chegar.
3. **A fantasma fica para trás ao rolar.** Ela mora na linha em que o mouse estava; rolando sem mexer o mouse, ela vai
   embora com o texto (medido: 310 px longe do ponteiro) e chega a ficar em cima da fita presa no pé.
4. **A fantasma pisca entre os parágrafos.** No vão entre dois blocos ela some e volta com a entrada de novo.
5. **O bilhete pula a folha.** Abrir o bilhete de uma fita perto do pé rola a folha de uma vez (`scrollIntoView` sem
   suavidade) em vez de abrir para cima.
6. **Fitas pequenas demais para o dedo.** No celular a área de toque é ~26 × 25 px.
7. **A presa cobre a fita da linha perto da beirada.** Com uma fita visível logo abaixo do alto, a presa (e a área de
   toque dela) fica por cima: tocar na de baixo pula para a de cima (provado no celular).
8. **O bilhete cobre a linha marcada.** Ele abre em cima do parágrafo da fita, e a linha some atrás dele.
9. **Apagar não tem volta.** Só o aviso "Marca-página tirado.", sem Desfazer.

Crítica do Impeccable no começo: **23/40** (`.impeccable/critique/2026-12-21T15-41-04Z__src-app-ui-marca-paginas-ts.md`).

### Como fica

- **Presa de verdade (rodada 1).** A fita de fora da vista mora num trilho `position: sticky` dentro da camada das fitas:
  o navegador a segura no alto da folha no mesmo fio em que rola o texto, sem JS na rolagem (o mesmo jeito do sumário
  "Nesta nota" e da fita da voz, que já ficam presos na folha que rola). A camada ganha a altura do que rola (medida
  só quando algo muda de tamanho), para o trilho poder andar a folha inteira. Qual fita fica presa é uma conta da
  rolagem, que só acorda o Angular quando outra fita entra ou sai. A fita presa entra saindo da beirada e sai voltando
  para ela (`animate.enter`/`animate.leave`, como na Wishlist e nas cartelas). A faixa da beirada é dela: a fita da
  linha que chega a menos de uma fita da beirada some (a presa já a mostra), e as duas nunca ficam uma sobre a outra.
- **Chegar onde está a fita (rodada 2).** Tocar na fita presa rola até a linha; a animação espera a rolagem acabar
  (`scrollend`, com uma folga para quem não tem) e então a fita dá um toque para fora e o trecho marcado acende uma vez
  na cor dela e apaga (o mesmo gesto do "chegou" do Kanban: uma vez, para o olho achar onde ela foi).
- **Fantasma que acompanha (rodada 3).** Rolando com o mouse parado, a fantasma vai para a linha que está debaixo dele;
  no vão entre blocos ela fica onde estava (nada pisca); some ao sair da folha, enquanto o bilhete está aberto e
  enquanto o botão do mouse está apertado (selecionando texto).
- **O bilhete abre para onde cabe (rodada 4).** Abre logo embaixo da linha da fita (a linha marcada fica à vista); sem
  lugar embaixo, acima dela; sem lugar nenhum, a folha rola suave até ele. Apagar ganha o Desfazer no aviso. Área de
  toque maior no celular (a margem em volta da fita), sem mudar o desenho.

### Fora (de propósito)

- O desenho da fita, as cores e a margem: são os aprovados pelo dono em 16/dez (aparência congelada). O contraste da
  cor lisa no creme (~2:1) fica como está; a sombra curta e a ponta em V a separam do papel.
- Um clique na margem marca com o mouse: pedido do dono em 16/dez (a crítica sugeriu tirar; fica).
- Os dados, a junção e as compartilhadas: nada muda (só a peça da leitura). A visita monta a mesma peça.

### Condições → como cumpre

| Condição | Como |
|---|---|
| Reaproveitar | Sticky como o sumário e a fita da voz; `animate.enter/leave` como a Wishlist; o "chegou" do Kanban; `lineElements`/`elementFor` de `mark-changes.ts`. Nada de peça nova. |
| Compartilhadas | Só a peça visual; `mudaFita`, a junção e o `Personal` ficam iguais. |
| Todos os lugares | A leitura é a mesma em todo lugar: conferir maximizada, normal, lado a lado, visita, claro e escuro, computador e celular, com o texto ampliado. |
| Performance | Nenhum JS de posição na rolagem; a conta de qual fita fica presa é um laço pelas fitas (poucas) e só escreve um sinal quando muda. A fantasma na rolagem lê uma linha por quadro, como no movimento do mouse. |
| Impeccable | Crítica no começo (esta) e no fim. |
| Uma por vez + `/code-review` medium | Rodadas 1 a 4, cada uma revisada antes da próxima; `/code-review high` no fim. |

### Feito (21/dez/2026)

As quatro rodadas, cada uma com a revisão medium e o que ela achou consertado:

- Rodada 1: o trilho sticky (a presa medida no lugar em toda rolagem, antes e depois do evento) e a faixa da beirada.
  A revisão achou a camada com a altura velha quando o que vem depois do texto cresce: agora ela ouve todos os filhos
  da folha.
- Rodada 2: a chegada depois da rolagem. Sem `scrollend` (o Safari antigo), ela espera a rolagem ficar quieta por
  150 ms, em vez de um tempo fixo que caía no meio de uma rolagem longa.
- Rodada 3: a fantasma segue o mouse parado na rolagem (também quando ela estava escondida numa linha marcada). No vão
  entre blocos só fica se estiver do lado do mouse: com a folha rolada, a linha antiga já foi embora, e ela some.
- Rodada 4: o bilhete abaixo da primeira linha do trecho, ou acima sem lugar embaixo (`ondeCabe`, direto no elemento,
  sem pular). Apagar tem Desfazer no aviso, que devolve a fita igual, também com a leitura fechada. O alvo do dedo
  chega perto dos 44 px no celular sem mudar o desenho.

Conferido no navegador no computador e no celular, claro e escuro. Testes em `review-reader.marca-paginas.spec.ts`.
