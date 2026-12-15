# Cobertura: os casos do editor de sempre na tela única

A tabela de `PLANO-TELA-UNICA-EM-TUDO.md` (R0). Cada caso dos 13 specs do `ReviewEditor` (162, levantados em 14/dez) com a
rodada que o prova na leitura. Marque `[x]` com o spec e o caso novo quando a rodada fizer. Nenhum spec do editor sai
(R13) com um caso aberto aqui. "—": o caso é do jeito do editor de sempre e sai com ele, dizendo onde a leitura prova o
dela; "D1": sai com o palco da prévia ao vivo, se o dono der o ok (ponto 1).

## `review-editor.audience.spec.ts` (16)

| | Caso | Rodada | Na leitura |
|---|---|---|---|
| [x] | aberto de fora das Anotações (o "Escrever uma nota nova" do Calendário, nas Utilidades), continua uma anotação | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | tem só Público e Privado, sem Visível | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | a privada não tem setinha; a pública tem, colada ao botão | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | pregar no mural publica: vai para o Feed | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | a setinha prega sem publicar no Feed | R3b | `review-reader.criar`: pública, com a nuvem: a setinha ao lado do Pregar prega sem publicar no Feed |
| [x] | o Esc fecha só o bilhete da setinha, não a ficha | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | a que está fora do Feed continua fora ao salvar; a setinha a publica no Feed | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | salvar a que está fora do Feed não a publica | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | a que já foi para o Feed não tem setinha | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | a privada que passa a pública ganha a setinha para salvar sem o Feed | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | sem a nuvem, não há quem vê nem setinha | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | a etiqueta Quem vê diz com quem ela está, e a dica, a frase inteira (core/access.ts) | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | "Quem vê?" mostra como ela está e leva ao Compartilhar, em vez das opções | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | quem só edita vê como ela está e que só o dono e os gestores mudam | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | mudou em Compartilhar: o editor acompanha, salva sem desfazer e fecha sem perguntar | R3b | `review-reader.audience` (o mesmo caso na escrita) |
| [x] | salvar a compartilhada depois do Compartilhar guarda o quem vê de agora | R3b | `review-reader.audience` (o mesmo caso na escrita) |

## `review-editor.beside.spec.ts` (13)

