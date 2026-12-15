# Varredura do ateliê de pixel art, comparado ao Aseprite

30/nov/2026. Só leitura: nenhuma linha de código mudou. Li `src/app/ui/pixel-studio/` (o ateliê),
`src/app/core/pixel-art.ts`, `pixel-tools.ts`, `pixel-selection.ts`, `pixel-layers.ts`, `pixel-png.ts`,
`core/aseprite/` e os planos (PLANO-ATELIE, PLANO-ASEPRITE, PLANO-CAMADAS, PLANO-ATELIE-LAYOUT).
Nada foi testado no navegador; o que diz "confirmado" foi confirmado lendo o código, linha por linha.

**Como está ordenado**

- **Crítico**: usado o tempo todo; quem vem do Aseprite sente falta no primeiro minuto (a animação, a mão
  dos atalhos).
- **Importante**: usado muito em todo desenho (o contorno com direção e cor, a opacidade da camada).
- **Útil**: ajuda, mas tem volta.
- **Não importante**: de nicho, ou o Murall já cobre de outro jeito.

Os **defeitos** (o que já existe e está errado) ficam numa lista à parte, no fim, da mais grave para a menos.

---

## O que o ateliê já tem (para a comparação ser justa)

| Área | Já tem |
| --- | --- |
| Ferramentas | Seleção retangular (M), Varinha (W), Mover (V), Lápis (B), Borracha (E), Balde (G, contíguo ou a cor inteira), Conta-gotas (I), Linha (L), Retângulo e Elipse, cheios ou não (U, Shift+U), Mão (H) |
| Pincel | 1 a 16, quadrado ou redondo, pixel perfeito, pontilhado par/ímpar, simetria (de lado, de cima, as duas) |
| Teclas da mão | Alt segura o conta-gotas, Espaço segura a mão, Shift risca a reta desde o último ponto, botão direito pinta com o fundo, roda aproxima, `-` e `+` mudam o pincel |
| Seleção | somar (Shift), tirar (Shift+Alt), inverter, trazer de volta, mover, copiar/colar, esticar pelas alças, virar, girar 90°/180°, recortar a tela na seleção |
| Imagem | tamanho da tela com âncora, virar, girar 90°/180°, contorno (Shift+O), empurrar com Alt+setas |
| Camadas | nova, duplicar, apagar, renomear, esconder, subir/descer, arrastar, juntar com a de baixo (Ctrl+E), até 8 referências com opacidade |
| Cores | 15 paletas prontas, acrescentar/tirar/mover/ordenar cores, grupos de cores, mapa HSV, tirar as sem uso, trocar a paleta convertendo |
| Arquivo | trazer imagem (nas cores da paleta, com as dela, ou como referência), baixar PNG grande, PNG 1:1, `.aseprite`, `.pxmurall`; abre `.aseprite` guardando frames, tags, tilemaps e o que não edita, byte a byte |

---

## Crítico

### C1. Animação (frames e linha do tempo)

O maior buraco. Hoje o ateliê abre só o frame 1 e mostra o aviso da animação
([pixel-studio.ts:310](src/app/ui/pixel-studio/pixel-studio.ts:310), `animNotice`); os outros frames passam
intocados pelo arquivo (PLANO-ASEPRITE.md, A5), mas não se veem nem se editam. Falta tudo do Aseprite:

- a **linha do tempo**: frames × camadas, com as células (cels), acrescentar/duplicar/apagar/mover frame;
- **tocar** a animação no ateliê e na prévia, com a **duração de cada frame**;
- **papel cebola** (onion skin): o frame de antes e o de depois apagadinhos por baixo;
- **tags** (as faixas com nome: andar, pular), com sentido (para a frente, para trás, vai e volta) e repetição;
- **células ligadas** (linked cels): o mesmo desenho em vários frames;
- **trocar de frame** pelo teclado (vírgula e ponto, ou as setas sem seleção, como no Aseprite);
- **exportar** a animação: **GIF** e **folha de sprites** (sprite sheet, com o JSON), que hoje não existem (o
  PLANO-ASEPRITE.md, A12, já deixou o lugar delas na folha Baixar). O widget e a galeria também precisariam tocar.

Meio caminho já está andado: o formato guarda os frames, e as mudanças de tela inteira (girar, virar,
tamanho, paleta) já valem para eles (`CanvasOp`, [pixel-doc.ts:30](src/app/core/aseprite/pixel-doc.ts:30)).

