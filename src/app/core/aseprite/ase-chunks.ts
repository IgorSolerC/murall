import { AseChunk, AseFile, AseProblem, headerOf, view } from './ase-file';
import { deflate, inflate } from './zlib';

/** Os blocos do `.aseprite` que o Murall entende (a especificação é a do próprio Aseprite, docs/ase-file-specs.md). */
export const CHUNK = { paletaVelha: 0x0004, paletaMaisVelha: 0x0011, camada: 0x2004, cel: 0x2005, celExtra: 0x2006, paleta: 0x2019, dados: 0x2020, fatia: 0x2022, ladrilhos: 0x2023 } as const;

/** A camada nas flags do bloco dela. */
export const LAYER_FLAG = { visivel: 1, editavel: 2, presa: 4, fundo: 8, celsLigadas: 16, recolhida: 32, referencia: 64 } as const;

/** Até quantos bytes de pontos uma cel ou um tileset pode abrir (um arquivo hostil não enche a memória). */
const OPEN_MAX = 256 * 1024 * 1024;

const utf8 = new TextDecoder();
const enc = new TextEncoder();

/** O texto com o tamanho na frente (o STRING do formato): o texto e onde ele acaba. */
function readString(d: Uint8Array, at: number): { text: string; end: number } {
  const n = view(d).getUint16(at, true);
  return { text: utf8.decode(d.subarray(at + 2, at + 2 + n)), end: at + 2 + n };
}

export interface AseLayer {
  flags: number;
  /** 0 pontos, 1 grupo, 2 tilemap. */
  type: number;
  level: number;
  blend: number;
  opacity: number;
  name: string;
  tileset: number;
  /** Onde o nome acaba nos bytes (para o remendo). */
  nameEnd: number;
}

export function readLayer(d: Uint8Array): AseLayer {
  const v = view(d);
  const { text, end } = readString(d, 16);
  const type = v.getUint16(2, true);
  return {
    flags: v.getUint16(0, true),
    type,
    level: v.getUint16(4, true),
    blend: v.getUint16(10, true),
    opacity: d[12],
    name: text,
    tileset: type === 2 && end + 4 <= d.length ? v.getUint32(end, true) : 0,
    nameEnd: end,
  };
}

/** O bloco da camada com o que mudou trocado (o resto, como o UUID e o tileset, fica como era). */
export function patchLayer(d: Uint8Array, p: Partial<Pick<AseLayer, 'flags' | 'level' | 'blend' | 'opacity' | 'name'>>): Uint8Array {
  const was = readLayer(d);
  let out = d.slice();
  if (p.name !== undefined && p.name !== was.name) {
    const name = enc.encode(p.name);
    out = new Uint8Array(18 + name.length + (d.length - was.nameEnd));
    out.set(d.subarray(0, 16));
    view(out).setUint16(16, name.length, true);
    out.set(name, 18);
    out.set(d.subarray(was.nameEnd), 18 + name.length);
  }
  const v = view(out);
  if (p.flags !== undefined) v.setUint16(0, p.flags, true);
  if (p.level !== undefined) v.setUint16(4, p.level, true);
  if (p.blend !== undefined) v.setUint16(10, p.blend, true);
  if (p.opacity !== undefined) out[12] = p.opacity;
  return out;
}

/** Uma camada de pontos nova (com um UUID sorteado, quando o arquivo os usa). */
export function newLayerChunk(p: { name: string; flags: number; level: number; blend: number; opacity: number }, uuid: boolean): AseChunk {
  const name = enc.encode(p.name);
  const data = new Uint8Array(18 + name.length + (uuid ? 16 : 0));
  const v = view(data);
  v.setUint16(0, p.flags, true);
  v.setUint16(4, p.level, true);
  v.setUint16(10, p.blend, true);
  data[12] = p.opacity;
  v.setUint16(16, name.length, true);
  data.set(name, 18);
  if (uuid) crypto.getRandomValues(data.subarray(18 + name.length));
  return { type: CHUNK.camada, data };
}

export interface AseCel {
  layer: number;
  x: number;
  y: number;
  opacity: number;
  /** 0 cru, 1 ligada a outro frame, 2 comprimida, 3 tilemap. */
  type: number;
  z: number;
  w: number;
  h: number;
  /** A ligada: o frame de onde ela vem. */
  link: number;
}

export function readCel(d: Uint8Array): AseCel {
  const v = view(d);
  const type = v.getUint16(7, true);
  const sized = type !== 1;
  return {
    layer: v.getUint16(0, true),
    x: v.getInt16(2, true),
    y: v.getInt16(4, true),
    opacity: d[6],
    type,
    z: v.getInt16(9, true),
    w: sized ? v.getUint16(16, true) : 0,
    h: sized ? v.getUint16(18, true) : 0,
    link: sized ? 0 : v.getUint16(16, true),
  };
}

/** O bloco da cel com a camada ou o lugar trocados. */
export function patchCel(d: Uint8Array, p: Partial<Pick<AseCel, 'layer' | 'x' | 'y'>>): Uint8Array {
  const out = d.slice();
  const v = view(out);
  if (p.layer !== undefined) v.setUint16(0, p.layer, true);
  if (p.x !== undefined) v.setInt16(2, p.x, true);
  if (p.y !== undefined) v.setInt16(4, p.y, true);
  return out;
}

