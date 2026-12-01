import { ChangeDetectionStrategy, Component, ElementRef, Injector, computed, inject, input, output, signal } from '@angular/core';
import { MONTHS_LONG, MONTHS_SHORT } from '../core/dates';
import { shiftMonth } from '../core/spending';
import { MonthRange, PRESETS, Preset, orderedRange, rangeLength } from '../core/spending-period';
import { plural } from '../core/text';
import { focusAfterRender } from './focus';

/**
 * O planner da Visão geral dos Gastos: quais meses ver. Uma linha por ano, com os doze meses à vista, do primeiro com
 * lançamento ao fim do ano que vem, e o intervalo numa passada de marca-texto. Arrasta-se de um mês a outro, ou
 * toca-se no primeiro e depois no último (o mesmo duas vezes: só ele); Esc desiste do começo. Em cima, os prontos, que
 * rolam com o tempo. Vale na hora, na cartela que abre embaixo da pasta (a do Filtrar).
 */
@Component({
  selector: 'app-spending-planner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'region', 'aria-label': 'Quais meses ver', '(keydown.escape)': 'escape($event)', '(document:pointerup)': 'release()', '(document:pointercancel)': 'cancel()' },
  template: `
    <span class="fita fita-l" aria-hidden="true"></span>
    <span class="fita fita-r" aria-hidden="true"></span>

    <div class="prontos" role="group" aria-label="Intervalos prontos">
      @for (p of presets; track p.id) {
        <button type="button" class="pronto" [attr.aria-pressed]="preset() === p.id" (click)="pickPreset(p.id)">{{ p.label }}</button>
      }
      <p class="conta" aria-live="polite">{{ start() ? 'Agora, o último mês' : count() }}</p>
    </div>

    <div class="anos" (pointermove)="move($event)" (pointerleave)="leave()" (keydown)="onKey($event)">
      @for (y of years(); track y.year) {
        <div class="ano" role="group" [attr.aria-label]="y.year">
          <span class="ano-nome" aria-hidden="true">{{ y.year }}</span>
          @for (m of y.months; track m.month) {
            <button
              type="button"
              class="mes"
              [attr.data-mes]="m.month"
              [class.dentro]="m.inside"
              [class.primeiro]="m.first"
              [class.ultimo]="m.last"
              [class.agora]="m.month === now()"
              [class.vem]="m.month > now()"
              [disabled]="m.month < first()"
              [attr.aria-pressed]="m.inside"
              [attr.aria-label]="m.label"
              [attr.tabindex]="m.month === stop() ? 0 : -1"
              (pointerdown)="press(m.month, $event)"
              (click)="$event.detail === 0 && choose(m.month)"
            >
              <span>{{ m.short }}</span>
            </button>
          }
        </div>
      }
    </div>
  `,
  styles: `
    @use 'paper-kit' as kit;
    @use 'spending-kit' as gk;

    :host {
      @include kit.cartela;
      padding: 20px 28px 22px;
      container: planner / inline-size;
    }
    @include kit.cartela-fitas('.fita-l', '.fita-r');

    .prontos {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px;
      margin: 0 -8px 12px;
    }
    .pronto {
      @include gk.tinta-pequena;
    }
    .conta {
      margin: 0 8px 0 auto;
      font-family: var(--f-hand);
      font-size: 1.08rem;
      line-height: 1.2;
      color: var(--ink-2);
    }

    .anos {
      display: grid;
      gap: 4px;
      /* o dedo que arrasta de lado pinta; o que arrasta para cima rola a página */
      touch-action: pan-y;
      user-select: none;
    }
    .ano {
      display: grid;
      grid-template-columns: 3.4em repeat(12, minmax(0, 1fr));
      align-items: center;
    }
    .ano-nome {
      @include gk.eixo-nome;
      font-size: 0.84rem;
      font-variant-numeric: tabular-nums;
    }
    .mes {
      position: relative;
      min-height: 38px;
      padding: 0;
      border: 0;
      background: none;
      color: var(--ink);
      font-family: var(--f-label);
      font-weight: 700;
      font-size: 0.92rem;
      letter-spacing: 0.04em;
      line-height: 1;
      text-transform: uppercase;
      cursor: pointer;

      &:hover:not(:disabled, .dentro) {
        background: rgb(21 21 21 / 0.07);
        border-radius: 4px;
      }
      &:focus-visible {
        z-index: 1;
        outline: 2.5px solid var(--ink);
        outline-offset: -2px;
        border-radius: 4px;
      }
      &:disabled {
        color: rgb(21 21 21 / 0.28);
        cursor: default;
      }
      /* os que vêm são previstos */
      &.vem {
        font-weight: 500;
        color: var(--ink-2);
      }
      /* o mês de hoje: sublinhado, como no mês a mês */
      &.agora span {
        box-shadow: 0 2px 0 var(--ink);
        font-weight: 800;
      }
    }
    /* o intervalo: uma passada de marca-texto, sem emenda de um mês para o outro */
    .dentro {
      background: var(--hi);
      color: var(--ink);

      &.vem {
        color: var(--ink);
      }
      &.primeiro {
        border-radius: 8px 0 0 5px;
      }
      &.ultimo {
        border-radius: 0 5px 8px 0;
      }
      &.primeiro.ultimo {
        border-radius: 8px 5px;
      }
    }

    /* no celular, seis meses por linha, com o ano em cima */
    @container planner (max-width: 520px) {
      .ano {
        grid-template-columns: repeat(6, minmax(0, 1fr));
      }
      .ano-nome {
        grid-column: 1 / -1;
        padding: 6px 0 2px;
      }
      .mes {
        min-height: 44px;
      }
      .conta {
        flex-basis: 100%;
        margin: 4px 8px 0;
      }
    }
  `,
})
export class SpendingPlanner {
  /** O intervalo que está valendo. */
  readonly range = input.required<MonthRange>();
  /** O pronto que está valendo (null: escolhido à mão). */
  readonly preset = input<Preset | null>(null);
  /** O primeiro mês que se pode ver, e o de hoje. */
  readonly first = input.required<string>();
  readonly now = input.required<string>();
  readonly choosePreset = output<Preset>();
  readonly chooseRange = output<MonthRange>();
  readonly done = output<void>();

