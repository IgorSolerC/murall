import { PaletteName, PixelArt, drawingInks, inkChar, inkIndex, inkOf, inksRgb, nearestInk, normalHex } from './pixel-art';
import { drawPixelArt } from './pixel-png';
import { Float } from './pixel-selection';
import { readJson, writeJson } from './storage';

/**
 * A área de transferência do ateliê da pixel art: o pedaço copiado também vai para o Ctrl+V do computador, como imagem
 * (PNG no tamanho de verdade, um pixel por ponto, o transparente transparente), para colar em qualquer programa: no
 * Aseprite, o pedaço chega do tamanho que tem, e não ampliado. De volta no ateliê (no mesmo ou em outra aba), quem
 * cola pergunta se a imagem que está lá ainda é a desse pedaço: é (nada foi copiado depois), e o pedaço volta como
 * pedaço; não é, e vale a imagem. O último a ser copiado vence.
 *
 * A pergunta é pelos pontos, e não pelos bytes: o navegador regrava o PNG no caminho.
 */

/** O último pedaço copiado no ateliê, dividido entre abas e ateliês deste navegador. */
export const PIXEL_CLIP_KEY = 'meu-mural:pixel-clip';

/** O pedaço copiado com as cores reais de cada tinta usada nele (para colar certo em outro ateliê ou outra paleta). */
export interface SharedClip {
  float: Float;
  colors: Record<number, string>;
}

/** O pedaço guardado no localStorage: a máscara vai empacotada em base64 (um bit por ponto). */
interface StoredClip {
  x: number;
  y: number;
  w: number;
  h: number;
  rows: string[];
  mask: string;
  colors: Record<number, string>;
}

/** O pedaço como foi para a área de transferência: o tamanho da imagem e a cor de cada ponto (RGBA). */
export interface ClipShot {
  w: number;
  h: number;
  dots: Uint8ClampedArray;
}

type Drawn = Pick<PixelArt, 'w' | 'h' | 'rows' | 'palette' | 'colors'>;

const pixelsOf = (canvas: HTMLCanvasElement): Uint8ClampedArray => canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;

/** Como o pedaço vai para a área de transferência. */
export function clipShot(art: Drawn): ClipShot {
  return { w: art.w, h: art.h, dots: pixelsOf(drawPixelArt(art, 1)) };
}

/** Como o pedaço guardado (`SharedClip`) vai para a área de transferência. */
export function sharedClipShot(clip: SharedClip): ClipShot {
  return clipShot({ w: clip.float.mask.w, h: clip.float.mask.h, rows: clip.float.rows, palette: 'propria', colors: clip.colors });
}

/** Monta o pedaço para guardar: cópia do pedaço solto e só as cores usadas nele. */
export function makeSharedClip(float: Float, palette: PaletteName, colors: Readonly<Record<number, string>>): SharedClip {
  const inks = inkOf(palette, colors);
  const used: Record<number, string> = {};
  for (const row of float.rows) {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '0') continue;
      const n = inkIndex(ch);
      if (n > 0 && !used[n] && inks[n]) used[n] = inks[n]!;
    }
  }
  return {
    float: { x: float.x, y: float.y, rows: [...float.rows], mask: { w: float.mask.w, h: float.mask.h, bits: new Uint8Array(float.mask.bits) } },
    colors: used,
  };
}

