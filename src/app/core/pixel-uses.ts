import { Injectable, inject } from '@angular/core';
import { Raster } from './aseprite/compose';
import { FreeBoard } from './free-board';
import { FreeBoardStore } from './free-board-store';
import { FreeBoardSync } from './free-board-sync';
import { ImageStore } from './image-store';
import { localPixelId } from './images';
import { PixelFiles } from './pixel-files';
import { PixelPiece, cleanArt, pixelArtsInText } from './pixel-gallery';
import { readPixelArt, readPixelRef, writePixelRef } from './pixel-art';
import { Review } from './review';
import { ReviewStore } from './review-store';
import { SharedStore } from './shared-store';
import { canWrite } from './shared-notes';
import { parseWidgetLine, widgetLine } from './widgets';

/** As anotações (e os canvas) que usam um desenho, com como trocá-lo nelas. */
export interface PixelUseList {
  count: number;
  /** Troca o desenho de antes pelo arquivo `to`; diz em quantas trocou e como desfazer. */
  swap(to: string): Promise<{ done: number; undo: () => Promise<void> }>;
}

/** Uma linha trocada: como era e como ficou. */
type Swapped = readonly [from: string, to: string];
type Mine = (args: readonly string[]) => boolean;

const HAS_PIXEL = /\{\{\s*pixel/i;

/**
 * Onde as obras da galeria são usadas: o desenho de um widget é o de uma obra quando é o arquivo dela ou quando é igual
 * ponto a ponto (as anotações de antes dos arquivos trazem o desenho por extenso, e as abertas para editar o guardaram
 * num arquivo à parte). Só vale o que a pessoa pode escrever: a compartilhada de quem só lê fica de fora.
 */
@Injectable({ providedIn: 'root' })
export class PixelUses {
  private readonly reviews = inject(ReviewStore);
  private readonly shared = inject(SharedStore);
  private readonly boards = inject(FreeBoardStore);
  private readonly boardSync = inject(FreeBoardSync);
  private readonly files = inject(PixelFiles);
  private readonly images = inject(ImageStore);

  /** A impressão de cada desenho já aberto (o arquivo nunca muda, e o escrito é ele mesmo a chave). */
  private readonly prints = new Map<string, string>();

  /** O que usa o desenho `art` (o de antes de a obra mudar); null, nada usa. */
  async find(art: readonly string[]): Promise<PixelUseList | null> {
    await this.boards.ready;
    const mine = await this.matcher(art);
    if (!mine) return null;
    const notes = this.notes().filter((r) => usesArt(r.text, mine)).map((r) => r.id);
    const boards = this.writable().filter((b) => b.n.some((n) => usesArt(boardText(n), mine))).map((b) => b.id);
    const count = notes.length + boards.length;
    return count ? { count, swap: (to) => this.swap(notes, boards, mine, to) } : null;
  }

  /**
   * Os desenhos que já têm uma obra igual na galeria (a chave de cada um, ver `artKey`), ponto a ponto: só abre as obras
   * do mesmo tamanho de um deles, e cada uma uma vez.
   */
  async known(arts: readonly (readonly string[])[], pieces: readonly PixelPiece[]): Promise<Set<string>> {
    const out = new Set<string>();
    const want = new Map<string, (readonly string[])[]>();
    for (const a of arts) {
      const s = await this.sizeOf(a);
      if (s) want.set(s, [...(want.get(s) ?? []), a]);
    }
    for (const [size, list] of want) {
      const have = new Set<string | null>();
      for (const p of pieces) if ((p.size ? `${p.size[0]}x${p.size[1]}` : await this.sizeOf(p.art)) === size) have.add(await this.print(p.art));
      have.delete(null);
      if (have.size) for (const a of list) if (have.has(await this.print(a))) out.add(artKey(a));
    }
    return out;
  }

  private notes(): Review[] {
    return this.reviews.reviews().filter((r) => !this.shared.readOnly(r.id));
  }

  private writable(): FreeBoard[] {
    return this.boards.boards().filter((b) => canWrite(this.boardSync.roleOf(b.id)));
  }

  /** Diz se os argumentos de um widget são o desenho `art`; null, nenhum texto tem um assim. */
  private async matcher(art: readonly string[]): Promise<Mine | null> {
    const found = new Map<string, readonly string[]>();
    const look = (text: string) => {
      if (HAS_PIXEL.test(text)) for (const f of pixelArtsInText(text)) found.set(artKey(f.art), f.art);
    };
    for (const r of this.notes()) look(r.text);
    for (const b of this.writable()) for (const n of b.n) look(boardText(n));
    const key = artKey(art);
    const others = [...found.keys()].some((k) => k !== key);
    const size = others ? await this.sizeOf(art) : null;
    const print = size ? await this.print(art) : null;
    const same = new Set<string>();
    for (const [k, a] of found) if (k === key || (print && (await this.sizeOf(a)) === size && (await this.print(a)) === print)) same.add(k);
    return same.size ? (args) => same.has(artKey(args)) : null;
  }

  private async swap(notes: readonly string[], boards: readonly string[], mine: Mine, to: string): Promise<{ done: number; undo: () => Promise<void> }> {
    const at = new Date().toISOString();
    const texts = new Map<string, Swapped[]>();
    const changed: Review[] = [];
    // (a anotação de agora, e não a de quando o aviso apareceu)
    for (const id of notes) {
      const r = this.reviews.get(id);
      if (!r || this.shared.readOnly(id)) continue;
      const lines: Swapped[] = [];
      const text = swapArt(r.text, mine, to, lines);
      if (!lines.length) continue;
      changed.push({ ...r, text, updatedAt: at });
      texts.set(id, lines);
    }
    this.reviews.replaceMany(changed);
    const pieces = new Map<string, Swapped[]>();
    for (const id of boards) {
      const lines: Swapped[] = [];
      if (await this.board(id, (text) => swapArt(text, mine, to, lines))) pieces.set(id, lines);
    }
    const undo = async () => {
      const back: Review[] = [];
      for (const [id, lines] of texts) {
        const r = this.reviews.get(id);
        if (!r || this.shared.readOnly(id)) continue;
        const text = backLines(r.text, [...lines]);
        if (text !== r.text) back.push({ ...r, text, updatedAt: new Date().toISOString() });
      }
      this.reviews.replaceMany(back);
      for (const [id, lines] of pieces) {
        const left = [...lines];
        await this.board(id, (text) => backLines(text, left));
      }
    };
    return { done: texts.size + pieces.size, undo };
  }

  /** Muda o texto das peças de um canvas (a loja junta com o que chegou no meio); falso, nada mudou nele. */
  private async board(id: string, change: (text: string) => string): Promise<boolean> {
    if (!canWrite(this.boardSync.roleOf(id))) return false;
    let touched = false;
    try {
      await this.boards.update(id, (b) => {
        const n = b.n.map((p) => {
          const field = typeof p['src'] === 'string' ? 'src' : 'txt';
          const text = boardText(p);
          const next = change(text);
          if (next === text) return p;
          touched = true;
          return { ...p, [field]: next };
        });
        return touched ? { ...b, n } : b;
      });
      return touched;
    } catch {
      // o canvas não coube ou não gravou: ele fica como era, e os outros seguem
      return false;
    }
  }

  private async sizeOf(art: readonly string[]): Promise<string | null> {
    const ref = readPixelRef([...art]);
    if (!ref) {
      const a = readPixelArt([...art]);
      return `${a.w}x${a.h}`;
    }
    // (só o que está neste aparelho: ninguém baixa a galeria inteira para comparar)
    const img = await this.images.get(localPixelId(ref.src) ?? '');
    return img && `${img.largura}x${img.altura}`;
  }

  private async print(art: readonly string[]): Promise<string | null> {
    const key = artKey(art);
    const known = this.prints.get(key);
    if (known) return known;
    const r = (await this.sizeOf(art)) ? await this.files.raster(art).catch(() => null) : null;
    if (!r) return null;
    const p = rasterPrint(r);
    this.prints.set(key, p);
    return p;
  }
}

/** O desenho sem o jeito e sem a legenda: o endereço do arquivo, ou a grade, os pontos e as cores. */
export function artKey(args: readonly string[]): string {
  const ref = readPixelRef([...args]);
  if (ref) return ref.src;
  const { w, h, rows, palette, colors } = readPixelArt([...args]);
  return JSON.stringify([w, h, rows, palette, colors]);
}

/** A impressão do que se vê: dois desenhos iguais ponto a ponto, com paletas e camadas diferentes, dão a mesma. */
function rasterPrint(r: Raster): string {
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (const c of r.px) {
    const v = c >>> 24 ? c : 0;
    a = Math.imul(a ^ v, 0x01000193);
    a ^= a >>> 15;
    b = Math.imul(b ^ v, 0x85ebca6b) + 0x27d4eb2f;
    b ^= b >>> 13;
  }
  return `${r.w}x${r.h}:${(a >>> 0).toString(36)}:${(b >>> 0).toString(36)}`;
}

function boardText(n: FreeBoard['n'][number]): string {
  const p = n as unknown as Record<string, unknown>;
  return typeof p['src'] === 'string' ? p['src'] : typeof p['txt'] === 'string' ? p['txt'] : '';
}

function usesArt(text: string, mine: Mine): boolean {
  return HAS_PIXEL.test(text) && pixelArtsInText(text).some((f) => mine(f.art));
}

/**
 * O texto com o desenho trocado pelo arquivo `to`, fora dos blocos de código; o jeito, a legenda e o tamanho de cada
 * widget ficam. As linhas trocadas vão para `lines`.
 */
function swapArt(text: string, mine: Mine, to: string, lines: Swapped[]): string {
  if (!HAS_PIXEL.test(text)) return text;
  let fence: string | null = null;
  return text
    .split('\n')
    .map((raw) => {
      const indent = /^(?:\s*>\s?)*\s*/.exec(raw)![0];
      const line = raw.slice(indent.length).trimEnd();
      const mark = /^(`{3,}|~{3,})/.exec(line)?.[1] ?? null;
      if (mark && (!fence || mark.startsWith(fence))) {
        fence = fence ? null : mark;
        return raw;
      }
      const w = fence ? null : parseWidgetLine(line);
      const art = w?.name === 'pixel' ? cleanArt(w.args) : null;
      if (!w || !art || !mine(art)) return raw;
      const { look, caption } = readPixelArt(w.args);
      const next = indent + widgetLine('pixel', writePixelRef(to, look, caption), w.size) + (raw.endsWith('\r') ? '\r' : '');
      if (next !== raw) lines.push([raw, next]);
      return next;
    })
    .join('\n');
}

/** Põe de volta as linhas trocadas que ainda estão como ficaram; `left` perde as que voltaram. */
function backLines(text: string, left: Swapped[]): string {
  return text
    .split('\n')
    .map((raw) => {
      const i = left.findIndex((l) => l[1] === raw);
      return i < 0 ? raw : left.splice(i, 1)[0][0];
    })
    .join('\n');
}
