# O ateliê com a folga do Aseprite (30/nov/2026)

Este plano é para quem for implementar, sem precisar da conversa em que nasceu. Comece por "Onde parou".

## 1. O pedido do dono

Com um print do Aseprite (v1.3, tela cheia), remodelar a posição, o tamanho e a exibição dos botões do editor de pixel
art (o ateliê, `src/app/ui/pixel-studio/`):

1. As cores mais coladas umas nas outras: pixel art com muitas cores ocupava espaço demais.
2. As camadas embaixo, e não do lado.
3. Uma opção de exibição: as camadas com prévia (miniatura) ou só com o título (como no print).
4. No geral: entender por que todos amam o Aseprite, e por que o ateliê soa claustrofóbico.

O que o print mostra: menus e, embaixo, uma fita fina de opções da ferramenta; **cores à esquerda** de cima a baixo (a
grade colada, o mapa de cor, a fita do matiz e as duas barras da frente e do fundo); a folha no meio; **ferramentas numa
tira fina à direita**; **a linha do tempo embaixo da folha**, com fileiras baixas (olho, cadeado, nome); a barra de
estado no pé.

Condições do dono:

- Estética, uso intuitivo e fácil, e reaproveitar o que já existe, sem repetir código. Só criar o que for novo mesmo.
- Se mexer com elementos compartilhados, não quebrar a sincronização nem o uso por várias pessoas.
- Testar em todos os lugares em que o componente é usado.
- Impeccable no começo (feito, seção 3) e no fim. **Sem rodada de escolha**: quem implementa decide a estrutura.
- Uma feature por vez, cada uma testada e revisada com `/code-review mid` antes da próxima; `/code-review high` no fim.

## 2. Onde parou

**Rodadas 1 (as cores coladas, BUILD 1152), 2 (as docas, BUILD 1153) e 3 (só o nome ou miniatura, BUILD 1154): feitas
e publicadas.** A **rodada 4** saiu em duas partes, **4a+4b (BUILD 1155)** e **4c (BUILD 1156)**, e a **rodada 5** fechou
o plano (BUILD 1157). **O plano está feito.**

**Rodada 5, como ficou:** a crítica do Impeccable deu 28/40 (dupla: revisão de design e detector; o detector não
achou nada dentro do ateliê, só 33 avisos de desvio de tokens explicáveis, e a CSP do site barra a injeção do script, que
só rodou embutido). Consertado: com as duas partes num lado o mapa deita (`:host(.compacto)` em `color-map.scss`,
`mapCompact`) e a paleta guarda três fileiras; embaixo o editor da cor vai em duas colunas; as barras ganharam o anel de
giz nas cores escuras, a Frente vem antes no Tab e o título do Fundo diz o que o clique faz; o aviso do transparente
cobre o mapa apagado, inteiro; a pega com 24px e acesa com a mão no cabeçalho; o foco da divisória em marca-texto.
O `/code-review high` de todo o plano achou a caixa da prévia velha depois de uma doca trocar de lado (consertado) e
três miúdos (consertados). A build de produção abre com vistas estragadas (JSON quebrado, tipos errados, números
enormes) no padrão, sem erro; a doca de baixo passou a ir no máximo até a metade da janela (o plano já dizia).
O `DESIGN.md` tem a seção "O ateliê com a folga do Aseprite". Ficou para depois, se o dono quiser: a faixa de baixo é
larga para nomes curtos enquanto não há linha do tempo; o vão entre os grupos e o mapa em 1920; "PIXEL PERFEITO" depois
do interruptor. A falha passageira de `pixel-arts-drop.spec.ts` já existia antes do plano (conferido numa worktree limpa
em `76a9d64f`).


**Rodada 4c, como ficou:** a prévia saiu da parte das cores e boia na mesa (`.mesa .previa`, `barras.scss`): sem
ponteiro, esmaece a 12% com o ponteiro perto (`previewNear`, a caixa medida uma vez por tamanho) e enquanto há alças de
seleção; F7 e Exibir › Prévia (`StudioView.previa`). Exibir › Réguas (`StudioView.reguas`; sem elas, `.mesa.sem-reguas`).
A folga do `fit()` no computador é 28 (o padrão de `fitZoom` continua 48). Nas fotos com puppeteer, o recorte do
screenshot dispara `pointerleave`: ler o estado antes de fotografar.


