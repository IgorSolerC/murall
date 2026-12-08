# O alto das páginas: a mistura escolhida (08/dez/2026)

Pedido do dono (cartão "Repensar header de busca principal das páginas"): o alto de cada página (o logo, a contagem, as
orelhas e a pasta de ferramentas) rouba a atenção e é pouco intuitivo, e os botões dos Flashcards estão mal arrumados.
Antes de mexer, a varredura e a crítica (`.impeccable/critique/2026-12-08T06-32-36Z__src-app-ui-area-bar-ts.md`, 20/36),
a filosofia nova no DESIGN.md ("The two hands": o que é técnico pende para o limpo, no molde da leitura maximizada) e
dez alternativas (`.angular/header-lab/dez-headers.html`).

**A escolha (08/dez), uma mistura da 4, da 2 e da 1** (molde em `.angular/header-lab/mistura.html`, fotos em
`.angular/header-lab/fotos-mistura/`):

- **Da 4:** sem os logos no alto; o nome da parte escrito à caneta, com o fio de 4px da cor dela, **fora da barra**, na
  parede. Os grupos viram **cápsulas** na mesma linha do nome; claras, e a do grupo aberto com a cor dele.
- **Da 2:** a escolha entre Mural, Kanban e Flashcards (e Mural, Pra depois e Wishlist) **dentro da barra**, no começo.
- **Da 1:** o formato geral da barra: a janela creme da leitura, com a busca lisa.
- **Análises:** os murais (Jogos, Filmes, Livros…) são **cápsulas como as dos grupos das Anotações**, do que tem mais
  análises para o que tem menos (mudou de ideia depois do print 2: nada de seletor à parte).
- **O menu dos murais** (o bloquinho de papel rasgado que o `kind-switcher` abre hoje) passa a ser o menu de botão
  direito (`ui/context-menu.ts`, o feltro), como o "Mais" dos grupos: é o que se abre no "Mais" das cápsulas dos
  murais quando nem todos cabem (pedido do dono em 08/dez, com o print do menu de hoje).
- O rascunho dele mostra a barra em três larguras: larga com os nomes das ferramentas; média só com os desenhos;
  estreita com as seções também em desenho (folha, colunas, carta com "?").

Processo pedido: este plano; uma rodada por vez, cada uma com `/code-review medium` antes da próxima; `/code-review high`
no fim. Cada rodada com BUILD, Novidades, build de produção, fotos 2x no computador e no celular, commit e push.

---

## 1. Como é hoje (o que muda)

| Peça | Onde | Hoje | Vira |
|---|---|---|---|
| A pasta de ferramentas | `.pasta` em `src/styles.scss` (≈ linha 690), usada por `ui/wall-toolbar.html` (mural de anotações e de análises, e a visita), `pages/kanban-page.html`, `pages/study-page.html`, `ui/visit-study.html`, `pages/calendar-page.html`, `pages/spending-page.html`, `pages/pixel-arts-page.html`, `ui/dictionary-view.html`, `pages/queue-page.ts`, `pages/wishlist-page.ts` | papel manilha com grão, cantos de 6px, picote tracejado entre os grupos, botões "impressos" com marca-texto amarelo no ligado | a janela da leitura: creme liso (`--paper`), cantos de 14px, a sombra das janelas, 54px; fios de 1px; os botões na voz do pé (`ui/_botoes-do-pe.scss`); ligado = fundo de tinta a 13% |
| A busca | `ui/search-strip.ts` com `glued` | etiqueta de papel colada, torta, com fita | o campo liso: 40px, cantos de 10px, fundo de tinta a 6%, a lupa a 55%, a tecla `/` |
| As orelhas dos grupos | mixins `abas-de-grupo`, `aba-de-grupo`, `mais-de-grupo` de `ui/_divisorias.scss`: `ui/note-tabs-bar.ts`, `ui/study-group-tabs.scss`, os quadros do Kanban, as vistas do Calendário e dos Gastos | abas de pasta manilha de pé sobre a pasta | cápsulas (999px) claras, Barlow 600; a aberta na cor do grupo; o Mais é mais uma cápsula |
| A barra da página | `ui/area-bar.ts` (em `app.html`) | etiqueta do mural, seções a giz com marca-texto, o logo da seção na ponta direita e a contagem | o nome da parte à caneta com o fio de 4px, e as cápsulas ao lado; sem logo, sem contagem |
| As seções | `ui/area-bar.ts` | fora da pasta, em cima | um seletor de três no começo da barra (`.seg`), com o nome; estreito, só o desenho |
| O seletor de mural das Análises | `ui/kind-switcher.ts` na `area-bar` | etiqueta com bloquinho que abre | cápsulas, uma por mural, da que tem mais análises para a que tem menos |
| Os Flashcards | `pages/study-page.html` (≈ linhas 62–241) | 13 itens numa linha, três números de "hoje", lápis e engrenagem lado a lado | lugares fixos: as seções, a trilha, um medidor de hoje, Treinar, Novo (menu), Estudar 6, a engrenagem na ponta; a segunda linha da barra com as cartas |
| O botão de adicionar | `ui/site-header.ts` (`addLabel`) | "Nova anotação" num baralho, "Nova resenha" no Dicionário | diz o objeto da página, ou some |

