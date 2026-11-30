import { Injectable, effect, inject, untracked } from '@angular/core';
import { PixelFiles } from './pixel-files';
import { PixelGallery } from './pixel-gallery-store';
import { PixelPiece, PixelSize, pieceSrc, pixelArtOf } from './pixel-gallery';
import { artDoc, rasterArt } from './aseprite/pixel-doc';
import { LOCAL_PIXEL } from './images';
import { INK_MAX, PIXEL_MAX, hasInk, readPixelArt, readPixelRef, writePixelArt, writePixelRef } from './pixel-art';
import { readLayers } from './pixel-layers';
import { parseWidgetLine, widgetLine } from './widgets';
import { storageFrozen } from './storage';

/** Quantas obras cada gravação leva (a galeria não regrava a cada uma). */
const BATCH = 20;

/**
 * As pixel arts de antes do arquivo (PLANO-ASEPRITE.md, A2 e A3) viram arquivos:
 *
 * - **as obras da galeria**, sozinhas, depois de abrir o site: o desenho e as camadas vão para um `.pxmurall`, com um id
 *   tirado da própria obra (dois aparelhos da conta chegam ao mesmo), e a obra fica com o endereço dele. A data não muda;
 * - **o widget escrito por extenso**, só quando a pessoa abre a anotação para editar (`text`): nenhuma muda sozinha.
 */
@Injectable({ providedIn: 'root' })
export class PixelUpgrade {
  private readonly files = inject(PixelFiles);
  private readonly gallery = inject(PixelGallery);
  private running = false;
  /** As que não deram para guardar (o navegador sem banco): ficam como estão até a próxima visita. */
  private readonly failed = new WeakSet<PixelPiece>();

  /** Começa a olhar a galeria (o App chama uma vez): as de antes, as que chegam de um backup ou de outro aparelho. */
  start(): void {
    effect(() => {
      const old = this.gallery.pieces().some((p) => !pieceSrc(p));
      if (old) untracked(() => void this.run());
    });
  }

  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (;;) {
        const todo = this.gallery.pieces().filter((p) => !pieceSrc(p) && !this.failed.has(p)).slice(0, BATCH);
        if (!todo.length || storageFrozen()) return;
        const done: { from: PixelPiece; art: string[]; size: PixelSize }[] = [];
        for (const p of todo) {
          try {
            done.push({ from: p, ...(await this.piece(p)) });
          } catch {
            this.failed.add(p);
          }
          // (um respiro: a página continua respondendo com a galeria cheia)
          await new Promise((r) => setTimeout(r));
        }
        this.gallery.convert(done);
      }
    } finally {
      this.running = false;
    }
  }

  private async piece(p: PixelPiece): Promise<{ art: string[]; size: PixelSize }> {
    const art = pixelArtOf(p);
    const doc = artDoc(art, readLayers(p.layers, art));
    const f = await this.files.save(doc, await idFrom(JSON.stringify([p.id, p.art, p.layers ?? null])));
    return { art: writePixelRef(f.src, art.look), size: [f.w, f.h, f.frames] };
  }

  /**
   * O caminho de volta, para o comentário: o arquivo é de quem escreve, e quem lê o comentário não o alcança, então a
   * pixel art vai por extenso, como sempre foi. A que não se escreve (grande, muitas cores) fica com o endereço, e conta.
   */
  async spelled(text: string): Promise<{ text: string; kept: number }> {
    if (!text.includes(LOCAL_PIXEL)) return { text, kept: 0 };
    let kept = 0;
    const out: string[] = [];
    for (const raw of text.split('\n')) {
      const [, indent, line] = /^((?:\s*>\s?)*\s*)([^\n]*)$/.exec(raw)!;
      const w = parseWidgetLine(line.trimEnd());
      const ref = w?.name === 'pixel' ? readPixelRef(w.args) : null;
      if (!w || !ref) {
        out.push(raw);
        continue;
      }
      const r = await this.files.raster([ref.src]).catch(() => null);
      const art = r && r.w <= PIXEL_MAX && r.h <= PIXEL_MAX ? rasterArt(r, INK_MAX) : null;
      const args = art && Object.values(art.colors).every((c) => c.length === 7) ? writePixelArt({ ...art, look: ref.look, caption: ref.caption }) : null;
      if (args) out.push(indent + widgetLine('pixel', args, w.size));
      else {
        kept++;
        out.push(raw);
      }
    }
    return { text: out.join('\n'), kept };
  }

  /** O texto com cada pixel art escrita por extenso num arquivo, no lugar dela; o mesmo texto, não havia nenhuma. */
  async text(text: string): Promise<string> {
    if (!/\{\{\s*pixel/i.test(text)) return text;
    let fence: string | null = null;
    const out: string[] = [];
    for (const raw of text.split('\n')) {
      const [, indent, line] = /^((?:\s*>\s?)*\s*)([^\n]*)$/.exec(raw)!;
      const mark = /^(`{3,}|~{3,})/.exec(line)?.[1] ?? null;
      if (mark && (!fence || mark.startsWith(fence))) fence = fence ? null : mark;
      const w = fence || mark ? null : parseWidgetLine(line.trimEnd());
      const art = w?.name === 'pixel' ? readPixelArt(w.args) : null;
      if (!w || !art || art.src || !hasInk(art.rows)) {
        out.push(raw);
        continue;
      }
      try {
        const f = await this.files.save(artDoc(art));
        out.push(indent + widgetLine('pixel', writePixelRef(f.src, art.look, art.caption), w.size) + (raw.endsWith('\r') ? '\r' : ''));
      } catch {
        // sem onde guardar, o desenho fica escrito no texto
        out.push(raw);
      }
    }
    return out.join('\n');
  }
}

/** Um id de arquivo (22 letras) tirado de um texto: o mesmo texto dá o mesmo id. O da obra entra nele, então ninguém o adivinha. */
async function idFrom(text: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...hash.slice(0, 16)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