**Rodada 4a+4b, como ficou:** as ferramentas **ficam à esquerda** (decidido: como no Photoshop, no Krita e no GIMP;
com as docas, trocar de lado só mexeria no costume). Tira de 40px, teclas de 32px coladas, a letra do atalho com a mão
ou o foco na tira (`barras.scss`; entrou em FORA_DO_PADRAO das etiquetas). Topo: barra de menus ~34px, opções ~36px,
teclas de 28px, `.ferr-atual` com 150px fixos, o interruptor do kit com `zoom: 0.8` só aqui. A frente e o fundo são um
`ng-template #frenteFundo`: no celular na tira (como antes), no computador embaixo do mapa como duas barras pintadas
com a cor e o nome por cima (`inkLetter`, que usa `lightness` de `ui/free-board/far-palette.ts`). Quem decide é o sinal
`wide` (matchMedia 761px), e só um dos dois lugares monta. O aviso do transparente e o voltar (`#dicaCor`) moram na
linha do Hex no computador. **Depois (30/nov, BUILD 1163):** o dono achou as barras poluídas; a frente e o fundo são os
dois quadrados do celular na ponta da linha do Hex, sem nome escrito (o `inkLetter` saiu), e o voltar é uma tecla.


**Rodada 3, como ficou:** `StudioView.camadas` (`titulos`, o padrão, ou `miniaturas`). Só com o nome, nenhuma
miniatura é montada nem calculada (`thumbsOn` em `layerRows`), a fileira tem 24px (44 no dedo) e o que a miniatura
dizia vira `.camada-nota` (`layerNote`: vazia, escondida, referência N%, grupo, ladrilhos; `aria-hidden`, o nome do
botão já diz). A miniatura é um `ng-template #miniatura` só. **O dono achou o cabeçalho das camadas apertado e
confuso** com o par de teclas Títulos/Miniaturas (oito peças em 288px, três desenhos parecidos): o par saiu, a escolha
mora no "…" do cabeçalho (junto do lugar das camadas; `menuHead`) e no Exibir, e a seta virou o próprio nome
("▾ Camadas 7", `.camadas-seta` dentro do `h3`). Ficaram a pega, o nome e três teclas. Na rodada 4, não pôr teclas
novas nesse cabeçalho.


**A rodada 2 cresceu a pedido do dono (30/nov):** além das camadas embaixo, ele quis mudar a largura das cores, a
altura das camadas e poder **arrastar cada parte para a esquerda, a direita ou embaixo**, "como o Photoshop, os
editores de vídeo e as IDEs". Ficou assim:

- **Três docas** em volta da mesa (`docas.scss`): a grade do `.corpo` é
  `'esquerda ferramentas mesa direita' / 'esquerda ferramentas embaixo direita'`; doca vazia não ocupa nada. No
  computador `.painel` é `display: contents` e cada `.doca` é um pedaço da grade; no celular `.doca` e `.parte` são
  `display: contents` e a folha que sobe continua igual.
- **As partes** são dois `ng-template` (`#parteCores`, `#parteCamadas`) que cada doca monta com `ngTemplateOutlet`:
  mudar de doca recria só aquela parte, nunca duplica o molde. Na mesma doca, as cores vêm antes das camadas.
- **A vista guardada** (`core/pixel-studio-view.ts`): `lugar` (de cada parte), `tam` (largura dos lados, 200 a 520;
  altura de baixo, 64 a 900, e no máximo 60% da janela; 200 de mínimo com as cores embaixo), `divisao` (a parte das
  cores com as duas na mesma doca, 0.2 a 0.8; padrão 0.7 dos lados e 0.6 embaixo) e `camadasAbertas`.
  `dockAtPoint` decide a doca do ponto solto (faixas de 22% dos lados, metade de baixo do meio).
- **A divisória** (`pixel-studio/divisoria.ts`, `app-divisoria`): separador do teclado (setas, Shift x4, Home/End),
  dois cliques voltam ao padrão, `muda` a cada passo e `solta` para guardar; com `proporcao`, a medida é a fração da
  caixa. Ela é a borda de cada doca e o meio entre duas partes. A rodada 4 usa a mesma.
- **A pega** (⠿ no cabeçalho de cada parte): arrastar mostra os três alvos (`.alvos-doca`) e solta; um clique ou Enter
  abre o menu do lugar (`#menuLugar`); o Exibir tem os mesmos lugares. Esc no arrasto deixa onde estava. Com o dedo,
  só o menu.