| | Caso | Rodada | Na leitura |
|---|---|---|---|
| [x] | o Ao lado está no pé do editor de sempre, e abre a ficha escolhida à direita sem perder o que se escreve | R10 | — sai com o editor (R13): o Ao lado da escrita na leitura é provado em `review-reader.edit-beside` (a escrita sozinha abre o dicionário e a ficha ao lado; o X, o Esc e o Apagar de um lado) |
| [x] | o X da ficha ao lado fecha só ela: o editor fica, e o foco volta ao Ao lado | R10 | — sai com o editor (R13): o Ao lado da escrita na leitura é provado em `review-reader.edit-beside` (a escrita sozinha abre o dicionário e a ficha ao lado; o X, o Esc e o Apagar de um lado) |
| [x] | o Dicionário Japonês também abre ao lado | R10 | — sai com o editor (R13): o Ao lado da escrita na leitura é provado em `review-reader.edit-beside` (a escrita sozinha abre o dicionário e a ficha ao lado; o X, o Esc e o Apagar de um lado) |
| [x] | fechar o editor leva a ficha ao lado junto; abrir de novo começa sozinho | R10 | — sai com o editor (R13): o Ao lado da escrita na leitura é provado em `review-reader.edit-beside` (a escrita sozinha abre o dicionário e a ficha ao lado; o X, o Esc e o Apagar de um lado) |
| [x] | editando a ficha ao lado, salvar o editor de sempre não pergunta por ela: a folha sai da frente, e a salva abre à esquerda | R10 | — sai com o editor (R13): o Ao lado da escrita na leitura é provado em `review-reader.edit-beside` (a escrita sozinha abre o dicionário e a ficha ao lado; o X, o Esc e o Apagar de um lado) |
| [x] | cancelar a folha com a ficha ao lado em edição: ela fica sozinha, com o Ao lado, e a escolhida abre à esquerda dela | R10 | — sai com o editor (R13): o Ao lado da escrita na leitura é provado em `review-reader.edit-beside` (a escrita sozinha abre o dicionário e a ficha ao lado; o X, o Esc e o Apagar de um lado) |
| [x] | com a folha fora da frente, o que troca o editor pergunta pelo de lá e não passa para a leitura no meio | R10 | — sai com o editor (R13): o Ao lado da escrita na leitura é provado em `review-reader.edit-beside` (a escrita sozinha abre o dicionário e a ficha ao lado; o X, o Esc e o Apagar de um lado) |
| [x] | com a folha fora da frente, o Esc pergunta pelo que se edita ao lado e fecha tudo, sem passar para a leitura | R10 | — sai com o editor (R13): o Ao lado da escrita na leitura é provado em `review-reader.edit-beside` (a escrita sozinha abre o dicionário e a ficha ao lado; o X, o Esc e o Apagar de um lado) |
| [x] | o Esc que fecha o editor mesmo cancelado (o segundo, seguido) não leva o que se edita ao lado: a folha sai da frente dele | R10 | — sai com o editor (R13): o Ao lado da escrita na leitura é provado em `review-reader.edit-beside` (a escrita sozinha abre o dicionário e a ficha ao lado; o X, o Esc e o Apagar de um lado) |
| [x] | o Apagar do pé, com a ficha ao lado em edição, não pergunta por ela: a folha sai da frente | R10 | — sai com o editor (R13): o Ao lado da escrita na leitura é provado em `review-reader.edit-beside` (a escrita sozinha abre o dicionário e a ficha ao lado; o X, o Esc e o Apagar de um lado) |
| [x] | o que a ficha ao lado pede que troca o editor (escrever outra vez) pergunta antes pelo que não foi salvo | R10 | — sai com o editor (R13): o Ao lado da escrita na leitura é provado em `review-reader.edit-beside` (a escrita sozinha abre o dicionário e a ficha ao lado; o X, o Esc e o Apagar de um lado) |
| [x] | a ficha ao lado que sai do mural (apagada aqui ou em outro aparelho) fecha só ela | R10 | — sai com o editor (R13): o Ao lado da escrita na leitura é provado em `review-reader.edit-beside` (a escrita sozinha abre o dicionário e a ficha ao lado; o X, o Esc e o Apagar de um lado) |
| [x] | onde não cabem duas, não há Ao lado | R10 | `review-reader.edit-beside`: com duas abertas, nenhuma escrita tem o Ao lado; o Ao lado some onde não cabem duas (`fitsBeside`) |

## `review-editor.canvas.spec.ts` (3)

| | Caso | Rodada | Na leitura |
|---|---|---|---|
| [x] | só a aba do canvas: sem a Cartolina, o Kanban e o Flashcard; sem o texto; o palco desenha o canvas | R3 | `review-reader.canvas`: "o Detalhes escreve o nome e a linha: só o Canvas no trilho…" |
| [x] | as setas na fileira de abas não levam às abas que o canvas não tem | R3 | `review-reader.canvas`: o mesmo caso (o trilho e as partes do celular só têm o Canvas) |
| [x] | salvar os Detalhes mantém o canvas (o campo vai junto com a anotação salva) | R3 | `review-reader.canvas`: "salvar mantém o canvas, com o nome e o grupo novos, e volta para a página" |

## `review-editor.defaults.spec.ts` (13)

