import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, output, signal } from '@angular/core';

/**
 * A divisória que se puxa (PLANO-ATELIE-LAYOUT.md), como a dos painéis dos editores de imagem e das IDEs: puxar com o
 * mouse ou o dedo muda a medida, dois cliques voltam ao padrão, e no teclado é um separador (as setas mudam, com o
 * Shift o passo é quatro vezes maior; Home e End vão aos limites). `muda` sai a cada passo; `solta`, no fim, quando é
 * hora de guardar.
 *
 * `orientacao` é a da linha: `vertical` fica em pé e se puxa de lado (a largura); `horizontal` se puxa para cima e para
 * baixo (a altura). `sentido` diz para que lado a medida cresce (-1: puxando para a esquerda ou para cima). Com
 * `proporcao`, a medida é uma fração da caixa em volta (de 0 a 1), e não pixels. A `diagonal` é o canto de baixo, à
 * esquerda, de uma caixa presa no canto oposto: puxar para fora cresce o lado maior dela (as proporções são os `lados`).
 */
@Component({
  selector: 'app-divisoria',
  template: '<span class="divisoria-fio" aria-hidden="true"></span>',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'separator',
    tabindex: '0',
    class: 'divisoria',
    '[attr.aria-orientation]': "orientacao() === 'diagonal' ? null : orientacao()",
    '[class.diagonal]': "orientacao() === 'diagonal'",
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
      background: var(--hi, #f0bc31);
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
    /* a diagonal: um canto de marca-texto por fora da caixa, na ponta que se puxa */
    :host(.diagonal) {
      cursor: nesw-resize;
    }
    :host(.diagonal) .divisoria-fio {
      bottom: 4px;
      left: 4px;
      width: 16px;
      height: 16px;
      border: solid var(--hi, #f0bc31);
      border-width: 0 0 4px 4px;
      background: none;
      filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.7));
    }
    :host(.perto) .divisoria-fio,
    :host(:hover) .divisoria-fio,
    :host(.puxando) .divisoria-fio,
    :host(:focus-visible) .divisoria-fio {
      opacity: 1;
    }
    :host(:focus-visible) {
      box-shadow: 0 0 0 2px rgb(240 188 49 / 0.55);
    }
    @media (prefers-reduced-motion: reduce) {
      .divisoria-fio {
        transition: none;
      }
    }
  `,
})
export class Divisoria {
  readonly orientacao = input<'vertical' | 'horizontal' | 'diagonal'>('vertical');
  readonly lados = input<{ w: number; h: number }>({ w: 1, h: 1 });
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
  /** Já mudou alguma coisa neste puxão (voltar ao lugar também se guarda). */
  private moved = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.listenEsc(false));
  }

  /** O Esc no meio do puxão volta ao tamanho de antes (e não sai de onde a divisória mora). */
  private readonly esc = (e: KeyboardEvent): void => {
    const s = this.start;
    if (e.key !== 'Escape' || !s) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.last = s.value;
    if (this.moved) this.muda.emit(s.value);
    this.end(s.id);
  };

  private listenEsc(on: boolean): void {
    if (on) window.addEventListener('keydown', this.esc, true);
    else window.removeEventListener('keydown', this.esc, true);
  }

  protected shown(v: number): number {
    return Math.round(this.proporcao() ? v * 100 : v);
  }

  private clamp(v: number): number {
    return Math.min(this.max(), Math.max(this.min(), v));
  }

  private axis(e: PointerEvent): number {
    if (this.orientacao() === 'diagonal') {
      // o caminho da mão projetado na diagonal da caixa, medido no lado maior
      const { w, h } = this.lados();
      return ((e.clientY * h - e.clientX * w) * Math.max(w, h)) / (w * w + h * h);
    }
    return this.orientacao() === 'vertical' ? e.clientX : e.clientY;
  }

  protected down(e: PointerEvent): void {
    if (e.button !== 0) return;
    e.preventDefault();
    const box = this.host.parentElement;
    const size = box ? (this.orientacao() === 'vertical' ? box.clientWidth : box.clientHeight) : 1;
    this.start = { at: this.axis(e), value: this.valor(), size: Math.max(1, size), id: e.pointerId };
    this.last = this.valor();
    this.moved = false;
    this.pulling.set(true);
    this.listenEsc(true);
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
    this.moved = true;
    this.muda.emit(v);
  }

  protected up(e: PointerEvent): void {
    const s = this.start;
    if (!s || e.pointerId !== s.id) return;
    this.end(s.id);
  }

  private end(id: number): void {
    this.start = null;
    this.pulling.set(false);
    this.listenEsc(false);
    try {
      if (this.host.hasPointerCapture(id)) this.host.releasePointerCapture(id);
    } catch {
      /* já solto */
    }
    if (this.moved) this.solta.emit(this.last);
  }

  protected key(e: KeyboardEvent): void {
    const vertical = this.orientacao() === 'vertical';
    const diagonal = this.orientacao() === 'diagonal';
    const grow: Record<string, number> = diagonal ? { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 } : vertical ? { ArrowRight: 1, ArrowLeft: -1 } : { ArrowDown: 1, ArrowUp: -1 };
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
