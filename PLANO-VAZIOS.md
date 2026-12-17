# Plano: o mural vazio num padrão só

Cartão do Kanban Dev Murall "Padronizar menus de murais vazios" (17/dez/2026): os cartões de quando um mural não tem
nada eram parecidos, mas cada um com a sua letra, o seu tamanho e os seus botões. Padronizar todos, inclusive os que
não estavam nas fotos, na estética nova do site.

## O que havia (fotos em `.angular/shots/vazios/antes-*`)

| Onde | Desenho | Título | Texto | Botões |
|---|---|---|---|---|
| Mural (Anotações e Análises) | cartolina verde, tachinha, 3 fichas a giz | pincel 2rem | Kalam 1.2rem | tinta e amarelo, link sublinhado |
| Kanban | cartolina verde, 3 colunas a giz | pincel 2rem | Kalam 1.12rem | tinta e amarelo |
| Flashcards (e o grupo que só lê) | cartolina verde, 3 cartas a giz | pincel 2rem | Kalam 1.12rem | campos de papel, tinta e amarelo |
| Wishlist | cupom com tesoura | Abril Fatface vermelho | Kalam | tinta e amarelo |
| Pra depois | folha de caderno | pincel | Kalam | tinta e amarelo |
| Pixel arts | papel milimetrado, coração | pincel | Kalam | tinta e amarelo |
| Gastos | bilhete bege "Escreva como se fala" | pincel | Barlow e Kalam | nenhum |
| Amigos (Feed) | bilhete de caderno | pincel | Kalam | tinta e amarelo |
| Visita (mural, Flashcards, Kanban, nenhum aberto) | cartolina com **durex** | pincel 1.7rem | Kalam 1.15rem | tinta e amarelo |
| Nada achado, pasta e grupo vazios, só no Kanban | cartolina laranja (`_sem-resultados.scss`) | pincel 1.6rem | Kalam 1.15rem | tinta e amarelo |

## A decisão

Uma peça só, `ui/empty-state.ts` (`<app-empty-state>`), que todos usam. DESIGN.md põe os cartões de vazio na mão do
artesão (são bilhetes na parede), e "Silhouettes, not textures" diz como: a silhueta fica, o resto é liso. Então:

- **A cartolina das fichas de hoje**: o canto de 14px, a sombra das fichas, a fibra só do papel Cartolina, de leve torta
  (-1°), **uma** tachinha (o acento). Verde no primeiro uso (`tom="comeco"`), laranja no "nada aqui" (`tom="nada"`, no meio
  da parede, a tachinha branca). Sem durex, cupom, caderno ou milimetrado: a cor e a forma dizem o que é.
- **Dentro, a mão limpa**: o título à caneta (Caveat 700 2.1rem, o nome das fichas), o texto em Barlow 1rem a 84% da tinta,
  os botões na voz do pé da leitura (`_botoes-do-pe.scss`): um principal (a tinta no fundo leve dela) e os outros quietos.
  Nada de pincel, Kalam ou amarelo.
- **As vagas** (opcional, `[vazio-vagas]`): onde as próximas vão ficar, a giz, da altura do cartão, ao lado dele a partir de
  900px e escondidas abaixo. O tracejado é um só (`.vazio-vaga`); a página diz a forma (as colunas do Kanban com as
  etiquetas, as cartas dos Flashcards).
- **Campos** (o nome do primeiro baralho e o grupo): o campo liso das barras (`limpa.campo`), na tinta da cartolina.
- **Soltar arquivos** em cima (o mural, as Pixel arts): o contorno aceso de `_arrasto.scss` mora na peça.

## Condições do dono → como cumpre

| Condição | Como |
|---|---|
| Estética e uso intuitivo | Um desenho só, o título diz o que falta, o texto diz de onde vem, um botão principal que começa. |
| Reaproveitar, sem repetir | A peça reaproveita `_botoes-do-pe`, `_mao-limpa` (campo), `_arrasto` (alvo), `app-pin`, `.cartolina`. Somem `_sem-resultados.scss`, `.fita-vazio`, `.empty-card`, `.primeiro-ficha` e os CSS próprios de cada página. |
| Compartilhados | Só desenho: nada grava, nada sincroniza. O grupo que só lê e a visita mostram a mesma peça (as mesmas peças do dono). |
| Vários lugares | A lista de cima; cada lugar ganha `expectVazioPadrao` (`src/app/testing/vazio.spec.ts`) num teste. |
| Performance | Nada novo no mural cheio: a peça só existe quando não há fichas. Sem `ResizeObserver`, sem script. |
| Pauta | Não mexe no editor nem na leitura. |
| Impeccable | Contexto e decisão aqui; crítica no fim. |
| Uma por vez | As rodadas abaixo, cada uma com `/code-review medium`, BUILD, build de produção, commit e push. |

## Rodadas

1. **A peça e o mural** (Anotações e Análises, o "Trazendo o seu mural"): `ui/empty-state.ts`, `testing/vazio.spec.ts`.
2. **Kanban e Flashcards** (o primeiro baralho, de um grupo, o grupo que só lê), com as vagas e os campos.
3. **Wishlist, Pra depois, Pixel arts, Gastos e Amigos.**
4. **A visita e o "nada aqui"**: o mural do colega (sem baralhos públicos, sem fichas, nenhum aberto), o Kanban da visita,
   os Flashcards da visita; a busca sem nada, a pasta e o grupo vazios, o só no Kanban (mural, Wishlist, Pixel arts,
   Dicionário). `_sem-resultados.scss` sai.
5. **Fechamento**: `scripts/vazios.test.mjs` (falha se alguém desenhar um vazio à mão), DESIGN.md, crítica do Impeccable,
   `/code-review high`, a suíte uma vez, Novidades.
