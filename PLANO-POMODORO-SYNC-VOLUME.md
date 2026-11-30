# Músicas do Pomodoro na conta e volume da música (29/nov/2026)

Dois cartões do dono (Dev Murall): "Sincronizar as músicas salvas do pomodoro entre dispositivos" e "Adicionar slider de
volume para a música do pomodoro". Uma feature por vez, cada uma com /code-review medium e commit; no fim, a crítica do
Impeccable e o /code-review high.

## 1. As músicas salvas vão com a conta

Hoje a lista mora só no aparelho (`meu-mural:pomodoro-musicas`). Ela passa a ir para o mural privado da nuvem
(`pomodoroMusicas`), no molde das marcas do Dicionário (core/dictionary/marks.ts): junção **música a música**, vale a
mudada por último.

- **Vai para a nuvem:** o link, o nome dado, o título achado, se entra no sorteio, quando entrou na lista (`added`, a
  ordem) e quando mudou por último (`at`). As apagadas ficam como lápide (`removed`, o id e quando saiu), senão
  voltariam do outro aparelho.
- **Fica no aparelho:** onde a música parou (`place`, a posição do player de cada um) e a música da rodada (`turn`: a
  rodada do Pomodoro é contada por aparelho). Também o "Música no estudo" e o volume: são do aparelho, como o volume
  do site.
- **A ordem** é a de entrada (`added`, desempate pelo id): igual nos dois aparelhos, sem vai-e-vem de envios. As
  listas de antes ganham um `added` que guarda a ordem delas.
- **O título achado** não conta como mudança (cada aparelho o acharia de novo): na junção, o que não tem título fica
  com o do outro.
- **O mesmo link posto nos dois aparelhos** (ids diferentes) vira uma música só: fica a que entrou antes; a outra vira
  lápide, igual nos dois.
- **Desfazer o apagar** põe a música de volta mais nova que a lápide.
- **Conta como conteúdo** (`localHasContent`) só a lista mexida: a rádio de sempre intocada não pergunta nada ao
  entrar. A impressão só leva a lista quando ela foi mexida (o mural de antes fica com a mesma impressão).
- O envio só acorda com o que vai para a nuvem (o `place` muda a cada pausa e não deve agendar rodadas).
- Sem `SYNC_SCHEMA` novo: desde a build 1049 a trava da build segura o site velho (core/newer-build.ts).
- O Pomodoro não é compartilhado: nada de outras pessoas mexendo ao mesmo tempo; só os aparelhos e as abas do dono.

Testes: a junção (os dois lados, a lápide, o desfazer, o mesmo link, a ordem, o título, a idempotência), o que fica
no aparelho, o CloudSync enviando e recebendo, a limpeza do Sair.

## 2. O volume da música

Um controle de volume só da música do Pomodoro, na parte **Música** da folha de ajustes, logo embaixo do "Música no
estudo" (só com a música ligada).

- **Uma peça só:** a linha da tira de volume do site (o alto-falante que cala e a barra de tinta) sai de
  ui/volume-knob.ts para `ui/volume-slider.ts`, e as duas usam. A tira do site fica igual (aparência congelada).
- **O volume em core/volume.ts:** o mesmo calar-e-voltar, por canal (`siteVolume`, `pomodoroVolume`), lido na primeira
  vez (não no módulo). Chave `meu-mural:pomodoro-volume`, sai no Sair pelo prefixo.
- **A conta:** a música toca no volume do site vezes o dela (o do site continua mandando em tudo; o sininho segue só o
  do site). Mexer na barra muda o que está tocando na hora.
- Texto: "Volume da música" e "Só a música, por cima do volume do site. O sininho não muda."