| | Caso | Rodada | Na leitura |
|---|---|---|---|
| [x] | sem categoria, nasce como o mural: privada | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | numa aba de "Roadmap site", nasce Disponível: pública, fora do Feed, e a setinha publica | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | "Viagens!" nasce publicada: vai para o Feed | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | escolher a categoria no editor muda como ela nasce, até a pessoa escolher à mão | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | o mural inteiro pode nascer publicado; editar uma anotação não muda nada | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | a anotação criada por um link dentro de outra é comum, no mesmo grupo dela, e nasce como o grupo manda | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | a categoria pode dispensar a pergunta da tag, ou pedir mesmo com o mural sem ela | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | a anotação é salva com o dia que ainda vem, e volta para o editor com ele | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | a resenha continua só até hoje | R8 | `review-reader.analise`: a data da análise vai só até hoje |
| [x] | nasce vazia, no grupo e no assunto desta, como o grupo manda (sem o Feed), e o editor continua aberto | R3b | `review-reader.escrita` (consertado: a escrita da leitura não criava a anotação do link) |
| [x] | o Desfazer do aviso não tira a anotação que já foi mexida | R3b | `review-reader.escrita` (consertado com o de cima) |
| [x] | de uma resenha: nas Anotações sem grupo, como o mural manda | R10 | `review-reader.analise`: a anotação nova pelo link de dentro de uma análise nasce sem grupo |
| [x] | dentro de uma compartilhada, a nova é só sua: privada, mesmo com o grupo que publica | R3b | `review-reader.escrita` (consertado com o de cima) |

## `review-editor.flashcard.spec.ts` (29)

| | Caso | Rodada | Na leitura |
|---|---|---|---|
| [x] | só nas anotações, e vazia: "Transformar em flashcard" faz da anotação um flashcard | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | a anotação que já existia vira carta ao salvar, com a frente e o baralho, e continua no mural | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | os Flashcards na mão limpa (PLANO-EDITAR-NA-LEITURA.md, R5c): nada de papel nem tracejado, o baralho escolhido no tom dele, o Deixar em red-deep; e nada passa da borda nem rola de lado, de 280 a 620px | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | a Nova carta de um baralho abre na aba, nasce no grupo dele, só nos Estudos, e não pergunta a tag | R1 | `review-reader.cartas`: "a Nova carta de um baralho: a nova com a folha dos Flashcards no baralho pedido…" |
| [x] | só os baralhos do grupo da anotação; trocado o grupo no editor, salvar sem escolher deixa a carta dormindo nos de antes | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | a carta que já existia não muda de baralho sozinha: trocado o grupo, ela dorme e ganha o "Pôr no Kana de Idiomas" | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | sem o toque, a carta fica guardada no baralho de antes; reaberta já no grupo novo, a oferta continua | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | a Nova carta de um baralho num grupo trocado no editor vai para o de mesmo nome do grupo novo | R1 | `review-reader.cartas`: "…num grupo trocado na escrita vai para o de mesmo nome do grupo novo" |
| [x] | a anotação sem grupo não vira flashcard: a aba leva ao grupo, no lugar do Transformar | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | virando flashcard sem baralho, não salva: a aba diz o que falta | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | "Deixar de ser flashcard de estudos" tira dos Estudos ao salvar; os ajustes dele abrem na aba | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | o "Ver o progresso" (o menu do flashcard) abre a aba com o Progresso aberto e o foco nele; reaberto de outro jeito, recolhido | R1 | `review-reader.cartas`: "\"Ver o progresso\" abre a anotação escrevendo…" |
| [x] | "Deixar de ser flashcard de estudos" salvo avisa com Desfazer, e o evento diz para o aviso de salvar não cobri-lo | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | só o flashcard mudou: a anotação fica como está, sem hora nova | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | os baralhos do grupo ficam à vista: um toque liga, outro desliga, e nada muda de lugar | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | "Novo baralho" abre o campo, cria no grupo da anotação e já liga o baralho novo | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | no limite de baralhos, os que estão fora não ligam mais e o Novo baralho sai | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | os baralhos de outro grupo em que ele dorme não contam para o limite | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | o palco mostra o flashcard só nesta aba: a frente e o verso, com o que está no editor, sem salvar | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | o nome de cada lado leva a quem o edita: a frente, ao título; o verso, à aba Anotação | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | ainda não sendo flashcard, o palco mostra os dois lados apagados e sem levar a lugar nenhum | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | a anotação nova, ainda sem nome: os dois lados dizem "Sem nome", e o verso não fica com o título vazio | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | faltando o baralho, o nome dele já pede, antes do erro de salvar; sem nenhum no grupo, pede para criar | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | a linha do verso diz o que ele é e leva à aba Anotação | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | a imagem por link: o campo só abre pedido, recusa o que não é https e fecha ao valer | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | só o flashcard mudou e a privada entrou num baralho público: o aviso continua vindo | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |
| [x] | sem grupo, quem só lê é levado a Grupo e tags, e não à aba Anotação que não tem | R2 | `review-reader.so-leitura`: "sem grupo, a folha dos Flashcards leva a Grupo e tags na leitura…" |
| [x] | a nota só de leitura: o flashcard muda ao salvar, e a anotação não; o verso não leva a uma aba que não tem | R2 | `review-reader.so-leitura`: "o flashcard muda ao salvar e a anotação não, nem a escrita de quem escreve nela ao mesmo tempo" |
| [x] | o progresso aparece recolhido depois da primeira resposta; "Recomeçar o progresso" pergunta e o flashcard volta a Desconhecido | R3b | `review-reader.flashcard`: o caso de mesmo nome, na folha dos Flashcards da escrita |

