import { readPalette } from './aseprite/ase-chunks';
import { isAse, parseAse } from './aseprite/ase-file';
import { DOC_INKS } from './aseprite/pixel-doc';
import { normalHex } from './pixel-art';
import { Rgba } from './pixel-import';
import { medianCut } from './pixel-tools';
import { readJson, writeJson } from './storage';

/**
 * Importação de paletas de fora (como o Aseprite faz): lê os arquivos comuns de paleta de pixel art
 * (`.gpl`, `.hex`, `.pal` JASC ou RIFF, `.act`, `.ase`/`.aseprite`/`.pxmurall`, Adobe Swatch Exchange `.ase`,
 * Paint.NET `.txt` e imagens `.png`/`.gif`/`.webp`/`.jpg`) e guarda as importadas neste aparelho
 * (`meu-mural:atelie:paletas:v1`, sai na limpeza do logout).
 */

export const IMPORTED_PALETTES_KEY = 'meu-mural:atelie:paletas:v1';
/** Quantas paletas importadas ficam guardadas na folha (a mais recente no começo). */
export const IMPORTED_PALETTES_MAX = 64;
/** Quantas cores exatas uma imagem de paleta guarda antes de cair no corte na mediana (como uma foto). */
const IMAGE_EXACT_MAX = 256;
/** Extensões aceitas no seletor de arquivos de paleta. */
export const PALETTE_ACCEPT = '.gpl,.hex,.pal,.act,.ase,.aseprite,.pxmurall,.txt,image/*';

export interface ParsedPalette {
  label: string;
  colors: string[];
}

export interface ImportedPalette {
  id: string;
  label: string;
  colors: readonly string[];
}

/** Por que um arquivo não pôde virar paleta, numa frase para a pessoa. */
export class PaletteImportError extends Error {}

const hex2 = (n: number): string => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

function rgbHex(r: number, g: number, b: number, a = 255): string {
  const base = `#${hex2(r)}${hex2(g)}${hex2(b)}`;
  const alpha = Math.max(0, Math.min(255, Math.round(a)));
  return alpha >= 255 ? base : base + hex2(alpha);
}

function ascii(bytes: Uint8Array, at: number, len: number): string {
  let out = '';
  for (let i = 0; i < len && at + i < bytes.length; i++) out += String.fromCharCode(bytes[at + i]);
  return out;
}

/** O nome da paleta tirado do nome do arquivo (sem a extensão e sem espaços sobrando). */
export function paletteLabelOfFile(name: string): string {
  const clean = name
    .replace(/\.[a-z0-9]{1,10}$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.slice(0, 48) || 'Paleta importada';
}

// ===== formatos de texto =====

/** GIMP / Aseprite / Lospec `.gpl` (inclui `Channels: RGBA` do Aseprite). */
export function parseGpl(text: string): { name?: string; colors: string[] } | null {
  const lines = text.replace(/^\ufeff/, '').split(/\r?\n/);
  const first = lines.findIndex((l) => l.trim().length > 0);
  if (first < 0 || !/^gimp\s+palette\b/i.test(lines[first].trim())) return null;
  let name: string | undefined;
  let hasAlpha = false;
  const colors: string[] = [];
  for (let i = first + 1; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith('#')) continue;
    const nameMatch = /^name\s*:\s*(.+)$/i.exec(raw);
    if (nameMatch) {
      const n = nameMatch[1].trim();
      if (n) name = n.slice(0, 48);
      continue;
    }
    if (/^channels\s*:\s*rgba\b/i.test(raw)) {
      hasAlpha = true;
      continue;
    }
    if (/^(columns|channels)\s*:/i.test(raw)) continue;
    const m = /^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s+(\d{1,3}))?/.exec(raw);
    if (!m) continue;
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    if (r > 255 || g > 255 || b > 255) continue;
    if (hasAlpha && m[4] !== undefined) {
      const a = Number(m[4]);
      if (a > 255 || a === 0) continue;
      colors.push(rgbHex(r, g, b, a));
    } else {
      colors.push(rgbHex(r, g, b));
    }
    if (colors.length >= DOC_INKS) break;
  }
  return { name, colors };
}