- **Camadas:** a seta do cabeçalho e o Shift+L recolhem a lista (só no computador); embaixo, a escolhida leva o tom de
  marca-texto na fileira inteira; a escolhida rola para a vista dentro da lista (`keepLayerInView`).
- Testes: `pixel-studio.vista.spec.ts` ("as docas"), `core/pixel-studio-view.spec.ts`. Fotos:
  `.angular/ase-layout/docas.mjs` (`R=nome ONLY=padrao,esq,dupla,baixo,juntas,fechada`).
- Ficou de saber: em 1366 × 657, com as duas partes no mesmo lado, a parte das cores não cabe inteira e rola (a
  divisória dá mais espaço a ela). A rodada 4, com teclas e prévia menores, deve resolver.

## 3. A crítica inicial (Impeccable, 24/40)

O que faz o Aseprite ser gostoso não é o desenho das teclas: é o que elas **não** tomam.

| O que o Aseprite faz | O que o ateliê fazia (HEAD) |
| --- | --- |
| Cada parte tem lugar fixo e rola sozinha; o mapa de cor nunca sai do lugar | Um painel de 288px com tudo empilhado numa rolagem só. Com 61 cores e três grupos, o mapa ficava cortado e **as camadas, fora da tela** |
| A paleta é uma grade colada: 256 cores num palmo | Pastilhas com 5px de vão, 8 por fileira |
| As camadas são uma faixa larga embaixo, com fileiras baixas | Fileiras de 38px no pé do painel da direita |
| Teclas pequenas e coladas numa tira fina, sem letra | Teclas de 44px com 4px de vão e uma etiqueta de letra em cada: 11 etiquetas competindo com os desenhos |
| Duas fitas finas em cima | 92px de topo, teclas de 36px, 22px entre os grupos |
| A frente e o fundo em duas barras largas embaixo do mapa: olhar, mudar e usar a cor no mesmo lugar | A frente e o fundo no pé das ferramentas, o mapa no outro canto |
| A pessoa puxa a divisória, esconde o que não usa, e fica como deixou | Tudo de tamanho fixo, e a vista voltava ao padrão a cada abertura |
| As opções da ferramenta não saem do lugar ao trocar de ferramenta | O nome da ferramenta empurrava as opções |

## 4. O que não muda

- **O mundo:** a base de corte grafite, as tiras em cartolina grafite com letra a giz (o dono pediu o escuro em 30/nov:
  não voltar ao creme), o marca-texto na escolhida, os menus de feltro, as folhas de papel por cima, a mira com a cor
  exata, o xadrez de pontos inteiros. Inspirar-se no Aseprite não é copiar a aparência dele.
- Todos os atalhos e menus que existem.
- **Os dados:** nenhum campo novo no desenho, no arquivo, no widget nem na sincronização; `SYNC_SCHEMA` fica como está.
  Tudo o que este plano guarda é a vista, em `meu-mural:atelie:vista:v1`: só deste aparelho, não sincroniza, sai no
  logout (prefixo certo, gravado por `writeJson`). É o que garante que anotações, canvas e galerias compartilhadas não
  são afetados. Esconder uma camada continua mudando o desenho; **recolher a faixa** ou **tirar a miniatura**, não.
- **O celular (até 760px):** a folha que sobe com as orelhas Cores | Camadas continua. Ganha só as pastilhas coladas e a
  escolha da exibição das camadas.
- Obras sem camadas (os widgets de anotação por extenso, quando `layered()` é falso) não têm a faixa de camadas.

## 5. A forma nova (a partir de 761px)

```
┌ Ateliê  Arquivo Editar Selecionar Imagem Camada Cores Exibir Ajuda      ↶ ↷ [Pronto] ┐  ~34px
├ ✎ LÁPIS │ pincel − 1 +  ■ ●   pontilhado …   simetria …                              ┤  ~36px
├───────────┬───────────────────────────────────────────────────────────────┬──────────┤
│ Paleta ▾ …│                                                     [prévia]  │ ferra-   │
│ ▦▦▦▦▦▦▦▦▦ │                                                               │ mentas   │
│ ▦▦▦▦▦▦▦▦▦ │                          a folha                              │ (~40px)  │
│ (rola só) │                                                               │          │
│ ───────── ├═══════════════ a divisória, que se puxa ══════════════════════┤          │
│ mapa      │ ▾ Camadas 6   ＋ 🖼 …                     [títulos|miniaturas] │          │
│ Hex       │ 👁 Reflexo da luz                                              │          │
│ FRENTE    │ 👁 Árvore                                                      │          │
│ FUNDO   ⇄ │ 👁 Água                                                        │          │
├───────────┴───────────────────────────────────────────────────────────────┴──────────┤
└ x 3 · y 8   32 × 32   − 2000% +                                     Shift: reta…     ┘  ~24px
```