### C2. Alt + clique fora da tela pega o transparente

No Aseprite, o conta-gotas fora do desenho pega a cor transparente: é assim que se "apaga com o botão direito"
depois de trocar o fundo, e se volta ao transparente sem ir à paleta. Aqui o clique fora da tela **não faz nada**:
o conta-gotas sai logo se o ponto está fora ([pixel-studio.ts:1489](src/app/ui/pixel-studio/pixel-studio.ts:1489),
`if (!this.inside(c)) return;`). Vale para os dois botões (o esquerdo põe o transparente na frente, o direito
no fundo) e para o I escolhido, não só para o Alt segurado. A mira também some fora da folha
(`hover` só existe dentro dela, [pixel-studio.ts:1689](src/app/ui/pixel-studio/pixel-studio.ts:1689)), então
nada mostra que o clique ali pegaria o transparente.

### C3. O atalho do tamanho do pincel

O que existe: `-` diminui e `+` (ou `=`) aumenta, de 1 em 1, até 16
([pixel-studio.ts:1982](src/app/ui/pixel-studio/pixel-studio.ts:1982)); nenhum teste cobre esse atalho, e eu
não o rodei no navegador. Se ele não responde para você em alguma situação, isso é um defeito a achar antes de
tudo (o atalho é ignorado com o foco num campo de texto, num menu aberto ou com a folha do tamanho aberta,
[pixel-studio.ts:1825](src/app/ui/pixel-studio/pixel-studio.ts:1825)). O que falta para ficar como a mão espera:

- o **teto de 16** ([pixel-tools.ts:18](src/app/core/pixel-tools.ts:18)); o Aseprite vai a 64;
- mudar o pincel **com o mouse** (a roda com um modificador; no Aseprite isso se escolhe nas preferências do
  editor), sem tirar a mão do desenho;
- o tamanho **escrito** (um campo), e não só os botões − e +.

### C4. Ctrl segurado vira o Mover

No Aseprite, segurar o Ctrl com qualquer ferramenta é o Mover (arrasta a camada ou a seleção) e soltar volta à
ferramenta. Aqui só o Alt (conta-gotas) e o Espaço (mão) são seguráveis
([pixel-studio.ts:1879](src/app/ui/pixel-studio/pixel-studio.ts:1879) e
[1908](src/app/ui/pixel-studio/pixel-studio.ts:1908)); com o Lápis, o Ctrl não faz nada e o traço sai.
É o mesmo tipo de coisa da C2 e da C3: a mão de quem usa o Aseprite faz isso sem pensar.

---

## Importante

### I1. Contorno com direção, lado e cor (o Shift+O do Aseprite)

Hoje o Shift+O pinta, com a cor da frente, os pontos transparentes que encostam **pelos lados** num ponto
pintado, sempre **por fora**, sem perguntar nada
([pixel-selection.ts:218](src/app/core/pixel-selection.ts:218),
[pixel-studio.ts:2164](src/app/ui/pixel-studio/pixel-studio.ts:2164)). O Aseprite abre uma folha com:

- a **direção**: a grade 3 × 3 em que se liga cada vizinho (só os lados = "círculo", com as quinas =
  "quadrado", só horizontal, só vertical, ou qualquer combinação, como só embaixo e à direita para uma sombra);
- **por fora ou por dentro** (o contorno que come a beirada do desenho);
- a **cor** escolhida ali (não só a da frente) e a cor que conta como "fundo";
- a **prévia** antes de aplicar.

### I2. Opacidade e mesclagem da camada

Hoje a opacidade e a mesclagem só existem quando vêm de um `.aseprite`: o ateliê as lê e desenha
([pixel-doc.ts:217](src/app/core/aseprite/pixel-doc.ts:217), `paintLayers`), mas **não há onde mudar**. O menu da
camada tem renomear, esconder, duplicar, subir, descer, juntar e apagar
([pixel-studio.ts:2934](src/app/ui/pixel-studio/pixel-studio.ts:2934)); uma camada nova é sempre 100% e normal.
Falta a folha de propriedades da camada (como a do Aseprite, dois cliques na camada): opacidade (0–255, com a
régua), os modos de mesclagem (multiplicar, tela, sobrepor…, os 19 já desenhados em
[blend.ts](src/app/core/aseprite/blend.ts)) e a cor da etiqueta. A régua da opacidade já existe, mas só para a
referência ([pixel-studio.html:75](src/app/ui/pixel-studio/pixel-studio.html:75)).