  protected readonly presets = PRESETS;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  /** O mês em que o intervalo começou a ser escolhido (null: nenhum), e até onde o mouse (ou o foco) foi. */
  protected readonly start = signal<string | null>(null);
  private readonly reach = signal<string | null>(null);
  /** O botão está apertado, e foi este aperto que começou o intervalo. */
  private holding = false;
  private fresh = false;

  /** O que está pintado: o que se está escolhendo ou o que vale. */
  private readonly painted = computed(() => {
    const s = this.start();
    return s ? orderedRange(s, this.reach() ?? s) : this.range();
  });
  /** Quantos meses (o pronto já diz o dele). */
  protected readonly count = computed(() => (this.preset() ? '' : plural(rangeLength(this.range()), 'mês', 'meses')));
  /** O mês em que o Tab para: o foco de agora ou o fim do intervalo. */
  private readonly focused = signal<string | null>(null);
  protected readonly stop = computed(() => this.focused() ?? this.range().to);

  private readonly lastYear = computed(() => Math.max(Number(this.now().slice(0, 4)) + 1, Number(this.range().to.slice(0, 4))));
  protected readonly years = computed(() => {
    const { from, to } = this.painted();
    const years: { year: number; months: { month: string; short: string; label: string; inside: boolean; first: boolean; last: boolean }[] }[] = [];
    for (let year = Number(this.first().slice(0, 4)); year <= this.lastYear(); year++) {
      const months = MONTHS_SHORT.map((short, i) => {
        const month = `${year}-${String(i + 1).padStart(2, '0')}`;
        return { month, short, label: `${MONTHS_LONG[i]} de ${year}`, inside: month >= from && month <= to, first: month === from, last: month === to };
      });
      years.push({ year, months });
    }
    return years;
  });

  protected pickPreset(id: Preset): void {
    this.start.set(null);
    this.focused.set(null);
    this.choosePreset.emit(id);
  }

  private monthAt(e: PointerEvent): string | null {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLButtonElement>('button[data-mes]');
    return el && !el.disabled && this.host.contains(el) ? el.dataset['mes']! : null;
  }

  protected press(month: string, e: PointerEvent): void {
    if (e.button) return;
    this.holding = true;
    this.fresh = this.start() === null;
    if (this.fresh) this.start.set(month);
    this.reach.set(month);
  }

  protected move(e: PointerEvent): void {
    if (!this.start()) return;
    const m = this.monthAt(e);
    if (m) this.reach.set(m);
  }

  /** O mouse saiu sem segurar: sobra só o mês em que começou. */
  protected leave(): void {
    if (this.start() && !this.holding) this.reach.set(this.start());
  }

  protected release(): void {
    if (!this.holding) return;
    this.holding = false;
    // o primeiro toque, sem arrastar, espera o segundo
    if (this.fresh && this.reach() === this.start()) return;
    this.finish();
  }

  /** O dedo virou rolagem: o começo que este toque marcou não vale. */
  protected cancel(): void {
    if (!this.holding) return;
    this.holding = false;
    if (this.fresh) this.start.set(null);
  }

  /** Enter ou Espaço num mês (ou o toque do leitor de tela). */
  protected choose(month: string): void {
    this.reach.set(month);
    if (this.start()) this.finish();
    else this.start.set(month);
  }

  private finish(): void {
    const s = this.start();
    const r = this.reach();
    this.start.set(null);
    this.focused.set(null);
    if (s && r) this.chooseRange.emit(orderedRange(s, r));
  }

  protected escape(e: Event): void {
    e.stopPropagation();
    if (this.start()) this.start.set(null);
    else this.done.emit();
  }

  /** As setas andam pelos meses (↑ e ↓, um ano), Home e End vão ao primeiro e ao último. */
  protected onKey(e: KeyboardEvent): void {
    const at = (e.target as HTMLElement).closest<HTMLElement>('[data-mes]')?.dataset['mes'];
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -12, ArrowDown: 12 }[e.key];
    const last = `${this.lastYear()}-12`;
    const to = e.key === 'Home' ? this.first() : e.key === 'End' ? last : at && by ? shiftMonth(at, by) : null;
    if (!to) return;
    // a página tem as dela (trocar de mês)
    e.preventDefault();
    e.stopPropagation();
    const next = to < this.first() ? this.first() : to > last ? last : to;
    this.focused.set(next);
    if (this.start()) this.reach.set(next);
    focusAfterRender(this.injector, () => this.host.querySelector<HTMLElement>(`[data-mes="${next}"]`));
  }
}
