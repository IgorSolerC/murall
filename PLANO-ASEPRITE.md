# Plano: a pixel art vira um arquivo (.pxmurall, da família do .aseprite)

Cartão do Dev Murall de 30/nov/2026: "Mudar o tipo de arquivo da pixel art para ser uma variante do .aseprite".
Metas do dono: (1) o widget mostra só um ID, como a imagem colada; (2) o arquivo guardado é da família do Aseprite, vai e
volta do programa, e **nada do .aseprite trazido se perde**, mesmo o que o Murall ainda não sabe editar; (3) acaba o
limite de 256 × 256; (4) baixar em `.aseprite` (100% Aseprite) e `.pxmurall` (o .aseprite mais o que só o Murall tem);
(5) animação: o aviso dele. No futuro: opacidade e mesclagem de camadas, frames, JPEG/PNG/GIF, sprite sheets.

## 1. Decisões

| # | Decisão | Por quê |
| --- | --- | --- |
| A1 | **O arquivo é imutável, com id sorteado** (`murall://pixel/ID`, 22 letras), guardado no mesmo armazém das imagens coladas (`ImageStore`, IndexedDB `meu-mural:imagens`) e na mesma nuvem (`/v1/imagens`). Mudar o desenho faz um arquivo novo, e o texto troca de id. | É a regra das imagens: compartilhadas, conflitos, versões, desfazer, visita, backup e limpeza já funcionam assim. Duas pessoas mexendo ao mesmo tempo nunca escrevem por cima do mesmo arquivo. |
| A2 | O widget: `{{pixel: murall://pixel/ID \| jeito \| legenda}}`. O de antes (`8x8 \| 0110…`) é lido para sempre, e vira arquivo ao abrir no editor ou salvar (nunca em massa: nenhuma nota muda sozinha). | Nota de outra pessoa, versão antiga, texto de AI. Conversão em massa mexeria em compartilhadas sem ninguém pedir. |
| A3 | A obra da galeria guarda `art` = os parâmetros do widget (`[murall://pixel/ID, jeito]`) e `size: [w, h, frames]`. A de antes é convertida sozinha neste aparelho, com id tirado do SHA-256 do id da obra + bytes (dois aparelhos da conta chegam ao mesmo id). | O mural da nuvem fica leve; dois aparelhos não brigam. |
| A4 | **`.pxmurall` = o `.aseprite` com outro número mágico e um bloco a mais** (`0x4D55`, JSON): a paleta pelo nome, os grupos das cores, as referências, o jeito e o título. Tirar o bloco e voltar o número dá um `.aseprite` de verdade. | Não há dois formatos para manter: tudo o que o Aseprite tem já cabe, e o que vier (frames, opacidade) usa os blocos dele. |
| A5 | O que o Murall não edita fica **byte a byte**: salvar remenda só os blocos mudados (camadas e cels do frame 0, paleta). Frames 2+, tags, slices, tilesets, user data, cel extra e blocos desconhecidos passam inteiros. O que mexe na tela toda (tamanho, girar, virar, renumerar a paleta) é feito também nos outros frames. | "Sem ter medo de que as informações … sejam removidas". |
| A6 | Na memória, os pontos continuam fileiras de texto, um caractere por ponto; acima de 61 cores o caractere sai do alfabeto (código 0x100 + n, até 50 mil). O formato escrito de antes (61) não muda. | Todas as ferramentas do ateliê servem como estão. |
| A7 | Obra feita no Murall: indexado (até 255 cores), RGBA acima disso. O `.aseprite` trazido fica no modo dele. Cores com alfa (`#rrggbbaa`) valem. | É o que o Aseprite espera. |
| A8 | Camadas do arquivo que o ateliê não edita (grupo, tilemap, referência do Aseprite) aparecem no painel como guardadas. Opacidade e mesclagem são desenhadas (todos os modos do Aseprite) e mantidas. | O que se vê é o que o Aseprite mostra. |
| A9 | O widget também tem camadas (o arquivo as guarda). | Abrir uma obra no widget não pode achatá-la. |
| A10 | Sem teto de lado: até 16 384 de lado e 16 777 216 pontos (4096 × 4096), o que o navegador aguenta. Na nuvem, cada arquivo até 6 MB (em pedaços de 1,5 MB no D1), contado na mesma cota da conta; freio próprio por dia. Maior fica só no aparelho, e o site diz. | O D1 aceita 2 MB por linha. |
| A11 | Desenho grande (mais de 128 × 128, ou de 256 cores) é mostrado por uma imagem PNG de um pixel por ponto; o pequeno continua no SVG de sempre (aparência congelada). | Milhares de caminhos travariam. |
| A12 | Baixar é uma folha só ("Baixar a pixel art"), com os formatos em cartões: PNG para mostrar, PNG no tamanho original, `.aseprite`, `.pxmurall`. | JPEG, GIF e sprite sheet entram nela depois. |

## 2. O formato (core/aseprite/)

- `ase-file.ts`: lê e grava o contêiner (cabeçalho de 128 bytes, frames, blocos), sem interpretar; cada bloco é
  `{type, data}`. Gravar o que foi lido dá os mesmos bytes.