```scss
grid-template-columns: var(--coluna, 244px) minmax(0, 1fr) 40px;
grid-template-rows: auto minmax(0, 1fr) auto 24px;
grid-template-areas:
  'topo  topo    topo'
  'cores mesa    ferramentas'
  'cores camadas ferramentas'
  'estado estado estado';
```

**O truque do molde único (computador e celular):** no celular, cores e camadas moram na mesma folha `.painel`. Para não
duplicar o HTML, no computador `.painel` vira `display: contents`, e os dois filhos viram áreas da grade: uma coluna das
cores nova (a paleta, o mapa e o aviso de importação) em `cores`, e `.camadas` em `camadas`. O fundo, a sombra, o padding
e o `z-index` que hoje estão em `.painel` passam para os filhos no computador, e ficam no `.painel` só no celular. As
variáveis de `escuro.scss` continuam em `.painel` (a herança atravessa o `contents`).

## 6. As rodadas

Uma por vez. Cada uma fecha com: testes novos, `/code-review mid` corrigido, build de produção, fotos, Novidades, BUILD + 1,
commit e push. Depois de cada push o site fica no ar, então cada rodada precisa estar bonita sozinha.

### Rodada 1: as cores coladas (feita)

Decidido: pastilhas quadradas de 20px (Pequenas 15, Médias 20, Grandes 30; no dedo 28, 34 e 46), sem canto e com 1px de
fio escuro entre elas, quantas couberem por fileira (`auto-fill`, tamanho fixo: com `1fr` o fio sairia desigual). A da
frente e a do fundo marcadas **por dentro**. Cabeçalho de grupo de 24px (40px no dedo). A paleta rola sozinha no
computador; no celular rola a folha inteira (rolagem dentro de rolagem no dedo é ruim). `showInk` mexe só no `scrollTop`
da paleta: **não** trocar por `scrollIntoView`, que no celular rolaria o `<dialog>` com a folha fora da tela.

### Rodada 2: as camadas embaixo (feita, e virou as docas: ver seção 2)

- A grade da seção 5 só no que toca às camadas: nesta rodada, as cores e as ferramentas podem ficar dos lados de hoje
  (a troca de lados é a rodada 4), mas o `.painel` já vira `display: contents`.
- **Altura fixa** (padrão 124px: o cabeçalho de 28 e quatro fileiras; 104px em janelas de até 720px de altura), com
  rolagem própria na lista. Não deixar a altura seguir o conteúdo: a mesa se recentra ao mudar de tamanho, e criar uma
  camada faria o desenho pular.
- **A divisória** em cima da faixa: puxa para mudar a altura (limites: 56px e metade da janela), dois cliques voltam ao
  padrão, e no teclado é um `role="separator"` com `aria-orientation`, `aria-valuenow/min/max` e as setas (Shift: passos
  de 4). Não existe divisória no projeto (conferido): criar **uma** peça reutilizável (por exemplo
  `pixel-studio/divisoria.ts`, com `orientacao`, `valor`, `min`, `max` e saída), porque a rodada 4 usa a mesma na largura
  das cores. Gravar só ao soltar. Enquanto puxa, `setPointerCapture` com try/catch (ele lança com o ponteiro já solto).
- **Recolher:** a seta do cabeçalho e Exibir › Camadas, com um atalho livre (proposta: Shift+L; o `l` sem Shift é a Linha
  e já exclui o Shift). Não usar o Tab do Aseprite: aqui ele é a navegação do teclado. Recolhida, fica só o cabeçalho.
- O cabeçalho mantém o que tem: Camadas + conta, Camada nova, Referência, "…". `.cores-fechar` segue só no celular.
- A escolhida: a faixa é larga, então o traço de marca-texto inteiro viraria uma barra amarela de 1.500px. Na faixa, a
  fileira escolhida leva o tom de marca-texto das teclas escolhidas (`rgb(255 218 66 / 0.17)`, letra `--hi`), e a fileira
  toda é o alvo do clique. No celular, o traço de sempre. Atenção: hoje `escuro.scss` põe letra preta na escolhida.