/** JASC-PAL `.pal` (texto: `JASC-PAL`, `0100`, contagem e `R G B` por linha). */
export function parseJascPal(text: string): string[] | null {
  const lines = text
    .replace(/^\ufeff/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 4 || lines[0].toUpperCase() !== 'JASC-PAL') return null;
  const colors: string[] = [];
  for (let i = 3; i < lines.length; i++) {
    const m = /^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})$/.exec(lines[i]);
    if (!m) continue;
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    if (r > 255 || g > 255 || b > 255) continue;
    colors.push(rgbHex(r, g, b));
    if (colors.length >= DOC_INKS) break;
  }
  return colors;
}

/** Lista de hex (`.hex` do Lospec ou `.txt` do Paint.NET em `AARRGGBB`). */
export function parseHexList(text: string, paintNetHint = false): string[] | null {
  const clean = text.replace(/^\ufeff/, '');
  const lines = clean.split(/\r?\n/);
  const paintNet = paintNetHint || lines.some((l) => /^\s*;/.test(l));
  const colors: string[] = [];
  let bad = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith(';') || line.startsWith('//')) continue;
    // comentário `# texto` (que não é cor hex)
    if (line.startsWith('#') && !/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})(?:[\s,;]|$)/i.test(line)) continue;
    const tokens = line.split(/[\s,;]+/).filter(Boolean);
    for (const tok of tokens) {
      if (tok.startsWith(';') || tok.startsWith('//')) break;
      const m = /^#?([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})$/i.exec(tok);
      if (!m) {
        bad++;
        continue;
      }
      const h = m[1].toLowerCase();
      if (h.length === 8) {
        if (paintNet) {
          const a = h.slice(0, 2);
          if (a === '00') continue;
          colors.push(a === 'ff' ? '#' + h.slice(2) : '#' + h.slice(2) + a);
        } else {
          const a = h.slice(6);
          if (a === '00') continue;
          colors.push(a === 'ff' ? '#' + h.slice(0, 6) : '#' + h);
        }
      } else {
        const hex = normalHex('#' + h);
        if (hex) colors.push(hex);
      }
      if (colors.length >= DOC_INKS) return colors;
    }
  }
  if (!colors.length || bad > colors.length) return null;
  return colors;
}

// ===== formatos binários =====

/** Microsoft RIFF `.pal` (binário: `RIFF` + `PAL ` + bloco `data`). */
export function parseRiffPal(bytes: Uint8Array): string[] | null {
  if (bytes.length < 24 || ascii(bytes, 0, 4) !== 'RIFF' || ascii(bytes, 8, 4) !== 'PAL ') return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 12;
  while (at + 8 <= bytes.length) {
    const id = ascii(bytes, at, 4);
    const size = v.getUint32(at + 4, true);
    if (id === 'data' && at + 12 <= bytes.length) {
      const count = v.getUint16(at + 10, true);
      const colors: string[] = [];
      let p = at + 12;
      for (let i = 0; i < count && p + 4 <= bytes.length; i++, p += 4) {
        colors.push(rgbHex(bytes[p], bytes[p + 1], bytes[p + 2]));
        if (colors.length >= DOC_INKS) break;
      }
      return colors;
    }
    at += 8 + size + (size & 1);
  }
  return null;
}

/** Adobe Color Table `.act` (768 bytes = 256 RGB; 772 bytes = contagem + índice transparente no fim). */
export function parseAct(bytes: Uint8Array): string[] | null {
  if (bytes.length !== 768 && bytes.length !== 772) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let count = 256;
  let transparent = -1;
  if (bytes.length === 772) {
    const n = v.getUint16(768, false);
    if (n > 0 && n <= 256) count = n;
    const t = v.getUint16(770, false);
    if (t < count) transparent = t;
  }
  const colors: string[] = [];
  for (let i = 0; i < count; i++) {
    if (i === transparent) continue;
    const o = i * 3;
    colors.push(rgbHex(bytes[o], bytes[o + 1], bytes[o + 2]));
  }
  if (bytes.length === 768) {
    while (colors.length > 1 && colors[colors.length - 1] === '#000000') colors.pop();
  }
  return colors;
}

