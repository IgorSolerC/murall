# O topo do site: a linha na parede (08/dez/2026)

Pedido do dono, com o print do topo de hoje: o alto do site (o cartaz MurALL, o varal Anotações · Análises · Outros,
os bottons Perfil · Amigos · Ajustes e o "+ Nova anotação") "está muito perto do header" e "muito destoante" da barra
nova das páginas (PLANO-HEADER.md). Modernizar seguindo "The two hands" do DESIGN.md, "sem ficar muito chato".

Foram cinco versões no laboratório (`.angular/topo-lab/cinco-topos.html`, molde `lab.tpl`, fotos em `fotos/`).
**A escolha (08/dez):** "Amei o 4" no computador; no celular, o pé com as três partes da 5. Depois, no mesmo dia:
"no celular, o seletor entre telas seja como no PC também (se não couber, faça um select)". A mistura está no
laboratório, na seção ★ (fotos `fotos/v4-*-mix.png`).

Processo pedido: este plano; uma rodada por vez, cada uma com `/code-review medium` antes da próxima; `/code-review high`
no fim. Cada rodada com BUILD, Novidades, build de produção, fotos 2x no computador e no celular, commit e push.

---

## 1. O que muda

| Peça | Onde | Hoje | Vira |
|---|---|---|---|
| O nome do site | `site-header.html` `.cartaz`, `shared/topo/_topo-do-murall.scss` | cartolina amarela com duas tachinhas, girada | "Mur" a pincel em giz direto na parede e o recorte rosa do ALL (o mesmo `.recorte`), 1,62rem: o único gesto feito à mão do topo |
| As partes | `.varal` (barbante, prendedores, etiquetas de kraft) | etiquetas tortas penduradas; a aberta em amarelo | palavras na voz dos controles (Barlow Condensed 700, caixa alta), giz a 58% que acende; a aberta em giz cheio com o **fio de 4px da cor da parte** pousado na linha de baixo (Anotações amarelo, Análises rosa, Outros azul: as mesmas do fio do nome da página) |
| Você | `.bottons` (broches de lata com cúpula e brilho) | 44px, girados, nome embaixo | a foto redonda (o emoji na cartolina do perfil, 32px, sem cúpula) e Amigos e Ajustes como botões quietos só com o desenho (40px; 44 no toque); o nome no leitor de tela e na dica; o selo de novidades vira a bolinha vermelha com o número |
| Adicionar | `.adicionar` (a pilha de fichas, a folha de caderno, o cupom) | três materiais | um botão só: o bloco de giz com a tinta escura, "+ Nova anotação" (o nome segue `addTargetOf`; "Guardar jogo" no Pra depois, "Adicionar jogo" na Wishlist) |
| A linha | — | nada separa o topo da página | um fio de 1px (giz a 13%) de ponta a ponta embaixo do topo |
| O respiro | `:host { margin-bottom: 22px }` | ~160px de topo e 22px até o nome da página | 66px de topo e 30px depois da linha |
| O celular | as duas fileiras e o varal | ~192px | o alto só com o nome, você e o "+" (60px); **as partes descem para o pé**: uma faixa creme presa embaixo, três partes com o desenho e o nome, a aberta com a pílula na cor dela |
| As telas da parte | `ui/section-switch.ts` | celular e barra estreita: só os desenhos | o nome em toda largura, como no computador; se não couber, um escolher (`ui/pick-menu.ts`, o menu de feltro com o tique) |
| O cofre | `projects/cofre/src/app/topo/topo.ts` | o mesmo topo de hoje | o mesmo topo novo (o desenho é um arquivo só, `shared/topo/_topo-do-murall.scss`) |

## 2. Decisões

- **T1. Um gesto à mão só.** O nome a pincel com o recorte ALL é a identidade; nada mais do topo é torto, granulado ou
  de papelaria. Tudo o mais é a mão limpa sobre a parede (DESIGN.md, "The one accent").
- **T2. A cor da parte é a do nome da página.** O fio de 4px da parte aberta no topo e o fio do nome da página
  (`ui/page-title.ts`) usam a mesma cor; as cores ficam num lugar só, em `shared/topo-do-murall.ts` (PARTES_DO_SITE
  ganha a `cor`), que o cofre também lê.
- **T3. O topo mede a si mesmo, como hoje** (`container: topo`). Largo (≥ 900px): uma fileira, o nome, as partes, você e
  o botão com o nome inteiro. Médio (640–900px): o botão diz só "Nova"/"Novo" (o resto no leitor de tela). Estreito
  (< 640px, o celular): o alto sem as partes, e o pé.
- **T4. O pé é do celular e fica sempre à mão.** Preso embaixo (`position: fixed`, com `env(safe-area-inset-bottom)`),
  70px; a página ganha esse tanto a mais no pé (`--pe-pagina`), e o que já fica preso embaixo (o aviso, a bandeja de
  marcadas, o relógio do Pomodoro, o sorteio da Wishlist) sobe por cima dele (`--pe-do-site`). Some onde a página é a
  tela inteira (a ficha aberta pelo link, o editor e a leitura em tela cheia, o ateliê): ele mora no topo, que já some
  ali.
