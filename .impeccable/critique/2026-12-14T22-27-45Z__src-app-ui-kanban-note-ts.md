---
target: "card do Kanban: tags, importância, observação e dependências"
total_score: 18
max_score: 32
na_heuristics: 5,9
p0_count: 0
p1_count: 3
target_identity: "file:D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\kanban-note.ts"
target_fingerprint: "sha256:d456fa7f74e013b0e610999ee1293a328c1b9a58bfbf8a7b82c13f3b7fb7a830"
target_path: "D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\kanban-note.ts"
timestamp: 2026-12-14T22-27-45Z
slug: src-app-ui-kanban-note-ts
---
Method: dual-agent (A: design review · B: detector + overlay)

## Design Health Score: 18/32 (5 e 9 n/a: superfície só de mostrar)

| # | Heurística | Nota | Problema |
|---|---|---|---|
| 1 | Status do sistema | 3 | a observação corta calada |
| 2 | Mundo real | 3 | "0/1" das dependências é abstrato |
| 3 | Controle | 3 | toda etiqueta abre a folha |
| 4 | Consistência | 1 | três gramáticas de etiqueta e quatro inclinações num card; ordem invertida na tira; "+1" nas tags |
| 5 | Prevenção de erro | n/a | |
| 6 | Reconhecer | 2 | título cortado na tira; "0/1" pede memória |
| 7 | Flexibilidade | 3 | duas densidades, teclado |
| 8 | Estética e mínimo | 1 | ~9 marcas em 5 materiais num card |
| 9 | Recuperar de erro | n/a | |
| 10 | Ajuda | 2 | dicas no title |

## Veredito
Específico do produto, mas a especificidade virou fantasia: cinco materiais de papelaria (kraft com fibra e ilhós, etiqueta de bloco listrada, status, selo, fita da finalizada), cada um na fidelidade inteira e num ângulo próprio. Quebra "Silhouettes, not textures", "Order over scatter" e "Crisp edges" do DESIGN.md.
Detector: 5 avisos de deriva (fibra e furo da tag, 0,7rem, 0,76rem); no navegador, 18 marcas, todas falsos positivos (contraste medido contra o feltro, card dentro da coluna) menos o h2→h4 do título, que já existia.

## Problemas
- [P1] O pé pendurado fora da ficha, em uma ou duas fileiras, e 16px + 16px de folga para caber: as etiquetas não são de ninguém e comem o vão.
- [P1] Textura e espalhamento: fibras, ilhós, listras, sombras duplas, cada etiqueta torta para um lado.
- [P1] A importância grita: "MÉDIO" repete o que os tracinhos dizem; o bloco vermelho do Crítico é a coisa mais alta do quadro. As tintas da importância na cartolina não passam de 3:1 em quase nenhuma (laranja na laranja 2,7; vermelho na vermelha 2,7).
- [P2] A observação, que é frase da pessoa, vira caixa alta condensada e corta no meio da palavra; na tira come metade e quebra o título no meio da sílaba no celular.
- [P2] Fileiras gastas: "+1" nas tags (contra a regra de não ter teto/+N).

## Personas
Alex: achar o crítico lendo caixa alta torta. Casey (390px): um card custa ~300px; título quebrado. Sam: 0,68rem condensado e girado, status cortado sem reticências.
