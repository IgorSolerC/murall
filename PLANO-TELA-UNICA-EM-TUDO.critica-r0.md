Method: dual-agent (A: design review · B: detector + browser)

Target: o editor de sempre nas análises (src/app/ui/review-editor.html) e a leitura de uma análise (review-reader.ts), antes da R1 do PLANO-TELA-UNICA-EM-TUDO.md. Fotos de antes: .angular/pulos/tudo (seis murais, pendente, desejo, nova; 1440x900 e 390x844; claro e escuro).

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|---|---|---|
| 1 | Visibility of System Status | 3 | Prévia e média ao vivo; no celular a prévia só na aba Cartolina |
| 2 | Match System / Real World | 3 | "Peso normal" no critério que já conta dobrado |
| 3 | User Control and Freedom | 2 | Sem Cancelar no pendente e no desejo; Editar troca a folha por outro modal |
| 4 | Consistency and Standards | 1 | Leitura e editor são dois mundos para a mesma ficha; o mesmo ícone diz Trocar e Rejogada |
| 5 | Error Prevention | 3 | Validação no lugar; no celular, Remover em vermelho logo acima do Salvar |
| 6 | Recognition Rather Than Recall | 2 | Pesos escondidos em quatro selects; ícones sem nome no pé do celular |
| 7 | Flexibility and Efficiency | 2 | Mudar um número: Editar, modal, rolar, salvar, voltar |
| 8 | Aesthetic and Minimalist Design | 2 | Três vozes de letra, tracejados por toda parte, faixa colorida com textura (a mão suja na escrita) |
| 9 | Error Recovery | 3 | Mensagens específicas |
| 10 | Help and Documentation | 2 | O bônus explicado em três linhas; o peso, em nenhuma |
| **Total** | | **23/40** | **Aceitável, com uma falha de consistência** |

## Design Specificity Verdict

LLM: feito para o Murall (a nota circulada a caneta, "Como foi? / Que nota?", "Mesma opinião de…", o vinil), mas em duas eras: a leitura é a mão limpa; o editor é a papelaria antiga vestindo maquinaria (faixa colorida com textura, alfinete, chips e réguas tracejadas, botão amarelo), o que o DESIGN.md proíbe na escrita.

Deterministic scan: review-editor.html 1 aviso (design-system-color, rgb(0,0,0) no h2 do título, falso positivo de binding sem estilo computado); review-reader.ts limpo. Na página: o CSP do app (script-src 'self') barra o detect.js, sem sobreposição visual. Varredura headless da URL (mural vazio): skipped-heading h2 "O que achou?" → h4 "Nome do jogo" na nova; contraste 4,1:1 no cartão do mural vazio sobre a textura (limítrofe).

## Overall Impression

A leitura já é a folha certa; o editor é o que sobra de antes. A maior oportunidade é a própria R1–R7 do plano: escrever a análise onde ela é lida, com o boletim virando o controle.

## What's Working

- A voz e a nota circulada a caneta: julgar parece corrigir uma prova à mão.
- A prévia na parede pontilhada responde "como vai ficar pregada": fica, como a Cartolina na folha ao lado.
- A leitura escura segura bem (o bilhete da nota e o boletim leem).

## Priority Issues

- **[P1] Dois mundos para a mesma ficha.** O editor quebra a mão limpa e não bate com a escrita da anotação. Fix: escrever na leitura; os chips viram a linha-da-nota (valor quando lido, verbo quando vazio), o pé é a barra de 54px (Mais | Cancelar + Pregar). → D3, D7. /impeccable distill
- **[P1] A nota é uma grade à parte e o texto fica por último.** 44 alvos de 0–10 e quatro selects antes de "O que achou?". Fix: o boletim da leitura é o controle (tocar um critério abre a fileira 0–10 no lugar, com o peso junto); julgamento no bloco do julgamento; o texto escrito onde está. → D4. /impeccable layout
- **[P2] No celular, 44 dígitos de ~30px.** Fix: um critério por vez, dígitos de 44px, média ao vivo no bilhete. → D4. /impeccable adapt
- **[P2] O pé muda de forma conforme o caso.** "Salvar pra depois" num pendente, sem Cancelar no pendente e no desejo, Tirar da fila / Tirar da wishlist / Remover colados ao primário. Fix: tudo o que é do caso no Mais, Cancelar sempre. → D5. /impeccable clarify
- **[P3] "Peso normal" no que conta dobrado.** Fix: dizer o peso de verdade ("Conta 2×") e "Não tem" à vista. /impeccable clarify

## Persona Red Flags

- **Quem acabou de jogar, no celular:** rola por chips, status, quatro fileiras de 11, o bônus, a nota na mão e o veredito antes de escrever; o X cortado na borda; "Salvar pra depois" é um marcador sem nome.
- **Quem só quer mudar um número:** Editar → modal → rolar até Jogabilidade → Salvar alterações → voltar.
- **Primeira vez:** quatro "Peso normal ▾", "Colar bônus" e "Dar a nota final na mão" sem dizer quando; o desejo abre perguntando "Como foi?" do que ainda não jogou.

## Minor Observations

- Cinco caveiras vazias + "SEM DIFICULDADE" na leitura: não mostrar nada.
- "DATA NÃO DEFINIDA" em caixa alta.
- "Ficha inteira" tracejado (fantasia de papelaria na maquinaria).
- O nome inteiro na faixa do editor, partido em fita + subtítulo na leitura: decidir qual a escrita edita.
- h2 → h4 na nova (o título da prévia).

## Questions to Consider

- Se o boletim já mostra as quatro notas, por que dar nota precisa de uma tela?
- Na escrita, o texto vem antes dos números?
- O desejo e o pendente abrem como análise, ou como um "Comecei / Terminei" que vira análise?
