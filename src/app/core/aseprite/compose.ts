import { AseCel, AseColor, AseLayer, AseTileset, CHUNK, LAYER_FLAG, celOf, celPixels, layersOf, readPalette, readTilemap, readTileset, toRgba } from './ase-chunks';
import { AREA_MAX, AseFile, AseProblem, headerOf } from './ase-file';
import { blendPixel, mulOpacity } from './blend';

/** Uma imagem RGBA, um número por ponto (r no byte de baixo: `new Uint8ClampedArray(px.buffer)` é o ImageData). */
export interface Raster {
  w: number;
  h: number;
  px: Uint32Array;
}

/** Uma camada para compor: o que ela desenha, onde, e como se mistura com o que está embaixo. */
export interface Sheet {
  raster: Raster;
  x: number;
  y: number;
  opacity: number;
  blend: number;
}

/** Pinta a folha por cima do quadro (as fileiras de `from` a `end`, para refazer só o que mudou). */
export function drawSheet(to: Raster, s: Sheet, from = 0, end = to.h): void {
  const y1 = Math.min(end, s.y + s.raster.h);
  const x0 = Math.max(0, s.x);
  const x1 = Math.min(to.w, s.x + s.raster.w);
  for (let y = Math.max(from, s.y); y < y1; y++) {
    let o = y * to.w + x0;
    let i = (y - s.y) * s.raster.w + (x0 - s.x);
    for (let x = x0; x < x1; x++, o++, i++) {
      const S = s.raster.px[i];
      if (!(S >>> 24)) continue;
      to.px[o] = s.blend === 0 && s.opacity === 255 && S >>> 24 === 255 ? S : blendPixel(s.blend, to.px[o], S, s.opacity);
    }
  }
}

/** O que se lê uma vez do arquivo para abrir as cels dele. */
export interface AseContext {
  file: AseFile;
  palette: AseColor[];
  layers: AseLayer[];
  tilesets: Map<number, AseTileset>;
}

export async function contextOf(file: AseFile): Promise<AseContext> {
  const { depth } = headerOf(file.header);
  const tilesets = new Map<number, AseTileset>();
  for (const c of file.frames[0].chunks) {
    if (c.type !== CHUNK.ladrilhos) continue;
    const t = await readTileset(c.data, depth);
    tilesets.set(t.id, t);
  }
  return { file, palette: readPalette(file), layers: layersOf(file), tilesets };
}

/** A opacidade da camada, se ela vale (um arquivo bem antigo não a guarda; a do grupo só com a marca do cabeçalho). */
export function layerOpacity(file: AseFile, l: Pick<AseLayer, 'type' | 'opacity'>): number {
  return headerOf(file.header).flags & (l.type === 1 ? 2 : 1) ? l.opacity : 255;
}
export function layerBlend(file: AseFile, l: Pick<AseLayer, 'type' | 'blend'>): number {
  return l.type === 1 && !(headerOf(file.header).flags & 2) ? 0 : l.blend;
}

