# Revisão do lado a lado (07/dez/2026)

Pedido do dono (cartão "Revisar visualização lado a lado"): editando duas anotações ao mesmo tempo, (1) salvar uma
("Pregar no mural", "Salvar alterações") às vezes pergunta "Descartar ou continuar escrevendo?" pela outra; (2) fechando
uma delas, o "+ Ao lado" não volta. E procurar outros bugs e corrigir.

Processo pedido: este plano antes, com o Impeccable; uma rodada por vez, cada uma com `/code-review medium` antes da
próxima; o `/code-review high` no fim. Base: PLANO-LADO-A-LADO.md (D1–D9) e PLANO-DUAS-NOTAS.md.

---

## 1. O que achei (reproduzido no navegador, 1440px)

| # | Onde | O que acontece | Por quê |
|---|------|----------------|---------|
| 1 | Editor de sempre com uma ficha ao lado que se edita | "Pregar no mural" (ou Salvar, Cancelar, Apagar) da folha pergunta "Descartar o que você escreveu em “Cronograma”?" | `save`, `requestClose` e `requestRemove` passam por `whenSideFree`: o editor fecha e leva a ficha ao lado junto, então pergunta antes por ela |
| 2a | Leitura, as duas editando; o X da esquerda (depois de ela voltar à leitura) | a da direita fica sozinha, editando, sem o Ao lado | o "+" mora no trilho da ficha, escondida enquanto o editor está aberto; o editor ao lado não tem o Ao lado do pé |
| 2b | Leitura, a esquerda editando; o X da direita | a esquerda fica sozinha, editando, sem o Ao lado | o mesmo |
| 3 | Leitura, a direita editando; Finalizar a da esquerda (com as finalizadas escondidas) | pergunta "Descartar…" pela da direita e fecharia as duas | `leave()` da primeira é `close()`, a leitura inteira; na segunda, já é só ela |
| 4 | Leitura com duas; Remover (Mais) ou "Apagar anotação" (o editor ao lado) de uma | pergunta pelo editor da outra e fecha as duas | o app chama `reader().close()` depois de apagar; o Remover do Mais passa por `whenFree` |
| 5 | Editor ao lado, Cancelar com algo por salvar | "A anotação ainda não foi salva…": com dois editores na tela, não diz qual | `askDiscard` não diz o nome (o `canLeave` diz) |

O que está certo e fica: na leitura, salvar uma enquanto a outra edita não pergunta nada (é o molde para o 1); fechar
a leitura inteira (Esc, o fundo, um caminho para fora, abrir outro editor por cima) com algo por salvar pergunta antes
(D8).

## 2. Decisões

- **R1. Terminar um lado nunca pergunta pelo outro.** Salvar, cancelar, fechar, apagar, finalizar ou sair da
  compartilhada num lado fecha (ou devolve à leitura) só aquele lado; a pergunta de descartar só aparece pelo próprio
  lado. Perguntar pelos dois continua só no que tira a tela inteira (D8).
- **R2. O editor que fica sozinho tem o Ao lado.** É o mesmo botão do pé do editor de sempre (`.trilho-editor`, a
  etiqueta lilás "Ao lado"), no mesmo lugar, e abre o mesmo "Abrir ao lado". O escolhido entra à direita do editor
  (D6). Quando a que ficou é a segunda (a primeira saiu da frente dela), o escolhido vira a primeira, desenhada depois
  dela (`sideFirst`, como o dicionário que ficou sozinho já faz). O dicionário entra também quando o editor que ficou é
  o da primeira; quando é o da segunda, ele não aparece no seletor (a primeira não mostra o dicionário).
- **R3. O editor de sempre sai da frente, como a leitura.** Com a ficha ao lado se editando, salvar, cancelar ou apagar
  a folha não pergunta por ela: a folha sai, e no lugar dela fica a leitura da anotação que acabou de ser pregada (ou
  nada, se foi descartada ou apagada). É a leitura lado a lado de sempre, montada dentro do editor enquanto alguém
  ainda escreve: cada lado com o X, o Editar, o Ao lado do editor que ficou sozinho (R2). Quando ninguém mais escreve,
  o que está aberto passa para a leitura de sempre, na mesma ordem, sem piscar o resto da página.
- **R4. A pergunta diz de qual.** Com duas abertas, "Descartar o que você escreveu?" diz o nome da anotação, como a
  pergunta de fechar a leitura inteira.

## 3. Condições do dono → como cumpre

