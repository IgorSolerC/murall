---
target: o ateliê da pixel art depois do PLANO-ATELIE-LAYOUT
total_score: 28
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\pixel-studio\\pixel-studio.html"
target_fingerprint: "sha256:3a15894841b644b209de1c37ef6eb6509a81f4559e3be0f77bd7536114416c7c"
target_path: "D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\pixel-studio\\pixel-studio.html"
timestamp: 2026-11-30T19-16-19Z
slug: src-app-ui-pixel-studio-pixel-studio-html
---
Method: dual-agent (A: revisão de design · B: detector + navegador)

## Nota de saúde (Nielsen): 28/40, bom

| # | Heurística | Nota | O ponto |
|---|---|---|---|
| 1 | Estado do sistema | 3 | A barra da frente com uma cor escura (a Cor 1, #1d1b22) some na tira e parece um campo vazio; o aviso do transparente sai cortado com "…" |
| 2 | Mundo real | 3 | pt-BR claro e convenções do Aseprite; "apaga" no lugar do Hex é enigmático |
| 3 | Controle e liberdade | 3 | Desfazer, Esc cancela o arrasto da doca, dois cliques voltam a divisória, recolher |
| 4 | Consistência | 2 | Clicar em Frente edita, clicar em Fundo troca (duas barras iguais, dois efeitos); a ordem do Tab é Fundo antes de Frente |
| 5 | Prevenção de erros | 3 | Limites desligam o botão e o título diz por quê; a prévia sai do caminho |
| 6 | Reconhecer em vez de lembrar | 2 | A borda das docas só aparece com o mouse em cima; a pega ⠿ é pequena (18px) e apagada |
| 7 | Flexibilidade e eficiência | 3 | Docas, separadores no teclado, Shift+L e F7 no Exibir e nos Atalhos, vista guardada |
| 8 | Estética e minimalismo | 3 | Bem mais calmo que antes; em 1920, um vão na doca da direita |
| 9 | Recuperar de erros | 3 | Erros de importação no lugar; a frase do transparente ilegível sem o mouse |
| 10 | Ajuda | 3 | Dica de modificadores na barra de estado, folha de atalhos com as teclas novas, títulos em tudo |

## Especificidade do desenho

**Revisão:** autoral, não intercambiável. Cartolina grafite, letra a giz, marca-texto na escolhida, "Ateliê" e "Pronto" à mão, alvos tracejados com nomes ditos ("As cores à esquerda"). O Aseprite entrou na estrutura, não na pele. Duas fraquezas: a faixa das camadas de 1.500px é estrutura emprestada ainda sem conteúdo (a linha do tempo não existe), e o marca-texto tem dois dialetos (tom na faixa de baixo, barra cheia nas docas dos lados; decidido no plano).

**Detector:** saída 0, 33 avisos só de desvio do sistema (21 cores, 7 tamanhos de letra, 5 raios de 1px). Todos explicáveis: o mapa de cor precisa das cores puras, o xadrez e as tiras escuras estão no DESIGN.md em prosa e não no cabeçalho, as letras miúdas (0,62–0,74rem) são as dos atalhos e notas. Nenhum anti-padrão nem problema de acessibilidade.

**Navegador:** o script do detector esbarra na CSP do site e no bloqueio de rede privada do Chrome; injetado por dentro, achou 2 anti-padrões, os dois fora do ateliê (a busca da galeria e uma folha escondida atrás). Dentro do ateliê: nenhum controle sem nome na árvore de acessibilidade, contraste do texto nas tiras de 6,5:1 (o mais baixo, a contagem "61") a 16:1.

## O que funciona
1. Um mundo escuro coerente, o da casa, sem copiar a pele do Aseprite.
2. Um modelo de área de trabalho de verdade: três docas, divisórias de teclado, Esc no arrasto, vista guardada e conferida, menu na pega para o dedo e o teclado.
3. Densidade recuperada sem perder a leitura: teclas de 32px, tiras de 28/36px, pastilhas coladas; a folha ganhou muito espaço.

## Problemas prioritários

**[P1] No notebook (1366 × 657), as duas partes na mesma doca cortam o essencial.** Juntas embaixo, a barra do Fundo sai cortada; as duas à direita, a paleta encolhe a 2 fileiras e os grupos somem, porque o mapa, o Hex e as barras ganham o espaço. A paleta é o que um pixel artista mais clica. Conserto: o mapa é que cede (até um mínimo), nunca as barras; a paleta com um piso de 3 fileiras; embaixo, o editor em duas colunas (mapa | Hex e barras).

**[P1] As barras da frente e do fundo quebram a promessa delas.** A cor escura some na tira (o anel claro é fraco); Fundo troca e Frente edita; o Tab chega no Fundo antes. Conserto: Frente primeiro no DOM; o título do Fundo dizer o que o clique faz (traz para a frente); um anel de giz por dentro nas cores escuras; a palavra FRENTE/FUNDO mais forte.

**[P2] O que é flexível é difícil de achar.** A borda da doca é invisível em repouso, o anel de foco dela é preto no grafite, a pega tem 18 × 28px em tinta apagada. Conserto: o anel de foco em marca-texto, a pega de 24px que acende com o mouse no cabeçalho.

**[P2] O transparente na frente.** A frase sai "O transparente não tem cor: esc…" e "apaga" fica sozinho. Conserto: o mapa está apagado nesse estado; a frase inteira por cima dele, sem tirar nada do lugar.

**[P2] A faixa das camadas embaixo é largura sem conteúdo.** Fileiras de 1.500px para nomes de 120px; em 1366 a quinta fileira sai cortada. Conserto possível: ajustar a altura a fileiras inteiras, ou repensar a doca padrão enquanto não há linha do tempo.

## Bandeiras por pessoa
- **Quem vive no teclado:** o Tab chega no Fundo antes da Frente; o foco da divisória quase não aparece no grafite. O resto (F7, Shift+L, as teclas das ferramentas na folha) é excelente.
- **Quem chega pela primeira vez:** não sabe que ⠿ arrasta nem que as bordas puxam; clica em Fundo esperando editar e as cores trocam; vê "Cor 1" como uma barra vazia; não lê o aviso do transparente; cinco "…" iguais.
- **Notebook de 1366 × 657:** as duas partes juntas cortam o Fundo ou matam a paleta; a faixa mostra uma fileira cortada.
- **Celular:** a fita das opções corta em "PONTILHADO" sem aviso de que rola (já era assim).

## Observações menores
- Em 1920, um vão de ~300px entre os grupos e o mapa na doca da direita (o mapa preso no pé).
- A escolhida numa doca do lado é o mais claro da tela, mais que a arte.
- O nome do alvo do arrasto ("As cores à direita") pousa em cima das pastilhas, com pouco contraste.
- "PIXEL PERFEITO" vem depois do interruptor, as outras opções vêm antes.

## Perguntas
1. Enquanto não há linha do tempo, para que serve a faixa de baixo? As camadas cabem à direita, embaixo das cores?
2. A superfície principal da cor é a paleta ou o mapa? Se é a paleta, por que o mapa ganha toda briga de espaço?
3. "Escolhida" devia ter a mesma cara em todo lugar?