## `review-editor.labels.spec.ts` (17)

| | Caso | Rodada | Na leitura |
|---|---|---|---|
| [x] | sem as duas: pergunta pelas duas; Voltar não salva | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | confirmando, salva sem as duas | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | só sem tag: pergunta só pela tag; com as duas, não pergunta | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | "Nunca mais me perguntar isso" desliga a pergunta do que faltou, e só dela | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | Voltar abre a parte do que faltou: o grupo, ou as tags | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | na tela, a categoria se chama grupo: a etiqueta, a parte e o que o leitor de tela lê | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | desligada a pergunta, salva direto | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | a que já estava sem as duas salva sem perguntar | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | a que tinha categoria e perdeu: pergunta só pela categoria | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | a que tinha tag e perdeu: pergunta só pela tag | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | a que estava sem categoria e perdeu a tag: pergunta só pela tag | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | começa desmarcada em cada pergunta e volta junto com a resposta | R3b | `confirm.spec` (movido: é da Confirm) |
| [x] | a categoria nova ganha uma cor sorteada, que a prévia já mostra | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | a categoria que já tem anotação fica como está | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | a que já tem cor fica com ela; com só o ícone, ganha a cor e mantém o ícone | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | tirada a cor, ela não volta sozinha | R3b | `review-reader.labels` (o mesmo caso na escrita) |
| [x] | não leva o espaço da estampa nem as sementes das camadas que não tem | R3b | `review-reader.labels` (o mesmo caso na escrita) |

## `review-editor.music.spec.ts` (6)

| | Caso | Rodada | Na leitura |
|---|---|---|---|
| [x] | pergunta pelo álbum ou pela música, e a prévia já é a ficha com o vinil | R9 | `review-reader.musica`: escolher um álbum abre o Vinil com o artista e a primeira faixa (a capa já é o vinil) |
| [x] | escolher um álbum traz o artista para o campo e a primeira faixa para o vinil; salvar prega no mural de músicas | R9 | `review-reader.musica`: escolher um álbum abre o Vinil… pregar vai ao mural de músicas |
| [x] | o artista apagado no campo deixa a ficha sem artista | R9 | `review-reader.musica`: o artista apagado deixa a ficha sem artista |
| [x] | o crédito de vários nomes vai para a aba do artista principal, se a pessoa não mexeu no campo | R9 | `review-reader.musica`: o crédito de vários nomes vai para a aba do artista principal |
| [x] | um link que não toca não deixa pregar, e o editor diz o que falta | R9 | `review-reader.musica`: um link que não toca não deixa pregar |
| [x] | editar uma ficha que já existia abre com o artista dela, e não troca o som sozinho | R9 | `review-reader.musica`: o Editar de uma que já existia escreve na leitura, com o artista dela |

## `review-editor.preview.spec.ts` (9)