/** Conversão simples de CIE Lab (D50/D65) para sRGB, para swatches `.ase` da Adobe nesse espaço. */
function labToHex(L: number, a: number, b: number): string {
  const fy = (L + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - b / 200;
  const inv = (t: number) => (t * t * t > 0.008856 ? t * t * t : (t - 16 / 116) / 7.787);
  const x = inv(fx) * 0.95047;
  const y = inv(fy);
  const z = inv(fz) * 1.08883;
  const gamma = (u: number) => {
    const c = Math.max(0, Math.min(1, u));
    return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  };
  return rgbHex(gamma(3.2406 * x - 1.5372 * y - 0.4986 * z) * 255, gamma(-0.9689 * x + 1.8758 * y + 0.0415 * z) * 255, gamma(0.0557 * x - 0.204 * y + 1.057 * z) * 255);
}

/** Adobe Swatch Exchange `.ase` (binário: cabeçalho `ASEF` em big-endian). */
export function parseAdobeAse(bytes: Uint8Array): string[] | null {
  if (bytes.length < 12 || ascii(bytes, 0, 4) !== 'ASEF') return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const blocks = v.getUint32(8, false);
  const colors: string[] = [];
  let at = 12;
  for (let i = 0; i < blocks && at + 6 <= bytes.length; i++) {
    const type = v.getUint16(at, false);
    const len = v.getUint32(at + 2, false);
    const body = at + 6;
    const end = body + len;
    if (end > bytes.length) break;
    if (type === 0x0001 && body + 6 <= end) {
      const nameLen = v.getUint16(body, false);
      let p = body + 2 + nameLen * 2;
      if (p + 4 <= end) {
        const model = ascii(bytes, p, 4);
        p += 4;
        if (model === 'RGB ' && p + 12 <= end) {
          colors.push(rgbHex(v.getFloat32(p, false) * 255, v.getFloat32(p + 4, false) * 255, v.getFloat32(p + 8, false) * 255));
        } else if (model === 'GRAY' && p + 4 <= end) {
          const g = v.getFloat32(p, false) * 255;
          colors.push(rgbHex(g, g, g));
        } else if (model === 'CMYK' && p + 16 <= end) {
          const c = v.getFloat32(p, false);
          const m = v.getFloat32(p + 4, false);
          const y = v.getFloat32(p + 8, false);
          const k = v.getFloat32(p + 12, false);
          colors.push(rgbHex((1 - c) * (1 - k) * 255, (1 - m) * (1 - k) * 255, (1 - y) * (1 - k) * 255));
        } else if (model === 'LAB ' && p + 12 <= end) {
          colors.push(labToHex(v.getFloat32(p, false) * 100, v.getFloat32(p + 4, false), v.getFloat32(p + 8, false)));
        }
      }
      if (colors.length >= DOC_INKS) break;
    }
    at = end;
  }
  return colors;
}

/** Paleta extraída dos bytes RGBA de uma imagem (mantém a ordem de leitura nas paletas em PNG do Lospec). */
export function paletteFromRgba(img: Rgba): string[] {
  const seen = new Set<string>();
  for (let o = 0; o + 3 < img.data.length; o += 4) {
    if ((img.data[o + 3] ?? 0) < 128) continue;
    seen.add(rgbHex(img.data[o], img.data[o + 1], img.data[o + 2]));
    if (seen.size > IMAGE_EXACT_MAX) return medianCut(img.data, IMAGE_EXACT_MAX);
  }
  return [...seen];
}

// ===== leitura unificada =====

/**
 * Lê os bytes de um arquivo de paleta (sem decodificar imagens): `.aseprite`/`.ase`/`.pxmurall`, Adobe `.ase`,
 * RIFF `.pal`, `.act`, `.gpl`, JASC `.pal` e `.hex`/`.txt`. Null: não é um desses formatos.
 */
export function parsePaletteBytes(bytes: Uint8Array, fileName = ''): ParsedPalette | null {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  const fallback = paletteLabelOfFile(fileName);

  if (isAse(bytes)) {
    const colors = readPalette(parseAse(bytes))
      .filter((c) => c.a > 0)
      .slice(0, DOC_INKS)
      .map((c) => rgbHex(c.r, c.g, c.b, c.a));
    return colors.length ? { label: fallback, colors } : null;
  }

  const adobe = parseAdobeAse(bytes);
  if (adobe) return adobe.length ? { label: fallback, colors: adobe } : null;

  const riff = parseRiffPal(bytes);
  if (riff) return riff.length ? { label: fallback, colors: riff } : null;

  if (ext === 'act') {
    const act = parseAct(bytes);
    if (act) return act.length ? { label: fallback, colors: act } : null;
  }

  // se tem bytes nulos no começo, não é texto
  const sample = Math.min(bytes.length, 512);
  let binary = false;
  for (let i = 0; i < sample; i++) {
    if (bytes[i] === 0) {
      binary = true;
      break;
    }
  }
  if (!binary) {
    const text = new TextDecoder().decode(bytes);
    const gpl = parseGpl(text);
    if (gpl) return gpl.colors.length ? { label: gpl.name || fallback, colors: gpl.colors } : null;

    const jasc = parseJascPal(text);
    if (jasc) return jasc.length ? { label: fallback, colors: jasc } : null;

    const hex = parseHexList(text, ext === 'txt');
    if (hex) return hex.length ? { label: fallback, colors: hex } : null;
  }

  const actFallback = parseAct(bytes);
  if (actFallback?.length) return { label: fallback, colors: actFallback };

  return null;
}

/** Lê um arquivo de paleta ou uma imagem (como o PNG 1× do Lospec) e devolve o nome e as cores. */
export async function parsePaletteFile(file: Blob, fileName = file instanceof File ? file.name : ''): Promise<ParsedPalette> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const direct = parsePaletteBytes(bytes, fileName);
  if (direct) return direct;

  if (file.type.startsWith('image/') || /\.(png|gif|webp|bmp|jpe?g)$/i.test(fileName)) {
    const bitmap = await createImageBitmap(file);
    try {
      // uma imagem muito grande (ex.: foto) reduz antes de ler os pixels
      const max = 512;
      const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height, 1));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bitmap, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      const colors = paletteFromRgba({ data, w, h });
      if (!colors.length) throw new PaletteImportError('A imagem é toda transparente e não tem cores para importar.');
      return { label: paletteLabelOfFile(fileName), colors };
    } finally {
      bitmap.close();
    }
  }

  throw new PaletteImportError('Esse arquivo não parece uma paleta (.gpl, .hex, .pal, .act, .ase, .aseprite ou imagem).');
}

