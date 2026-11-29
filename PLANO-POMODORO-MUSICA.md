# Música do Pomodoro: previsível e sem bugs (29/nov/2026)

Pedido do dono (cartão do Dev Murall): "Tocar a música" aparece com a música já tocando, ou com nada tocando e o
clique não faz nada; e é comum começar um estudo, ler que a música não tocou e nada tocar.

## O que o laboratório mostrou (o player do YouTube de verdade, `.angular/yt-lab/`)

- Pedir `playVideo` a um player que **já toca** não gera aviso nenhum (nem `onStateChange`, nem `playerState` no
  `infoDelivery`): só o `currentTime` segue andando, a cada ~250 ms.
- Um vídeo que não toca fora do YouTube (ou que saiu do ar) dá `onError 150` **logo ao abrir**, antes de qualquer play.
- O aviso de "pronto" chega ~0,5 s depois do `load` do iframe numa conexão boa.

## As causas no código (ui/pomodoro-music.ts e ui/pomodoro-corner.ts)

1. **"Tocar a música" com a música tocando.** Todo `play()` zera o "já tocou" e arma 3,5 s; se o player já estava
   tocando, o YouTube não avisa nada e o botão aparece. Acontece ao continuar logo depois de pausar (o esmaecer de 1,5 s
   da pausa ainda não tinha mandado parar), ao pular duas vezes seguidas, e no próprio clique do botão (por isso o clique
   "não faz nada": ele arma o mesmo engano de novo). O `<audio>` tem o mesmo defeito.
2. **O botão sem nada para tocar.** O "segurado" não sai quando a música deixa de ser pedida (a pausa, o Pomodoro
   parado) nem quando ela falha; o clique só toca `if (wantPlay)`. E depois de uma falha o relógio de 3,5 s, ainda armado,
   acende o botão em cima de um player com erro.
3. **"Não tocou" sem motivo e cedo demais.** Qualquer erro de um vídeo sozinho ou de uma rádio (`RD…`, as listas que o
   YouTube monta a partir de um vídeo, inclusive a rádio lofi padrão) derruba a música na hora; só a playlist de verdade
   pulava o vídeo ruim. Um erro passageiro do player (o 5) não tem segunda chance. O recado não diz por quê.
4. **A conversa que desiste.** O "listening" para depois de 10 s; um YouTube lento (ou a aba escondida, com os timers
   segurados) fica sem conversa para sempre, calado e sem recado.
5. **O que a página diz.** A lista chama de "tocando agora" a música do estudo andando, toque ela ou não; o "Tocar
   agora" de outra música, com o estudo parado, não toca nada.

## Rodadas (uma por vez, cada uma com /code-review medium e commit)

1. **O motor** (`ui/pomodoro-music.ts`, `ui/embed-bridge.ts`): o estado de verdade do player (o tempo andando também conta
   como tocando); "segurado" só quando o pedido chegou a um player pronto e nada andou (carregando espera mais); nunca
   segurado sem pedido, nem depois da falha; o clique de "Tocar a música" abre um player novo, do ponto em que parou; o
   erro traz o código; a rádio pula o vídeo ruim como a playlist; um erro do vídeo sozinho ganha um player novo antes de
   desistir; o erro na pausa só vira recado quando o estudo pede a música; a conversa não desiste (devagar depois de 10 s),
   e sem resposta em 15 s com a música pedida, um player novo e depois o recado.
2. **O que se vê** (`core/pomodoro-tracks-store.ts`, `ui/pomodoro-corner.ts`, `ui/pomodoro-tracks.*`): o estado da música
   desta aba num lugar só (começando, tocando, esperando um clique, não tocou e o motivo); o recado de falha com o motivo
   (sem "Abrir" na própria página); a lista diz a verdade ("tocando agora" só tocando; "começando…"; "esperando um
   clique"; a que não tocou leva o motivo embaixo do nome até tocar de novo); o botão da lista diz "Tocar neste estudo"
   com o estudo parado.

Fora: trocar o youtube-nocookie pelo youtube.com (cookies de terceiros; só com o dono), sincronizar a lista.
O Pomodoro não é compartilhado nem vai para a nuvem: nada disso mexe na sincronização. Nada novo fica guardado no
navegador (o estado da música é só da memória da aba).