| Condição | Como |
|----------|------|
| Estética e uso intuitivo; reaproveitar | O Ao lado do editor sozinho é o `.trilho-editor` que já existe; R3 usa a própria `ReviewReader` (modo ao lado) para a leitura que fica no lugar da folha; o "sai da frente" segue o `stepAside`/`adoptWhenSettled` da leitura |
| Compartilhados | Nada novo grava: salvar, apagar e finalizar são os mesmos de hoje (`ReviewStore`, `SharedStore`, `NoteDone`, `Desk.removeReview`). A compartilhada que outra pessoa apaga continua saindo só do lado dela (`goneBeside`) |
| Várias telas | A leitura aparece no mural, no Kanban, nos Estudos, na visita e no editor de sempre; os testes cobrem a leitura sozinha, a dupla, a visita (só ler) e o editor com a ficha ao lado |
| Performance | Só estado em sinais e um botão a mais; nada roda por ficha da parede |
| Pauta ligada e desligada | O editor ao lado é o mesmo; o botão fica no pé, fora do texto. Fotos com e sem pauta |
| Impeccable | Este plano e a crítica no fim |
| Uma por vez | As rodadas abaixo, cada uma com `/code-review medium` |

## 4. As rodadas

1. **Um lado não derruba o outro** (R1 na leitura, R4): `leave()` da primeira com duas vira o "Fechar só esta"; a
   leitura ganha `forget(id)` (o lado de `id` sai; sozinha, fecha), que o app usa ao apagar e ao sair da compartilhada;
   o Remover do Mais e o da segunda deixam de passar por `whenFree`; `askDiscard` diz o nome com duas abertas. Testes:
   finalizar a primeira com a segunda editando, apagar cada uma (pelo Mais e pelo editor), sair da compartilhada.
2. **O Ao lado no editor que ficou sozinho** (R2): `ReviewEditor` ganha a entrada do Ao lado vindo de quem o tem
   (`besideAsk`, saída `besideAsked`); a leitura diz quando o editor dela ficou sozinho e abre o seletor; a escolhida à
   direita (2b) ou como primeira desenhada depois (2a). Testes: 2a, 2b, o dicionário, o seletor sem a que se edita.
3. **O editor de sempre sai da frente** (R3): o editor fica aberto só com o que está ao lado enquanto alguém escreve; a
   anotação salva abre à esquerda; o Ao lado do que ficou sozinho; quando ninguém escreve, a leitura de sempre assume.
   O que troca o editor (escrever outra vez, a nota nova de um link) continua perguntando antes. Testes: salvar,
   cancelar e apagar com a ficha ao lado editando; o que acontece quando ela salva; o Ao lado; a passagem para a
   leitura.
4. **Fechamento**: a crítica do Impeccable, o `/code-review high`, fotos 2x (computador; o celular não tem lado a
   lado), com e sem pauta.

Cada rodada: os specs tocados, `npx ng build`, BUILD, Novidades (uma entrada de ajustes de hoje), `/code-review medium`,
commit e push. A suíte inteira uma vez, no fim.

## 5. Fechamento (08/dez)

Feitas as rodadas 1 (BUILD 1296), 2 (1297) e 3 (1298). Crítica do fim, com as fotos a 1440px, com e sem pauta:

- **Sem pergunta pelo outro lado**: salvar, cancelar e apagar a folha com a ficha ao lado editando não abrem mais
  nenhum aviso; a única pergunta que sobra é a do que tira a tela inteira (o Esc, o fundo), e ela diz o nome.
- **O que fica na tela é o molde da leitura**: a folha que sai deixa as duas leituras lado a lado (a salva à esquerda,
  a que se edita à direita), com o mesmo vão de 28px e a mesma largura da dupla; sozinha, a largura da leitura
  sozinha. Ao terminar, a leitura de sempre assume na mesma ordem, sem piscar o mural.
- **O Ao lado é um só**: a mesma etiqueta lilás no pé de todo editor que ficou sozinho (na leitura e no editor de
  sempre), abrindo o mesmo "Abrir ao lado".
- **Foco**: a folha que some passa o foco ao editor de lá (ou ao nome da salva, à esquerda).
- Ficou como está: o dicionário sozinho à esquerda, quando ninguém mais edita, fecha junto (a leitura não tem o
  dicionário sozinho).

`/code-review high`: apagar outra anotação, que não estava aberta, fechava a leitura sozinha (`forget` sem conferir o
id); corrigido. Achado no caminho: `viewChild(ReviewReader)` do app pegava a leitura posta dentro do editor de sempre;
agora pelo nome (`#leituraDeSempre`).