## 2. Decisões

- **H1. Uma barra só, a mesma em toda página.** A barra é a `.pasta` de sempre, com o desenho trocado num lugar só
  (`styles.scss`): todas as páginas mudam juntas e nenhuma fica com o papel velho. As classes ficam (`.pasta`,
  `.pasta-linha`, `.pasta-grupo`, `.tinta`, `.campo`), porque os testes e as páginas as usam; o que muda é o desenho.
- **H2. Ligado não é amarelo.** O botão ligado (vista, Marcar, Must 1º, Hoje, Este mês) ganha o fundo de tinta a 13% e a
  tinta cheia; o principal (Estudar) é tinta cheia sobre 9%. Amarelo fica para o foco e a seleção.
- **H3. Os grupos são cápsulas, em toda página que os tem.** O desenho mora nos mixins de `_divisorias.scss` (que
  todas as abas de grupo usam); o menu de cada uma (segurar, botão direito, arrastar, o Mais medido por `tab-fit.ts`)
  não muda.
- **H4. O nome da parte, uma vez, fora da barra.** "Anotações" nas três seções das Anotações, "Análises" nas três das
  Análises; nas páginas de Outros, o nome delas com a volta "← Outros". Caveat com o fio de 4px da cor da parte (a do
  varal). Os logos saem do alto (ficam nos vazios e na prateleira de Outros); as contagens saem de vez.
- **H5. As seções dentro da barra.** Um seletor de três no começo da linha de cima da barra. A peça é uma só
  (`ui/section-switch.ts`), que acha as seções e a aberta pelo endereço, como a `area-bar` faz hoje; quem tem barra a
  põe como primeiro item.
- **H6. As larguras do rascunho.** A barra mede a si mesma (container query): larga, as ferramentas com o nome; média,
  só o desenho (o nome vai para o leitor de tela e o `title`); estreita, as seções também só com o desenho. No celular,
  a mesma regra da estreita, e as cápsulas numa fileira que corre de lado.
- **H7. A visita usa as mesmas peças** (regra do CLAUDE.md): a visita monta a `WallToolbar` e as `StudyGroupTabs`;
  muda junto. O que é do dono (engrenagem, Marcar) continua só dele.

## 3. Condições do dono → como cumpre

| Condição | Como |
|---|---|
| Estética e uso intuitivo; reaproveitar | Os números vêm da leitura maximizada (`_botoes-do-pe.scss`: `pe.botao`, `pe.quieto`, `pe.principal`); a barra é a `.pasta` de sempre redesenhada; as cápsulas são os mixins de `_divisorias.scss`; as seções saem da `area-bar` para uma peça só |
| Compartilhados | Nada novo grava; os grupos compartilhados continuam com a marca de quem vê (`app-access-tag`) dentro da barra |
| Várias telas | A barra aparece em 11 lugares (tabela do item 1) e na visita; cada rodada fotografa todos, computador e celular |
| Visita | H7; `scripts/visita-mesmas-pecas.test.mjs` continua passando, e a seção nova entra em `PECAS` |
| Botões de hover dos cards | Não mexe nos cards |
| Logout apaga tudo | Nada novo no armazenamento |
| Impeccable | Crítica antes (feita) e no fim |
| Uma por vez | As rodadas abaixo |

