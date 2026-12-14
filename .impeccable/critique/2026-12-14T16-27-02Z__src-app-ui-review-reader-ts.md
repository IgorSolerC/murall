---
target: a tela única de ler, criar e editar anotações
total_score: 32
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 3
target_identity: "file:D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\review-reader.ts"
target_fingerprint: "sha256:2ffc23508947a9c9070cfcd728a48a99d1e3f23d614ad654700fa960fe558d3b"
target_path: "D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\review-reader.ts"
timestamp: 2026-12-14T16-27-02Z
slug: src-app-ui-review-reader-ts
---
⚠️ DEGRADED: single-context (o dono pede para não abrir subagentes sem ele dizer)

# A tela única de ler, criar e editar anotações: a crítica do fim

Olhada em 1440×900 e 390×844, clara e escura, a 2x: lendo, escrevendo, Cartolina, Kanban, Flashcards, as partes da linha, Mais, descartar.

## Saúde

| # | Heurística | Nota | O ponto |
|---|---|---|---|
| 1 | Estado do sistema | 3 | Nada diz que há algo por salvar até tentar sair |
| 2 | Mundo real | 4 | O nome na fita, a linha de etiquetas e o "Pregar" falam a língua do mural |
| 3 | Controle | 3 | Esc em camadas, mas Esc repetido fechava à força e perdia o texto (corrigido) |
| 4 | Consistência | 2 | As partes da linha e o Pronto do celular ainda são da mão de papel, dentro de uma máquina limpa |
| 5 | Prevenção de erro | 3 | O nome sem limite e o papel que muda no meio gravavam pela metade (corrigidos) |
| 6 | Reconhecer | 4 | As cinco partes com nome e ponto de "tem algo" |
| 7 | Eficiência | 4 | Ctrl+S, N, Enter do nome ao texto |
| 8 | Estética | 3 | A cabeça e o texto estão no ponto; os p, g e ç das etiquetas saíam cortados |
| 9 | Recuperar do erro | 3 | Os avisos dizem o que fazer |
| 10 | Ajuda | 3 | As dicas dos botões bastam aqui |
| **Total** | | **32/40** | **Bom** |

## Específico do produto
Sim: a fita rasgada, a letra à mão e a linha de etiquetas só cabem no Murall, e ler e escrever é a mesma folha de verdade. O detector só deu avisos de paleta e de escala (o preto da máscara, 10px de canto), todos falsos positivos: são medidas das peças da mão limpa.

## O que funciona
- O texto não se mexe entre ler e escrever, o cursor cai na linha à vista.
- A folha ao lado mostra o que muda sem tirar o texto do lugar.
- O pé: formatar à esquerda, sair à direita, o Salvar aceso sem amarelo.

## Prioridades
- **[P1] As partes da linha (Grupo, Pasta, Tags, Data, Capa, Quem vê) destoam.** Papel granulado, fita amarela no escolhido, "Pronto" tracejado; na leitura escura, um retângulo claro que ofusca. Vestir na mão limpa, escura na leitura escura, só na leitura.
- **[P1] Os descendentes das etiquetas cortados** ("Pôr num grupo" sem a perna do p e do g). Linha de texto com folga, sem mudar a altura da fileira.
- **[P1] O "Pronto" do celular** é um bloco preto com o tique amarelo, o mais forte da tela, e só fecha o teclado. Quieto, como os vizinhos.
- **[P2] Nada por salvar se vê.** Um ponto discreto no Salvar, e a frase no leitor de tela.
- **[P3] No celular, a parte acesa da barra é uma elipse alta**, e o ponto da Cartolina flutua fora dela.

## Pessoas
- **Alex (rápido)**: Esc repetido perdia o texto; corrigido.
- **Casey (celular, uma mão)**: o bloco preto no canto parece o Salvar; toca achando que salvou.
- **Sam (leitor de tela)**: as etiquetas dizem o nome e o valor; faltava saber que há algo por salvar.

## Perguntas
Questions skipped: o dono pediu que as escolhas de estrutura sejam feitas sem rodada de perguntas.
