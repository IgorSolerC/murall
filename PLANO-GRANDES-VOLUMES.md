# Mudanças de grande volume: apagar, sincronizar e trazer centenas de uma vez

Pedido do dono (01/dez/2026): as mudanças grandes (apagar 200 anotações, abrir o Murall depois de meses, um grupo
compartilhado em que o amigo escreveu muito, a AI que pôs 100 anotações) acontecem "de uma maneira desgostosa, confusa e
lenta". Quer: **apagar na hora**, com a nuvem recebendo tudo num pedido só; **sincronizar primeiro a aba aberta**; e
**toda importação** com o tratamento da fila da galeria. Tudo genérico, para as outras telas usarem sem esforço.
Ele foi dormir: nada é perguntado, as decisões estão em "Decidido sem perguntar".

## 1. O que acontece hoje (medido)

Na build 1174, com uma nuvem de mentira (80 ms de ida e volta, 6 ms por consulta ao banco; `.angular/massa/`):

| Cena | Hoje | Por quê |
|---|---|---|
| 2 novas no grupo aberto + 340 noutro | as 2 aparecem em **12,3 s** (quase no fim) | `SharedStore.pull` baixa 25 por vez, na ordem da lista; a API faz 5 consultas por anotação (125 por página) |
| Apagar 150 de um grupo compartilhado | somem em **5,6 s**, aos poucos; 150 pedidos | `NoteBulk.removeNow`: um DELETE por anotação, 4 por vez, e cada uma sai da tela quando a nuvem responde |
| Apagar 150 suas | 13 ms na tela | já é bom; mas só sobe 5 s depois |
| 100 pedidos da AI | ~10 s antes de a primeira aparecer | `applyOpen` pega um por vez na nuvem, e cada um é um pedido |
| Levar 150 anotações para um grupo compartilhado | ~19 s | `adopt`: um POST por vez |
| Editar 150 de um grupo em massa | ~18 s | `pushAll`: um PUT por vez |
| 300 imagens chegando | trava e vai sem ordem | cada imagem que chega acorda **todas** as que esperam (n × n leituras do banco), a fila não olha o que está na tela, e o freio da nuvem (429) as esconde por um minuto |
| Grupo crescendo enquanto se olha outro | **a aba troca sozinha** | sem aba escolhida, o mural abre "o primeiro grupo", que muda quando outro passa dele em tamanho |
| Guardar cada compartilhada que chega | o mural inteiro das compartilhadas vira texto a cada uma | `put` grava a chave toda (n × n) |
| Canvas: soltar 40 imagens | calado até o fim, sem Parar | `addImages` lê todas antes de pôr a primeira |
| Editor: soltar várias imagens | só a primeira entra, calado | `imageFileOf` |

O mural de cada um (as fichas e as anotações só suas) é um documento só: chega e vai embora de uma vez. Lá o problema
não é a ordem; é não dizer nada enquanto desce (o aparelho novo).

## 2. O desenho (Impeccable: shape)

- **Quem e quando**: o dono, no computador ou no celular, abrindo o mural para achar ou escrever algo. Não veio
  sincronizar. O que ele quer é ver pronto o que está na tela; o resto pode chegar sem chamar atenção.
- **A tese**: *a tela primeiro, o resto quieto, e nada calado*. O que a pessoa pediu acontece na hora aqui e vai para a
  nuvem num pedido só. O que chega sozinho começa pelo que está aberto. O que demora diz quanto falta, num lugar só.
- **Um andamento só, para tudo**: o bilhete de andamento da galeria (régua escolar com a fita-crepe), aprovado pelo
  dono, continua igual para um trabalho. Com mais de um ao mesmo tempo, eles viram linhas do mesmo bilhete. Nada de
  barra nova, nem de painel: é o padrão que o dono já conhece.
- **Dois tipos de trabalho**: o que a pessoa pediu (importar) tem **Parar** e aparece logo; o que acontece sozinho
  (sincronizar, enviar imagens, os pedidos da AI) só aparece se for grande *e* passar de um instante, e tem
  **Esconder** (some até o próximo trabalho). O pequeno e o rápido não mostram nada: piscar também é ruído.
- **A frase diz o que interessa**: "Este grupo já está pronto · faltam 256 de outros", e não só um número.
- **O grupo vazio que está chegando diz isso** ("48 anotações chegando…"), em vez de "Nenhuma anotação neste grupo".
- **Apagar**: some na hora, com o aviso na hora. O que a nuvem recusar (a pessoa perdeu o papel no meio) **volta**, com
  um aviso dizendo quantas e por quê. Sem rede, fica apagado aqui e vai quando a rede voltar.