// ===== as paletas importadas guardadas neste aparelho =====

function cleanPalette(raw: unknown): ImportedPalette | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { id?: unknown; label?: unknown; colors?: unknown };
  if (typeof r.id !== 'string' || !r.id || typeof r.label !== 'string' || !Array.isArray(r.colors)) return null;
  const colors = r.colors.map((c) => (typeof c === 'string' ? normalHex(c) : null)).filter((c): c is string => !!c).slice(0, DOC_INKS);
  if (!colors.length) return null;
  return { id: r.id, label: r.label.trim().slice(0, 48) || 'Paleta importada', colors };
}

/** As paletas importadas pela pessoa neste aparelho, da mais recente para a mais antiga. */
export function readImportedPalettes(): ImportedPalette[] {
  const raw = readJson<unknown>(IMPORTED_PALETTES_KEY);
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ImportedPalette[] = [];
  for (const item of raw) {
    const p = cleanPalette(item);
    if (!p || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
    if (out.length >= IMPORTED_PALETTES_MAX) break;
  }
  return out;
}

/** Guarda uma paleta importada (se já existir uma igual pelo nome e cores, sobe para o topo). */
export function saveImportedPalette(parsed: ParsedPalette): { item: ImportedPalette; list: ImportedPalette[] } {
  const colors = parsed.colors.map((c) => normalHex(c)).filter((c): c is string => !!c).slice(0, DOC_INKS);
  const label = parsed.label.trim().slice(0, 48) || 'Paleta importada';
  const prev = readImportedPalettes();
  const same = prev.find((p) => p.label.toLowerCase() === label.toLowerCase() && sameColors(p.colors, colors));
  const item: ImportedPalette = same ? { ...same, label, colors } : { id: `imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, label, colors };
  const list = [item, ...prev.filter((p) => p.id !== item.id)].slice(0, IMPORTED_PALETTES_MAX);
  writeJson(IMPORTED_PALETTES_KEY, list);
  return { item, list };
}

/** Remove uma paleta importada da lista deste aparelho. */
export function removeImportedPalette(id: string): ImportedPalette[] {
  const list = readImportedPalettes().filter((p) => p.id !== id);
  writeJson(IMPORTED_PALETTES_KEY, list);
  return list;
}

/** A paleta importada cujas cores batem com as de agora (para mostrar o nome dela e o selo "Agora"). */
export function findImportedPalette(current: readonly (string | null)[], list: readonly ImportedPalette[]): ImportedPalette | null {
  return list.find((p) => sameColors(p.colors, current)) ?? null;
}

function sameColors(a: readonly (string | null)[], b: readonly (string | null)[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i]?.toLowerCase() !== b[i]?.toLowerCase()) return false;
  return true;
}