| | Caso | Rodada | Na leitura |
|---|---|---|---|
| [x] | a ficha da prévia não gira, nem com a inclinação que ela tem no mural | D1 | — sai com o editor (R13): a leitura não tem o palco da prévia ao vivo; a ficha se vê na Cartolina do trilho |
| [x] | o botão mostra a ficha inteira, com cada linha marcada, e o aparelho lembra | D1 | — sai com o editor (R13): a leitura não tem o palco da prévia ao vivo; a ficha se vê na Cartolina do trilho |
| [x] | o foco no texto (e na régua dele) abre a ficha inteira; fora dele, ela volta | D1 | — sai com o editor (R13): a leitura não tem o palco da prévia ao vivo; a ficha se vê na Cartolina do trilho |
| [x] | aberta pelo botão, não fecha ao sair do texto | D1 | — sai com o editor (R13): a leitura não tem o palco da prévia ao vivo; a ficha se vê na Cartolina do trilho |
| [x] | inteira pelo texto, o botão a fecha (e o foco nele não fecha antes do clique) | D1 | — sai com o editor (R13): a leitura não tem o palco da prévia ao vivo; a ficha se vê na Cartolina do trilho |
| [x] | o editor abre de novo sem ela inteira | D1 | — sai com o editor (R13): a leitura não tem o palco da prévia ao vivo; a ficha se vê na Cartolina do trilho |
| [x] | no estreito a ficha fica do tamanho do mural (o botão é só do largo) | D1 | — sai com o editor (R13): a leitura não tem o palco da prévia ao vivo; a ficha se vê na Cartolina do trilho |
| [x] | a coluna da prévia rola até a linha do cursor | D1 | — sai com o editor (R13): a leitura não tem o palco da prévia ao vivo; a ficha se vê na Cartolina do trilho |
| [x] | escrevendo no Visual, a coluna da prévia também vai até o cursor da folha (o `caret` do editor) | D1 | — sai com o editor (R13): a leitura não tem o palco da prévia ao vivo; a ficha se vê na Cartolina do trilho |

## `review-editor.props.spec.ts` (38)

