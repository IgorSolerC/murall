# A aba desatualizada continua funcionando (10/dez/2026)

## 1. O pedido do dono

> Ações realizadas numa versão passada do Murall não salvam. [...] finalizar tarefas, colar imagens, criar tarefas
> novas, etc, não está funcionando. (Dei um F5 e passou a voltar a funcionar.) O site não me avisou que havia uma
> nova versão. O site me deixou colar, criar notas, finalizar, mas depois de 1 ou 2 segundos minhas ações eram
> revertidas. [...] Quero que seja possível fazer qualquer tipo de ação com um browser desatualizado. É papel do
> murall, quando atualizar, ver os dados criados na versão antiga e converter para a nova caso seja necessário.
> Caso alguma atualização mude algum sistema de forma extremamente intensa [...] 1. Force um reload da página;
> 2. Avise o usuário e impeça ele de interagir com o sistema em questão. Escolha o que fizer mais sentido.

## 2. A causa

A "trava do site velho" (`core/newer-build.ts`, desde a build 1049) trata **toda** build nova como perigosa. Cada
build só conhece os campos que existiam nela, e o saneamento joga fora o resto: uma aba de antes do deploy que
regravasse o mural apagaria os campos novos. Para evitar isso, a aba velha:

- **neste navegador** (outra aba abriu a build nova): recarrega uma vez; se a pessoa está digitando, ou se já
  recarregou e continuou velha, ela **congela o armazenamento** (`freezeStorage`) e mostra um bilhete por 30 s;
- **na nuvem** (o mural de lá veio de uma build nova): para de sincronizar e recarrega uma vez.

Congelada, a aba continua deixando fazer tudo, só na memória. Na rodada seguinte da sincronização (`catchUpTabs`,
1–2 s depois de cada mudança), ela relê o que está guardado e o que a pessoa fez some. O bilhete aparece uma vez,
e depois disso nada avisa. É o que o dono viu.

Como todo commit sobe a build, isso acontece depois de **todo** deploy, para qualquer aba aberta de antes.

## 3. As decisões

**D1. A aba velha grava como qualquer outra, sem jogar fora o que não conhece.** Toda gravação de uma aba velha
passa por um passo novo, `core/keep-unknown.ts`:

- `unknownOf(raw, known)`: compara o que está guardado (`raw`, cru) com o que esta build entende dele
  (`known = sanitize(raw)`) e guarda só a diferença: os campos que ela não conhece e os valores que ela trocaria
  (um papel novo que ela não sabe desenhar vira o padrão no saneamento). Listas de coisas com `id` vão item a item.
  Num site em dia, a diferença é vazia.
- `withUnknown(mine, extras)`: devolve essa diferença ao que a aba grava agora. O campo desconhecido volta para o
  item, se o item ainda existir; o valor trocado volta só se a pessoa não o mudou aqui.

O que a pessoa fez na aba velha vale; o que só a build nova sabe fica como estava. Quando a aba recarrega (ou outra
aba lê), o site novo encontra os dois e converte o que precisar, pelas conversões de sempre (`core/migrations.ts`,
que já são idempotentes).

**D2. Só a aba velha paga a conta.** O passo roda só quando a aba sabe que é velha. Ela sabe porque viu uma build
mais nova (`meu-mural:build` neste navegador, ou a `build` do mural que veio da nuvem). Num site em dia (o normal),
gravar custa o mesmo de hoje. A exceção são as anotações compartilhadas e os documentos de grupo, que outra pessoa
pode ter gravado numa build nova sem esta aba saber. Ali o passo roda sempre, mas é uma anotação (ou um grupo) por
envio, então custa pouco.

**D3. Onde o passo entra (todos os caminhos de gravação):**

| Caminho | Onde | Quem diz o que a build entende |
|---|---|---|
| localStorage (Kanban, Estudos, Gastos, Calendário, Configurações, Perfil, Dicionário, Pixel arts, Respostas dos widgets, Pomodoro) | `writeJson` em `core/storage.ts` | a loja registra o saneamento dela (`keepsUnknown(KEY, sanitize)`) |
| IndexedDB (as fichas e anotações, as compartilhadas, os conflitos) | `LocalData.setItem` em `core/local-data.ts` | idem, `keepsUnknown` no LocalData |
| O mural da nuvem | o envio em `core/cloud-sync.ts` | a diferença entre o mural que veio e a impressão dele |
| Anotações compartilhadas | `pushOne` em `core/shared-store.ts` | `parseDetail` guarda a diferença junto da base |
| Documentos dos grupos compartilhados | `core/shared-groups-store.ts` | idem |
| Quadros livres | `core/free-board-sync.ts` | idem |

**D4. A mudança intensa é o formato, e ela bloqueia com aviso.** Quando uma versão muda o formato de verdade
(renomeia, troca o jeito de guardar, e a conversão da aba velha não serve mais), sobe o `SYNC_SCHEMA`. Ele já
existe para isso; desde a 1049 vinha sendo trocado pela trava da build. Agora ele é a única trava:

- neste navegador, cada site marca o formato dele em `meu-mural:formato` (como já marca a build);
- na nuvem, o mural já leva `sync.schema`.

