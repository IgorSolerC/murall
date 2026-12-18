import type { Raster } from './aseprite/compose';
import { PixelArt, inkIndex, inkOf } from './pixel-art';
import { PixelPiece } from './pixel-gallery';

/**
 * A obra como imagem PNG (PLANO-PIXEL-ARTS.md, 3): cada ponto um quadrado inteiro de pixels, sem borrar, o
 * transparente transparente. O lado maior fica com pelo menos `PNG_MIN_SIDE` pixels (um 16 × 16 sai com 32 por
 * ponto), nunca com menos de um pixel por ponto. No tamanho original (PLANO-CAMADAS.md, rodada 7), um pixel por ponto: o
 * arquivo que se abre num editor de pixel art.
 */
export const PNG_MIN_SIDE = 512;

/** Quantos pixels por ponto: o bastante para o lado maior passar de `PNG_MIN_SIDE`. */
export function pngScale(w: number, h: number): number {
  return Math.max(1, Math.ceil(PNG_MIN_SIDE / Math.max(w, h)));
}

/** Limpa só os caracteres proibidos em nomes de arquivo, preservando exatamente o nome da obra (ex.: "imagem_polaroid"). */
function exactBase(title: string, ext: string): string {
  const clean = title
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .trim()
    .replace(/\.+$/, '');
  const suffix = `.${ext}`.toLowerCase();
  const base = clean.toLowerCase().endsWith(suffix) ? clean.slice(0, -suffix.length).trim() : clean;
  return base || 'pixel-art';
}

/**
 * O nome do arquivo PNG: o nome exato da imagem ("imagem_polaroid" → "imagem_polaroid.png"), independente do tamanho
 * escolhido; sem título, "pixel-art.png". Não repete os de `taken`.
 */
export function pngName(p: Pick<PixelPiece, 'title'>, taken: ReadonlySet<string> = new Set(), _size?: { w: number; h: number }): string {
  return fileName(p.title, 'png', taken);
}

/** O nome de um arquivo baixado: o nome exato da imagem com a extensão, sem repetir os de `taken`. */
export function fileName(title: string, ext: string, taken: ReadonlySet<string> = new Set()): string {
  const base = exactBase(title, ext);
  let name = `${base}.${ext}`;
  for (let n = 2; taken.has(name); n++) name = `${base}-${n}.${ext}`;
  return name;
}

/** O desenho num canvas, `scale` pixels por ponto. */
export function drawPixelArt(art: Pick<PixelArt, 'w' | 'h' | 'rows' | 'palette' | 'colors'>, scale: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = art.w * scale;
  canvas.height = art.h * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const inks = inkOf(art.palette, art.colors);
  art.rows.forEach((row, y) => {
    for (let x = 0; x < art.w; x++) {
      const ch = row[x];
      if (!ch || ch === '0') continue;
      const color = inks[inkIndex(ch)];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  });
  return canvas;
}

/** Uma imagem RGBA num canvas, `scale` pixels por ponto, sem borrar. */
export function drawRaster(r: Raster, scale: number): HTMLCanvasElement {
  const one = document.createElement('canvas');
  one.width = r.w;
  one.height = r.h;
  one.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(r.px.buffer as ArrayBuffer, r.px.byteOffset, r.px.length * 4), r.w, r.h), 0, 0);
  if (scale === 1) return one;
  const out = document.createElement('canvas');
  out.width = r.w * scale;
  out.height = r.h * scale;
  const ctx = out.getContext('2d');
  if (!ctx) return out;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(one, 0, 0, out.width, out.height);
  return out;
}

/** O desenho em PNG, grande (cada ponto um quadrado) ou no tamanho original (`original`); null: o navegador não conseguiu. */
export function rasterToPng(r: Raster, original = false): Promise<Blob | null> {
  const canvas = drawRaster(r, original ? 1 : pngScale(r.w, r.h));
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

/** Baixa o arquivo (o link de um clique só, solto do documento). */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  // com folga: o navegador ainda lê o arquivo depois do clique
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