- Camada nova e camada escolhida pelo teclado ou menu rolam para a vista dentro da lista (o mesmo jeito de `showInk`).
- `StudioView` ganha `faixa` (altura) e `faixaAberta`, com limites conferidos em `sanitizeStudioView`.
- Continuam valendo: arrastar a fileira, Alt+↑/↓, F2, dois cliques, o botão direito, o recuo dos grupos (`--nivel`), as
  guardadas do Aseprite só de olhar.

### Rodada 3: prévias ou só títulos (feita; o par de teclas virou menu, ver seção 2)

- `StudioView.camadas: 'titulos' | 'miniaturas'`, padrão **só títulos** (a densidade do print).
- Dois lugares: um par de teclas (`role="radiogroup"`) na ponta direita do cabeçalho das camadas, e Exibir. Vale também
  na folha do celular.
- Só títulos: fileira de 24px, sem miniatura (no dedo, 44px). Com miniaturas: fileira de 40px, a miniatura de hoje.
- Sem miniatura, **não montar** `app-pixel-thumb` nem `app-layers-canvas` (um `@if`, não CSS): em folha grande cada uma é
  um canvas, e `layerRows` nem precisa calcular `art` e `paint`. O molde da miniatura está repetido duas vezes no HTML
  (renomeando e não): juntar num `ng-template`.
- O que a miniatura dizia sem palavras vira uma nota miúda em `--ink-2` na fileira: "vazia", "escondida", "referência
  50%", "grupo", "ladrilhos". O leitor de tela já fala parte disso no `aria-label`: não repetir.
- O ícone das guardadas e o itálico das referências ficam nos dois modos.

### Rodada 4: o lugar e o tamanho dos botões (feita: 4a+4b e 4c, ver seção 2)

- **As ferramentas à direita** (ou continuam à esquerda: decidir olhando, agora que as cores e as camadas vão para onde
  a pessoa quiser). A largura das cores já é a das docas (rodada 2): não criar `StudioView.coluna`.
- **A frente e o fundo** saem do pé das ferramentas e viram duas barras largas embaixo do mapa, pintadas com a própria
  cor e com o nome dela por cima (letra clara ou escura conforme a luz da cor; não achei um ajudante pronto para isso,
  procurar de novo antes de criar), e a tecla de trocar ao lado. Um molde só: tirar `.ff` de dentro de
  `nav.ferramentas` e fazer dela um filho direto da grade, junto dos dois `.cores-botao`; no computador encosta no pé da
  área `cores` (`align-self: end`, com a coluna das cores reservando essa altura), e no celular fica na ponta da tira de
  ferramentas, como hoje. Manter `.ff-cor.frente`, `.ff-cor.fundo` e `.ff-trocar` (os testes usam).
- No computador somem `.frente-amostra` e `.frente-nome` (as barras dizem o mesmo), **por CSS**: no celular ficam. O Hex
  fica entre o mapa e as barras. O aviso do transparente e o "Voltar à da paleta" não podem mudar a altura do bloco, ou o
  mapa pula: pôr os dois na linha do Hex. Manter `.mapa-dica`, `.frente-nome` e `.frente-hex` no DOM (os testes leem).
- **Ferramentas:** teclas de 32px sem vão, numa tira de 40px. A letra do atalho só aparece com o mouse ou o foco na tira
  (`opacity`, sem mudar o layout); o `title` continua dizendo. Na janela baixa todas têm que caber (hoje há uma regra
  para até 820px de altura).
- **Topo:** a barra de menus em ~34px e a das opções em ~36px, teclas de 28px e 14px entre os grupos. `.ferr-atual` de
  largura fixa, para as opções não saírem do lugar ao trocar de ferramenta. O interruptor é `kit.interruptor` (58 × 32),
  **compartilhado**: encolher só aqui, nunca no mixin.
- **A prévia** sai do painel e boia no canto de cima da direita da mesa, sem receber o ponteiro; esmaece quando o mouse
  passa por baixo dela, para nunca atrapalhar o desenho. Exibir › Prévia e o F7. `StudioView.previa`.
- **Réguas:** Exibir › Réguas (`StudioView.reguas`, ligadas no padrão). Sem elas, a mesa vai até a beirada.
- **A folha maior:** a folga de `fit()` cai de 48 (por volta de 28, e conferir que o desenho não fica embaixo das
  réguas). `fitZoom` mora em `core/pixel-tools.ts` e o padrão dele tem teste: mudar o argumento, não o padrão.
