# Treino do dicionário: pela leitura ou pela escrita, e as erradas voltam

Pedido do dono em 01/dez/2026, para o Treino do Dicionário Japonês na página e no widget:

1. Nas palavras com kanji, escolher entre responder pela **escrita** (可愛い) ou pela **leitura** (かわいい), também
   durante o treino.
2. Escolher se as **erradas voltam** no fim, quantas vezes for preciso, até acertar, sem contar no limite de palavras.

Planejado inteiro antes de mexer em código. Só começa quando o outro chat (estética em massa) tiver commitado a rodada dele.

## 0. O que é verdade aqui

- **Quem usa**: o dono e a namorada. Conhecem muitas palavras só de ouvido e em kana; o treino pede 可愛い em
  quadrados que eles ainda não aprenderam, e a resposta vira "não sei o kanji", e não "não sei a palavra".
- **Modo do Impeccable**: Operate. Nada de mundo visual novo: a folha de arroz, os recortes, a mesa dos Flashcards.
- **Padrão**: tudo como hoje (escrita; uma vez só). Quem não mexe não vê diferença. Nada do que já estava escrito ou
  guardado muda, nem a chave do carimbo 済 dos treinos que existem.

## 1. As condições do dono → como cumpre

| Condição | Como |
|---|---|
| Reaproveitar | as linhas e os recortes da folha de montar (`_filtro-linhas`); "Escrita/Leitura", os nomes e a forma da lousa; o "volta" escrito a lápis no Errei, que os Flashcards já têm (`_mesa.scss`); `boardChars`, `checkJa`, o boletim |
| Uma fonte só | a gramática em `contrato/api-v1/widgets-dicionario.ts` (site, API e MCP); as regras puras em `core/dictionary/drill.ts` |
| Compartilhados | o widget é só texto: junta e sincroniza como qualquer linha; o treino e o resultado são de quem treina. Nada novo na nuvem nem no navegador: a montagem ganha um campo e a marca de cada palavra outro (`kana`), nas chaves que já saem no logout e na parte `dicionario` que já sincroniza, palavra a palavra |
| Todos os lugares | seção 5 |
| Performance | as conversas são puras e O(respostas); nada roda por card do mural; a fila é calculada das respostas, sem cópia guardada |
| Impeccable | este plano; crítica no fim, com fotos no computador e no celular |
| Uma por vez | seção 6: cada uma com `/code-review medium`; no fim, `high` |

## 2. Pela escrita ou pela leitura

**Corrigido pelo dono depois da rodada 1**: a escolha é **de cada palavra, durante o treino**, e não do treino inteiro
na montagem ("não são todas as palavras que quero como kanji e não são todas que quero como hiragana"). A linha
Palavras com kanji e o `responder:` do widget saíram (o `responder:` já escrito é lido e esquecido, sem virar título).
A escolha fica na **marca da palavra** (`kana`, junto de aprendida e favorita, em core/dictionary/marks.ts): é de quem
treina, sincroniza com a conta e vale nos próximos treinos (o dono escolheu "lembrar por palavra"). Sem marca, pela
escrita. O espelho da API não leva a leitura. O que cada lado faz:

| Jeito | Escrita (hoje) | Leitura |
|---|---|---|
| Escrever à mão | um quadrado por caractere de 可愛い | um por kana de かわいい, com a ordem dos traços (há traços para todos) |
| Português → japonês | aceita kanji, kana e romaji | aceita os mesmos; o campo diz "かな ou romaji", e a resposta mostra かわいい grande, com 可愛い embaixo |
| Japonês → português, escrito | mostra 可愛い | mostra かわいい |
| Japonês → português, falado | sem diferença até conferir | sem diferença até conferir |

A conferência digitada não fica mais dura: quem treina sem teclado japonês responde em romaji hoje, e continua.

**Durante o treino**, na folha da pergunta de uma palavra com kanji, antes de conferir, os dois recortes pequenos
`漢字 Escrita` · `かな Leitura`. Trocar vale para esta palavra, agora e nos próximos treinos (na marca dela). Não mostram a palavra: dariam a resposta. O que se desenhou de um lado fica guardado se a
pessoa voltar. Aparecem no Escrever e no Japonês → português escrito, onde mudam a pergunta.

**No boletim e no Desfazer**, cada resposta lembra por qual das duas foi dada: os quadrados certos são os dela.
Palavra sem kanji nunca muda (`テレビ` continua em katakana; 消しゴム na leitura é けしゴム).

## 3. As erradas voltam

**Na folha**, depois de Quantas palavras, a linha **As que errar**: `Uma vez só` · `Voltam até acertar`. Descrição:
"Cada errada volta no fim até você acertar, sem contar no número de palavras."

**Na mesa**:
- A errada vai para o fim da fila com o mesmo jeito e a mesma dica; errada de novo, vai de novo. A fila é **calculada**
  (as sorteadas e, depois, uma volta por resposta errada, na ordem): o Desfazer funciona sem caso especial.
- O Errei diz a lápis **volta no fim** (o lugar onde os Flashcards dizem "10 min").
- Onde está: `3 de 20` nas sorteadas; depois, `Correção · falta 1` / `faltam 2`.
- **O placar, a conta do fim e o carimbo 済 contam a primeira resposta de cada palavra**: 18 de 20 continua querendo
  dizer a mesma coisa. Corrigir não vira acerto.
- **Parar** no meio da correção mostra o boletim (Treino parado) e não carimba, como hoje.

**No boletim**, uma linha por palavra: a primeira resposta (o erro é o que ensina) e, no que foi feito,
"acertou na 2ª vez" ou "ainda não acertou". O "Treinar as que errei" continua, e segue a mesma regra.

## 4. Como se escreve no widget

    {{treino: … | erradas: voltam}}

- `erradas:` `uma vez` ou `voltam` (também "até acertar", "repetir"). O padrão não se escreve.
- `montar_widget_do_dicionario` ganha `erradas`; guia, ferramentas, openapi e testes da API juntos.
- A peça diz, só quando não é o de sempre: "as erradas voltam".

## 5. Onde aparece (conferir todos)

Página do dicionário (montar, mesa, boletim, Outro treino, Treinar as que errei, Desfazer, Parar, lupa) · dicionário ao
lado da leitura · widget nas três aparências, na ficha, na leitura, no Visual, no canvas, na visita e no PDF · folha do
widget (montar, reabrir sem perder nada) · API e MCP · celular.

## 6. As rodadas

1. **Pela leitura** (seção 2): feito na BUILD 1210, para o treino inteiro.
2. **As erradas voltam** (seção 3 e o `erradas`): feito na BUILD 1211.
3. **A leitura por palavra** (a correção do dono na seção 2): BUILD 1212.
4. **Fechamento**: crítica do Impeccable, `/code-review high`, DESIGN.md, a suíte inteira, commit e push.
</content>
</invoke>
<invoke name="Bash">
<parameter name="command">cd /d/Projetos/AvaliadorGamesSolo; git status --short | grep -v '^??'; git log -1 --format='%h %s' | cut -c1-80; git ls-files --error-unmatch PLANO-TREINO-DICIONARIO.md; git worktree list