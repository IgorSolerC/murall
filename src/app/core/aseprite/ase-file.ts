import { GRID_DEFAULT, PixelGrid, cleanGrid } from '../pixel-grid';

/**
 * O arquivo da pixel art (PLANO-ASEPRITE.md): o contêiner do `.aseprite`, lido e gravado sem interpretar o que tem
 * dentro. O cabeçalho, os frames e os blocos de cada frame; o bloco fica com os bytes como vieram, então o que o Murall
 * não conhece volta para o disco igual. Quem entende os blocos são ase-chunks.ts, compose.ts e pixel-doc.ts.
 *
 * O `.pxmurall` é o mesmo contêiner com outro número mágico (as letras "PX") e um bloco a mais no primeiro frame, com o
 * que só o Murall tem (`MURALL_CHUNK`, murall-chunk.ts): sem o bloco e com o número do Aseprite, ele é um `.aseprite`.
 */

export const ASE_MAGIC = 0xa5e0;
/** "PX": o `.pxmurall`. */
export const PX_MAGIC = 0x5850;
const FRAME_MAGIC = 0xf1fa;
const HEADER = 128;

/** O bloco do Murall (o `.aseprite` baixado não o leva). */
export const MURALL_CHUNK = 0x4d55;

/** O maior lado e a maior área que o Murall abre (o que a memória de um navegador aguenta, não uma regra do formato). */
export const SIDE_MAX = 16_384;
export const AREA_MAX = 4096 * 4096;

export interface AseChunk {
  type: number;
  data: Uint8Array;
}

export interface AseFrame {
  duration: number;
  chunks: AseChunk[];
}

export interface AseFile {
  /** O cabeçalho como veio (128 bytes): o que o Murall não conhece dele fica. */
  header: Uint8Array;
  frames: AseFrame[];
}

/** Por que o arquivo não abriu, numa frase para a pessoa. */
export class AseProblem extends Error {}

const broken = () => new AseProblem('O arquivo está incompleto ou estragado.');

export function view(b: Uint8Array): DataView {
  return new DataView(b.buffer, b.byteOffset, b.byteLength);
}

/** Os bytes são de um arquivo desta família (.aseprite, .ase ou .pxmurall)? Só olha o número mágico. */
export function isAse(b: Uint8Array): boolean {
  if (b.length < HEADER) return false;
  const magic = b[4] | (b[5] << 8);
  return magic === ASE_MAGIC || magic === PX_MAGIC;
}

/** O arquivo lido: o cabeçalho e os blocos, sem abrir nenhum. */
export function parseAse(bytes: Uint8Array): AseFile {
  if (!isAse(bytes)) throw new AseProblem('Esse arquivo não é do Aseprite nem do Murall.');
  const v = view(bytes);
  const header = bytes.slice(0, HEADER);
  const { width, height, depth, frames: count } = headerOf(header);
  if (!width || !height || (depth !== 8 && depth !== 16 && depth !== 32)) throw broken();
  if (width > SIDE_MAX || height > SIDE_MAX || width * height > AREA_MAX) throw new AseProblem(`É grande demais para abrir aqui (${width} × ${height}).`);
  const frames: AseFrame[] = [];
  let at = HEADER;
  for (let f = 0; f < count; f++) {
    if (at + 16 > bytes.length) throw broken();
    const size = v.getUint32(at, true);
    if (v.getUint16(at + 4, true) !== FRAME_MAGIC || size < 16 || at + size > bytes.length) throw broken();
    const total = v.getUint32(at + 12, true) || v.getUint16(at + 6, true);
    const frame: AseFrame = { duration: v.getUint16(at + 8, true), chunks: [] };
    let c = at + 16;
    for (let i = 0; i < total; i++) {
      if (c + 6 > at + size) throw broken();
      const n = v.getUint32(c, true);
      if (n < 6 || c + n > at + size) throw broken();
      frame.chunks.push({ type: v.getUint16(c + 4, true), data: bytes.slice(c + 6, c + n) });
      c += n;
    }
    frames.push(frame);
    at += size;
  }
  if (!frames.length) throw new AseProblem('O arquivo não tem nenhum frame.');
  return { header, frames };
}