## 4. As rodadas

1. **A barra limpa e as cápsulas** (H1, H2, H3). `styles.scss`: a `.pasta` vira a janela (cantos de 14px, `--paper`, a
   sombra da leitura, fios de 1px no lugar do picote, o `.pasta-baixo` com o fio); `.tinta` na voz do pé, o ligado com o
   fundo de tinta; o `.campo` do Ordenar sem o sublinhado pontilhado. `search-strip` com `glued`: o campo liso.
   `_divisorias.scss`: as abas de grupo viram cápsulas e a borda da pasta some onde elas ficam. Páginas com regra
   própria (Flashcards `.estudar`, Calendário e Gastos `.hoje`, Pixel arts, Dicionário) acertadas para não voltar ao
   amarelo. Fotos de todas as páginas.
2. **O nome e as seções** (H4, H5). *Feita em 08/dez (BUILD 1301): `ui/page-title.ts` com o `TitleDock` (a página que
   tem cápsulas de grupo põe a linha nela, com as cápsulas dentro; a página sem barra recebe as seções na linha do
   nome, na parede), `ui/section-switch.ts`, `ui/kind-tabs.ts` (também na página de Outros, no lugar do
   `kind-switcher`, que saiu). Os Flashcards no seletor são o monte de cartas: a carta com "?" já é a anotação que
   sumiu.* `ui/page-title.ts` (o nome, o fio, a volta) e `ui/section-switch.ts` (o seletor de
   três); a `area-bar` deixa de ter logo e contagem e vira a linha do nome, com as cápsulas ao lado (quem tem grupos põe
   as suas na mesma linha). As Análises trocam o `kind-switcher` pelas cápsulas dos murais, pela quantidade; os que não cabem vão para o
   "Mais", no menu de feltro (`ui/context-menu.ts` / `ui/tab-more.ts`), nunca no bloquinho de papel.
3. *Feita em 08/dez (BUILD 1302): o "para hoje" à caneta; `.acoes-de-hoje` com Treinar, Novo (o remendo, com Novo
   flashcard e Trazer anotações) e Estudar (apagado em dia; Retomar no pausado); a visita usa o mesmo
   study-page.scss. E o pedido do dono no meio: as seções com a palavra no meio (a classe global `.rotulo` empurrava
   8px).* **Os Flashcards** (item 6 da tabela do DESIGN.md): os lugares fixos, um medidor de hoje, o menu Novo, a engrenagem na
   ponta; o mesmo na visita.
3a. *Feitas em 08/dez, pedidos do dono no meio, com prints:* (BUILD 1303) o caminho das pastas e o do baralho, quem vê
   o grupo ("Com Bruna") e a linha de anotar dos Gastos na mão limpa, em `ui/_mao-limpa.scss` (janela, campo, migalha);
   as seções nos Flashcards sem baralho (a linha do nome traz as suas quando nenhuma barra as tem; `ui/title-dock.ts`).
   (BUILD 1304) os filtros ligados em pílulas; a barra a 12px das cápsulas.