### I3. Travar a camada e travar a transparência

Não há trava nenhuma. No Aseprite:

- **travar a camada** (o cadeado): não pinta nem move por engano;
- **travar a transparência** (lock alpha): pinta só onde já há ponto; é o jeito de sombrear e trocar a cor de
  um pedaço sem sair da beirada. É dos mais usados em pixel art.

### I4. Tinta de sombra (shading ink)

O modo de pintar em que o pincel troca cada ponto pela cor vizinha na rampa da paleta (um tom mais escuro com
um botão, mais claro com o outro). Os grupos de cores do Murall já são quase as rampas: falta a tinta. Junto,
as outras tintas do Aseprite: **trocar a cor** debaixo (pintar só sobre uma cor) e **clarear/escurecer**.

### I5. Balde mais esperto

Hoje o balde enche a mancha **exatamente** da mesma cor, ligada **só pelos lados**, olhando **só a camada de
agora** ([pixel-art.ts:665](src/app/core/pixel-art.ts:665)). Faltam:

- a **tolerância** (cores parecidas entram juntas; com paleta indexada, conta pela cor e não pelo número);
- ligar **pelas quinas** também (8 direções);
- **olhar todas as camadas** para achar a beirada (pintar na camada de cor seguindo o traço de outra camada);
- parar na **beirada da seleção** (ver o defeito D4).

A Varinha tem as mesmas faltas ([pixel-selection.ts:34](src/app/core/pixel-selection.ts:34)).

### I6. Mais jeitos de selecionar

Hoje há o retângulo e a varinha. Faltam o **laço** (à mão), o **laço de pontas** (polígono), a **seleção
elíptica**, **escolher por cor** em toda a tela com tolerância, **crescer/encolher/borda** da seleção e
**selecionar o que a camada tem** (Ctrl + clique na camada).

### I7. Girar livre, escalar a obra inteira e aparar

- **Girar em qualquer ângulo**, com o RotSprite do Aseprite (o que gira pixel art sem estragar); hoje só 90° e
  180° ([pixel-studio.ts:2148](src/app/ui/pixel-studio/pixel-studio.ts:2148)). Também inclinar (skew) e girar
  pela alça da seleção.
- **Tamanho do sprite** (escalar todas as camadas juntas, por porcentagem): hoje só o "Tamanho da tela" (que
  corta ou acrescenta borda) e o "Tamanho da seleção" (que estica só a camada de agora).
- **Aparar** (trim / autocrop): cortar a tela no que tem desenho, em todas as camadas.

### I8. Copiar e colar de verdade

A cópia vive só dentro do ateliê aberto ([pixel-studio.ts:2327](src/app/ui/pixel-studio/pixel-studio.ts:2327)):
some ao fechar, não vai para outra pixel art, nem para outro programa, e não vem de outro programa (uma imagem
colada vira a folha "Trazer a imagem"). Faltam: copiar para a área de transferência do sistema (como PNG),
**colar como camada nova**, **colar como pixel art nova** e **copiar mesclado** (Ctrl+Shift+C, todas as camadas
à mostra).

### I9. Pincel da seleção

O Ctrl+B do Aseprite: o pedaço escolhido vira o pincel (carimbo), com as cores dele ou só a forma pintada na
cor da frente. Muito usado para folhagem, tijolos, padrões. Junto, o pincel em **linha** inclinada (o terceiro
jeito do Aseprite, além do quadrado e do redondo).

### I10. Trocar uma cor e ajustar as cores

- **Trocar cor** (Shift+R): uma cor por outra, com tolerância, na camada, na seleção ou em tudo. Hoje o balde
  sem o contíguo faz parte disso, só com a cor exata.
- **Ajustes**: matiz/saturação/luz, brilho/contraste, inverter (Ctrl+I), na seleção ou na camada.

### I11. Modo ladrilhado e grade sob medida

- **Modo ladrilhado** (tiled mode): o desenho repetido em volta, para fazer chão, parede e textura que emendam,
  pintando de um lado e vendo do outro.