function packMask(bits: Uint8Array): string {
  const bytes = new Uint8Array(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++) if (bits[i]) bytes[i >> 3] |= 1 << (i & 7);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function unpackMask(encoded: string, w: number, h: number): Uint8Array | null {
  try {
    const bin = atob(encoded);
    const total = w * h;
    if (bin.length < Math.ceil(total / 8)) return null;
    const bits = new Uint8Array(total);
    for (let i = 0; i < total; i++) bits[i] = (bin.charCodeAt(i >> 3) >> (i & 7)) & 1;
    return bits;
  } catch {
    return null;
  }
}

/** Guarda o pedaço para outra aba ou outro ateliê reconhecer; false se o navegador não deixou guardar. */
export function saveSharedClip(clip: SharedClip): boolean {
  const { float, colors } = clip;
  const stored: StoredClip = {
    x: float.x,
    y: float.y,
    w: float.mask.w,
    h: float.mask.h,
    rows: float.rows,
    mask: packMask(float.mask.bits),
    colors,
  };
  return writeJson(PIXEL_CLIP_KEY, stored);
}

/** O último pedaço copiado neste navegador (por esta ou outra aba); null se não há ou não abre. */
export function readSharedClip(): SharedClip | null {
  const raw = readJson<Partial<StoredClip>>(PIXEL_CLIP_KEY);
  if (!raw || typeof raw !== 'object') return null;
  const { x, y, w, h, rows, mask, colors } = raw;
  if (
    typeof x !== 'number' || !Number.isInteger(x) ||
    typeof y !== 'number' || !Number.isInteger(y) ||
    typeof w !== 'number' || !Number.isInteger(w) || w < 1 ||
    typeof h !== 'number' || !Number.isInteger(h) || h < 1 ||
    !Array.isArray(rows) || rows.length !== h || rows.some((r) => typeof r !== 'string' || r.length !== w) ||
    typeof mask !== 'string' ||
    !colors || typeof colors !== 'object'
  ) return null;
  const bits = unpackMask(mask, w, h);
  if (!bits) return null;
  const cleanColors: Record<number, string> = {};
  for (const [k, v] of Object.entries(colors)) {
    const n = Number(k);
    const hex = typeof v === 'string' ? normalHex(v) : null;
    if (Number.isInteger(n) && n >= 1 && hex) cleanColors[n] = hex;
  }
  return { float: { x, y, rows, mask: { w, h, bits } }, colors: cleanColors };
}

/** Há um pedaço guardado neste navegador (por esta ou outra aba)? */
export function hasSharedClip(): boolean {
  return readSharedClip() !== null;
}

/**
 * Adapta o pedaço copiado à paleta do ateliê de destino: cores que já estão no mesmo número ficam como estão;
 * cores que existem em outro número vão para ele; cores novas entram no fim da paleta (até `maxInks`); se a paleta
 * encher, cai na cor mais perto. Devolve o pedaço adaptado e as cores novas da paleta (ou null se a paleta não mudou).
 */
export function adaptSharedClip(
  clip: SharedClip,
  palette: PaletteName,
  colors: Readonly<Record<number, string>>,
  maxInks: number,
): { float: Float; colors: Record<number, string> | null } {
  const targetInks = drawingInks(palette, colors);
  let nextIdx = targetInks.length - 1;
  const byHex = new Map<string, number>();
  for (let i = 1; i < targetInks.length; i++) {
    const c = targetInks[i];
    if (c && !byHex.has(c)) byHex.set(c, i);
  }
  const added: Record<number, string> = {};
  let hasAdded = false;
  const remap = new Map<number, number>();
  let changed = false;
  let rgbPalette: ReturnType<typeof inksRgb> | null = null;

  const srcIndices = Object.keys(clip.colors).map(Number).filter((n) => Number.isInteger(n) && n >= 1).sort((a, b) => a - b);
  for (const srcIdx of srcIndices) {
    const hex = clip.colors[srcIdx];
    if (targetInks[srcIdx] === hex) {
      remap.set(srcIdx, srcIdx);
      continue;
    }
    const existing = byHex.get(hex);
    if (existing !== undefined) {
      remap.set(srcIdx, existing);
      if (existing !== srcIdx) changed = true;
      continue;
    }
    if (nextIdx < maxInks) {
      const idx = ++nextIdx;
      added[idx] = hex;
      hasAdded = true;
      byHex.set(hex, idx);
      targetInks[idx] = hex;
      remap.set(srcIdx, idx);
      if (idx !== srcIdx) changed = true;
      continue;
    }
    rgbPalette ??= inksRgb(targetInks);
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const near = Math.max(1, nearestInk(r, g, b, rgbPalette));
    remap.set(srcIdx, near);
    if (near !== srcIdx) changed = true;
  }

  const rows = changed
    ? clip.float.rows.map((row) => {
        let out = '';
        for (let x = 0; x < row.length; x++) {
          const ch = row[x];
          if (ch === '0') {
            out += '0';
            continue;
          }
          const mapped = remap.get(inkIndex(ch));
          out += mapped ? inkChar(mapped) : ch;
        }
        return out;
      })
    : [...clip.float.rows];

  return {
    float: {
      x: clip.float.x,
      y: clip.float.y,
      rows,
      mask: { w: clip.float.mask.w, h: clip.float.mask.h, bits: new Uint8Array(clip.float.mask.bits) },
    },
    colors: hasAdded ? { ...colors, ...added } : null,
  };
}

/** Quanto a cor de um ponto pode andar no caminho (o navegador e o sistema regravam a imagem). */
const SLACK = 4;

/** A imagem é a deste pedaço? Uma que não abre, não. */
export async function isClipShot(file: Blob, shot: ClipShot): Promise<boolean> {
  try {
    const bitmap = await createImageBitmap(file);
    const same = bitmap.width === shot.w && bitmap.height === shot.h;
    if (!same) {
      bitmap.close();
      return false;
    }
    const canvas = document.createElement('canvas');
    canvas.width = shot.w;
    canvas.height = shot.h;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmap, 0, 0, shot.w, shot.h);
    bitmap.close();
    const got = pixelsOf(canvas);
    for (let i = 0; i < got.length; i += 4) {
      // (a cor de um ponto transparente não quer dizer nada)
      if (Math.abs(got[i + 3] - shot.dots[i + 3]) > SLACK) return false;
      if (shot.dots[i + 3] <= SLACK) continue;
      for (let k = 0; k < 3; k++) if (Math.abs(got[i + k] - shot.dots[i + k]) > SLACK) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Põe o pedaço na área de transferência do computador, como imagem; false: o navegador não deixou. */
export async function copyPixels(art: Drawn): Promise<boolean> {
  if (typeof ClipboardItem === 'undefined' || typeof navigator.clipboard?.write !== 'function') return false;
  try {
    // a promessa dentro do item: o pedido sai já no toque da tecla (o Safari recusa o que espera o PNG antes)
    const png = new Promise<Blob>((resolve, reject) => drawPixelArt(art, 1).toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return true;
  } catch {
    return false;
  }
}

/** O navegador deixa perguntar o que está na área de transferência (o Colar dos menus)? */
export function canReadClipboard(): boolean {
  return typeof navigator.clipboard?.read === 'function';
}

/** A imagem que está na área de transferência agora; null: nenhuma, ou a pessoa não deixou olhar. */
export async function clipboardImage(): Promise<Blob | null> {
  if (!canReadClipboard()) return null;
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (type) return await item.getType(type);
    }
  } catch {
    // sem permissão, ou vazia
  }
  return null;
}