/** A cel aberta em RGBA (pontos ou tilemap), no lugar dela; null sem cel. */
export async function celRaster(ctx: AseContext, frame: number, layer: number): Promise<{ raster: Raster; cel: AseCel } | null> {
  const hit = celOf(ctx.file, frame, layer);
  if (!hit) return null;
  const { depth } = headerOf(ctx.file.header);
  const l = ctx.layers[layer];
  if (hit.cel.type === 0 || hit.cel.type === 2) {
    const px = toRgba(await celPixels(hit.data, depth), ctx.file, ctx.palette, !!(l.flags & LAYER_FLAG.fundo));
    return { raster: { w: hit.cel.w, h: hit.cel.h, px }, cel: hit.cel };
  }
  if (hit.cel.type !== 3) return null;
  const set = ctx.tilesets.get(l.tileset);
  if (!set?.pixels) return null;
  const tiles = toRgba(set.pixels, ctx.file, ctx.palette, false);
  const map = await readTilemap(hit.data);
  const { tw, th } = set;
  if (map.w * tw * map.h * th > AREA_MAX * 4) throw new AseProblem('Um tilemap do arquivo é grande demais para abrir aqui.');
  const out: Raster = { w: map.w * tw, h: map.h * th, px: new Uint32Array(map.w * tw * map.h * th) };
  for (let ty = 0; ty < map.h; ty++) {
    for (let tx = 0; tx < map.w; tx++) {
      const id = map.id[ty * map.w + tx];
      const flip = map.flip[ty * map.w + tx];
      if (id >= set.count) continue;
      for (let y = 0; y < th; y++) {
        for (let x = 0; x < tw; x++) {
          let sx = flip & 1 ? tw - 1 - x : x;
          let sy = flip & 2 ? th - 1 - y : y;
          // virado na diagonal, x e y trocam (só no ladrilho quadrado, como no Aseprite)
          if (flip & 4 && tw === th) [sx, sy] = [sy, sx];
          out.px[(ty * th + y) * out.w + tx * tw + x] = tiles[(id * th + sy) * tw + sx];
        }
      }
    }
  }
  return { raster: out, cel: hit.cel };
}

/** Cada camada está à mostra (ela e os grupos em volta dela)? */
export function shownLayers(layers: readonly Pick<AseLayer, 'flags' | 'level'>[]): boolean[] {
  const open: boolean[] = [];
  return layers.map((l) => {
    const up = l.level === 0 || (open[l.level - 1] ?? true);
    open.length = Math.min(open.length, l.level);
    open[l.level] = up && !!(l.flags & LAYER_FLAG.visivel);
    return open[l.level];
  });
}

/** O frame inteiro em RGBA, como o Aseprite o mostra: as camadas à mostra, com os grupos, a opacidade e as mesclagens. */
export async function composeFrame(file: AseFile, frame = 0): Promise<Raster> {
  const ctx = await contextOf(file);
  const { width: w, height: h } = headerOf(file.header);
  const shown = shownLayers(ctx.layers);
  const blank = (): Raster => ({ w, h, px: new Uint32Array(w * h) });

  // as camadas de um pedaço da lista (o que está dentro de um grupo), pintadas por cima de `to`, na ordem do z
  const paint = async (from: number, end: number, to: Raster): Promise<void> => {
    const items: { order: number; z: number; run: () => Promise<void> }[] = [];
    const collect = (a: number, b: number) => {
      for (let i = a; i < b; ) {
        const at = i;
        const l = ctx.layers[at];
        let stop = at + 1;
        while (stop < b && ctx.layers[stop].level > l.level) stop++;
        i = stop;
        if (!shown[at]) continue;
        if (l.type === 1) {
          // o grupo sem opacidade nem mesclagem não é nada: as camadas dele se misturam com as de fora
          if (layerOpacity(file, l) === 255 && layerBlend(file, l) === 0) collect(at + 1, stop);
          else
            items.push({
              order: at,
              z: 0,
              run: async () => {
                const own = blank();
                await paint(at + 1, stop, own);
                drawSheet(to, { raster: own, x: 0, y: 0, opacity: layerOpacity(file, l), blend: layerBlend(file, l) });
              },
            });
          continue;
        }
        // (a camada de referência do Aseprite nunca entra no desenho)
        const hit = l.flags & LAYER_FLAG.referencia ? null : celOf(file, frame, at);
        if (!hit) continue;
        items.push({
          order: at + hit.cel.z,
          z: hit.cel.z,
          run: async () => {
            const c = await celRaster(ctx, frame, at);
            if (c) drawSheet(to, { raster: c.raster, x: c.cel.x, y: c.cel.y, opacity: mulOpacity(c.cel.opacity, layerOpacity(file, l)), blend: layerBlend(file, l) });
          },
        });
      }
    };
    collect(from, end);
    items.sort((a, b) => a.order - b.order || a.z - b.z);
    for (const it of items) await it.run();
  };

  const out = blank();
  await paint(0, ctx.layers.length, out);
  return out;
}