- **Grade sob medida** (feita em 14/dez/2026, com o "parar na grade"; PLANO-ATELIE-ASEPRITE.md, rodada G): a grade forte era sempre de 8 em 8 ([pixel-studio.ts:2483](src/app/ui/pixel-studio/pixel-studio.ts:2483));
  no Aseprite se escolhe a largura, a altura e onde ela começa (16 × 16 para ladrilhos, 32 × 48 para
  personagens), e o "parar na grade" do balde e da seleção.

### I12. Paletas de fora e cor com alfa

- **Trazer e levar paletas**: `.gpl`, `.pal`, `.hex`, `.ase`, PNG de paleta, e colar do Lospec. Hoje só as 15
  prontas e a própria feita à mão.
- **Rampa entre duas cores** (o "gradiente" da paleta do Aseprite): escolher duas e preencher as do meio.
- **Alfa no seletor de cor**: a cor meio transparente que vem de um `.aseprite` fica como veio, mas não se cria
  nem se muda o alfa (PLANO-ASEPRITE.md, seção 5); ver também o defeito D5.

### I13. Grupos de camadas feitos no ateliê

Os grupos que vêm de um `.aseprite` aparecem e funcionam ([pixel-layers.ts:52](src/app/core/pixel-layers.ts:52),
`level`), mas não se cria grupo novo, não se põe camada num grupo, não se recolhe, não se esconde o grupo
inteiro pelo olho dele (ele é "guardada": não se edita).

---

## Útil

- **Eixo da simetria móvel**: hoje fica sempre no meio ([pixel-tools.ts:97](src/app/core/pixel-tools.ts:97));
  no Aseprite ele se arrasta, e há as simetrias nas diagonais.
- **Spray** (o borrifo de pontos soltos), **gradiente** (com pontilhado em matriz), **curva** (a reta que dobra
  em dois pontos), **polígono e contorno cheio** (desenhar a beirada à mão e encher).
- **Desfocar e embaralhar** (blur e jumble) do Aseprite.
- **Painel do histórico**: a lista dos passos para voltar a qualquer um; hoje só Ctrl+Z/Y, até 120 passos
  ([pixel-studio.ts:104](src/app/ui/pixel-studio/pixel-studio.ts:104)).
- **Camada a partir da seleção** (nova camada por cópia ou recorte), **achatar tudo** (juntar todas as camadas),
  **camada de fundo** (a que não tem transparente).
- **Prévia em janela própria** (o F7 do Aseprite), que se põe ao lado e se aproxima sozinha; hoje há a prévia
  fixa no alto do painel.
- **Baixar com o tamanho escolhido** (2×, 4×, 10×): hoje o PNG grande escolhe sozinho a escala para passar de 512
  px ([pixel-png.ts:15](src/app/core/pixel-png.ts:15)); e baixar cada camada num PNG.
- **Pincel com a pressão da caneta** (tamanho ou opacidade) e o **estabilizador** do traço.
- **Conta-gotas com opções**: pegar só da camada de agora, ou do desenho todo (hoje sempre do achatado).

---

## Não importante

- **Editar tilemaps e tilesets** (o arquivo já os guarda e mostra; editar é outro mundo).
- **Slices** (as fatias com nome e as 9 partes).
- **Escrever texto** no desenho com uma fonte.
- **Scripts, extensões, atalhos configuráveis, a paleta de comandos.**
- **Modo de cor cinza** e **proporção do pixel** (pixel não quadrado).
- **Pincel acima de 64** e zoom acima de 6400%.

---

## Defeitos encontrados

Ordem: do que mais estraga o trabalho para o que menos.

### D1 (alta). Trazer uma imagem estica e borra a pixel art

"Trazer uma imagem…" (no ateliê, não a importação da galeria) sempre encaixa a imagem **inteira na tela de
agora**, aumentando ou diminuindo ([pixel-art.ts:1086](src/app/core/pixel-art.ts:1086), `fitInGrid`), e o
canvas que encolhe/aumenta usa a suavização do navegador
([pixel-studio.ts:4054](src/app/ui/pixel-studio/pixel-studio.ts:4054), `shrink`, `imageSmoothingQuality = 'high'`).
Confirmado lendo o código:

- um sprite de 16 × 16 trazido para uma tela de 32 × 32 é esticado 2× **com borrão**, e o borrão vira pontos
  de cores erradas na beirada quando cada ponto procura a cor mais perto;
