import { DEFAULT_PALETTE, INK_LIMIT, InkGroup, PaletteName, PixelArt, blankGrid, drawingInks, inkChar, inkCount, inkIndex, inkOf, normalHex, paletteColors, sanitizeInkGroups } from '../pixel-art';
import { DotsLayer, KeptLayer, Layer, RefLayer, singleLayer } from '../pixel-layers';
import { AseColor, CHUNK, LAYER_FLAG, NewCel, celOf, celPixels, layersOf, newCelChunk, newLayerChunk, newPaletteChunk, patchCel, patchLayer, patchTileset, readCel, readLayer, readPalette, rgba32, toRgba } from './ase-chunks';
import { AseChunk, AseFile, AseFrame, AseProblem, fileGrid, headerOf, newHeader, parseAse, view, withHeader } from './ase-file';
import { mulOpacity } from './blend';
import { Raster, Sheet, celRaster, contextOf, drawSheet, layerBlend, layerOpacity } from './compose';
import { GRID_DEFAULT, PixelGrid, cleanGrid, moveGrid, sameGrid } from '../pixel-grid';
import { MurallMeta, MurallRef, readMurall, withMurall } from './murall-chunk';

/**
 * O documento da pixel art (PLANO-ASEPRITE.md): o que o ateliê edita, entre o arquivo aberto e o arquivo salvo. Os
 * pontos são os de sempre (fileiras de texto, um caractere por ponto); `base` é o arquivo de onde ele veio, e salvar
 * (`writeDoc`) **remenda** aquele arquivo: só as camadas, as cels e a paleta que mudaram são escritas de novo. Os
 * outros frames, as tags, os slices, os tilesets, os dados e o que o Murall não conhece passam como estão.
 *
 * `ops` são as mudanças da tela inteira desde que o arquivo abriu (o tamanho, virar, girar, a paleta renumerada): elas
 * valem também nos frames que o ateliê não mostra.
 */
export interface PixelDoc {
  w: number;
  h: number;
  palette: PaletteName;
  colors: Record<number, string>;
  groups: InkGroup[];
  layers: Layer[];
  ops: CanvasOp[];
  base: AseFile | null;
  /** A grade (PLANO-ATELIE-ASEPRITE.md, rodada G); sem ela, a de sempre. */
  grade?: PixelGrid;
  /** As ferramentas ficam na zona da grade em que começaram. */
  zona?: boolean;
}

/** Uma mudança da tela inteira. `w` e `h`: o tamanho da tela antes dela (menos em `tela`, que são o novo). */
export type CanvasOp =
  | { kind: 'tela'; dx: number; dy: number; w: number; h: number }
  | { kind: 'vira'; dir: 'h' | 'v'; w: number; h: number }
  | { kind: 'gira'; dir: 'cw' | 'ccw' | '180'; w: number; h: number }
  /** A paleta renumerada: para onde foi cada cor (0, virou o transparente). */
  | { kind: 'paleta'; map: number[] };

/** O grupo das cores que o desenho usa e a paleta do arquivo não tem (o RGBA do Aseprite). */
export const OUT_OF_PALETTE = 'Fora da paleta';
/** Até quantas cores o Murall escreve numa paleta (o Aseprite aceita mais de 256 fora do indexado). */
const PALETTE_WRITE_MAX = 4096;

/** A cor "#rrggbb" (ou "#rrggbbaa") num número RGBA, e de volta. */
export function hex32(hex: string | null | undefined): number {
  const h = hex && normalHex(hex);
  if (!h) return 0;
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
  return rgba32(n(1), n(3), n(5), h.length === 9 ? n(7) : 255);
}
export function hexOf(c: number): string {
  const p = (v: number) => v.toString(16).padStart(2, '0');
  const a = c >>> 24;
  return '#' + p(c & 255) + p((c >> 8) & 255) + p((c >> 16) & 255) + (a === 255 ? '' : p(a));
}

/** A cor de cada número, em RGBA (o 0, transparente). */
export function inkLut(palette: PaletteName, colors: Readonly<Record<number, string>>): Uint32Array {
  return Uint32Array.from(inkOf(palette, colors), (c) => hex32(c));
}

/** As fileiras de pontos como imagem (as de `from` a `end`, para refazer só o que mudou). */
export function rowsInto(out: Raster, rows: readonly string[], lut: Uint32Array, from = 0, end = out.h): void {
  for (let y = from; y < end; y++) {
    const row = rows[y] ?? '';
    const at = y * out.w;
    for (let x = 0; x < out.w; x++) {
      const ch = row[x];
      out.px[at + x] = ch === undefined || ch === '0' ? 0 : (lut[Math.max(0, inkIndex(ch))] ?? 0);
    }
  }
}
export function rowsRaster(rows: readonly string[], w: number, h: number, lut: Uint32Array): Raster {
  const out: Raster = { w, h, px: new Uint32Array(w * h) };
  rowsInto(out, rows, lut);
  return out;
}

/** Uma imagem RGBA em fileiras, pelas cores dadas (`of`: do RGBA ao número). */
function rasterRows(r: Raster, x0: number, y0: number, w: number, h: number, of: (c: number) => number): string[] {
  const chars = new Map<number, string>();
  const out: string[] = [];
  const blank = '0'.repeat(w);
  for (let y = 0; y < h; y++) {
    const ry = y - y0;
    if (ry < 0 || ry >= r.h) {
      out.push(blank);
      continue;
    }
    const line = new Array<string>(w).fill('0');
    for (let x = Math.max(0, x0); x < Math.min(w, x0 + r.w); x++) {
      const c = r.px[ry * r.w + x - x0];
      if (!c) continue;
      let ch = chars.get(c);
      if (ch === undefined) chars.set(c, (ch = inkChar(of(c))));
      line[x] = ch;
    }
    out.push(line.join(''));
  }
  return out;
}