/** Os pontos de uma cel (crua ou comprimida), na profundidade do arquivo. */
export async function celPixels(d: Uint8Array, depth: number): Promise<Uint8Array> {
  const c = readCel(d);
  const size = c.w * c.h * (depth / 8);
  if (size > OPEN_MAX) throw new AseProblem('Uma camada do arquivo é grande demais para abrir aqui.');
  if (c.type === 0) {
    const out = new Uint8Array(size);
    out.set(d.subarray(20, 20 + size));
    return out;
  }
  return size ? inflate(d.subarray(20), size) : new Uint8Array(0);
}

export interface NewCel {
  layer: number;
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
  z: number;
}

/** Uma cel comprimida nova, com a opacidade e o z dados. */
export async function newCelChunk(p: NewCel, pixels: Uint8Array): Promise<AseChunk> {
  const packed = await deflate(pixels);
  const data = new Uint8Array(20 + packed.length);
  const v = view(data);
  v.setUint16(0, p.layer, true);
  v.setInt16(2, p.x, true);
  v.setInt16(4, p.y, true);
  data[6] = p.opacity;
  v.setUint16(7, 2, true);
  v.setInt16(9, p.z, true);
  v.setUint16(16, p.w, true);
  v.setUint16(18, p.h, true);
  data.set(packed, 20);
  return { type: CHUNK.cel, data };
}

/** Uma cor da paleta, nas quatro partes, com o nome dela (o Aseprite deixa dar nome a uma cor). */
export interface AseColor {
  r: number;
  g: number;
  b: number;
  a: number;
  name?: string;
}

