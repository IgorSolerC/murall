import type { Cell } from './pixel-art';
import type { Box } from './resize-box';

/**
 * A grade da pixel art (PLANO-ATELIE-ASEPRITE.md, rodada G): o tamanho de cada zona e de onde as linhas começam a
 * contar, como a do Aseprite. As linhas seguem para os dois lados a partir do começo: `x` e `y` vão de 0 a uma zona
 * menos um ponto (começar em 16 numa grade de 16 é começar em 0).
 */
export type PixelGrid = Box;

/** A grade de quem nunca mexeu nela: de 8 em 8, desde o canto. */
export const GRID_DEFAULT: PixelGrid = { x: 0, y: 0, w: 8, h: 8 };
/** O maior lado de uma zona (o maior lado de uma tela; no arquivo cabem 65535). */
export const GRID_MAX = 16_384;

const mod = (v: number, n: number): number => ((v % n) + n) % n;

/** Uma grade conferida: os lados inteiros de 1 a `GRID_MAX`, o começo dentro da primeira zona. Null, não é uma grade. */
export function cleanGrid(raw: unknown): PixelGrid | null {
  const g = raw as Partial<PixelGrid> | null | undefined;
  if (!g || typeof g !== 'object') return null;
  const { w, h } = g;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w! < 1 || h! < 1 || w! > GRID_MAX || h! > GRID_MAX) return null;
  const start = (v: unknown, n: number) => (Number.isFinite(v) ? mod(Math.round(v as number), n) : 0);
  return { x: start(g.x, w!), y: start(g.y, h!), w: w!, h: h! };
}

/** As duas desenham as mesmas linhas? */
export function sameGrid(a: PixelGrid, b: PixelGrid): boolean {
  return a.w === b.w && a.h === b.h && mod(a.x - b.x, a.w) === 0 && mod(a.y - b.y, a.h) === 0;
}

/** A zona em que o ponto está (pode passar da beirada da tela). */
export function zoneAt(g: PixelGrid, c: Cell): Box {
  return { x: c.x - mod(c.x - g.x, g.w), y: c.y - mod(c.y - g.y, g.h), w: g.w, h: g.h };
}

/** O pedaço da caixa que cabe numa tela de `w` × `h`; sem caixa, a tela inteira. */
export function clipBox(b: Box | null | undefined, w: number, h: number): Box {
  if (!b) return { x: 0, y: 0, w, h };
  const x = Math.max(0, b.x);
  const y = Math.max(0, b.y);
  return { x, y, w: Math.max(0, Math.min(w, b.x + b.w) - x), h: Math.max(0, Math.min(h, b.y + b.h) - y) };
}

export function inBox(b: Box, c: Cell): boolean {
  return c.x >= b.x && c.y >= b.y && c.x < b.x + b.w && c.y < b.y + b.h;
}

/** O ponto trazido para dentro da caixa (o mais perto dele). */
export function intoBox(b: Box, c: Cell): Cell {
  return { x: Math.min(b.x + b.w - 1, Math.max(b.x, c.x)), y: Math.min(b.y + b.h - 1, Math.max(b.y, c.y)) };
}

/** O que a tela inteira fez (`w` e `h`: o tamanho de antes). */
export type GridMove = { kind: 'anda'; dx: number; dy: number } | { kind: 'vira'; dir: 'h' | 'v'; w: number; h: number } | { kind: 'gira'; dir: 'cw' | 'ccw' | '180'; w: number; h: number };

/**
 * A grade depois de a tela mudar: ela acompanha o desenho, e cada zona continua com os pontos que tinha. A de sempre (que
 * ninguém escolheu) não anda: continua contando do canto.
 */
export function moveGrid(g: PixelGrid, m: GridMove): PixelGrid {
  if (sameGrid(g, GRID_DEFAULT)) return g;
  let next: PixelGrid;
  if (m.kind === 'anda') next = { ...g, x: g.x + m.dx, y: g.y + m.dy };
  else if (m.kind === 'vira') next = m.dir === 'h' ? { ...g, x: m.w - g.x } : { ...g, y: m.h - g.y };
  else if (m.dir === '180') next = { ...g, x: m.w - g.x, y: m.h - g.y };
  else if (m.dir === 'cw') next = { x: m.h - g.y, y: g.x, w: g.h, h: g.w };
  else next = { x: g.y, y: m.w - g.x, w: g.h, h: g.w };
  return cleanGrid(next)!;
}

/** O tamanho da zona, como se lê: "16 × 24". */
export function gridLabel(g: PixelGrid): string {
  return `${g.w} × ${g.h}`;
}
