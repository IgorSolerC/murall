import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal } from '@angular/core';

/**
 * A divisória que se puxa (PLANO-ATELIE-LAYOUT.md), como a dos painéis dos editores de imagem e das IDEs: puxar com o
 * mouse ou o dedo muda a medida, dois cliques voltam ao padrão, e no teclado é um separador (as setas mudam, com o
 * Shift o passo é quatro vezes maior; Home e End vão aos limites). `muda` sai a cada passo; `solta`, no fim, quando é
 * hora de guardar.
 *
 * `orientacao` é a da linha: `vertical` fica em pé e se puxa de lado (a largura); `horizontal` se puxa para cima e para
 * baixo (a altura). `sentido` diz para que lado a medida cresce (-1: puxando para a esquerda ou para cima). Com
 * `proporcao`, a medida é uma fração da caixa em volta (de 0 a 1), e não pixels.
 */
@Component({
  selector: 'app-divisoria',
  template: '<span class="divisoria-fio" aria-hidden="true"></span>',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'separator',
    tabindex: '0',
    class: 'divisoria',
    '[attr.aria-orientation]': 'orientacao()',
    '[attr.aria-label]': 'rotulo()',
    '[attr.aria-valuenow]': 'shown(valor())',
    '[attr.aria-valuemin]': 'shown(min())',
    '[attr.aria-valuemax]': 'shown(max())',
    '[attr.aria-valuetext]': "proporcao() ? shown(valor()) + '%' : shown(valor()) + ' pixels'",
    '[attr.title]': "'Puxe para mudar o tamanho · dois cliques: o de antes'",
    '[class.puxando]': 'pulling()',
    '(pointerdown)': 'down($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'up($event)',
    '(pointercancel)': 'up($event)',
    '(lostpointercapture)': 'up($event)',
    '(dblclick)': 'padrao.emit()',
    '(keydown)': 'key($event)',
  },
  styles: `
    :host {
      position: absolute;
      z-index: 4;
      display: block;
      touch-action: none;
      outline: none;
    }
    :host([aria-orientation='vertical']) {
      width: 9px;
      cursor: col-resize;
    }
    :host([aria-orientation='horizontal']) {
      height: 9px;
      cursor: row-resize;
    }
    .divisoria-fio {
      position: absolute;
      background: var(--hi, #ffda42);
      opacity: 0;
      transition: opacity var(--t-ui, 0.15s) var(--ease-ui, ease);
      pointer-events: none;
    }
    :host([aria-orientation='vertical']) .divisoria-fio {
      inset: 0 3px;
    }
    :host([aria-orientation='horizontal']) .divisoria-fio {
      inset: 3px 0;
    }
    :host(:hover) .divisoria-fio,
    :host(.puxando) .divisoria-fio,
    :host(:focus-visible) .divisoria-fio {
      opacity: 1;
    }
    :host(:focus-visible) {
      box-shadow: 0 0 0 2px rgb(255 218 66 / 0.55);
    }
    @media (prefers-reduced-motion: reduce) {
      .divisoria-fio {
        transition: none;
      }
    }
  `,
})
export class Divisoria {
  readonly orientacao = input<'vertical' | 'horizontal'>('vertical');
  readonly valor = input.required<number>();
  readonly min = input(0);
  readonly max = input(100);
  readonly sentido = input<1 | -1>(1);
  readonly proporcao = input(false);
  readonly passo = input(8);
  readonly rotulo = input.required<string>();
  readonly muda = output<number>();
  readonly solta = output<number>();
  readonly padrao = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly pulling = signal(false);
  private start: { at: number; value: number; size: number; id: number } | null = null;
  private last = 0;

  protected shown(v: number): number {
    return Math.round(this.proporcao() ? v * 100 : v);
  }

  private clamp(v: number): number {
    return Math.min(this.max(), Math.max(this.min(), v));
  }

  private axis(e: PointerEvent): number {
    return this.orientacao() === 'vertical' ? e.clientX : e.clientY;
  }

  protected down(e: PointerEvent): void {
    if (e.button !== 0) return;
    e.preventDefault();
    const box = this.host.parentElement;
    const size = box ? (this.orientacao() === 'vertical' ? box.clientWidth : box.clientHeight) : 1;
    this.start = { at: this.axis(e), value: this.valor(), size: Math.max(1, size), id: e.pointerId };
    this.last = this.valor();
    this.pulling.set(true);
    // (lança se o ponteiro já foi solto, num toque muito rápido)
    try {
      this.host.setPointerCapture(e.pointerId);
    } catch {
      // sem a captura, a divisória deixa de ouvir o ponteiro quando ele sai dela: a janela ouve até soltar
      const move = (ev: PointerEvent) => this.move(ev);
      const up = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        this.up(ev);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    }
  }

  protected move(e: PointerEvent): void {
    const s = this.start;
    if (!s || e.pointerId !== s.id) return;
    const px = (this.axis(e) - s.at) * this.sentido();
    const v = this.clamp(s.value + (this.proporcao() ? px / s.size : px));
    if (v === this.last) return;
    this.last = v;
    this.muda.emit(v);
  }

  protected up(e: PointerEvent): void {
    const s = this.start;
    if (!s || e.pointerId !== s.id) return;
    this.start = null;
    this.pulling.set(false);
    try {
      if (this.host.hasPointerCapture(e.pointerId)) this.host.releasePointerCapture(e.pointerId);
    } catch {
      /* já solto */
    }
    if (this.last !== s.value) this.solta.emit(this.last);
  }

  protected key(e: KeyboardEvent): void {
    const vertical = this.orientacao() === 'vertical';
    const grow: Record<string, number> = vertical ? { ArrowRight: 1, ArrowLeft: -1 } : { ArrowDown: 1, ArrowUp: -1 };
    const dir = grow[e.key];
    let v: number | null = null;
    if (dir) {
      const step = (this.proporcao() ? this.passo() / 100 : this.passo()) * (e.shiftKey ? 4 : 1);
      v = this.clamp(this.valor() + dir * this.sentido() * step);
    } else if (e.key === 'Home') v = this.min();
    else if (e.key === 'End') v = this.max();
    if (v === null) return;
    e.preventDefault();
    e.stopPropagation();
    if (v === this.valor()) return;
    this.muda.emit(v);
    this.solta.emit(v);
  }
}
