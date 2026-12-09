---
score: 23
method: dual-agent
target_identity: "file:D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\review-reader.ts"
target_fingerprint: "sha256:7e41272beee2c794f369c050bcbdfa69e82f4187c287d6b81680e5ff4db3c0e3"
target_path: "D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\review-reader.ts"
timestamp: 2026-12-09T05-46-41Z
slug: src-app-ui-review-reader-ts
---
Method: dual-agent (A: revisão de design sobre as fotos 2x e o código do laboratório · B: detector na linha de comando + navegador, com a camada do detector barrada pela CSP da página)

# Crítica final: o Editar no lugar e o texto único (PLANO-TEXTO-UNICO.md, rodada 6)

Alvo: a anotação maximizada com o Visual no lugar do texto (laboratório lab/editar-na-leitura) e a folha única da leitura, do Visual e da cartolina.

## Veredito
Feito para este produto, não genérico: a fita do título, a letra à mão, os riscos a lápis, os cards de papel, os jeitos das tabelas e os widgets são do Murall. O melhor da peça é a troca em si: apertar Editar não mexe linha nenhuma (a diferença de pixels é só o spoiler e os relógios). O ponto fraco era o pé da escrita, que parecia colado por cima.

## Nielsen (0–4): 23/40 antes das correções
Visibilidade 2 · Mundo real 3 · Controle 2 · Consistência 3 · Prevenir erros 1 · Reconhecer 3 · Eficiência 2 · Estética 3 · Recuperar 2 · Ajuda 2.

## Detector (B)
review-reader.ts: 0. rich-editor.ts: 8 e review-card.ts: 6, todos avisos e nenhum nas linhas novas (máscaras com #000, sombras, o balão da Fala, letras pequenas de etiqueta): deriva antiga, fora desta rodada. Nos .scss, um aviso de fonte (Klee One fora do DESIGN.md), também antigo.

## Prioridades e o que foi feito
- P0 Fechar ou minimizar no meio perdia o texto calado: FEITO. O X, o Minimizar, o fundo, o voltar e trocar de nota passam pelo mesmo whenFree/release dos editores ao lado e perguntam na folha do site; abrir outra nota começa lendo.
- P1 As caixinhas das tarefas cortadas na margem do Visual: FEITO. O corte de lado começa na margem; a prova por pixels passa a fotografar a margem (o ponto cego da D7).
- P1 O pé em duas camadas com margens negativas: FEITO. Uma faixa só, a régua com o Cancelar e o Salvar na ponta, sem a faixa vazia de baixo.
- P2 Sem sinal de que se escreve: EM ABERTO. O pé da escrita (a régua e o Salvar) é o sinal; tirar o tamanho do texto do topo enquanto se escreve mudaria o topo e a linha do texto no celular (a prova acusou 3%), e o texto não pode se mexer.
- P2 A régua do celular cortada pelo lugar dos botões: FEITO. Os botões só com o desenho no celular (o nome no leitor de tela e no title).
- Eficiência: FEITO. Ctrl+S (e Ctrl+Enter) salva; Esc cancela, perguntando se mudou algo.
- Rascunho fora da memória (recarregar perde): EM ABERTO, para a decisão do dono (teria de entrar na limpeza do logout).

## Perguntas
Questions skipped: o dono pediu para seguir sem perguntar.