/** Um documento em branco (uma obra nova). */
export function blankDoc(w = 16, h = 16): PixelDoc {
  return { w, h, palette: DEFAULT_PALETTE, colors: {}, groups: [], layers: singleLayer(blankGrid(w, h)), ops: [], base: null };
}

/** O documento de um desenho sem arquivo (o widget escrito por extenso, a imagem trazida), com as camadas se houver. */
export function artDoc(art: Pick<PixelArt, 'w' | 'h' | 'rows' | 'palette' | 'colors'> & { groups?: readonly InkGroup[] }, layers?: readonly Layer[]): PixelDoc {
  return { w: art.w, h: art.h, palette: art.palette, colors: { ...art.colors }, groups: [...(art.groups ?? [])], layers: layers ? [...layers] : singleLayer(art.rows), ops: [], base: null };
}

/** A animação do documento (quantos frames ele guarda): 1, nenhuma. */
export function docFrames(doc: Pick<PixelDoc, 'base'>): number {
  return doc.base?.frames.length ?? 1;
}

/** Até quantas cores o desenho pode ganhar no ateliê. */
export const DOC_INKS = 4096;

// ===== abrir =====

/** Como os números das cores e os índices da paleta se correspondem num arquivo indexado. */
function indexMaps(transparent: number): { ink: (i: number) => number; index: (n: number) => number } {
  return { ink: (i) => (i === transparent ? 0 : i < transparent ? i + 1 : i), index: (n) => (n === 0 ? transparent : n <= transparent ? n - 1 : n) };
}

/** A cor do índice transparente na camada de fundo: o número dela (a que já existe igual, ou mais uma no fim). */
function backInk(palette: readonly AseColor[], transparent: number): number {
  const t = palette[transparent];
  if (!t) return 0;
  const same = palette.findIndex((c, i) => i !== transparent && c.r === t.r && c.g === t.g && c.b === t.b && c.a === t.a);
  return same >= 0 ? indexMaps(transparent).ink(same) : palette.length;
}

interface Inks {
  /** As cores, do 1 em diante. */
  list: string[];
  /** Quantas são da paleta do arquivo (as outras só o desenho usa). */
  own: number;
}

const colorHex = (c: AseColor) => hexOf(rgba32(c.r, c.g, c.b, c.a));

/** As cores do ateliê de um arquivo, antes das que só o desenho usa. */
function fileInks(file: AseFile, meta: MurallMeta): Inks {
  const { depth, transparent } = headerOf(file.header);
  const palette = readPalette(file);
  if (depth === 8) {
    const list = palette.filter((_, i) => i !== transparent).map(colorHex);
    const back = layersOf(file).some((l) => l.flags & LAYER_FLAG.fundo) ? backInk(palette, transparent) : 0;
    if (back > list.length) list.push(colorHex(palette[transparent]));
    return { list, own: list.length };
  }
  const own = [...new Set(palette.filter((c) => c.a).map(colorHex))];
  if (!meta.inks) return { list: own, own: own.length };
  return { list: meta.inks, own: meta.inks.length };
}

/** As fileiras de uma camada do arquivo (o frame 0, na tela dele), como o ateliê as vê. */
async function layerRows(file: AseFile, at: number, of: (c: number) => number): Promise<string[]> {
  const { width, height, depth, transparent } = headerOf(file.header);
  const hit = celOf(file, 0, at);
  if (!hit || (hit.cel.type !== 0 && hit.cel.type !== 2)) return blankGrid(width, height);
  const pixels = await celPixels(hit.data, depth);
  const palette = readPalette(file);
  const back = !!(layersOf(file)[at].flags & LAYER_FLAG.fundo);
  if (depth !== 8) return rasterRows({ w: hit.cel.w, h: hit.cel.h, px: toRgba(pixels, file, palette, back) }, hit.cel.x, hit.cel.y, width, height, of);
  // indexado: o número vem do índice, e não da cor (duas cores iguais na paleta continuam sendo duas)
  const maps = indexMaps(transparent);
  const px = new Uint32Array(pixels.length);
  for (let i = 0; i < pixels.length; i++) {
    const p = pixels[i];
    const n = p === transparent ? (back ? backInk(palette, transparent) : 0) : p < palette.length ? maps.ink(p) : 0;
    px[i] = n;
  }
  return rasterRows({ w: hit.cel.w, h: hit.cel.h, px }, hit.cel.x, hit.cel.y, width, height, (n) => n);
}

/** Como achar o número de uma cor, acrescentando as que a paleta não tem. */
function inkFinder(list: string[]): (c: number) => number {
  const by = new Map<number, number>();
  list.forEach((hex, i) => {
    const c = hex32(hex);
    if (!by.has(c)) by.set(c, i + 1);
  });
  return (c) => {
    let n = by.get(c);
    if (n === undefined) {
      if (list.length >= INK_LIMIT) throw new AseProblem(`Este desenho tem mais de ${INK_LIMIT.toLocaleString('pt-BR')} cores: o ateliê não abre. Ele continua guardado, e dá para baixar.`);
      list.push(hexOf(c));
      by.set(c, (n = list.length));
    }
    return n;
  };
}

/** A paleta pelo nome, se ela cabe nas cores (as diferentes viram trocadas); senão a própria, com todas escritas. */
function namedColors(list: readonly string[], palette: PaletteName | undefined): { palette: PaletteName; colors: Record<number, string> } {
  const base = palette ? paletteColors(palette) : [];
  const named = !!palette && base.length <= list.length;
  const colors: Record<number, string> = {};
  list.forEach((c, i) => {
    if (!named || base[i] !== c) colors[i + 1] = c;
  });
  return { palette: named ? palette! : 'propria', colors };
}