/** A paleta do primeiro frame (a nova manda; sem ela, a velha). */
export function readPalette(file: AseFile): AseColor[] {
  const out: AseColor[] = [];
  const chunks = file.frames[0].chunks;
  const fresh = chunks.filter((c) => c.type === CHUNK.paleta);
  for (const { data: d } of fresh) {
    const v = view(d);
    const size = Math.min(v.getUint32(0, true), 65_536);
    if (out.length > size) out.length = size;
    const last = Math.min(v.getUint32(8, true), 65_535);
    let at = 20;
    for (let i = v.getUint32(4, true); i <= last && at + 6 <= d.length; i++) {
      const named = v.getUint16(at, true) & 1;
      const c: AseColor = { r: d[at + 2], g: d[at + 3], b: d[at + 4], a: d[at + 5] };
      at += 6;
      if (named) {
        const s = readString(d, at);
        c.name = s.text;
        at = s.end;
      }
      out[i] = c;
    }
  }
  if (!fresh.length) {
    for (const c of chunks) {
      if (c.type !== CHUNK.paletaVelha && c.type !== CHUNK.paletaMaisVelha) continue;
      const d = c.data;
      const k = c.type === CHUNK.paletaMaisVelha ? 255 / 63 : 1;
      let at = 2;
      let i = 0;
      for (let n = view(d).getUint16(0, true); n > 0 && at + 2 <= d.length; n--) {
        i += d[at];
        const many = d[at + 1] || 256;
        at += 2;
        for (let j = 0; j < many && at + 3 <= d.length; j++, at += 3) out[i++] = { r: Math.round(d[at] * k), g: Math.round(d[at + 1] * k), b: Math.round(d[at + 2] * k), a: 255 };
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] ??= { r: 0, g: 0, b: 0, a: 255 };
  return out;
}

export function newPaletteChunk(colors: readonly AseColor[]): AseChunk {
  const names = colors.map((c) => (c.name ? enc.encode(c.name) : null));
  const data = new Uint8Array(20 + colors.length * 6 + names.reduce((n, x) => n + (x ? 2 + x.length : 0), 0));
  const v = view(data);
  v.setUint32(0, colors.length, true);
  v.setUint32(8, Math.max(0, colors.length - 1), true);
  let at = 20;
  colors.forEach((c, i) => {
    const name = names[i];
    v.setUint16(at, name ? 1 : 0, true);
    data.set([c.r, c.g, c.b, c.a], at + 2);
    at += 6;
    if (!name) return;
    v.setUint16(at, name.length, true);
    data.set(name, at + 2);
    at += 2 + name.length;
  });
  return { type: CHUNK.paleta, data };
}

export interface AseTileset {
  id: number;
  count: number;
  tw: number;
  th: number;
  /** Os pontos de todos os ladrilhos, um embaixo do outro; null, o tileset mora noutro arquivo. */
  pixels: Uint8Array | null;
}

/** Onde os pontos comprimidos do tileset ficam no bloco; null, ele mora noutro arquivo. */
function tilesetData(d: Uint8Array): { at: number; size: number } | null {
  const flags = view(d).getUint32(4, true);
  if (!(flags & 2)) return null;
  let at = readString(d, 32).end;
  if (flags & 1) at += 8;
  return { at: at + 4, size: view(d).getUint32(at, true) };
}

export async function readTileset(d: Uint8Array, depth: number): Promise<AseTileset> {
  const v = view(d);
  const count = v.getUint32(8, true);
  const tw = v.getUint16(12, true);
  const th = v.getUint16(14, true);
  const size = tw * th * count * (depth / 8);
  if (size > OPEN_MAX) throw new AseProblem('Um tileset do arquivo é grande demais para abrir aqui.');
  const at = tilesetData(d);
  return { id: v.getUint32(0, true), count, tw, th, pixels: at ? await inflate(d.subarray(at.at, at.at + at.size), size) : null };
}

/** O tileset com os pontos trocados (a paleta renumerada, a profundidade nova), o resto como era. */
export async function patchTileset(d: Uint8Array, fn: (pixels: Uint8Array) => Uint8Array, depth: number): Promise<Uint8Array> {
  const at = tilesetData(d);
  if (!at) return d;
  const packed = await deflate(fn((await readTileset(d, depth)).pixels!));
  const out = new Uint8Array(at.at + packed.length + (d.length - at.at - at.size));
  out.set(d.subarray(0, at.at));
  view(out).setUint32(at.at - 4, packed.length, true);
  out.set(packed, at.at);
  out.set(d.subarray(at.at + at.size), at.at + packed.length);
  return out;
}

export interface AseTilemap {
  w: number;
  h: number;
  id: Uint32Array;
  /** Como o ladrilho está virado: 1 de lado, 2 de cabeça para baixo, 4 na diagonal. */
  flip: Uint8Array;
}

/** O tilemap de uma cel: o número de cada ladrilho e como ele está virado. */
export async function readTilemap(d: Uint8Array): Promise<AseTilemap> {
  const v = view(d);
  const w = v.getUint16(16, true);
  const h = v.getUint16(18, true);
  const bytes = v.getUint16(20, true) / 8;
  if (w * h * bytes > OPEN_MAX) throw new AseProblem('Um tilemap do arquivo é grande demais para abrir aqui.');
  const mask = { id: v.getUint32(22, true), x: v.getUint32(26, true), y: v.getUint32(30, true), d: v.getUint32(34, true) };
  const raw = await inflate(d.subarray(48), w * h * bytes);
  const r = view(raw);
  const id = new Uint32Array(w * h);
  const flip = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const t = bytes === 4 ? r.getUint32(i * 4, true) : bytes === 2 ? r.getUint16(i * 2, true) : raw[i];
    id[i] = (t & mask.id) >>> 0;
    flip[i] = (t & mask.x ? 1 : 0) | (t & mask.y ? 2 : 0) | (t & mask.d ? 4 : 0);
  }
  return { w, h, id, flip };
}

/** As camadas do arquivo, na ordem (a de baixo primeiro): o número da camada é o lugar dela aqui. */
export function layersOf(file: AseFile): AseLayer[] {
  return file.frames[0].chunks.filter((c) => c.type === CHUNK.camada).map((c) => readLayer(c.data));
}

/** A cel da camada no frame, seguindo a ligação (a ligada mostra a do outro frame, no lugar dela). */
export function celOf(file: AseFile, frame: number, layer: number): { cel: AseCel; data: Uint8Array; frame: number } | null {
  for (let f = frame, hops = 0; hops <= file.frames.length; hops++) {
    const hit = file.frames[f]?.chunks.find((c) => c.type === CHUNK.cel && c.data.length >= 16 && view(c.data).getUint16(0, true) === layer);
    if (!hit) return null;
    const cel = readCel(hit.data);
    if (cel.type !== 1) return { cel, data: hit.data, frame: f };
    if (cel.link === f) return null;
    f = cel.link;
  }
  return null;
}

/** Uma cor em RGBA, junta num número (r no byte de baixo, como o ImageData lido em 32 bits). */
export const rgba32 = (r: number, g: number, b: number, a: number) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;

/** Os pontos (na profundidade do arquivo) em RGBA; `opaque`: a camada de fundo, em que o índice transparente é uma cor. */
export function toRgba(pixels: Uint8Array, file: AseFile, palette: readonly AseColor[], opaque: boolean): Uint32Array {
  const { depth, transparent } = headerOf(file.header);
  const n = Math.floor(pixels.length / (depth / 8));
  const out = new Uint32Array(n);
  if (depth === 32) {
    for (let i = 0, o = 0; i < n; i++, o += 4) out[i] = pixels[o + 3] ? rgba32(pixels[o], pixels[o + 1], pixels[o + 2], pixels[o + 3]) : 0;
  } else if (depth === 16) {
    for (let i = 0, o = 0; i < n; i++, o += 2) out[i] = pixels[o + 1] ? rgba32(pixels[o], pixels[o], pixels[o], pixels[o + 1]) : 0;
  } else {
    const lut = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      const c = palette[i];
      lut[i] = !c || (i === transparent && !opaque) || !c.a ? 0 : rgba32(c.r, c.g, c.b, c.a);
    }
    for (let i = 0; i < n; i++) out[i] = lut[pixels[i]];
  }
  return out;
}