- um de 40 × 40 numa tela de 32 × 32 perde pontos (escala de 0,8);
- não há a opção "do tamanho que é, um pixel por ponto", que é o que se quer quase sempre com pixel art.

### D2 (média). Retângulo e elipse cheios pintam fora da seleção

A forma vazia respeita a seleção; a cheia não. Na forma cheia os pontos são filtrados só por "dentro da tela"
(`inside`), e não por "dentro da seleção" (`paintable`)
([pixel-studio.ts:1566](src/app/ui/pixel-studio/pixel-studio.ts:1566)). Com uma seleção, um retângulo cheio
puxado por cima dela pinta a tela toda debaixo da forma.

### D3 (média, a medir). Balde e mudanças de tela inteira em telas grandes

O balde reescreve todas as fileiras como texto novo, ponto a ponto, mesmo sem seleção
([pixel-studio.ts:1502](src/app/ui/pixel-studio/pixel-studio.ts:1502) e
[1504](src/app/ui/pixel-studio/pixel-studio.ts:1504); [pixel-art.ts:665](src/app/core/pixel-art.ts:665)), e o
desfazer guarda 120 passos contados por quantidade, não por tamanho
([pixel-studio.ts:104](src/app/ui/pixel-studio/pixel-studio.ts:104)). Numa tela de 4096 × 4096 cada balde vira
dezesseis milhões de pontos copiados, e cada passo do desfazer segura a cópia inteira da camada. Não medi:
o PLANO-ASEPRITE.md mediu pintar (40 ms em 2048 × 2048), não o balde. Risco de travar a aba ou faltar memória
depois de alguns baldes; vale medir antes de mexer.

### D4 (baixa). O balde passa por fora da seleção

Com uma seleção, o balde enche a mancha inteira, **inclusive por fora**, e depois apaga o que caiu fora
([pixel-studio.ts:1502-1504](src/app/ui/pixel-studio/pixel-studio.ts:1502)). Resultado: dois pedaços dentro da
seleção que só se ligam por fora dela são pintados juntos. A mancha deveria parar na beirada da seleção.

### D5 (baixa). O mapa de cor não acompanha a cor com alfa

O mapa só aceita a cor de seis letras ([color-map.ts:115](src/app/ui/pixel-studio/color-map.ts:115)). Com uma
cor meio transparente (`#rrggbbaa`, de um `.aseprite`) na frente, o mapa continua mostrando a cor de antes;
arrastar nele parte dessa cor errada. O alfa em si fica (a troca guarda o alfa,
[pixel-studio.ts:3546](src/app/ui/pixel-studio/pixel-studio.ts:3546)), mas o que se vê no mapa não é a cor.

### D6 (baixa). Conta-gotas e "cor debaixo do mouse" ignoram a opacidade e a mesclagem

O conta-gotas e a barra de estado leem o desenho achatado, em que a camada de cima cobre a de baixo sem olhar a
opacidade nem a mesclagem ([pixel-studio.ts:320](src/app/ui/pixel-studio/pixel-studio.ts:320) e
[369](src/app/ui/pixel-studio/pixel-studio.ts:369); [1490](src/app/ui/pixel-studio/pixel-studio.ts:1490)). Numa
camada a 0% (ou numa de "multiplicar"), ele pega a cor que não se vê. Só aparece em arquivos vindos do
Aseprite, por enquanto (I2).

### D7 (baixa). Colar depois de mexer na ordem da paleta troca as cores

O pedaço copiado guarda o **número** da cor, não a cor
([pixel-studio.ts:2330](src/app/ui/pixel-studio/pixel-studio.ts:2330)). Copiar, ordenar a paleta (pela luz,
pelo tom, arrastando uma cor) e colar: o pedaço volta com as cores trocadas. Some junto com o I8.

### D8 (baixa). A seleção não entra no desfazer

Selecionar, somar, tirar e inverter não são passos do Ctrl+Z (o `Snap` não guarda a seleção,
[pixel-studio.ts:107](src/app/ui/pixel-studio/pixel-studio.ts:107)). No Aseprite, Ctrl+Z também desfaz uma
seleção puxada errada; aqui, só o Ctrl+Shift+D traz a anterior.

---

## O plano

A ordem, as decisões, o que se reaproveita e como cada rodada fecha estão em
[PLANO-ATELIE-ASEPRITE.md](PLANO-ATELIE-ASEPRITE.md).