/** O arquivo aberto como documento: o frame 0, camada a camada. */
export async function readDoc(file: AseFile): Promise<PixelDoc> {
  const meta = readMurall(file);
  const { width: w, height: h } = headerOf(file.header);
  const inks = fileInks(file, meta);
  const find = inkFinder(inks.list);
  const ctx = await contextOf(file);
  const layers: Layer[] = [];
  for (const [i, l] of ctx.layers.entries()) {
    const cel = celOf(file, 0, i);
    const opacity = mulOpacity(layerOpacity(file, l), l.type === 1 ? 255 : (cel?.cel.opacity ?? 255));
    const blend = layerBlend(file, l);
    const base = { id: `a${i}`, name: l.name || `Camada ${i + 1}`, hidden: !(l.flags & LAYER_FLAG.visivel), from: i, ...(l.level ? { level: l.level } : {}), ...(opacity < 255 ? { opacity } : {}), ...(blend ? { blend } : {}) };
    if (l.type === 0 && !(l.flags & LAYER_FLAG.referencia)) {
      layers.push({ ...base, kind: 'pontos', rows: await layerRows(file, i, find) });
      continue;
    }
    const r = l.type === 1 ? null : await celRaster(ctx, 0, i);
    const kept: KeptLayer = { ...base, kind: 'guardada', what: l.type === 1 ? 'grupo' : l.type === 2 ? 'ladrilhos' : 'referencia' };
    if (r) kept.raster = { x: r.cel.x, y: r.cel.y, ...r.raster };
    layers.push(kept);
  }
  // sem nenhuma camada de pontos (só tilemap, por exemplo): uma em branco por cima, onde se desenha
  if (!layers.some((l) => l.kind === 'pontos')) layers.push(singleLayer(blankGrid(w, h))[0]);
  const refs = [...(meta.refs ?? [])].sort((a, b) => a.under - b.under);
  for (const r of refs) layers.splice(Math.min(r.under, layers.length), 0, { id: r.id, name: r.name, hidden: !!r.hidden, kind: 'ref', ref: { ...r.ref } });
  const { palette, colors } = namedColors(inks.list, meta.palette);
  const groups = [...(meta.groups ?? [])];
  if (inks.list.length > inks.own && inks.own && groups.length < 16 && !groups.some((g) => g.name === OUT_OF_PALETTE)) {
    const taken = new Set(groups.flatMap((g) => g.inks));
    const out = Array.from({ length: inks.list.length - inks.own }, (_, i) => inks.own + 1 + i).filter((n) => !taken.has(n));
    if (out.length) groups.push({ name: OUT_OF_PALETTE, inks: out });
  }
  return { w, h, palette, colors, groups: sanitizeInkGroups(groups, inks.list.length), layers, ops: [], base: file, grade: fileGrid(file.header, !!meta.grade), zona: !!meta.zona };
}

/** Os bytes de um arquivo (de qualquer um da família) abertos como documento. */
export async function readDocBytes(bytes: Uint8Array): Promise<PixelDoc> {
  return readDoc(parseAse(bytes));
}

// ===== salvar =====

/** As partes de um frame: os blocos de antes das camadas, as camadas, os de depois e as cels, cada um com o que é dele. */
interface Parts {
  before: AseChunk[];
  layers: AseChunk[][];
  after: AseChunk[];
  cels: AseChunk[][];
}

function partsOf(frame: AseFrame): Parts {
  const out: Parts = { before: [], layers: [], after: [], cels: [] };
  let own: AseChunk[] | null = null;
  for (const c of frame.chunks) {
    if (c.type === CHUNK.camada) out.layers.push((own = [c]));
    else if (c.type === CHUNK.cel) out.cels.push((own = [c]));
    else if (own && (c.type === CHUNK.dados || c.type === CHUNK.celExtra)) own.push(c);
    else {
      own = null;
      (out.layers.length ? out.after : out.before).push(c);
    }
  }
  return out;
}

const celLayer = (b: AseChunk[]) => view(b[0].data).getUint16(0, true);

/** Todas as cels e tilesets de pontos do arquivo refeitos por `fn` (a profundidade nova, a paleta renumerada). */
async function mapPixels(file: AseFile, fn: (pixels: Uint8Array, opaque: boolean) => Uint8Array, skip: (frame: number, layer: number) => boolean = () => false): Promise<AseFile> {
  const { depth } = headerOf(file.header);
  const back = new Set(layersOf(file).flatMap((l, i) => (l.flags & LAYER_FLAG.fundo ? [i] : [])));
  const frames: AseFrame[] = [];
  for (const [f, frame] of file.frames.entries()) {
    const chunks: AseChunk[] = [];
    for (const c of frame.chunks) {
      if (c.type === CHUNK.ladrilhos) chunks.push({ ...c, data: await patchTileset(c.data, (p) => fn(p, false), depth) });
      else if (c.type === CHUNK.cel && !skip(f, view(c.data).getUint16(0, true))) {
        const cel = readCel(c.data);
        if (cel.type !== 0 && cel.type !== 2) chunks.push(c);
        else chunks.push(await newCelChunk(cel, fn(await celPixels(c.data, depth), back.has(cel.layer))));
      } else chunks.push(c);
    }
    frames.push({ ...frame, chunks });
  }
  return { header: file.header, frames };
}

/** O arquivo em RGBA (todos os frames e tilesets), com a mesma aparência: o indexado que passou de 255 cores, o cinza que ganhou cor. */
export async function toRgbaFile(file: AseFile): Promise<AseFile> {
  if (headerOf(file.header).depth === 32) return file;
  const palette = readPalette(file);
  const out = await mapPixels(file, (p, back) => new Uint8Array(toRgba(p, file, palette, back).buffer));
  return { header: withHeader(file.header, { depth: 32 }), frames: out.frames };
}