/** O arquivo de volta aos bytes (o que foi lido e não mudou sai igual); `magic`: .aseprite ou .pxmurall. */
export function writeAse(file: AseFile, magic: number = PX_MAGIC): Uint8Array {
  const sizes = file.frames.map((f) => f.chunks.reduce((n, c) => n + 6 + c.data.length, 16));
  const total = sizes.reduce((a, b) => a + b, HEADER);
  const out = new Uint8Array(total);
  out.set(file.header.subarray(0, HEADER));
  const v = view(out);
  v.setUint32(0, total, true);
  v.setUint16(4, magic, true);
  v.setUint16(6, file.frames.length, true);
  let at = HEADER;
  file.frames.forEach((f, i) => {
    v.setUint32(at, sizes[i], true);
    v.setUint16(at + 4, FRAME_MAGIC, true);
    v.setUint16(at + 6, Math.min(0xffff, f.chunks.length), true);
    v.setUint16(at + 8, f.duration, true);
    v.setUint32(at + 12, f.chunks.length, true);
    at += 16;
    for (const c of f.chunks) {
      v.setUint32(at, c.data.length + 6, true);
      v.setUint16(at + 4, c.type, true);
      out.set(c.data, at + 6);
      at += 6 + c.data.length;
    }
  });
  return out;
}

export interface AseHeader {
  width: number;
  height: number;
  /** 32 RGBA, 16 cinza com alfa, 8 indexado. */
  depth: 8 | 16 | 32;
  flags: number;
  transparent: number;
  colors: number;
  frames: number;
}

export function headerOf(header: Uint8Array): AseHeader {
  const v = view(header);
  return {
    frames: v.getUint16(6, true),
    width: v.getUint16(8, true),
    height: v.getUint16(10, true),
    depth: v.getUint16(12, true) as 8 | 16 | 32,
    flags: v.getUint32(14, true),
    transparent: header[28],
    colors: v.getUint16(32, true) || 256,
  };
}

/**
 * A grade que o cabeçalho diz (o começo e o tamanho de cada zona). Os arquivos que o Murall fez antes de a grade se
 * escolher diziam 16 × 16, o padrão do Aseprite, com a de 8 na tela: num arquivo daqui, o 16 × 16 só vale `chosen`
 * (a marca no bloco do Murall). No do Aseprite vale o que está escrito.
 */
export function fileGrid(header: Uint8Array, chosen: boolean): PixelGrid {
  const v = view(header);
  const sure = chosen || v.getUint16(4, true) === ASE_MAGIC;
  // (zero: o Aseprite de antes, sem a grade no arquivo; lá ela é de 16)
  const g = { x: v.getInt16(36, true), y: v.getInt16(38, true), w: v.getUint16(40, true) || 16, h: v.getUint16(42, true) || 16 };
  if (!sure && g.w === 16 && g.h === 16) return GRID_DEFAULT;
  return cleanGrid(g) ?? GRID_DEFAULT;
}

/** Um cabeçalho novo, como o Aseprite faz (a opacidade das camadas vale, o ponto quadrado), com a grade de sempre daqui. */
export function newHeader(width: number, height: number, depth: 8 | 16 | 32, colors: number): Uint8Array {
  const out = new Uint8Array(HEADER);
  const v = view(out);
  v.setUint16(8, width, true);
  v.setUint16(10, height, true);
  v.setUint16(12, depth, true);
  v.setUint32(14, 1, true);
  v.setUint16(18, 100, true);
  v.setUint16(32, Math.min(256, colors), true);
  out[34] = 1;
  out[35] = 1;
  v.setUint16(40, GRID_DEFAULT.w, true);
  v.setUint16(42, GRID_DEFAULT.h, true);
  return out;
}

export interface HeaderPatch {
  width?: number;
  height?: number;
  depth?: number;
  colors?: number;
  gridX?: number;
  gridY?: number;
  gridW?: number;
  gridH?: number;
}

/** O cabeçalho com alguns campos trocados (o resto como era). */
export function withHeader(header: Uint8Array, p: HeaderPatch): Uint8Array {
  const out = header.slice();
  const v = view(out);
  if (p.width !== undefined) v.setUint16(8, p.width, true);
  if (p.height !== undefined) v.setUint16(10, p.height, true);
  if (p.depth !== undefined) v.setUint16(12, p.depth, true);
  if (p.colors !== undefined) v.setUint16(32, Math.min(256, p.colors), true);
  if (p.gridX !== undefined) v.setInt16(36, p.gridX, true);
  if (p.gridY !== undefined) v.setInt16(38, p.gridY, true);
  if (p.gridW !== undefined) v.setUint16(40, p.gridW, true);
  if (p.gridH !== undefined) v.setUint16(42, p.gridH, true);
  return out;
}

/** O `.aseprite` de um arquivo: sem o bloco do Murall, com o número do Aseprite (100% compatível). */
export function asAseprite(file: AseFile): Uint8Array {
  return writeAse({ header: file.header, frames: file.frames.map((f) => ({ ...f, chunks: f.chunks.filter((c) => c.type !== MURALL_CHUNK) })) }, ASE_MAGIC);
}
