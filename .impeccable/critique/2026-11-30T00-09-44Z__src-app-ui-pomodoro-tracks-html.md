---
target: música do Pomodoro (lista e canto)
total_score: 29
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 1
target_identity: "file:D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\pomodoro-tracks.html"
target_fingerprint: "sha256:529791c252bc71a726242320c7e6b039c78c5361973f29fc64d9b2f42680ea71"
target_path: "D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\pomodoro-tracks.html"
timestamp: 2026-11-30T00-09-44Z
slug: src-app-ui-pomodoro-tracks-html
---
Method: dual-agent (A: design review · B: detector + browser)

## Design Health Score: 29/40 (Bom)

| # | Heurística | Nota | Problema |
|---|---|---|---|
| 1 | Visibilidade do estado | 2 | A aba que não toca ficava muda (consertado: "tocando na outra aba do Murall") |
| 2 | Mundo real | 4 | "começando…", "esperando um clique na página", motivos sem códigos |
| 3 | Controle | 3 | Escolher a música não tem volta clara quando ela falha |
| 4 | Consistência | 3 | Três verbos de tocar com o mesmo ▶ |
| 5 | Prevenção de erros | 2 | Nada avisa antes que um link não toca fora do YouTube |
| 6 | Reconhecer | 3 | O motivo fica preso à música, mas só na memória da aba |
| 7 | Eficiência | 3 | Sem "tirar as que não tocam" |
| 8 | Minimalismo | 3 | A linha da vez pode empilhar 4 textos pequenos |
| 9 | Recuperação | 3 | O motivo é claro, mas a linha não oferece ação |
| 10 | Ajuda | 3 | O porquê da pílula fica num title (não aparece no toque) |

## Especificidade
Feito para o Murall: linha de índice, marca-texto, caneta azul do estado e caneta na tinta do erro para o motivo. O estado ainda é só texto.

## Detector
pomodoro-tracks.html: 1 aviso (design-system-color, h3 "Suas músicas" em rgb(0,0,0): falso positivo provável, herdado). pomodoro-corner.ts e pomodoro-sheet.ts: limpos. Overlay no navegador bloqueado pelo CSP da build de produção.

## Problemas prioritários
- [P1] A aba que não toca é muda. CONSERTADO (estado outra-aba).
- [P2] A linha que falhou não oferece saída (tirar da lista / abrir no YouTube junto do motivo). /impeccable clarify
- [P2] Estado e motivo não chegam ao leitor de tela (aria-live ou aria-describedby). /impeccable audit
- [P3] O mesmo ▶ para tocar agora, neste estudo e no próximo. /impeccable clarify
- [P3] O porquê da pílula "Tocar a música" só no title. /impeccable clarify

## Personas
Casey (celular): o porquê da pílula some no toque. Riley (duas abas): a escolha na aba que não toca era desfeita sem aviso (consertado o estado; o recado continua na aba do som). Sam (leitor de tela): estados mudam sem anúncio.