/** Uma mudança da tela nas cels dos outros frames (e, na mudança de tamanho, nas cels guardadas do frame 0 e nos slices). */
async function applyOp(file: AseFile, op: CanvasOp, kept: ReadonlySet<number>): Promise<AseFile> {
  const head = headerOf(file.header);
  if (op.kind === 'paleta') {
    if (head.depth !== 8) return file;
    const maps = indexMaps(head.transparent);
    const lut = Uint8Array.from({ length: 256 }, (_, i) => maps.index(op.map[maps.ink(i)] ?? maps.ink(i)));
    return mapPixels(file, (p, opaque) => p.map((i) => (opaque && i === head.transparent ? i : lut[i])), (f, layer) => f === 0 && !kept.has(layer));
  }
  const frames: AseFrame[] = [];
  for (const [f, frame] of file.frames.entries()) {
    const chunks: AseChunk[] = [];
    for (const c of frame.chunks) {
      if (c.type === CHUNK.cel && (f > 0 || kept.has(view(c.data).getUint16(0, true)))) chunks.push(await opCel(c, op, head.depth));
      else if (c.type === CHUNK.fatia && op.kind === 'tela') chunks.push(shiftSlice(c, op.dx, op.dy));
      else chunks.push(c);
    }
    frames.push({ ...frame, chunks });
  }
  const v = view(file.header);
  const header =
    op.kind === 'tela'
      ? withHeader(file.header, { width: op.w, height: op.h, gridX: v.getInt16(36, true) + op.dx, gridY: v.getInt16(38, true) + op.dy })
      : op.kind === 'gira' && op.dir !== '180'
        ? withHeader(file.header, { width: op.h, height: op.w })
        : file.header;
  return { header, frames };
}

async function opCel(c: AseChunk, op: Exclude<CanvasOp, { kind: 'paleta' }>, depth: number): Promise<AseChunk> {
  const cel = readCel(c.data);
  if (op.kind === 'tela') return { ...c, data: patchCel(c.data, { x: cel.x + op.dx, y: cel.y + op.dy }) };
  // (a ligada segue a de onde ela vem; o tilemap não vira, e o ateliê não deixa virar a tela com um)
  if (cel.type !== 0 && cel.type !== 2) return c;
  const n = depth / 8;
  const src = await celPixels(c.data, depth);
  const turned = op.kind === 'gira' && op.dir !== '180';
  const w = turned ? cel.h : cel.w;
  const h = turned ? cel.w : cel.h;
  const out = new Uint8Array(src.length);
  for (let y = 0; y < cel.h; y++) {
    for (let x = 0; x < cel.w; x++) {
      const [tx, ty] =
        op.kind === 'vira'
          ? op.dir === 'h'
            ? [cel.w - 1 - x, y]
            : [x, cel.h - 1 - y]
          : op.dir === 'cw'
            ? [cel.h - 1 - y, x]
            : op.dir === 'ccw'
              ? [y, cel.w - 1 - x]
              : [cel.w - 1 - x, cel.h - 1 - y];
      const from = (y * cel.w + x) * n;
      const to = (ty * w + tx) * n;
      for (let k = 0; k < n; k++) out[to + k] = src[from + k];
    }
  }
  const [x, y] =
    op.kind === 'vira'
      ? op.dir === 'h'
        ? [op.w - cel.x - cel.w, cel.y]
        : [cel.x, op.h - cel.y - cel.h]
      : op.dir === 'cw'
        ? [op.h - cel.y - cel.h, cel.x]
        : op.dir === 'ccw'
          ? [cel.y, op.w - cel.x - cel.w]
          : [op.w - cel.x - cel.w, op.h - cel.y - cel.h];
  return newCelChunk({ layer: cel.layer, x, y, w, h, opacity: cel.opacity, z: cel.z }, out);
}

/** Um slice (cada chave dele) no lugar novo da tela. */
function shiftSlice(c: AseChunk, dx: number, dy: number): AseChunk {
  const data = c.data.slice();
  const v = view(data);
  const keys = v.getUint32(0, true);
  const flags = v.getUint32(4, true);
  let at = 12;
  at += 2 + v.getUint16(at, true);
  const size = 20 + (flags & 1 ? 16 : 0) + (flags & 2 ? 8 : 0);
  for (let i = 0; i < keys && at + size <= data.length; i++, at += size) {
    v.setInt32(at + 4, v.getInt32(at + 4, true) + dx, true);
    v.setInt32(at + 8, v.getInt32(at + 8, true) + dy, true);
  }
  return { ...c, data };
}

/** Os pontos das fileiras, numa caixa, na profundidade do arquivo. */
function encodeRows(rows: readonly string[], box: { x: number; y: number; w: number; h: number }, depth: number, code: (n: number) => number): Uint8Array {
  const n = depth / 8;
  const out = new Uint8Array(box.w * box.h * n);
  const v = view(out);
  for (let y = 0; y < box.h; y++) {
    const row = rows[box.y + y] ?? '';
    for (let x = 0; x < box.w; x++) {
      const ch = row[box.x + x];
      const c = code(ch === undefined ? 0 : Math.max(0, inkIndex(ch)));
      const at = (y * box.w + x) * n;
      if (depth === 32) v.setUint32(at, c, true);
      else if (depth === 16) v.setUint16(at, c, true);
      else out[at] = c;
    }
  }
  return out;
}