| | Caso | Rodada | Na leitura |
|---|---|---|---|
| [x] | a anotação: o nome na faixa e as etiquetas de grupo, tags, data, capa e quem vê; o Kanban é uma aba | R3b | `review-reader.props` (o mesmo caso na escrita) |
| [x] | a resenha: data, horas, dificuldade e quem vê; a capa só depois de escolher o jogo | R5 | `review-reader.analise`: o Editar escreve ali mesmo (a linha das etiquetas; a capa só com a obra) |
| [x] | uma parte de cada vez: abrir outra troca, a mesma etiqueta fecha, e o Esc fecha só a parte | R3b | `review-reader.props` |
| [x] | as tags: tocar amarra e solta; um nome novo com Enter cria; a estrela deixa sempre à mão | R3b | `review-reader.props` |
| [x] | o Kanban: a anotação do quadro anda de coluna, ganha importância e status ao salvar | R3b | `review-reader.props` |
| [x] | o Kanban na mão limpa (PLANO-EDITAR-NA-LEITURA.md, R5b): segmentos quietos sem tracejado, o interruptor sem amarelo, o Deixar em red-deep; e nada passa da borda nem rola de lado, de 280 a 620px | R3b | `review-reader.props` |
| [x] | a parte aberta fica na frente do alto do texto e da régua, que ficam presos em cima da folha | — | sai com o editor: o arranjo da folha dele (a leitura prova o dela em review-reader.cabeca e .layout) (saiu na R13) |
| [x] | na anotação, a folha do texto vai até o pé da página, sem rolar | — | sai com o editor: o arranjo da folha dele (a leitura prova o dela em review-reader.cabeca e .layout) (saiu na R13) |
| [x] | o Kanban: o palco mostra a coluna escolhida com a anotação nela, como vai ficar, entre as vizinhas | R3b | `review-reader.props`: a folha mostra a coluna escolhida |
| [x] | o Kanban: "Deixar de ser tarefa no Kanban" tira a anotação do quadro (ela fica no mural); transformar de novo devolve tudo | R3b | `review-reader.props` |
| [x] | o Kanban: a nova escolhe a coluna (e a importância) e cai nela pelo pedido | R3b | `review-reader.props` |
| [x] | de dentro do Kanban, o quadro é a mesma aba do mural (sem seção à parte), com as dependências | R3b | `review-reader.props` |
| [x] | a nova pedida de uma coluna: trocar o grupo leva para a primeira coluna do quadro novo | R3b | `review-reader.props` |
| [x] | a aba Kanban sem grupo: diz por quê e leva até o grupo; escolhido, o quadro dele aparece na aba | R3b | `review-reader.props`: o Kanban sem grupo |
| [x] | as setas passam pela aba Kanban, entre a Cartolina e o Flashcard; a resenha não tem essa aba | R7 | `review-reader.analise`: o trilho da análise é Ficha, Cartolina e Ao lado (sem Kanban) |
| [x] | abre na aba, com o foco nela, e a próxima abertura volta ao que se escreve | R3b | `review-reader.props`: abre com a folha do Kanban |
| [x] | só o quadro mudou: a anotação fica como está, sem hora nova | R3b | `review-reader.props` |
| [x] | mudou o nome também: a anotação é salva junto | R3b | `review-reader.props` |
| [x] | "Deixar de ser tarefa no Kanban" vale ao salvar; o Esc antes disso fala de ajustes, não do que foi escrito | R3b | `review-reader.props` (o Cancelar pergunta; o título da pergunta é o da escrita) |
| [x] | a observação: limpa os espaços, vale no Enter, e o x tira | R3b | `review-reader.props` |
| [x] | o interruptor do mural vale ao salvar | R3b | `review-reader.props` |
| [x] | salvar só grava o que mudou aqui: o que outra aba mudou nesse meio-tempo fica | R3b | `review-reader.props` |
| [x] | as dependências: o seletor esconde as que fariam roda; pôr e tirar valem ao salvar | R3b | `review-reader.props` |
| [x] | ir para Feito com dependência aberta: "Esperar" deixa na coluna e guarda o resto; o sim leva | R3b | `review-reader.props` |
| [x] | quem só lê a compartilhada: só as abas Kanban e Flashcard, o nome sem escrever, e a anotação não muda | R2 | `review-reader.so-leitura`: "o Editar dela escreve só o seu lado…" e "o Kanban é seu…" |
| [x] | o dono do grupo troca o grupo dela: a nuvem a leva (moveNote) com o grupo escolhido | R3b | `review-reader.props` |
| [x] | a nuvem recusa a troca: nada muda aqui (nem o grupo, nem o quadro), e o editor continua aberto com a escolha | R3b | `review-reader.props` |
| [x] | a edição vale mesmo com o editor fechado enquanto a nuvem leva a anotação para o outro grupo | R3b | `review-reader.props` |
| [x] | para outro grupo compartilhado: pergunta antes, dizendo quem do grupo de agora deixa de vê-la (e que escreveu) | R3b | `review-reader.props` |
| [x] | quem não é o dono do grupo: o grupo fica preso, e salvar não muda o grupo | R3b | `review-reader.props` |
| [x] | o Esc com a observação ainda sendo escrita pergunta antes de fechar, em vez de perdê-la | R3b | `review-reader.props` |
| [x] | a observação escrita na aba Kanban sobrevive a trocar de aba e voltar, e vale ao salvar de outra aba | R3b | `review-reader.props` |
| [x] | a aba da cartolina: o que está na ficha aparece no estojo; "Só a cartolina" tira tudo menos a cor | R3b | `review-reader.props` |
| [x] | ficha nova nasce com textura lisa; ficha antiga sem papel continua cartolina ao abrir | R3b | `review-reader.props` |
| [x] | a pasta: as do grupo à mão (também as criadas), de A a Z; tocar escolhe e fecha; um nome novo com Enter cria dentro da escolhida; salva na anotação | R3b | `review-reader.props` |
| [x] | a pasta: a anotação nova pedida numa pasta (a aberta no mural) já nasce nela; "Sem pasta" tira | R3b | `review-reader.props` |
| [x] | o que falta abre a parte dele: a data inválida abre a Data | R3b | `review-reader.props` |
| [x] | as tags sugeridas são só as das anotações do mesmo lugar (o mural, o Kanban ou os dois); as pastas são as do grupo | R3b | `review-reader.props` (consertado: a leitura sugeria as de todo o grupo) |