3b. **A varredura do alto das páginas** (o dono, 08/dez: "faça uma varredura para encontrar todos os itens assim nos
   headers de páginas que não se encaixam na nova filosofia"). Fotos de todas as páginas, no computador e no celular,
   com o Filtrar aberto e com filtros ligados (`.angular/header-lab/r5`, `estados`). O que é conteúdo (as cartolinas da
   primeira vez, as folhas do Calendário, as cabeças de seção do mural, o botão de adicionar) fica na mão artesanal. Na
   máquina, o que destoa, cada um numa rodada:
   - *Feita (BUILD 1305).* **A cartela do Filtrar** (`ui/filter-card.ts`, `ui/filter-sheet.ts`, `_paper-kit.scss` `cartela`,
     `_filtro-linhas.scss`): papel granulado com fita-crepe, linhas e recortes tracejados em maiúsculas de etiqueta, a
     conta à mão e o Pronto de marcador amarelo. Vira a janela: fios de 1px, recortes em pílulas (o escolhido no fundo
     de tinta), a conta em Barlow, o Pronto `pe.principal` e o Limpar tudo `pe.quieto`.
   - *Feita (BUILD 1306).* **O aviso de backup** (e os outros avisos do topo): papel serrilhado com o botão de marcador. Vira a janela creme
     com o texto em Barlow, o botão principal e o Depois quieto.
   - *Feita (BUILD 1307).* **O Ordenar e o Nível** (e os outros `.campo` com `<select>` nativo): escolher um valor é o menu de feltro com o
     tique (DESIGN.md, "Menus"), não a lista do sistema.
4. *Feita em 08/dez (BUILD 1308): a `.pasta` é o container `barra`; até 1100px as ferramentas ficam só com o desenho
   (o nome em `span.tinta-nome` ou no span ao lado do desenho, escondido mas lido, e no `title`; o valor do Ordenar e as
   contagens ficam); até 820px as seções também (ui/section-switch.ts). O principal (Estudar, Retomar, Copiar baralho)
   guarda o nome. No celular, a mesma regra, em caixas de 44px; as cápsulas seguem numa fileira só com o Mais medido
   (nada fica escondido rolando de lado), e o mural de anotações, com nove controles, usa duas fileiras.*
   **As larguras e o celular** (H6): os nomes das ferramentas somem na média, as seções viram desenho na estreita; no
   celular, cápsulas que correm e a barra em caixas de 44px.
5. *Feita em 08/dez (BUILD 1309): `addTargetOf` (core/areas.ts) diz o que o adicionar e a tecla N criam; nos Flashcards
   e nas páginas de Outros sem objeto, o botão some. Saíram `ui/section-logos.ts` (ninguém usava; e a linha do
   `scripts/matizes.test.mjs`) e o `SpendingStore.barSummary`; a coluna da ordem do Dicionário sem o marca-texto. O
   DESIGN.md tem "A barra da página (header pass, 2026-12-08)" no lugar das duas seções velhas.*
   **O botão de adicionar diz o objeto**, e a limpeza: os logos ficam só onde são conteúdo; DESIGN.md com a seção nova
   no lugar de "A barra da página" e "Logos das seções".
6. *Feita em 08/dez (BUILD 1310): o `/code-review high` achou só imports sobrando (`PickOption` em quatro páginas), já
   tirados; o teste do PickMenu prende o campo no alto da janela (na suíte, o menu subia por falta de espaço). A crítica
   (`.impeccable/critique/2026-12-08T16-38-35Z__src-app-ui-page-title-ts.md`) dá 24/36 nas nove heurísticas da de 06:32
   (que deu 20/36), 27/40 com a 9. Fotos em `.angular/header-lab/final`.*
   **Fechamento:** `/code-review high`, a crítica do Impeccable, fotos.

### O que a crítica de 16:38 deixa para depois (P1 e P2, nenhuma feita)

1. O principal e o ligado diferentes no tipo, não em 4% de tinta; o principal sempre na ponta (a engrenagem dos
   Flashcards antes dele).
2. Na largura média: as quatro vistas num PickMenu "Vista", Kanban e Flashcards redesenhados, a direção dentro do Ordenar.
3. O celular: a barra numa linha de 44px (seção num menu, busca que abre, Filtrar e um Mais), as seções com 44px; depois
   o cartaz do topo (item 13 do DESIGN.md).
4. A barra não quebra em linhas: o tab-fit nas ferramentas, com um Mais.
5. O Ordenar em levas com legenda (Sua ordem, Datas, Conteúdo, Pessoas); no celular, a folha de baixo.