- `ase-chunks.ts`: camada 0x2004, cel 0x2005 (cru, ligado, zlib, tilemap), paleta 0x2019/0x0004/0x0011, tileset 0x2023.
- `blend.ts` e `compose.ts`: o frame 0 em RGBA, com grupos, opacidade, mesclagens, z-index, tilemap e fundo.
- `pixel-doc.ts`: `PixelDoc` (o que o ateliê edita) ⇄ arquivo: `readDoc(file)` e `writeDoc(doc, base)` (o remendo).
- `murall-chunk.ts`: o bloco 0x4D55 e a troca .pxmurall ⇄ .aseprite.
- `zlib.ts`: CompressionStream/DecompressionStream (sem dependência).

## 3. Rodadas (cada uma com /code-review medium)

1. **Formato**: core/aseprite/, com testes de ida e volta (arquivos montados com tudo: grupos, tilemap, frames, linked cels,
   tags, slices, user data, blocos desconhecidos, indexado/cinza/RGBA) e contra o Aseprite de verdade, se houver.
2. **Nuvem**: `api/` aceita o arquivo (tipo, 6 MB em pedaços, freio próprio), `murall://pixel/` nas compartilhadas e quadros.
   Sobe antes do site.
3. **Armazém**: `core/pixel-files.ts` (guardar, ler, ver), `ImageStore` com o tipo novo, backup, Ajustes › Imagens, envio e
   descida, visita sem conta.
4. **Widget por ID**: `core/widgets.ts`, `ui/pixel-art.ts`, folha do widget, Visual, quadro livre (perto e longe), PDF,
   cópia, colar de outra pessoa, MCP/guia. A conversão ao editar.
5. **Galeria e ateliê**: `PixelDoc` no ateliê e nos rascunhos, conversão das obras, sem o teto de 256, importação e folhas.
6. **Trazer e baixar**: .aseprite/.ase/.pxmurall pela galeria, pela folha do widget, soltos na nota e no quadro; a folha
   Baixar; o aviso da animação.
7. **Fim**: crítica do Impeccable, /code-review high, fotos, smoke na produção, Novidades, DESIGN.md.

## 4. Compartilhados e conta

- Compartilhada: o servidor acha `murall://pixel/ID` no texto (`nota_imagens`), quem está nela vê. Quadro: o site manda os ids.
- Visita sem conta: `GET /v1/imagens/ID` sem sessão (só o que está à mostra).
- Colar texto de outra pessoa copia o arquivo como seu (`ImageStore.adopt`), como a imagem.
- Sair limpa tudo: mora nos bancos que `wipeBrowser` já apaga. `localHasContent` já conta as imagens.
- Site velho: `SYNC_SCHEMA` 67 o impede de enviar o mural com a galeria nova.

## 5. O que fica de fora (de propósito)

Editar frames, opacidade e mesclagem; GIF/JPEG/sprite sheet; alfa no seletor de cor (a cor com alfa fica como veio).

## 6. Andamento

## 7. A tela (Impeccable, shape)

- **Baixar a pixel art** (Operate, folha): a etiqueta da obra, o menu (uma ou as marcadas), o ateliê (Arquivo) e a peça abrem a
  mesma folha. À esquerda, a obra; à direita, os cartões do "Trazer a imagem" (`ui/_trazer-cartao.scss`), um por formato, cada um
  com o que é em uma linha: "PNG grande" (para mostrar), "PNG no tamanho original" (um pixel por ponto), ".aseprite" (abre no
  Aseprite, com as camadas e o que ele tem), ".pxmurall" (tudo, com os grupos de cores e as referências do Murall). O último
  formato escolhido vem escolhido. Com várias, o botão diz quantas.
- **Aviso da animação** (no ateliê): um bilhete de papel no alto da mesa, com o texto do dono e um "Entendi"; não tapa a
  folha, não volta na mesma sessão da obra. Na importação, o aviso do fim diz quantas têm animação. Na ficha e no campo, a
  linha do desenho diz "4 frames".
- **Camada guardada**: a fileira do painel com o desenho do tipo (pasta, ladrilho) e a palavra; o olho funciona; pintar, juntar e
  apagar não (a dica diz por quê).
- **Trazer arquivo**: o mesmo botão e o mesmo soltar da galeria; na folha do widget, "Abrir um arquivo" ao lado do ateliê; soltar
  um .aseprite no texto de uma nota ou no quadro põe o widget, como a imagem.
- **Enquanto o arquivo chega**: o lugar da peça fica do tamanho dela (sem pular); o que não está em lugar nenhum diz "A pixel art
  ainda não chegou a este aparelho", o tracejado da foto.

- 30/nov/2026, rodadas 1 a 7: o formato (BUILD 1144), a nuvem (1145) e o resto (1146). Conferido ponto a ponto contra o Aseprite
  1.3.18 (19 mesclagens, grupos, indexado com e sem fundo, cinza, tilemap, girar, virar, tela, paleta renumerada). Medidas na
  build de produção: 400 obras antigas convertidas em 4,8 s (o localStorage da galeria vai a 69 kB), as 20 primeiras à mostra
  em 0,9 s; pintar, 7 ms por quadro até 640 × 360 e 40 ms em 2048 × 2048; importar e salvar 2048 × 2048, 0,7 e 1,5 s.
  Mudou do desenho: a referência vai dentro do arquivo (a lista das usadas do mural não a veria), e o comentário leva a pixel
  art por extenso (quem lê não alcança o arquivo de quem escreve). O teto do SVG ficou em 256 (a aparência de antes).