## `review-editor.remove.spec.ts` (5)

| | Caso | Rodada | Na leitura |
|---|---|---|---|
| [x] | a anotação no mural: "Apagar anotação", o primeiro do pé, à esquerda do pregar, sem fundo e em vermelho | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | a análise também: "Remover do mural", como no "Mais" da leitura | R7 | `review-reader.analise`: o Mais da análise escrevendo tem o Remover do mural |
| [x] | a ficha nova (ainda fora do mural) não tem o que apagar | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | a compartilhada de outra pessoa: "Sair da anotação"; a do dono com gente nela: "Apagar para todos" | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | tocar pede para apagar pelo Desk, que pergunta; o editor só fecha quando a ficha sai (sem perguntar pelo que não foi salvo) | R3b | `review-reader.escrita-lado`: Apagar, escrevendo, pede como na leitura |

## `review-editor.save-key.spec.ts` (5)

| | Caso | Rodada | Na leitura |
|---|---|---|---|
| [x] | com o cursor na folha, salva a anotação mexida e fecha, como o Salvar alterações | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | sem o título, não salva e leva ao que falta, como o botão | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | na tela cheia, sem o título: a tela cheia fecha e o foco vai ao título que falta | — | sai com o editor: a tela cheia é dele (a leitura já é a folha inteira) (saiu na R13) |
| [x] | o botão diz o atalho na dica e para o leitor de tela | R3b | `review-reader.escrita` (consertado: sem o aria-keyshortcuts e o ⌘S no Mac) |
| [x] | com o cursor na folha do Visual, salva o que acabou de ser escrito | R3b | `review-reader.escrita` (o mesmo caso na escrita) |

## `review-editor.scroll.spec.ts` (3)

| | Caso | Rodada | Na leitura |
|---|---|---|---|
| [x] | (cada tipo): a folha que cresce, e rolando de uma vez, o alto prende com o texto escondido | — | sai com o editor: o rolar e o liso do corpo dele (a leitura tem os seus em review-reader.layout) (saiu na R13) |
| [x] | (cada tipo): o painel do link abre sem cobrir o cursor | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | cartolina (cada cor): o corpo do editor é liso, e a faixa do alto continua com a cartolina | — | sai com o editor: o rolar e o liso do corpo dele (a leitura tem os seus em review-reader.layout) (saiu na R13) |

## `review-editor.spec.ts` (5)

| | Caso | Rodada | Na leitura |
|---|---|---|---|
| [x] | o X pergunta no cartão; um segundo X com a pergunta aberta não faz outra; Descartar fecha | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | "Continuar escrevendo" deixa a folha aberta, e o próximo X pergunta de novo | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | a folha fechada por fora (o Chrome num segundo Esc) abre de novo, com a pergunta | R3b | `review-reader.escrita` (o mesmo caso na escrita) |
| [x] | o texto acima do limite (vindo de um atalho) não salva e diz quanto tirar | R3b | `review-reader.escrita` (consertado: o aviso não dizia quanto tirar) |
| [x] | todas as categorias como Não tem: bloqueia sem nota manual, mas salva com nota final na mão | R6 | `review-reader.analise`: todas as categorias como "Não tem": sem a nota na mão não salva; com ela, salva |

## Por rodada

| Rodada | Casos |
|---|---|
| D1 | 9 |
| R1 | 3 |
| R10 | 14 |
| R2 | 3 |
| R3 | 3 |
| R3b | 114 |
| R5 | 1 |
| R6 | 1 |
| R7 | 2 |
| R8 | 1 |
| R9 | 6 |
| — | 5 |