- Atualizar a folha dos Atalhos (`KEYS`) com as teclas novas.
- Cuidado: `.grupo-nome` é o rótulo da fita das ferramentas e `.cor-grupo-nome` o dos grupos de cores.

### Rodada 5: o fim (feita, ver seção 2)

- `impeccable critique` no ateliê, consertar o que sair, e depois `/code-review high`.
- `DESIGN.md`: atualizar as seções do ateliê (as da 2229 em diante: editor, camadas, menus, grupos de cores), que hoje
  descrevem o painel da direita, as teclas de 44px e as pastilhas de oito por fileira.
- Abrir a build de produção com a vista guardada no localStorage, inclusive com valores estragados.

## 7. Onde testar

O ateliê é um componente só (`PixelStudio`), montado em: `pages/pixel-arts-page.html` (a galeria e os rascunhos),
`ui/pixel-sheet.html` (a folha da obra), `ui/cover-picker.ts` (a capa desenhada) e `ui/pixel-studio/pixel-field.ts`
(dentro de `ui/widget-sheet.html`: o widget nas anotações, nas resenhas e no que usar essa folha). Conferir em cada um, com e sem camadas. E também:

- Obra de 1 camada, de muitas camadas, com referência, com grupos e camadas guardadas do Aseprite (há arquivos em
  `.angular/aseprite/`: `tudo.aseprite`, `ladrilhos.aseprite`).
- Paletas de 4, 61 e mais de 256 cores; obra de 2048 × 2048 (`.angular/aseprite/mundo-2048.png`).
- 1920 × 1000, 1366 × 657, 1280 × 720, o limite de 761px de largura, e o celular 390 × 844 (as duas orelhas).
- Só com o teclado: a divisória, as teclas novas, F10 e o foco depois de recolher a faixa.

Se a seta de recolher some com o foco dentro da lista, o foco tem que ir para um lugar à vista.

## 8. Como trabalhar neste repositório

- Regras no `CLAUDE.md` da raiz (botões de hover, visita, logout). **Antes do commit:** ler `NOVIDADES.md`. Tudo aqui é
  melhoria: entra na entrada de ajustes do dia (hoje a 1.59.1), trocando o `id` dela.
- Todo commit: `BUILD` + 1 em `src/app/core/build.ts` (conferir com `git rev-list --count HEAD` + 1), no nome do dono e
  **sem** `Co-Authored-By`, um por rodada, e push em seguida. Testar com `npm run test:ci` e `npx ng build`.
- Há coisas soltas no disco que não são deste trabalho (`.impeccable/`, `x/`, `copiar-meus-lembretes.js`,
  `limpar-*.js`, `src/app/zz-diag-temp.spec.ts`, `karma.diag-temp.conf.cjs`, `VARREDURA-SUBSISTEMAS.md`): **não** usar
  `git add -A`; pôr arquivo por arquivo.
- Não rodar prettier em arquivo existente. `pixel-studio.scss` está perto do teto de 32 kB: estilo novo em arquivo à
  parte. Heredoc grande com aspas quebra no bash daqui: escrever o script num arquivo.
- Não editar o molde com a suíte rodando (o molde e o TS compilam em momentos diferentes e tudo falha).
- A janela do Karma costuma ser estreita, e aí vale o CSS do celular: teste de layout de computador precisa fixar o
  tamanho ou conferir a regra de outro jeito. `[maxlength]` em input passa no Karma e quebra no `ng build`: usar
  `[attr.maxlength]`.
- A vista fica no localStorage: limpar `STUDIO_VIEW_KEY` nos `beforeEach`. Quando a prévia passar a ser guardada, o teste
  dela em `pixel-studio.menus.spec.ts` vaza para os outros se não limpar.
- Fotos: `.angular/ase-layout/antes.mjs` (puppeteer sobre a `dist`; `R=nome node antes.mjs` grava em `shots/`, e
  `_base.mjs` semeia uma obra de 61 cores, 3 grupos e 6 camadas). As de antes são `shots/antes-*.png`, as da rodada 1
  são `shots/r1-*.png`. Olhar cada peça de perto em 2x, no computador e no celular. Testes do ateliê e da galeria:
  `bash .angular/ase-layout/t.sh`.
