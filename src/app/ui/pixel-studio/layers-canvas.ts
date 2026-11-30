import { ChangeDetectionStrategy, Component, ElementRef, effect, input, viewChild } from '@angular/core';
import { Raster, drawSheet } from '../../core/aseprite/compose';
import { PaintLayer, rowsInto } from '../../core/aseprite/pixel-doc';

/**
 * As camadas pintadas num canvas de um pixel por ponto (PLANO-ASEPRITE.md, A8 e A11): a folha, a prévia e as miniaturas
 * do ateliê quando o desenho é grande, tem muitas cores, ou tem opacidade, mesclagem e camadas guardadas, que o SVG de
 * sempre não mostraria. Pintar refaz só as fileiras que mudaram (a fileira é um texto: comparar é barato).
 */
@Component({
  selector: 'app-layers-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #tela aria-hidden="true"></canvas>`,
  styles: `
    :host {
      display: block;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
      image-rendering: pixelated;
    }
  `,
})
export class LayersCanvas {
  readonly paint = input.required<readonly PaintLayer[]>();
  readonly w = input.required<number>();
  readonly h = input.required<number>();
  /** A cor de cada número, em RGBA (`inkLut`). */
  readonly lut = input.required<Uint32Array>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('tela');
  private last: { paint: readonly PaintLayer[]; lut: Uint32Array; out: Raster } | null = null;
  private readonly rasters = new Map<string, Raster>();

  constructor() {
    effect(() => this.draw(this.canvas().nativeElement, this.paint(), this.w(), this.h(), this.lut()));
  }

  private draw(canvas: HTMLCanvasElement, paint: readonly PaintLayer[], w: number, h: number, lut: Uint32Array): void {
    const last = this.last;
    const same = !!last && last.out.w === w && last.out.h === h && sameColors(last.lut, lut) && last.paint.length === paint.length && paint.every((p, i) => p.layer.id === last.paint[i].layer.id && p.opacity === last.paint[i].opacity && p.blend === last.paint[i].blend);
    if (!same) this.rasters.clear();
    const out: Raster = same ? last.out : { w, h, px: new Uint32Array(w * h) };
    // as fileiras que mudaram em alguma camada (na primeira vez, todas)
    let from = same ? h : 0;
    let end = same ? 0 : h;
    paint.forEach((p, i) => {
      if (p.layer.kind !== 'pontos') return;
      const rows = p.layer.rows;
      const before = same ? last.paint[i].layer : null;
      let r = this.rasters.get(p.layer.id);
      if (!r) this.rasters.set(p.layer.id, (r = { w, h, px: new Uint32Array(w * h) }));
      if (before?.kind !== 'pontos') {
        rowsInto(r, rows, lut);
        return;
      }
      if (before.rows === rows) return;
      for (let y = 0; y < h; y++) {
        if (rows[y] === before.rows[y]) continue;
        rowsInto(r, rows, lut, y, y + 1);
        from = Math.min(from, y);
        end = Math.max(end, y + 1);
      }
    });
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    this.last = { paint, lut, out };
    if (from >= end) return;
    out.px.fill(0, from * w, end * w);
    for (const p of paint) {
      const r = p.layer.kind === 'pontos' ? this.rasters.get(p.layer.id)! : p.layer.raster!;
      const at = p.layer.kind === 'pontos' ? { x: 0, y: 0 } : p.layer.raster!;
      drawSheet(out, { raster: r, x: at.x, y: at.y, opacity: p.opacity, blend: p.blend }, from, end);
    }
    const part = new Uint8ClampedArray(out.px.buffer as ArrayBuffer, from * w * 4, (end - from) * w * 4);
    canvas.getContext('2d')?.putImageData(new ImageData(part, w, end - from), 0, from);
  }
}

function sameColors(a: Uint32Array, b: Uint32Array): boolean {
  return a === b || (a.length === b.length && a.every((v, i) => v === b[i]));
}
