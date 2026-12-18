// A versão do formato fica sozinha: a trava da aba velha (core/newer-build.ts) a lê, e importar de cloud-sync criaria
// um ciclo.

/**
 * A versão do formato do mural (na nuvem e neste navegador). Um site antigo (aberto pelo cache do modo offline, uma
 * aba de antes do deploy) que vê uma versão maior, no mural da nuvem ou na marca `meu-mural:formato` deste navegador,
 * para de gravar e pede para recarregar (ver core/newer-build.ts).
 *
 * Até a build 1358, era aumentada a cada campo novo nas fichas e nas anotações. Desde a 1359 (PLANO-ABA-VELHA.md), um
 * campo novo não precisa dela: a aba velha grava devolvendo o que não conhece (core/keep-unknown.ts). Aumente só
 * quando isso não basta: quando um site velho, mesmo guardando os campos novos, estragaria os dados (um campo que
 * muda de sentido, um formato que ele não sabe ler, uma junção diferente). O teste "versão do formato" em
 * cloud-sync.spec.ts lembra de olhar.
 *
 * 2: as chaves de busca (`chaves`) passaram a ir no mural da nuvem.
 * 3: as fichas privadas (`private`, `publishedAt`). Um site antigo jogaria a marca fora e publicaria a ficha.
 * 4: de onde sai o desenho do papel (`artFrom`), depois que uma rejogada mais antiga vira a original.
 *    Um site antigo jogaria o campo fora e redesenharia as cartolinas da obra.
 * 5: as anotações (`notas`, ao lado de `reviews`). Um site antigo enviaria o mural sem elas.
 * 6: a anotação finalizada (`doneAt`) e o lugar dela no mural (`noteRank`). Um site antigo jogaria
 *    os dois fora, e a anotação voltaria a ser aberta e comum em todo aparelho.
 * 7: a categoria e as tags da anotação (`category`, `tags`, no lugar dos adesivos) e as tags fixas
 *    (`tagsFixas`, só no mural privado). Um site antigo leria a anotação sem categoria nem tags.
 * 8: a força da tinta da estampa (`patternInk`). Um site antigo jogaria o campo fora, e a estampa
 *    voltaria à tinta de sempre.
 * 9: a ficha visível sem publicar (`quiet`). Um site antigo jogaria a marca fora e avisaria quem segue.
 * 10: o desenho e a cor das categorias das anotações (`categorias`, só no mural privado). Um site
 *     antigo enviaria o mural sem eles, e os outros aparelhos voltariam ao jeito de sempre.
 * 11: o perfil (`perfil`). Um site antigo enviaria o mural sem ele, e o perfil sumiria para quem
 *     visita até outro aparelho enviar de novo.
 * 12: o mural de músicas (`musicas`, ao lado de `reviews`, e os campos do item: `form`, `sample`,
 *     `sampleTitle`, `album`). Um site antigo enviaria o mural sem elas.
 * 13: Desbotada no sol e Carregou pela metade viraram papel (`paper`, `paperSeed`), e a mancha e a
 *     decoração viraram listas de até três (`stains`, `decors`), com a build que gravou (`build`). Um
 *     site antigo leria a ficha sem as manchas, as decorações e o desbotado, e as enviaria assim.
 * 14: as configurações do mural de anotações (`muralAnotacoes`, só no mural privado: a privacidade de
 *     quem nasce, a cor da sub-nota, a ordem e o que cada categoria muda). Um site antigo enviaria o
 *     mural sem elas, e os outros aparelhos voltariam ao padrão.
 * 15: a categoria escondida nas configurações do mural (`hidden`, a aba sempre no "Mais"). Um site
 *     antigo jogaria a marca fora e a enviaria assim, e a aba voltaria para cima em todo aparelho.
 * 16: as versões guardadas (`versoes`, só no mural privado: as que perderam numa junção). Um site
 *     antigo enviaria o mural sem elas, e elas sumiriam dos outros aparelhos.
 * 17: a anotação compartilhada de outra pessoa no mural público leva de quem é (`sharedBy`). Ela só vai
 *     no público (as compartilhadas nunca vão no mural privado), mas a leitura da anotação mudou.
 *
 * 18: os quadros Kanban das anotações (`kanban`, só no mural privado, juntados quadro a quadro). Um
 *     site antigo enviaria o mural sem eles, e um aparelho novo não os receberia até outro enviar.
 * 19: cada quadro Kanban é de uma categoria (`category`, o id sai dela) e as características viraram
 *     tags das anotações. Um site antigo jogaria a categoria fora e enviaria os quadros assim.
 * 20: a ordem de cada coluna do Kanban (`sort`, a ordem e o desempate). Um site antigo jogaria a ordem
 *     fora e enviaria o quadro assim, e as colunas voltariam a ficar à mão em todo aparelho.
 * 21: as tags que nascem escondidas no filtro das anotações (`hiddenTags`, nas configurações do mural,
 *     só no mural privado). Um site antigo jogaria a lista fora e a enviaria assim, e as tags voltariam
 *     a aparecer em todo aparelho.
 * 22: o card padrão das colunas do Kanban (`look`, `dresses`) e a marca das anotações vestidas por
 *     ele (`dress`, com o visual de antes). Um site antigo jogaria os dois fora e enviaria o quadro
 *     assim, e as anotações não voltariam mais ao visual delas ao sair da coluna.
 * 23: os conflitos da junção de três vias que esperam a pessoa escolher (`conflitos`, só no mural
 *     privado, com as duas versões) e o aparelho que enviou o mural (`sync.aparelho`). Um site antigo
 *     enviaria o mural sem eles, e a versão de um aparelho num conflito sumiria dos outros.
 * 24: para onde foi o quadro Kanban de uma categoria renomeada (`movedTo`), quando cada anotação andou
 *     no quadro (o `at` da anotação no quadro, que decide a anotação mexida nos dois aparelhos) e o
 *     lugar das anotações compartilhadas no mural da pessoa (`lugares`: fixada, sub-nota). Um site
 *     antigo jogaria os três fora: o que outro aparelho mexesse no quadro de antes se perderia, e fixar
 *     uma compartilhada voltaria a valer só no aparelho em que foi feito.
 * 25: a coluna do Kanban que a seta de avançar pula (`skip`). Um site antigo jogaria a marca fora e
 *     enviaria o quadro assim, e a seta voltaria a parar nela em todo aparelho.
 * 26: os lembretes do Calendário das anotações (`calendario`, só no mural privado, juntados lembrete a
 *     lembrete). Um site antigo enviaria o mural sem eles, e eles sumiriam da nuvem.
 * 27: o lembrete ligado ao Google Agenda (`google`), as repetições que vêm de lá (`every`, `days`,
 *     `until`) e os eventos do Google a apagar (`googleTrash`). Um site antigo jogaria os campos fora e,
 *     sem o `google`, o outro aparelho mandaria tudo de novo como mudança.
 * 28: o lembrete de vários dias e a hora do fim (`end`, `endTime`), as repetições que faltavam do Google
 *     (`nth`, `count`, `strict`, `weekStart`), a marcação que não avisa (`quiet`) e o que o Google já sabe
 *     dele (`google.skip`, `google.quiet`). Um site antigo jogaria os campos fora e enviaria o lembrete
 *     assim: a viagem voltaria a ter um dia só e a repetição mudaria nos outros aparelhos.
 * 29: os grupos das anotações e as colunas do Kanban escolhem o ícone na mesma cartela (a soma das duas
 *     de antes, ver core/icon-choices.ts). Um site antigo jogaria fora o ícone que a cartela dele não
 *     tinha (o grupo ficaria com o de sempre, a coluna com o círculo) e enviaria assim.
 * 30: as dependências de uma anotação no quadro Kanban (`deps`). Um site antigo jogaria o campo fora e
 *     enviaria o quadro assim, e as dependências sumiriam em todo aparelho.
 * 31: o status de uma anotação no quadro Kanban (`status`, as palavras ao lado da importância). Um site
 *     antigo jogaria o campo fora e enviaria o quadro assim, e o status sumiria em todo aparelho.
 * 32: a anotação do quadro Kanban que fica só no Kanban, ou também no mural (`wall`), e o grupo cujas
 *     anotações do quadro ficam só no Kanban (`kanbanOnly`, nas configurações do mural). Um site antigo
 *     jogaria os dois fora e enviaria assim, e as anotações voltariam ao mural em todo aparelho.
 * 33: as anotações do quadro ficam só no Kanban por padrão, e o grupo que as quer no mural também
 *     guarda `kanbanOnly: false`. Um site da 32 jogaria o `false` fora e enviaria assim, e o grupo
 *     voltaria a esconder as anotações do quadro em todo aparelho.
 * 34: a aba "Tudo" do mural de anotações aparece só com `showAll` (nas configurações do mural). Um site
 *     da 33 jogaria o campo fora e enviaria assim, e a aba sumiria de novo em todo aparelho.
 * 35: o assunto da anotação (`subject`, entre o grupo e as tags) e os assuntos criados nas
 *     configurações do mural (`subjects`, por grupo). Um site da 34 jogaria os dois fora e enviaria
 *     assim, e o assunto sumiria das anotações em todo aparelho.
 * 36: o grupo, o assunto e as tags das anotações compartilhadas são de cada pessoa e vão no lugar delas
 *     (`lugares`: `category`, `subject`, `tags`, `org`). Um site da 35 jogaria os quatro fora e enviaria
 *     assim, e a compartilhada voltaria a "Sem grupo" nos outros aparelhos.
 * 37: a visualização com que cada grupo abre no mural (`view`, nas configurações do mural). Um site da
 *     36 jogaria o campo fora e enviaria assim, e o grupo voltaria a abrir na última usada.
 * 38: o livro-caixa dos Gastos (`gastos`, só no mural privado, juntado lançamento a lançamento). Um site
 *     antigo enviaria o mural sem ele, e os gastos sumiriam da nuvem.
 * 39: se cada saída dos Gastos precisava (`need`: luxo, conforto ou indispensável). Um site da 38 jogaria o
 *     campo fora e enviaria o lançamento assim, e a resposta sumiria em todo aparelho.
 * 40: com quem foi cada saída dos Gastos (`people`) e as pessoas do livro (`people` em `gastos`). Um site
 *     da 39 jogaria os dois fora e enviaria assim, e os gastos voltariam a ser só seus em todo aparelho.
 * 41: o mês em que um lançamento dos Gastos conta (`shift`, a fatura de antes ou a de depois). Um site da 40
 *     jogaria o campo fora e enviaria assim, e a compra voltaria para o mês do dia em todo aparelho.
 * 42: a ordem com que cada grupo abre no mural (`sort`, nas configurações do mural). Um site da 41
 *     jogaria o campo fora e enviaria assim, e o grupo voltaria a abrir na última ordem usada.
 * 43: as abas Fixadas e Compartilhadas do mural de anotações (`showPinned`, `showShared`, nas
 *     configurações do mural). Um site da 42 jogaria os dois fora e enviaria assim, e as abas voltariam
 *     a aparecer em todo aparelho.
 * 44: as cores das abas que o mural gera (`autoColors`, nas configurações do mural); o olho delas passou
 *     a dizer só se ficam em pé (desligado, no "Mais"). Um site da 43 jogaria as cores fora e enviaria assim.
 * 45: os templates do texto (`templates`, nas configurações do mural: o menu "Templates" da régua). Um
 *     site da 44 jogaria a lista fora e enviaria assim, e os templates sumiriam em todo aparelho.
 * 46: "Esconder os grupos vazios" (`hideEmpty`, nas configurações do mural, ligado quando falta). Um site
 *     da 45 jogaria o campo fora e enviaria assim, e o desligado voltaria a ligar em todo aparelho.
 * 47: os estragos novos da beirada (`damage`: `postal`, `recortado`, `tirinhas`, `puido`). Um site da 46
 *     não os conhece e jogaria o estrago fora ao enviar a ficha, e ela voltaria inteira em todo aparelho.
 * 48: as estampas novas (`pattern`: `pautado`, `quadriculado`, `pontilhado`, `milimetrado`, `vichy`,
 *     `meiotom`, `dinheiro`, `compras`, `escritorio`, `saude`, `viagem`). Um site da 47 não as conhece e
 *     jogaria a estampa fora ao enviar a ficha, e ela voltaria lisa em todo aparelho.
 * 49: o ícone do lembrete do Calendário (`icon`, da cartela dos grupos e das colunas). Um site da 48 não
 *     conhece o campo e o jogaria fora ao enviar o calendário, e o lembrete voltaria sem ícone em todo aparelho.
 * 50: os Estudos (`estudos`, só no mural privado, juntados carta a carta e baralho a baralho; ver
 *     PLANO-ESTUDOS.md). Um site antigo enviaria o mural sem eles, e as cartas e o progresso sumiriam da nuvem.
 * 51: o desenho das cartas de cada baralho dos Estudos (`look` no baralho). Um site da 50 jogaria o campo
 *     fora ao enviar os Estudos, e o baralho voltaria para a Clássica em todo aparelho.
 * 52: o grupo de cada baralho dos Estudos (`group`, PLANO-ESTUDOS-GRUPOS.md). Um site da 51 jogaria o campo
 *     fora ao enviar os Estudos, e o baralho perderia o grupo (e as cartas, até a conversão de novo).
 * 53: o baralho público (`public`) e "Esconder o progresso nos Estudos" (`hideProgress` na configuração),
 *     PLANO-BARALHOS-PUBLICOS.md. Um site da 52 jogaria os dois fora, e o baralho deixaria de ser público.
 * 54: as pastas das anotações no lugar do assunto (`folder` na anotação e no lugar das compartilhadas,
 *     `folders` nas configurações do mural; PLANO-PASTAS.md). Um site da 53 jogaria os dois fora e enviaria
 *     assim, e as anotações sairiam das pastas em todo aparelho.
 * 55: o que cada grupo mostra também ao abrir no mural (`shows`, nas configurações do mural: as finalizadas, as
 *     só no Kanban, as só nos Flashcards). Um site da 54 jogaria o campo fora e enviaria assim, e o grupo
 *     voltaria a abrir sem elas em todo aparelho.
 *
 * 56: a Wishlist repensada (PLANO-WISHLIST.md): as tags, a pasta e o lembrete do desejo (`tags`, `folder`,
 *     `note`) e a cor das tags dela (`wishTagColors` nas configurações do mural de anotações, onde também moram
 *     as pastas dela). Um site da 55 jogaria os campos fora ao enviar, e o desejo perderia tudo em todo aparelho.
 *
 * Tirar um campo não pede versão nova (só a impressão do teste muda): o site antigo continua lendo o
 * que conhece, só não recebe mais o que saiu. Saiu assim o tamanho da anotação (`noteSize`, 1.23.9).
 * 57: a descrição do desejo (o `note`) passa a ser o texto das anotações, até 4000 letras: um site da 56
 *     cortaria em 280 ao enviar.
 * 58: a galeria de pixel arts (`pixelArts`, só no mural privado, juntada obra a obra; PLANO-PIXEL-ARTS.md). Um
 *     site antigo enviaria o mural sem ela, e as obras sumiriam da nuvem.
 * 59: as camadas das obras da galeria (`pixelArts[].layers`, PLANO-CAMADAS.md): um site da 58 limparia cada obra
 *     sem elas e mandaria de volta só o desenho achatado.
 * 60: a voz que lê o título dos flashcards de um baralho ao virar (`estudos.decks[].voice`). Um site da 59
 *     limparia o baralho sem ela, e o baralho voltaria a ficar sem voz em todo aparelho.
 * 61: o baralho pausado (`estudos.decks[].paused`, desde quando). Um site da 60 limparia o baralho sem a pausa, e ele
 *     voltaria a chamar para estudar em todo aparelho, com as cartas acumulando como atrasadas.
 * 62: as mini-pastas dos templates do texto (`muralAnotacoes.dados.templates[].folder`, com as pastas no grupo
 *     `templates:as-mini-pastas-dos-templates` de `folders`). Um site da 61 limparia cada template sem a pasta, e todos voltariam soltos.
 * 63: o grupo criado à mão, sem anotação (`muralAnotacoes.dados.categories[chave].name`, PLANO-NOVO-GRUPO.md). Um site da
 *     62 limparia o nome das configurações, e o grupo vazio sumiria em todo aparelho.
 * 64: os baralhos e as cartas de um grupo compartilhado moram no documento do grupo (PLANO-FLASHCARDS-GRUPO.md), e os
 *     Estudos guardados levam só uma cópia deles. Um site da 63 mudaria só a cópia, e a mudança não chegaria ao grupo.
 * 65: as marcas do Dicionário Japonês (`dicionario`, aprendida e favorita, só no mural privado, juntadas palavra a
 *     palavra; PLANO-DICIONARIO.md, 4.2). Um site da 64 enviaria o mural sem elas, e as marcas sumiriam da nuvem.
 * 66: o canvas (`canvas` nas anotações, o id do quadro; PLANO-CANVAS.md, 4.1). Um site da 65 limparia a anotação sem
 *     o campo; ele volta pelo id (`cv-` e o do quadro), mas o site velho não deve nem enviar. Desde a build 1049, a
 *     build do mural também trava (ver core/newer-build.ts): campo novo não precisa mais esperar esta versão.
 * 67: as pixel arts em arquivos (PLANO-ASEPRITE.md): o `art` da obra leva o endereço do arquivo (`murall://pixel/ID`) e o
 *     `size`. Um site da 66 não acharia desenho nenhum, jogaria a obra fora e a mandaria embora da nuvem.
 * 68: a anotação pode ser de um dia que ainda vem. Um site da 67 traria a data para hoje ao ler e enviaria assim.
 * 69: quem finalizou só para si (`doneBy` nas anotações compartilhadas; PLANO-FINALIZAR-PARA-MIM.md). Um site da 68
 *     limparia a anotação sem as marcas, e elas sumiriam para todos.
 * 70: o texto de uma ficha ou anotação vai até 200 mil caracteres (`TEXT_MAX`; eram 20 mil). Um site da 69 corta o
 *     texto ao ler: marcar uma tarefa numa anotação longa gravaria só o começo dela.
 */
export const SYNC_SCHEMA = 70;
