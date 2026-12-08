---
target: barra do alto das páginas (depois do PLANO-HEADER.md)
total_score: 24
max_score: 36
na_heuristics: 9
p0_count: 0
p1_count: 3
target_identity: "file:D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\page-title.ts"
target_fingerprint: "sha256:ff8d1d2f63be2d4b80e386f1d503aec48c3978a8430162da026c2c48dc564732"
target_path: "D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\page-title.ts"
timestamp: 2026-12-08T16-38-35Z
slug: src-app-ui-page-title-ts
---
Method: dual-agent (A: revisão de design com as fotos e o código; B: `impeccable detect --json` nos moldes e no styles.scss; o detector no navegador foi barrado pela CSP do app)

# Crítica: a barra do alto das páginas depois do PLANO-HEADER.md (08/dez)

Alvo: `.pasta` (src/styles.scss), ui/page-title.ts, ui/section-switch.ts, ui/pick-menu.ts, ui/_mao-limpa.scss.
Comparação: a crítica de 06:32 do mesmo dia (area-bar.ts, 20/36).

## Veredito

Específica e disciplinada. A barra é a janela medida da leitura (14px, creme liso, a sombra das janelas, a voz do
pe.botao); o que a faz Murall é a linha do nome (a Caveat com o fio de 4px da cor), as cápsulas na cor de cada grupo e
o menu de feltro com o tique. As duas mãos se leem na tela: o cartaz e o varal em cima, a máquina quieta embaixo. O
risco mudou de lado: antes era fantasia demais; agora, na largura média e estreita, é "uma fileira de desenhos sem nome".

## Heurísticas de Nielsen

| # | Heurística | Nota | O que pesa |
|---|---|---|---|
| 1 | Visibilidade do estado | 3 | Seção, grupo, ordem e filtros ligados à vista; o ligado (13%) e o principal (9%) quase iguais |
| 2 | Linguagem do mundo real | 3 | Português simples, o adicionar diz o objeto; os desenhos das seções são fracos; Data/Criação/Alteração se sobrepõem |
| 3 | Controle e liberdade | 3 | Esc, migalhas, pílulas com X, Limpar tudo, o menu fecha no próprio botão |
| 4 | Consistência | 3 (era 1) | Uma barra, uma voz, a mesma ordem; sobram quatro jeitos de "ligado" e a engrenagem depois do Estudar |
| 5 | Prevenção de erros | 3 | O adicionar e a tecla N pelo mesmo ajudante; some onde não há objeto |
| 6 | Reconhecer em vez de lembrar | 2 | Até 1100px as ferramentas ficam só com o desenho; duas grades quase iguais nas vistas; o `title` não existe no toque |
| 7 | Flexibilidade e eficiência | 3 | "/", N, as setas abrem o Ordenar na opção de agora; sem busca por letra num Ordenar de 12 |
| 8 | Estética e minimalismo | 2 (era 1) | No computador ~3 (sem contagens, logos, amarelo de ação, tracejados); no celular ~1: o primeiro card perto de y≈600 |
| 9 | Recuperar de erros | 3 | Busca vazia com Limpar, filtros com X (lido no código) |
| 10 | Ajuda | 2 | Só o "?" dos Gastos; o resto é `title` |
| | **Total** | **27/40** | Nas nove da crítica anterior: **24/36** (era 20/36) |

## Carga cognitiva

- Mural das anotações a 1280: 13 alvos na barra; com as cápsulas e o cartaz, ~22 acima do primeiro card (eram 24–28).
- Passam de 4: o Ordenar das anotações (12 opções soltas), o das análises (3 + a leva "Nota"), a barra da Wishlist (12 alvos).
- Flashcards: de 13 itens para as seções, a contagem e 4 ferramentas; a contagem ainda são 4 números.

## O que ficou bom

1. Uma barra em toda página, feita de um lugar só (`.pasta`, os pe.*, janela/campo/pílula): mudou tudo junto. O Ordenar e o Nível são o menu do site, sem o select nativo.
2. A linha do nome é o único acento: identidade sem fantasia, a cor do varal seguindo até o nome.
3. Acessibilidade cuidada: os nomes escondidos continuam lidos e vão no `title`; aria-current, aria-haspopup/expanded/controls; as setas abrem o menu; caixas de 44px no toque; a barra mede a si mesma (container query).

## Prioridades

