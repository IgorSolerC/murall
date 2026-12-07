# O aviso de anotação finalizada

Pedido do dono em 07/dez/2026 (nota "Novo selo de finalizado nas anotacoes", Dev Murall): o carimbo redondo de
FINALIZADA é feio e poluído (anel com o nome, check, faixa da data, falhas de tinta), e a visão geral (as fichas
compactas) não mostra nada além do título riscado. Quer ver de relance o que está finalizado, com poucos detalhes.

Laboratório em `.angular/selo-lab/` (servidor `selo-lab`, 4826, sobre o `selo-ng` em 4825): dez versões na ficha, oito
variações da 5 (fita) e da 6 (canto), e sete para a anotação maximizada (a leitura), escolhida à parte. **Escolhas
do dono:**

- **Ficha comum (e inteira, canvas, colada numa Nota, "Tudo finalizado"): 5a**, a fita verde atravessada na quina de
  baixo, com o visto e FINALIZADA.
- **Ficha compacta (visão geral, ficha simples): 5b**, a fita fina só com o visto ("já que são menores").
- **Anotação maximizada: D**, o aviso no pé, junto do "Abrir de novo": o visto, FINALIZADA e o dia, com o pé num verde
  fraco. Sai o carimbo da faixa do título e da capa.

## 0. O que é verdade aqui

- **Só aparência.** Nada muda em `doneAt`/`doneMine`, na sincronização, na API nem no que se guarda. A compartilhada
  finalizada só para você (`doneMine`) continua igual por dentro; o pé diz "Finalizada para você".
- **A fita é a peça `app-done-stamp`** (`ui/done-stamp.ts`), refeita: quem usa não muda o jeito de chamar (o dia, o
  tamanho, o escuro, o "bateu"). Ela é a caixa da quina (recorta a fita na beira do papel) e a fita dentro.
- **O título deixa de ser riscado** nas fichas finalizadas: a fita diz o que o risco dizia (no laboratório, sem o risco
  foi o que ele aprovou). O "finalizada 05 de dez" da linha da data fica.
- **Performance:** a fita é HTML e CSS (um `span`, um desenho de 16 px), sem SVG de texto em volta, sem máscara de
  ruído e sem `mix-blend-mode`: mais leve que o carimbo, que tinha as três coisas em cada ficha finalizada.
- **Ao finalizar,** a fita entra deslizando pela quina (no lugar do carimbo que batia); no pé da leitura, o verde
  acende. Sem movimento com `prefers-reduced-motion`.

## 1. Condições do dono → como cumpre

| Condição | Como cumpre |
| --- | --- |
| Reaproveitar, sem reinventar | A mesma peça (`DoneStamp`) com as mesmas entradas; o pé usa o `doneSaid` e o `doneDayLong` que já existem; as cores são as do carimbo (`#1f7a45`, a clara `#8fe3ad`). |
| Compartilhados e sincronização | Nada de dado novo nem de escrita: só o desenho do que `doneOf`/`doneDate` já dizem. A "finalizada para você" continua só sua. |
| Todos os lugares | Ficha comum, inteira, simples/visão geral, canvas, colada numa Nota, "Tudo finalizado" do mural, leitura com capa e sem capa, leitura escura, visita, celular. |
| Performance | Menos coisa por ficha que o carimbo (ver acima); nada roda por ficha em JS. |
| Pauta ligada e desligada | A leitura muda só no pé, fora do texto: conferir as duas mesmo assim. |
| Impeccable | Laboratório planejado com ele; `craft-floor.md` antes de editar; crítica no fim. |
| Uma por vez | Rodada 1 (a fita nas fichas), rodada 2 (o pé da leitura), cada uma com specs, `/code-review medium`, commit e push. No fim, a crítica do Impeccable e `/code-review high`. |

## 2. Rodada 1: a fita nas fichas

- `ui/done-stamp.ts`: o carimbo vira a fita. `size='card'` é a 5a (visto + FINALIZADA, 7em de quina), `'compact'` é a
  5b (fina, só o visto). `dark` troca para a tinta clara. `hit` faz a fita entrar pela quina. `aria-label` igual.
  `size='big'` sai (só a leitura usava).
- `ui/review-card.ts`: `.carimbo` encosta na quina (`right: 0; bottom: 0`), sem `mix-blend-mode`; mantém o
  `data-queima` (a quina recortada ou com orelha recorta a fita junto, como recortava o carimbo). Canvas: a quina do
  eucatex. O risco do título das finalizadas sai. O tranco da ficha ao carimbar sai (não há mais batida).
- `pages/wall-board`: o "Tudo finalizado" ganha a fita na quina da cartolina.
- Testes: a fita e o visto na comum, só o visto na compacta, a tinta clara na escura, a fita na visão geral (antes não
  tinha nada), sem o risco no título, a quina encostada.

## 3. Rodada 2: o pé da anotação maximizada

- `ui/review-reader.ts`: sai o carimbo da faixa do nome e da capa (e as folgas `com-carimbo` que ele pedia). No pé, antes
  das ações (e também no pé da visita, que não tem ações), "✓ Finalizada · 5 de dez" ("Finalizada para você" na
  compartilhada finalizada só por você), com o dia inteiro no `title` e no leitor de tela; o pé ganha o verde fraco.
- No celular, se não couber, fica só "✓ Finalizada".
- Testes: o aviso no pé (dono e visita), o "para você", sem carimbo na capa, o escuro.

## 4. Fechamento

Fotos 2x de cada lugar (computador e celular, claro e escuro), crítica do Impeccable, `/code-review high`, build de
produção, a suíte uma vez, Novidades e BUILD em cada commit.