- **T5. As telas da parte, sempre com o nome.** O seletor mede a largura que tem; se o nome das três não cabe, vira o
  escolher de um valor: o campo com o nome da tela aberta e a setinha, que abre o menu de feltro com o tique.
- **T6. O cofre acompanha.** O topo dele é o mesmo desenho (sem o botão de adicionar e sem o pé: o cofre não tem
  partes no celular a não ser o varal de links para o Murall, que vira o pé do mesmo jeito).

## 3. As condições de toda feature

| Condição | Como cumpre |
|---|---|
| Reaproveitar, sem repetir | O recorte ALL e o `escondido` de `_topo-do-murall.scss`; os botões quietos na voz do pé (`ui/_botoes-do-pe.scss`); o escolher é o `PickMenu`; as cores e os nomes das partes em `shared/topo-do-murall.ts` |
| Compartilhado (sincronização, várias pessoas) | Nada de dado muda: só desenho e navegação |
| Todos os lugares | O topo aparece em toda página do Murall e no cofre; o seletor de telas na barra do mural (anotações e análises), Kanban, Flashcards, Pra depois, Wishlist, comparação e na linha do nome (`page-title`) |
| Impeccable | Laboratório com as cinco (feito); `craft-floor.md` antes de editar; crítica no fim; DESIGN.md atualizado |
| Uma por vez, `/code-review medium` | As rodadas abaixo |
| `/code-review high` no fim | Rodada 4 |

## 4. As rodadas

1. **As telas da parte com o nome** (`ui/section-switch.ts`): o nome em toda largura; a régua (o próprio seletor,
   medido) decide se cabe; não cabendo, o `PickMenu`. Testes: `barra-limpa.spec.ts` (larga, média e estreita com o
   nome; numa barra de 240px, o escolher), o escolher navega.
2. **O topo no computador** (`site-header.html`, `shared/topo/_topo-do-murall.scss`, o cofre): a linha na parede,
   larga e média. `site-header.spec.ts` (a varredura de 288 a 1384px: nada encosta, nada sai, alvos de 40px, as partes
   numa fileira, a mesma altura em toda página) e `topo.spec.ts` do cofre.
3. **O pé no celular**: o alto estreito e o pé preso embaixo; o que fica preso embaixo sobe; o pé some na tela cheia.
   Testes do pé (as três partes, a aberta, o lugar das coisas presas embaixo).
4. **Fechamento**: DESIGN.md ("Topo: varal e bottons" e o item 13 de "What still contradicts it"), a crítica do
   Impeccable, `/code-review high`, a suíte inteira uma vez.

---

## 5. O que mudou no caminho (feito, 08/dez)

| Rodada | Commit | BUILD | O que entrou além do plano |
|---|---|---|---|
| 1 | 1f350bbd | 1312 | As cápsulas dos grupos no `--paper` da barra (o dono achou feio o creme rebaixado); no toque, 34px como no computador, com a margem invisível de 40px só em `:is(button, a)` |
| 2 | 26c22e4c | 1313 | O topo 16px mais perto do teto (~25px até as peças) e 44px até o nome da página ("muito longe do teto", "muito perto do conteúdo"); o nome do botão desce 0.07em para a caixa alta ficar no meio |
| 3 | 2d34c05b | 1314 | O pé virou uma **doca** solta (58px, 8px das bordas, canto de 16px; o de 70px colado embaixo era "muito grande e meio feio"), com o "+" em tinta no meio e Amigos na ponta; uma linha só já a partir de 560px; a bolinha de novidades no `--hi`, 15px, com o número medido no meio; as partes fechadas em giz a 84% (58% eram "muito apagadas") |
| depois | 2608e87a | 1315 | A sombra do teto (degradê de 32% a 0 atrás do topo, para as paredes claras); o perfil acende no quadrado, sem aro; a nota aberta com a parede em `blur(20px)` e travada; a sombra das cartolinas mais transparente |
| 4 | 5e568425, depois | 1316–1317 | DESIGN.md ("Topo: a linha na parede", o item 13 feito, as sombras e o véu), a crítica (25/36), `/code-review high`, a suíte. E os pedidos do dono no fechamento: 4px entre a foto, Amigos e Ajustes; a sombra do teto mais forte (50%) e mais longa (320px), que sai do topo para a casca da página (`shared/topo/_sombra-do-teto.scss`) para passar por trás do nome e da barra; 36px entre o nome da página e as cápsulas (o dono quis o nome longe das cápsulas, não da barra: o vão até a barra voltou aos 12px); o botão de adicionar some no Perfil, em Amigos, nos Ajustes e nas Novidades |

Ficou de fora de propósito: o pé não some na tela cheia por conta própria (ele mora no topo, que já some ali); a bolinha amarela é a exceção do dono ao "amarelo só para foco e seleção".