1. **[P1] O principal e o ligado são o mesmo objeto.** Estudar tudo (9%) e MUST 1º/a vista/Hoje (13%) se confundem; na Wishlist dois ligados lado a lado e nenhum principal. Correção: diferentes no tipo, não em 4% de tinta (o principal com o nome em toda largura e um fio de tinta, sempre na ponta; o ligado como o DESIGN.md "Chosen / on"; Hoje/Este mês como botões quietos, apagados quando já se está lá).
2. **[P1] Só desenhos na largura média.** 9 desenhos no mural a 1024, duas grades iguais, o Kanban que lê "|'|", a direção da ordem sem estado. Correção: as 4 vistas num PickMenu "Vista: Lista" (o desenho e o nome em cada linha), redesenhar Kanban e Flashcards, a direção dentro do Ordenar.
3. **[P1] No celular, a primeira tela ainda é quase toda máquina.** Cartaz ~192px + nome + cápsulas + a barra em 3 linhas; as seções com 40×38. Correção: a barra numa linha de 44px (a seção num menu, a busca que abre, Filtrar e um Mais com o resto); as seções com 44; depois o cartaz do topo (item 13 do DESIGN.md).
4. **[P2] A barra quebra em linhas pela largura.** A 860 o mural e as análises viram 2 linhas; a 700, 3. Correção: o tab-fit nas ferramentas, com um Mais para as que não cabem, e a busca que vira desenho antes de quebrar.
5. **[P2] O Ordenar.** 12 opções soltas e parecidas; o anel preto na escolhida parece foco; no celular o menu abre no meio da tela. Correção: levas com legenda (Sua ordem, Datas, Conteúdo, Pessoas); o ligado como tique e fundo; o anel só no teclado; no celular, a folha de baixo.

Menor (P3): "10 para hoje" em Caveat é número na letra dos nomes; o número poderia ir no Estudar.

## Sinais por pessoa

- **O dono, num notebook de 1024:** as duas grades, "PRIORIDADE ˅" sem o verbo ao lado da direção sem estado, MUST 1º e a tesoura ligados juntos, o Nova coluna sem nome no computador e com nome no celular.
- **Quem chega agora:** as seções sem nome na barra estreita, o "+" e o alvo (Treinar) soltos nos Flashcards, os três pontinhos coloridos sem legenda, ajuda só nos Gastos.
- **No celular:** a barra em 3 linhas, as seções abaixo de 44, o "+ Nova" no alto longe do polegar, o Ordenar no meio da tela, o aviso de backup empurrando ~240px.

## Menores

- styles.scss ainda fala em "picote vertical" e a variável do fio é `--picote`, sem os tracejados.
- As seções inativas a 62% e 34px, contra 70% e 38px da leitura.
- As dicas da busca cortam no meio da palavra a 1024 ("Procurar na wishl").
- Pixel arts e Dicionário com o mesmo vermelho no fio do nome.
- Os Gastos têm duas faixas sob o cartaz (a barra e o "Anote:").
- O detector (B) só deu avisos: os raios de 8, 10 e 14px e o 0,72rem estão na tabela da mão limpa do DESIGN.md, mas não na escala YAML do alto dele; o preto "linha 0" nos moldes é o estilo computado sem a folha do app; o 1,8rem do nome no celular é o único tamanho sem registro.

## Perguntas

1. Se ninguém distingue as quatro vistas a 1024, a vista é decisão de todo dia para estar na barra, ou um ajuste do grupo na engrenagem?
2. Nas Anotações e Análises o varal já diz o nome da parte: a linha da Caveat ganha os 46px dela, ou só as cápsulas ficam ali?
3. A barra do celular poderia ser o pé da leitura, uma linha de caixas de 44px embaixo, perto do polegar?

## Comparado com a de 06:32 (20/36)

Melhorou: consistência (1→3), minimalismo no computador (contagens, logos e tracejados fora), a pasta dos Flashcards (13 itens → lugares fixos), o amarelo como ação (fora), o adicionar errado (consertado), o Ordenar pontilhado (o menu de feltro), as caixas de 44px no toque.
Ficou: reconhecer (2; as duas grades e agora os desenhos sem nome em toda página na largura média), ajuda (2), a primeira tela do celular, o nome da parte dito duas vezes.
Novo: o principal e o ligado iguais, e a barra que quebra em linhas.

Questions skipped: o dono pediu para não perguntar nada nesta sessão ("Nao me pergunte nada"); as prioridades ficam registradas para as próximas rodadas.