Entre as duas opções do pedido, escolho **avisar e impedir**, com uma exceção:
- **Aba à vista:** uma ficha por cima de tudo, no molde do "Tem certeza?" (`ui/confirm.ts`, mesma ficha pregada),
  que não fecha com Esc nem com clique fora, com um botão só, "Recarregar". O armazenamento congela na hora, mas a
  pessoa **sabe** por quê, e o texto diz que o que ela ainda não tinha salvo não fica.
- **Aba escondida, ou na subida da página:** recarrega sozinha, uma vez (ninguém está olhando, não há o que
  perder). Se a página recarregada ainda vier velha (sem rede), a ficha aparece.

Recarregar à força numa aba à vista poderia apagar o que a pessoa está digitando sem ela entender o que houve, que
é o problema de hoje. A ficha explica e deixa a pessoa escolher a hora (copiar o texto, por exemplo).

**D5. Build nova sem formato novo não avisa nada.** A aba velha continua igual, sincronizando e gravando. O bilhete
"Saiu uma versão nova" e a parada da sincronização saem.

**D6. A transição.** As abas abertas hoje (até a 1355) ainda têm a trava antiga. Para que elas continuem se
protegendo, o site novo continua marcando `meu-mural:build`. Só deixa de **ouvir** essa marca para travar a si
mesmo.

## 4. As condições do dono

| Condição | Como cumpre |
|---|---|
| 1. Estética e reaproveitamento | O passo é um módulo só (`keep-unknown.ts`) usado em todo caminho. A ficha do bloqueio é a do `Confirm` (mesmo `confirm.scss`, mesma ficha pregada) |
| 2. Compartilhados | As compartilhadas e os grupos ganham o passo **sempre** (D2): uma pessoa com a aba velha não apaga o campo novo que outra pôs. A junção de três vias da sincronização continua igual |
| 3. Várias telas | A ficha é global (`app.ts`), por cima de qualquer página, inclusive da visita. O passo está nas lojas, não nas telas |
| 4. Performance | Nada muda num site em dia (D2). Na aba velha, a diferença é calculada uma vez por texto lido, e cada gravação só percorre os itens que têm algo desconhecido |
| 5. Pauta | Não mexe no editor (não se aplica) |
| 6. Impeccable | Plano (este) e crítica da ficha no fim |
| 7. Uma por vez | 5 rodadas, cada uma com `/code-review mid`, commit e push |
| 8. Fim | `/code-review high` |

## 5. Rodadas

1. **O passo e o localStorage.** `core/keep-unknown.ts` (`unknownOf`, `withUnknown`, `sawNewerBuild`/`isOldTab`),
   `keepsUnknown` em `storage.ts` e o registro em cada loja sincronizada. Testes: o módulo, e uma loja de cada tipo
   numa aba velha que grava sem perder o campo novo.
2. **O IndexedDB.** `LocalData.setItem` com o passo; registro das fichas e anotações, das compartilhadas e dos
   conflitos. Teste: anotação com um campo desconhecido finalizada numa aba velha mantém o campo.
3. **Os documentos de mais de uma pessoa.** As compartilhadas, os grupos (Kanban, Flashcards e pastas) e os quadros
   livres, sempre (D2). Teste: quem edita numa build velha não apaga o campo que outra pessoa pôs numa build nova.
4. **O mural da nuvem e a troca da trava.** O envio do mural (aba velha) leva o que o mural de lá tem e ela não
   conhece (junto com a troca, porque até ela a aba velha nem envia). A build deixa de travar; o formato trava (`meu-mural:formato`, `sync.schema`); a ficha
   "O Murall foi atualizado" (`ui/outdated-sheet.ts`); a subida recarrega uma vez por formato. Ajustes diz o
   estado certo. Crítica do Impeccable na ficha. Fotos no computador e no celular. **Feita (BUILD 1359).** O
   `SYNC_SCHEMA` mudou para `core/sync-schema.ts` (a trava o lê sem ciclo). O que veio da nuvem fica por conta e
   por rev (`remoteSeen`), e passa para a rev nova depois do envio, para a aba velha não baixar o mural inteiro a
   cada volta.
5. **A regra.** Seção no `CLAUDE.md` (toda loja nova registra o saneamento; mudança de formato sobe o
   `SYNC_SCHEMA`) e `scripts/aba-velha.test.mjs`, que falha se uma chave acompanhada não registrar o saneamento. **Feita (BUILD 1360).**

Depois: build de produção, a suíte uma vez, smoke na dist com duas abas (uma com a build fingida mais nova),
`/code-review high`.

## 6. Fica de fora (e por quê)

- **O mural público de uma aba velha** (o que os visitantes veem) é refeito pelo envio dela, sem os campos novos,
  até o próximo envio de uma aba em dia. Os dados do dono não perdem nada; só a vitrine fica um envio atrasada.
- **Formato novo vindo só de outra pessoa** (numa compartilhada) não trava a aba velha: o `sync.schema` é do mural
  de cada um. Já é assim hoje, e o passo da D3 protege os campos.
- **Voltar o site para uma build mais velha** (desfazer um deploy) deixa a marca `meu-mural:build` da mais nova no
  navegador, e as abas seguem como "velhas": o passo continua rodando (sem perder nada, só um pouco mais de trabalho)
  até a próxima build passar da marca.
