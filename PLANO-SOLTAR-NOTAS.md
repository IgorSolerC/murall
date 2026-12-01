# Soltar .txt e .md no mural de anotações

Pedido do dono (30/nov/2026): "da mesma forma que é possível arrastar arquivos .aseprite e imagens na galeria de
pixelart, seja possível arrastar arquivos .txt e .md para dentro do murall e salvar como anotações automaticamente."

Impeccable no começo e no fim; uma rodada por vez, cada uma com /code-review medium; /code-review high no fim.

## O que se usa (brief do Impeccable, modo Operate)

- **Quem e quando:** quem já tem textos soltos no computador (bloco de notas, Obsidian, Notion) e os quer no mural,
  sem copiar e colar um por um. Sucesso: soltar e ver as cartolinas pregadas, no lugar certo, com o Desfazer à mão.
- **Direção:** exatamente o gesto da galeria (o tracejado de marca-texto, a etiqueta amarela que diz para onde vai, a
  pasta que abre parando em cima, o bilhete com o Desfazer, o "Ver quais"). Nada de folha de importação: um texto não
  tem escolha nenhuma a fazer.
- **Não fazer:** tela nova, cor nova, pergunta que não seja a das pessoas de um grupo compartilhado.

## O que se reaproveita

| Peça | Hoje | Como entra aqui |
| --- | --- | --- |
| `pages/wall-file-drop.ts` | o soltar da galeria | o mesmo, com o tipo de arquivo, as abas e a recusa dados por quem usa |
| `core/import-queue.ts` | a fila da galeria (lotes, Parar, o que ficou de fora) | a mesma, com o lugar da leva genérico |
| o bilhete de andamento e o `beforeunload` | dentro da página da galeria | `ui/queue-progress.ts`, usado pelas duas |
| `ui/pixel-left-sheet.ts` ("Ver quais") | só da galeria | `ui/left-sheet.ts`, com os motivos dados por quem usa |
| `okIntoSharedGroup` do editor | a pergunta de pôr num grupo compartilhado | as palavras em `core/shared-group-ask.ts`, no singular e no plural |
| `linkedNote` (core/note-links.ts) | a anotação que nasce sem editor | `core/fresh-note.ts`, das duas |
| `NoteBulk.plan/removeNow` | apagar as marcadas | o Desfazer, também das que já foram para um grupo |
| `.arrasto-dica`, `data-alvo` | arrastar nas paredes | iguais |

## Decidido sem perguntar (o dono pode reverter)

- **D1. Onde:** o seu mural de anotações: a parede, as pastas, o caminho da pasta, as abas dos grupos e o mural vazio.
  Nas análises e na visita, não (a visita não escreve). Na parede, a anotação nasce no grupo e na pasta abertos, como
  a "Nova anotação aqui"; no Tudo, sem grupo. Parar numa aba abre o grupo; numa pasta, a pasta.
- **D2. O título** é o nome do arquivo sem a extensão (e sem o código que o Notion põe no fim). A primeira linha
  `# Título` igual a ele sai do texto, para não aparecer duas vezes.
- **D3. O texto** vem como está: o Murall já lê Markdown. Aceita UTF-8, UTF-16 e o ANSI do Bloco de Notas.
- **D4. O cabeçalho do Obsidian** (`---` no alto do .md): as `tags` viram as tags da anotação; o resto fica num bloco
  de código no começo, para nada se perder.
- **D5. Maior que uma anotação** (20 mil letras): vira várias, "Título (1 de 3)", cortadas num título ou numa linha em
  branco, sem partir um bloco de código. Acima de 200 mil letras fica de fora, dito no "Ver quais".
- **D6. Quem vê:** como toda anotação nova do grupo, menos o Feed (dez arquivos não viram dez posts).
- **D7. Grupo compartilhado:** antes de entrar, a mesma pergunta do editor, uma só para a leva. Quem só lê o grupo não
  solta nele (a etiqueta diz). As anotações sobem uma a uma pela fila de sempre (`SharedGroupsStore.adopt`).
- **D8. Desfazer** tira as que ninguém mexeu desde então, também as que já subiram para o grupo.
- **D9. Sem arrastar** (celular, teclado): "Trazer textos do computador…" no menu do vão e da pasta, e o botão no mural
  vazio, na pasta vazia e no grupo vazio.

## Onde as peças mexidas aparecem (conferir em todas)

Galeria de pixel arts (soltar, fila, Ver quais, andamento); mural de anotações (Comum, Inteira, Visão geral, Lista,
pasta, caminho, abas, vazio); mural das análises; visita (mesma parede, sem soltar); editor (a pergunta do grupo
compartilhado); folhinha da nota do trecho e link que cria anotação (`linkedNote`).

## Rodadas

1. **As peças comuns**, sem mudar nada do que se vê na galeria e no editor.
2. **Soltar no mural**: ler, dividir, pregar, o Desfazer, o grupo compartilhado, as abas.
3. **Sem arrastar**, a crítica do Impeccable e o /code-review high.