/** A caixa dos pontos pintados; null, nenhum. */
function inkBox(rows: readonly string[], w: number): { x: number; y: number; w: number; h: number } | null {
  let x0 = w;
  let x1 = -1;
  let y0 = -1;
  let y1 = -1;
  rows.forEach((r, y) => {
    const a = r.search(/[^0]/);
    if (a < 0) return;
    if (y0 < 0) y0 = y;
    y1 = y;
    x0 = Math.min(x0, a);
    let b = r.length - 1;
    while (r[b] === '0') b--;
    x1 = Math.max(x1, b);
  });
  return y0 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** O bloco do perfil de cor (sRGB), como o Aseprite o escreve nos arquivos dele. */
const SRGB = new Uint8Array(16);
SRGB[0] = 1;

const isGray = (c: number) => (c & 255) === ((c >> 8) & 255) && (c & 255) === ((c >> 16) & 255);
const sameRows = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((r, i) => r === b[i]);

/** As camadas do documento que vão para o arquivo (as referências do Murall vão no bloco dele). */
type FileLayer = DotsLayer | KeptLayer;

/**
 * O documento como arquivo: o de onde ele veio, com o que mudou remendado; sem arquivo de antes, um novo (indexado até
 * 255 cores, RGBA acima disso).
 */
export async function writeDoc(doc: PixelDoc): Promise<AseFile> {
  const lut = inkLut(doc.palette, doc.colors);
  const total = inkCount(doc.palette, doc.colors);
  const list = drawingInks(doc.palette, doc.colors).slice(1) as string[];
  const was = doc.base;
  const native = !was;
  let file: AseFile = was ?? { header: newHeader(doc.w, doc.h, total > 255 ? 32 : 8, total + 1), frames: [{ duration: 100, chunks: [{ type: 0x2007, data: SRGB.slice() }] }] };

  // como era ao abrir: o que não mudou fica com os bytes de antes
  const before = was ? await readDoc(was) : null;
  const first = before ? new Map(before.layers.map((l) => [l.from, l])) : null;
  const baseList = before ? (drawingInks(before.palette, before.colors).slice(1) as string[]) : [];
  const head = headerOf(file.header);

  // a profundidade não dá conta das cores: o arquivo inteiro passa a RGBA
  const used = (): Set<number> => {
    const out = new Set<string>();
    for (const l of doc.layers) if (l.kind === 'pontos') for (const r of l.rows) for (const ch of r) out.add(ch);
    return new Set([...out].map((ch) => inkIndex(ch)).filter((n) => n > 0));
  };
  // a cor do índice transparente, que só a camada de fundo mostra: não é da paleta, e só vira uma cor dela se precisar
  const back8 = was && head.depth === 8 && layersOf(was).some((l) => l.flags & LAYER_FLAG.fundo) ? backInk(readPalette(was), head.transparent) : 0;
  const extra = was && back8 === readPalette(was).length && list.length === baseList.length && list.every((c, i) => c === baseList[i]) && !doc.ops.some((o) => o.kind === 'paleta') ? back8 : 0;
  const staysBack = (l: Layer, i: number) => i === 0 && l.kind === 'pontos' && l.from !== undefined && !!((layersOf(file)[l.from]?.flags ?? 0) & LAYER_FLAG.fundo) && !l.rows.some((r) => r.includes('0'));
  const needsExtra = !!extra && doc.layers.filter((l) => l.kind !== 'ref').some((l, i) => l.kind === 'pontos' && !staysBack(l, i) && l.rows.some((r) => r.includes(inkChar(extra))));
  const deeper = !native && ((head.depth === 8 && total - (extra && !needsExtra ? 1 : 0) > 255) || (head.depth === 16 && [...used()].some((n) => !isGray(lut[n]))));
  if (deeper) file = await toRgbaFile(file);

  const kept = new Set(doc.layers.flatMap((l) => (l.kind === 'guardada' && l.from !== undefined ? [l.from] : [])));
  for (const op of doc.ops) if (!(deeper && op.kind === 'paleta')) file = await applyOp(file, op, kept);

  const { depth, flags, transparent } = headerOf(file.header);
  const maps = indexMaps(transparent);
  const codeFor = (onBack: boolean) => (n: number): number => {
    if (depth === 32) return lut[n] ?? 0;
    if (depth === 16) return n ? (lut[n] & 255) | ((lut[n] >>> 24) << 8) : 0;
    return onBack && extra && n === extra ? transparent : maps.index(n);
  };

  const parts = partsOf(file.frames[0]);
  const fileLayers = doc.layers.filter((l): l is FileLayer => l.kind !== 'ref');
  const moved = new Map<number, number>();
  fileLayers.forEach((l, i) => {
    if (l.from !== undefined) moved.set(l.from, i);
  });

  // ===== as camadas =====
  const layerChunks: AseChunk[][] = fileLayers.map((l, i) => {
    const level = fitLevel(fileLayers, i);
    const old = l.from !== undefined ? parts.layers[l.from] : undefined;
    if (!old) return [newLayerChunk({ name: l.name, flags: (l.hidden ? 0 : LAYER_FLAG.visivel) | LAYER_FLAG.editavel, level, blend: l.blend ?? 0, opacity: l.opacity ?? 255 }, !!(flags & 4))];
    const now = readLayer(old[0].data);
    let f = l.hidden ? now.flags & ~LAYER_FLAG.visivel : now.flags | LAYER_FLAG.visivel;
    // a camada de fundo com transparência (apagada, ou a tela cresceu) deixa de ser de fundo, como no Aseprite
    if (f & LAYER_FLAG.fundo && l.kind === 'pontos' && (i > 0 || l.rows.some((r) => r.includes('0')))) f &= ~(LAYER_FLAG.fundo | LAYER_FLAG.presa);
    const shownName = now.name || `Camada ${l.from! + 1}`;
    const data = f === now.flags && level === now.level && l.name === shownName ? old[0].data : patchLayer(old[0].data, { flags: f, level, ...(l.name === shownName ? {} : { name: l.name }) });
    return [{ type: CHUNK.camada, data }, ...old.slice(1)];
  });

  // ===== as cels =====
  const linked = new Set<number>();
  file.frames.slice(1).forEach((fr) => {
    for (const c of fr.chunks) {
      if (c.type !== CHUNK.cel) continue;
      const cel = readCel(c.data);
      if (cel.type === 1 && cel.link === 0) linked.add(cel.layer);
    }
  });
  const celBlocks: AseChunk[][] = [];
  for (const [i, l] of fileLayers.entries()) {
    const old = l.from !== undefined ? parts.cels.find((b) => celLayer(b) === l.from) : undefined;
    const relabel = (b: AseChunk[]): AseChunk[] => [{ type: CHUNK.cel, data: patchCel(b[0].data, { layer: i }) }, ...b.slice(1)];
    if (l.kind === 'guardada') {
      if (old) celBlocks.push(relabel(old));
      continue;
    }
    const source = l.from !== undefined ? (first?.get(l.from) as DotsLayer | undefined) : undefined;
    const sameInks = depth === 8 || (source?.rows ?? []).every((r) => [...new Set(r)].every((ch) => ch === '0' || baseList[inkIndex(ch) - 1] === list[inkIndex(ch) - 1]));
    const untouched = !!source && !doc.ops.length && sameInks && sameRows(source.rows, l.rows);
    if (untouched) {
      if (old) celBlocks.push(relabel(old));
      continue;
    }
    const hit = l.from !== undefined ? celOf(file, 0, l.from) : null;
    const outside = hit && !doc.ops.length && (hit.cel.type === 0 || hit.cel.type === 2) && (hit.cel.x < 0 || hit.cel.y < 0 || hit.cel.x + hit.cel.w > doc.w || hit.cel.y + hit.cel.h > doc.h) ? hit : null;
    let box = inkBox(l.rows, doc.w);
    const back = !!(readLayer(layerChunks[i][0].data).flags & LAYER_FLAG.fundo);
    const code = codeFor(back);
    if (back) box = { x: 0, y: 0, w: doc.w, h: doc.h };
    if (!box && !outside) {
      // (outro frame mostra esta cel: ela fica, vazia)
      if (l.from === undefined || !linked.has(l.from)) continue;
      box = { x: 0, y: 0, w: 1, h: 1 };
    }
    const at: Pick<NewCel, 'layer' | 'opacity' | 'z'> = { layer: i, opacity: hit?.cel.opacity ?? 255, z: hit?.cel.z ?? 0 };
    const tail = old ? old.slice(1).filter((c) => c.type === CHUNK.dados) : [];
    if (outside) {
      // o que o Aseprite guardou fora da tela fica: a cel é a união dela com o desenho, e só o de dentro muda
      const o = outside.cel;
      const x0 = Math.min(o.x, box?.x ?? o.x);
      const y0 = Math.min(o.y, box?.y ?? o.y);
      const x1 = Math.max(o.x + o.w, box ? box.x + box.w : 0);
      const y1 = Math.max(o.y + o.h, box ? box.y + box.h : 0);
      const n = depth / 8;
      const src = await celPixels(outside.data, depth);
      const out = new Uint8Array((x1 - x0) * (y1 - y0) * n).fill(depth === 8 ? transparent : 0);
      for (let y = 0; y < o.h; y++) out.set(src.subarray(y * o.w * n, (y + 1) * o.w * n), ((o.y + y - y0) * (x1 - x0) + o.x - x0) * n);
      const ix0 = Math.max(0, x0);
      const ix1 = Math.min(doc.w, x1);
      const inner = encodeRows(l.rows, { x: ix0, y: Math.max(0, y0), w: Math.max(0, ix1 - ix0), h: Math.max(0, Math.min(doc.h, y1) - Math.max(0, y0)) }, depth, code);
      const iw = Math.max(0, ix1 - ix0) * n;
      for (let y = Math.max(0, y0), k = 0; iw && y < Math.min(doc.h, y1); y++, k++) out.set(inner.subarray(k * iw, (k + 1) * iw), ((y - y0) * (x1 - x0) + ix0 - x0) * n);
      celBlocks.push([await newCelChunk({ ...at, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, out), ...tail]);
    } else celBlocks.push([await newCelChunk({ ...at, ...box! }, encodeRows(l.rows, box!, depth, code)), ...tail]);
  }

  // ===== a paleta =====
  let { before: pre } = parts;
  const paletteSame = !!was && !deeper && !needsExtra && list.length === baseList.length && list.every((c, i) => c === baseList[i]);
  // (o RGBA e o cinza: as cores que só o desenho usa não são da paleta do arquivo)
  const loose = new Set(doc.groups.find((g) => g.name === OUT_OF_PALETTE && depth !== 8)?.inks ?? []);
  const ownOnly = (colors: readonly string[], skip: ReadonlySet<number>) => colors.filter((_, i) => !skip.has(i + 1));
  const wasLoose = new Set(before?.groups.find((g) => g.name === OUT_OF_PALETTE && depth !== 8)?.inks ?? []);
  const paletteKept = !!was && (paletteSame || (depth !== 8 && !deeper && ownOnly(list, loose).join() === ownOnly(baseList, wasLoose).join()));
  if (!paletteKept) {
    const names = was ? readPalette(was) : [];
    const entries: AseColor[] =
      depth === 8
        ? Array.from({ length: total + 1 }, (_, i) => {
            if (i === transparent) return names[i] ?? { r: 0, g: 0, b: 0, a: was ? 255 : 0 };
            return { ...splitHex(list[maps.ink(i) - 1]), ...(names[i]?.name ? { name: names[i].name } : {}) };
          })
        : ownOnly(list, loose).slice(0, PALETTE_WRITE_MAX).map(splitHex);
    pre = pre.filter((c) => c.type !== CHUNK.paleta && c.type !== CHUNK.paletaVelha && c.type !== CHUNK.paletaMaisVelha);
    pre.push(newPaletteChunk(entries.length ? entries : [{ r: 0, g: 0, b: 0, a: 255 }]));
    file = { ...file, header: withHeader(file.header, { colors: Math.max(1, Math.min(256, entries.length)) }) };
  }

  // ===== os outros frames: as cels seguem as camadas (a que saiu leva as dela) =====
  const same = fileLayers.every((l, i) => l.from === i) && parts.layers.length === fileLayers.length;
  const frames = file.frames.slice(1).map((fr): AseFrame => {
    if (same) return fr;
    const chunks: AseChunk[] = [];
    let drop = false;
    for (const c of fr.chunks) {
      if (c.type === CHUNK.cel) {
        const to = moved.get(view(c.data).getUint16(0, true));
        drop = to === undefined;
        if (!drop) chunks.push({ ...c, data: patchCel(c.data, { layer: to! }) });
      } else if (drop && (c.type === CHUNK.celExtra || c.type === CHUNK.dados)) continue;
      else {
        drop = false;
        chunks.push(c);
      }
    }
    return { ...fr, chunks };
  });

  const refs: MurallRef[] = [];
  let under = 0;
  for (const l of doc.layers) {
    if (l.kind !== 'ref') under++;
    else refs.push({ id: l.id, name: l.name, under: under + refs.length, ref: { ...l.ref }, ...(l.hidden ? { hidden: true as const } : {}) });
  }
  // a grade vai no cabeçalho, onde o Aseprite a lê (o que já diz a mesma fica com os bytes de antes)
  const grade = doc.grade ?? GRID_DEFAULT;
  if (!sameGrid(fileGrid(file.header, true), grade)) file = { ...file, header: withHeader(file.header, { gridX: grade.x, gridY: grade.y, gridW: grade.w, gridH: grade.h }) };
  const groups = sanitizeInkGroups(doc.groups, total);
  const meta: MurallMeta = {
    ...(was ? { rest: readMurall(was).rest } : {}),
    ...(doc.palette !== 'propria' ? { palette: doc.palette } : {}),
    ...(groups.length ? { groups } : {}),
    ...(depth !== 8 && list.length <= PALETTE_WRITE_MAX && (native || deeper || groups.length) ? { inks: list } : {}),
    ...(refs.length ? { refs } : {}),
    ...(grade.w === 16 && grade.h === 16 ? { grade: true as const } : {}),
    ...(doc.zona ? { zona: true as const } : {}),
  };
  if (!meta.rest) delete meta.rest;
  const out: AseFile = { header: file.header, frames: [{ duration: file.frames[0].duration, chunks: [...pre, ...layerChunks.flat(), ...parts.after, ...celBlocks.flat()] }, ...frames] };
  return withMurall(out, meta);
}

/** O nível da camada na pilha de agora: dentro do grupo só quem vem logo depois dele, ou de outra de dentro. */
export function fitLevel(layers: readonly Layer[], i: number): number {
  let prev = -1;
  let group = false;
  for (let k = 0; k <= i; k++) {
    const l = layers[k];
    const level = Math.min(l.level ?? 0, group ? prev + 1 : Math.max(0, prev));
    if (k === i) return level;
    prev = level;
    group = l.kind === 'guardada' && l.what === 'grupo';
  }
  return 0;
}

function splitHex(hex: string): AseColor {
  const c = hex32(hex);
  return { r: c & 255, g: (c >> 8) & 255, b: (c >> 16) & 255, a: c >>> 24 };
}

// ===== o desenho todo =====

/** A pilha é simples (camadas normais, inteiras, de cores sem alfa, sem nada guardado)? Então o de cima cobre, e pronto. */
export function plainDoc(layers: readonly Layer[], inks: readonly (string | null)[]): boolean {
  return layers.every((l) => l.kind !== 'guardada' && (l.opacity ?? 255) === 255 && !l.blend && !l.level) && inks.every((c) => !c || c.length === 7);
}

/** Uma camada que se vê, com a opacidade (a dela e a dos grupos em volta) e a mesclagem. */
export interface PaintLayer {
  layer: DotsLayer | KeptLayer;
  opacity: number;
  blend: number;
}

/** As camadas que se veem, de baixo para cima (as escondidas e as de referência não entram). */
export function paintLayers(layers: readonly Layer[]): PaintLayer[] {
  const out: PaintLayer[] = [];
  const open: { shown: boolean; opacity: number }[] = [];
  const own = layers.filter((l): l is FileLayer => l.kind !== 'ref');
  own.forEach((l, i) => {
    const level = fitLevel(own, i);
    open.length = Math.min(open.length, level);
    const up = level ? (open[level - 1] ?? { shown: true, opacity: 255 }) : { shown: true, opacity: 255 };
    const here = { shown: up.shown && !l.hidden, opacity: mulOpacity(up.opacity, l.opacity ?? 255) };
    open[level] = here;
    if (here.shown && (l.kind === 'pontos' || (l.what === 'ladrilhos' && l.raster))) out.push({ layer: l, opacity: here.opacity, blend: l.blend ?? 0 });
  });
  return out;
}

/** A camada num lugar novo da pilha fica no grupo de quem está em volta (e não desmancha o grupo de ninguém). */
export function settleLevel(layers: readonly Layer[], id: string): Layer[] {
  const i = layers.findIndex((l) => l.id === id);
  const near = (step: 1 | -1) => {
    let k = i + step;
    while (layers[k]?.kind === 'ref') k += step;
    return layers[k];
  };
  const above = near(1)?.level ?? 0;
  const below = near(-1);
  const inside = below?.kind === 'guardada' && below.what === 'grupo' ? (below.level ?? 0) + 1 : (below?.level ?? 0);
  const own = layers[i]?.level ?? 0;
  const level = above > 0 ? Math.min(above, inside) : own === inside ? own : 0;
  return layers.map((l, k) => {
    if (k !== i) return l;
    const { level: _, ...rest } = l;
    return (level ? { ...rest, level } : rest) as Layer;
  });
}

/**
 * As folhas a pintar da pilha, de baixo para cima (as escondidas e as de referência não entram), com a opacidade dos
 * grupos em volta já somada. (O grupo com mesclagem própria se mistura camada a camada: o que se vê salvo é o certo.)
 */
export function docSheets(layers: readonly Layer[], raster: (l: DotsLayer) => Raster): Sheet[] {
  return paintLayers(layers).map(({ layer: l, opacity, blend }) =>
    l.kind === 'pontos' ? { raster: raster(l), x: 0, y: 0, opacity, blend } : { raster: l.raster!, x: l.raster!.x, y: l.raster!.y, opacity, blend },
  );
}

/** O documento inteiro em RGBA. */
export function docRaster(doc: Pick<PixelDoc, 'w' | 'h' | 'layers' | 'palette' | 'colors'>): Raster {
  const lut = inkLut(doc.palette, doc.colors);
  const out: Raster = { w: doc.w, h: doc.h, px: new Uint32Array(doc.w * doc.h) };
  for (const s of docSheets(doc.layers, (l) => rowsRaster(l.rows, doc.w, doc.h, lut))) drawSheet(out, s);
  return out;
}

/**
 * Uma imagem RGBA como desenho (as cores dela, exatas), para as peças que desenham por cor; null, tem cores demais para
 * isso (`max`).
 */
export function rasterArt(r: Raster, max = 256): Pick<PixelArt, 'w' | 'h' | 'rows' | 'palette' | 'colors'> | null {
  const list: string[] = [];
  const by = new Map<number, number>();
  for (const c of r.px) {
    if (!(c >>> 24) || by.has(c)) continue;
    if (list.length >= max) return null;
    list.push(hexOf(c));
    by.set(c, list.length);
  }
  const colors: Record<number, string> = {};
  list.forEach((c, i) => (colors[i + 1] = c));
  return { w: r.w, h: r.h, rows: rasterRows(r.px.some((c) => c && !(c >>> 24)) ? { ...r, px: r.px.map((c) => (c >>> 24 ? c : 0)) } : r, 0, 0, r.w, r.h, (c) => by.get(c)!), palette: 'propria', colors };
}

/**
 * O documento sem o arquivo de onde veio, como um rascunho o guarda (só textos e números: cabe num JSON). O que as
 * camadas guardadas desenham volta do arquivo.
 */
export interface PlainDoc {
  w: number;
  h: number;
  palette: PaletteName;
  colors: Record<number, string>;
  groups: InkGroup[];
  layers: Layer[];
  ops: CanvasOp[];
  grade?: PixelGrid;
  zona?: boolean;
}

export function plainOf(doc: PixelDoc): PlainDoc {
  const { base: _, ...rest } = doc;
  return { ...rest, layers: doc.layers.map((l) => (l.kind === 'guardada' ? (({ raster: _r, ...k }) => k)(l) : l)) };
}

/** Um documento guardado por extenso, conferido (veio do banco do navegador); null, não serve. */
export function cleanPlain(raw: unknown): PlainDoc | null {
  const d = raw as Partial<PlainDoc> | null;
  const side = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= 16_384;
  if (!d || typeof d !== 'object' || !side(d.w) || !side(d.h) || !Array.isArray(d.layers) || typeof d.colors !== 'object' || typeof d.palette !== 'string') return null;
  const ok = d.layers.every((l) => l && typeof l.id === 'string' && typeof l.name === 'string' && (l.kind === 'pontos' ? Array.isArray(l.rows) && l.rows.length === d.h && l.rows.every((r) => typeof r === 'string' && r.length === d.w) : l.kind === 'ref' ? !!l.ref : l.kind === 'guardada'));
  if (!ok || !d.layers.some((l) => l.kind === 'pontos')) return null;
  const grade = cleanGrid(d.grade);
  return { w: d.w!, h: d.h!, palette: d.palette as PaletteName, colors: d.colors ?? {}, groups: Array.isArray(d.groups) ? d.groups : [], layers: d.layers, ops: Array.isArray(d.ops) ? d.ops : [], ...(grade ? { grade } : {}), ...(d.zona === true ? { zona: true } : {}) };
}

/** O documento guardado de volta, com o arquivo de onde veio (sem ele, as camadas guardadas dele não têm de onde vir). */
export async function fromPlain(p: PlainDoc, base: AseFile | null): Promise<PixelDoc> {
  const was = base ? await readDoc(base) : null;
  const rasters = new Map(was?.layers.flatMap((l) => (l.kind === 'guardada' ? [[l.from, l.raster] as const] : [])) ?? []);
  const layers = p.layers.flatMap((l): Layer[] => {
    if (l.kind !== 'guardada') return [base ? l : { ...l, from: undefined }];
    if (!base) return [];
    const raster = rasters.get(l.from);
    return [raster ? { ...l, raster } : l];
  });
  // (o rascunho de antes da grade não a diz: vale a do arquivo, levada pelo que a tela já mudou)
  const grade = p.grade ?? (was?.grade && p.ops.reduce((g, op) => (op.kind === 'paleta' ? g : moveGrid(g, op.kind === 'tela' ? { kind: 'anda', dx: op.dx, dy: op.dy } : op)), was.grade));
  return { ...p, layers, base, ops: base ? p.ops : [], grade, zona: p.zona ?? (p.grade ? false : was?.zona) };
}

/** As referências do documento (os endereços das imagens guardadas pelo Murall). */
export function docRefs(doc: Pick<PixelDoc, 'layers'>): string[] {
  return doc.layers.filter((l): l is RefLayer => l.kind === 'ref').map((l) => l.ref.src);
}
