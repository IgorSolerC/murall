---
target: mês a mês dos Gastos
total_score: 27
max_score: 32
na_heuristics: 5,9
p0_count: 0
p1_count: 1
target_identity: "file:D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\spending-columns.ts"
target_fingerprint: "sha256:595f1d2a255d9a8aaf6f63014e64b44c3651dc1eb3e3a40792732d54b3c26f1e"
target_path: "D:\\Projetos\\AvaliadorGamesSolo\\src\\app\\ui\\spending-columns.ts"
timestamp: 2026-12-01T17-24-52Z
slug: src-app-ui-spending-columns-ts
---
⚠️ DEGRADED: single-context (sub-agents not requested by the user in this session)

Target: src/app/ui/spending-columns.ts (Mês a mês dos Gastos: legenda Saídas/Entradas, gasto sem o investido com *).

Design specificity: grounded. The legend reuses the margin-name grid of Para onde foi; the * is the accountant's footnote and opens the chart's own ink tooltip; the invested line uses the legend's stripe swatch.

Heuristics (0-4): visibility 3, match real world 4, control 3, consistency 4, error prevention n/a, recognition 4, flexibility 3, minimalism 3, error recovery n/a, help 3. Total 27/32.

Priority issues:
1. [P1] The * gave no hover affordance: fixed with cursor: help on numbers that carry it.
2. [P2] The average line, the "Média" and the summary's "Saiu" still include the invested, while the numbers under the columns do not. Product decision for the owner.

Minor: the tooltip covers the legend on phones (pre-existing); 12 narrow months drop the swatch and colour the invested number green.

Detector: 7 advisory notes (literal colours and font sizes already in the file before this change); no anti-pattern findings.