- **Nada pula**: a aba aberta não troca sozinha por causa do que chegou.

## 3. Condições do dono → como se cumpre

| Condição | Como |
|---|---|
| Estética, intuitivo, reaproveitar | o bilhete e a régua de sempre, `ImportQueue`, `QueueProgress`, `LeftOut`/"Ver quais", a trava das abas, a junção de três vias |
| Compartilhados sem quebrar | as regras de papel continuam na nuvem, por anotação; a junção (rev, 409, conflito) é a mesma; o lote só leva o que é simples, e o resto segue pelo caminho de uma |
| Várias pessoas e abas | a lápide local fica no mesmo armazenamento (junção entre abas); um lote só por vez (`oneTabAtATime`); cada item do lote tem a resposta dele |
| Todos os lugares | mural, Kanban, Flashcards, canvas, galeria, editor, wishlist, apagar grupo, parar de compartilhar, MCP |
| Impeccable, /code-review medium por rodada, high no fim (dois) | o fechamento de cada rodada |
| Sair apaga tudo | nada novo fora do que já sai; teste em `browser-reset.spec.ts` para a lápide |
| Custo zero | menos pedidos e menos consultas que hoje |

## 4. As peças novas (genéricas)

- **`Toasts.work(...)`** (ui/toast.ts): começa um trabalho e devolve a alça (`set`, `end`). A espera para aparecer, o
  Esconder e as linhas do bilhete são dele. `QueueProgress` passa a usá-lo.
- **`core/open-place.ts`** (`OpenPlace`): o que a pessoa tem aberto (o grupo, a anotação, o canvas). Quem mostra diz;
  quem sincroniza pergunta a ordem. Não importa ninguém.
- **`core/pool.ts`**: `inPool` (n por vez, escolhendo o próximo na hora, para a ordem acompanhar a troca de aba) e
  `chunks`.
- **`SharedStore.batch(fn)`**: várias mudanças, um sinal e uma gravação.
- **`SharedStore.remove(...)` e as lápides**: sai daqui na hora, vai num pedido, volta o que a nuvem recusar.
- **API em lote**: `POST /v1/notas/apagar`, `POST /v1/notas/lote`, `POST /v1/eu/pedidos/pegar` (todos por `json_each`:
  uma consulta para a lista inteira).

## 5. Decidido sem perguntar (o dono pode reverter)

- **G1.** Apagar compartilhadas continua **sem Desfazer** (a pergunta já diz): a nuvem apaga na hora, para todos.
- **G2.** As lápides locais não vão para os outros aparelhos: elas só seguram a anotação escondida até a nuvem responder.
- **G3.** O trabalho quieto aparece com 25 ou mais e depois de 0,7 s; o pedido pela pessoa, como hoje (na hora com mais de 3).
- **G4.** Até 500 anotações por pedido de apagar e 40 (ou 600 mil letras) por lote de subir.
- **G5.** O lote de subir leva só o simples (criar num grupo; editar sem conflito e sem mudar quem vê). O resto vai uma a uma.
- **G6.** O freio das imagens da nuvem sobe de 300 para 900 por minuto por IP; e o 429 espera e tenta de novo, sem marcar
  a imagem como "não achei".
- **G7.** Apagar muito (5 ou mais) sobe logo, sem esperar os 5 s de costume.

## 6. Rodadas

1. **API em lote**: detalhes por conjunto, o grupo na lista, apagar, lote, pegar. Testes nos dois bancos.
2. **Andamento genérico**: `Toasts.work`, as linhas, o Esconder; `QueueProgress` por cima dele. Testes.
3. **Apagar na hora**: lápides, `removeNow` imediato, apagar uma, parar de compartilhar em lote, subir logo. Testes.
4. **A aba aberta primeiro**: `OpenPlace`, `batch`, a descida em piscina, a aba que não pula, o grupo chegando, o canvas. Testes.
5. **Subidas em lote**: `adopt`, `pushAll`, os pedidos da AI. Testes.
6. **Imagens e pixel arts**: aviso por imagem, a fila pela tela, o 429, o envio de várias ao mesmo tempo com andamento. Testes.
7. **Importações**: o canvas e o editor na fila; o backup com andamento. Testes.
8. **Fechamento**: crítica do Impeccable, fotos, `/code-review high` padrão e `/code-review high` de compartilhamentos e
   várias abas, DESIGN.md, Novidades.

Cada rodada: testes (site e API), `ng build`, medição com `.angular/massa/`, `/code-review medium`, BUILD + 1, commit e push.
