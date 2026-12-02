import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, TemplateRef, afterNextRender, computed, contentChild, effect, inject, input, signal, untracked } from '@angular/core';

/** Quantas fileiras montadas além das que aparecem, de cada lado. */
const SPARE = 2;

/**
 * Uma grade que rola sozinha e só monta o que está à vista (PLANO-ESTETICA-EM-MASSA.md): as miniaturas das marcadas,
 * que podem ser milhares. Todas as peças têm o mesmo tamanho, então a conta diz quais aparecem, sem vaga nem
 * observador para cada uma. `side`: uma fileira só, que corre para o lado (no celular).
 *
 * `<app-window-grid [items]="lista" [cell]="[115, 133]"><ng-template let-x let-i="index">…</ng-template></app-window-grid>`
 */
@Component({
  selector: 'app-window-grid',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(scroll)': 'onScroll()', '[class.de-lado]': 'side()' },
  template: `
    <div class="tudo" [style.width.px]="side() ? length() : null" [style.height.px]="side() ? cell()[1] : length()">
      @for (x of shown(); track x.index) {
        <div class="vaga" [style.width.px]="cell()[0]" [style.height.px]="cell()[1]" [style.left.px]="x.left" [style.top.px]="x.top" [attr.data-i]="x.index">
          <ng-container [ngTemplateOutlet]="tpl()" [ngTemplateOutletContext]="{ $implicit: x.item, index: x.index }" />
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      overflow: hidden auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: rgb(255 255 255 / 0.25) transparent;
    }
    :host(.de-lado) {
      overflow: auto hidden;
    }
    :host:focus-visible {
      outline: 3px solid var(--hi);
      outline-offset: 2px;
    }
    .tudo {
      position: relative;
    }
    .vaga {
      position: absolute;
    }
  `,
})
export class WindowGrid<T> {
  readonly items = input.required<readonly T[]>();
  /** A largura e a altura de cada vaga, com o vão dentro (px). */
  readonly cell = input.required<readonly [number, number]>();
  /** Uma fileira só, que corre para o lado. */
  readonly side = input(false);
  /** A que fica montada mesmo fora da vista (a escolhida: é por ela que o Tab entra na grade). */
  readonly keep = input<number | null>(null);

  protected readonly tpl = contentChild.required<TemplateRef<{ $implicit: T; index: number }>>(TemplateRef);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** O tamanho da janela e quanto ela rolou. */
  private readonly size = signal<readonly [number, number]>([0, 0]);
  private readonly at = signal(0);

  private readonly cols = computed(() => (this.side() ? 1 : Math.max(1, Math.floor(this.size()[0] / this.cell()[0]))));
  /** O passo na direção que rola. */
  private readonly step = computed(() => this.cell()[this.side() ? 0 : 1]);
  /** O comprimento de tudo. */
  protected readonly length = computed(() => Math.ceil(this.items().length / this.cols()) * this.step());
  /** As fileiras montadas (só muda quando a janela passa de uma fileira). */
  private readonly range = computed(
    () => {
      const view = this.size()[this.side() ? 0 : 1];
      const first = Math.max(0, Math.floor(this.at() / this.step()) - SPARE);
      const last = Math.ceil((this.at() + view) / this.step()) + SPARE;
      return [first, last] as const;
    },
    { equal: (a, b) => a[0] === b[0] && a[1] === b[1] },
  );
  protected readonly shown = computed(() => {
    const items = this.items();
    const cols = this.cols();
    const [w, h] = this.cell();
    const side = this.side();
    const [first, last] = this.range();
    // centradas na largura que sobra
    const pad = side ? 0 : Math.max(0, (this.size()[0] - Math.min(cols, items.length) * w) / 2);
    const out: { item: T; index: number; left: number; top: number }[] = [];
    if (!this.size()[0]) return out;
    const put = (index: number) => {
      const row = Math.floor(index / cols);
      out.push({ item: items[index], index, left: side ? row * w : pad + (index % cols) * w, top: side ? 0 : row * h });
    };
    const from = first * cols;
    const to = Math.min(items.length, last * cols);
    const keep = this.keep();
    const kept = keep !== null && keep >= 0 && keep < items.length;
    if (kept && keep < from) put(keep);
    for (let index = from; index < to; index++) put(index);
    if (kept && keep >= to) put(keep);
    return out;
  });

  constructor() {
    const ro = new ResizeObserver(() => this.measure());
    afterNextRender(() => {
      this.measure();
      ro.observe(this.el);
    });
    inject(DestroyRef).onDestroy(() => ro.disconnect());
    // outra lista, ou deitou: a rolagem de antes pode não valer mais
    effect(() => {
      this.items().length;
      this.side();
      untracked(() => this.onScroll());
    });
  }

  private measure(): void {
    this.size.set([this.el.clientWidth, this.el.clientHeight]);
    this.onScroll();
  }

  protected onScroll(): void {
    this.at.set(this.side() ? this.el.scrollLeft : this.el.scrollTop);
  }

  /** Rola até a peça `i` aparecer e põe o foco nela (as setas da grade, mesmo na que não estava montada). */
  focus(i: number): void {
    const row = Math.floor(i / this.cols());
    const start = row * this.step();
    const view = this.size()[this.side() ? 0 : 1];
    const key = this.side() ? 'scrollLeft' : 'scrollTop';
    if (start < this.el[key]) this.el[key] = start;
    else if (start + this.step() > this.el[key] + view) this.el[key] = start + this.step() - view;
    this.onScroll();
    setTimeout(() => this.el.querySelector<HTMLElement>(`.vaga[data-i="${i}"] button`)?.focus({ preventScroll: true }));
  }

  /** Quantas por fileira (as setas para cima e para baixo). */
  perRow(): number {
    return this.cols();
  }
}
