import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { MONTHS_SHORT } from '../core/dates';
import { DayBalance, brl, brlShort } from '../core/spending';

/**
 * O saldo, do mês ou de vários meses: o número (negativo em vermelho e sublinhado duas vezes, como no fim de
 * uma conta), quanto entrou e saiu e o terceiro número que a vista der (quanto ainda dá por dia, a média por
 * mês). Num mês, o saldo dia a dia: uma linha de caneta sobre o papel quadriculado, vermelha onde passa do
 * zero para baixo, com o eixo do mês inteiro e "hoje" onde ela para. Embaixo, o que quem usa puser dentro: as
 * colunas do mês a mês.
 */
@Component({
  selector: 'app-spending-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let t = totals();
    <div class="conta">
      <h2 class="saldo">
        <span class="saldo-nome">{{ name() }}</span>
        <span class="numero" [class.negativo]="t.balance < 0">{{ brl(t.balance) }}</span>
      </h2>
      <p class="contas">
        <span>Entrou <b class="entrou">{{ brl(t.income) }}</b></span>
        <span>Saiu <b>{{ brl(t.spent) }}</b></span>
        @if (extra(); as x) {
          <span>{{ x.name }} <b>{{ x.value }}</b></span>
        }
      </p>
    </div>

    @if (chart(); as c) {
      <figure class="grafico" [attr.aria-label]="c.label">
        <div class="plot" (pointermove)="hover($event, c.points.length)" (pointerleave)="hovered.set(null)">
          <svg viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <clipPath [attr.id]="ids.up"><rect x="0" y="0" width="300" [attr.height]="c.zero" /></clipPath>
              <clipPath [attr.id]="ids.down"><rect x="0" [attr.y]="c.zero" width="300" [attr.height]="80 - c.zero" /></clipPath>
            </defs>
            <line class="zero" x1="0" x2="300" [attr.y1]="c.zero" [attr.y2]="c.zero" />
            <path class="area-baixo" [attr.d]="c.area" [attr.clip-path]="'url(#' + ids.down + ')'" />
            <polyline class="linha" [attr.points]="c.line" [attr.clip-path]="'url(#' + ids.up + ')'" />
            <polyline class="linha baixo" [attr.points]="c.line" [attr.clip-path]="'url(#' + ids.down + ')'" />
            @if (over(); as h) {
              <line class="mira" [attr.x1]="c.xs[h.i]" [attr.x2]="c.xs[h.i]" y1="0" y2="80" />
            }
          </svg>
          <!-- onde a linha para (no mês de hoje): o dia de hoje -->
          @if (c.today !== null) {
            <span class="hoje" [class.sem-nome]="c.today > 86" [style.left.%]="c.today" aria-hidden="true"></span>
          }
          <!-- o ponto mais baixo, escrito no papel (no celular não há o passar do mouse) -->
          @if (c.low; as low) {
            <span class="baixo-nota" [style.left.%]="low.x" [style.top.%]="low.y" [class.direita]="low.x > 70" [class.acima]="low.y > 55" aria-hidden="true">
              {{ brlShort(low.balance) }} dia {{ low.day }}
            </span>
          }
          @if (over(); as h) {
            <span class="dica" [style.left.%]="(c.xs[h.i] / 300) * 100" [class.direita]="c.xs[h.i] > 200">
              <b>{{ c.points[h.i].day.slice(8) }} {{ monthShort() }}</b> {{ brl(c.points[h.i].balance) }}
            </span>
          }
        </div>
        <figcaption class="eixo" aria-hidden="true">
          <span>1 {{ monthShort() }}</span>
          <span>{{ c.lastDay }} {{ monthShort() }}</span>
        </figcaption>
      </figure>
    }
    <ng-content />
  `,
  styles: `
    @use 'spending-kit' as gk;

    :host {
      @include gk.peca;
      display: block;
      padding: 14px 16px 14px;
      container: saldo / inline-size;
    }

    .saldo {
      display: grid;
      justify-items: start;
      gap: 2px;
      margin: 0;
    }
    .saldo-nome {
      @include gk.peca-titulo;
    }
    /* o número impresso, grande; negativo em vermelho com o duplo sublinhado do fim de conta */
    .numero {
      font-family: var(--f-label);
      font-weight: 800;
      font-style: italic;
      font-size: 2.3rem;
      letter-spacing: -0.02em;
      line-height: 1.05;
      font-variant-numeric: tabular-nums;

      &.negativo {
        color: var(--red-deep);
        text-decoration: underline double 2px;
        text-underline-offset: 6px;
      }
    }

    /* peça larga (vários meses): as contas ao lado do número */
    @container saldo (min-width: 640px) {
      .conta {
        display: flex;
        flex-wrap: wrap;
        align-items: last baseline;
        justify-content: space-between;
        gap: 2px 24px;
      }
    }
    .contas {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 16px;
      margin: 8px 0 0;
      font-family: var(--f-label);
      font-weight: 700;
      font-size: 0.86rem;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--ink-2);

      b {
        @include gk.valor;
        margin-left: 3px;
        font-size: 1.02rem;
        letter-spacing: 0;
        color: var(--ink);
      }
      .entrou {
        color: var(--tinta-entrada);
      }
    }

    /* o gráfico no papel quadriculado */
    .grafico {
      margin: 12px 0 0;
    }
    .plot {
      @include gk.papel-grafico;
      position: relative;
      height: 80px;
      cursor: crosshair;
      touch-action: pan-y;

      svg {
        display: block;
        width: 100%;
        height: 100%;
        overflow: visible;
      }
    }
    .zero {
      stroke: rgb(21 21 21 / 0.45);
      stroke-width: 1;
      vector-effect: non-scaling-stroke;
    }
    .linha {
      fill: none;
      stroke: var(--ink);
      stroke-width: 2;
      stroke-linejoin: round;
      vector-effect: non-scaling-stroke;

      &.baixo {
        stroke: var(--red-deep);
      }
    }
    .area-baixo {
      fill: rgb(184 29 28 / 0.12);
    }
    .mira {
      stroke: rgb(21 21 21 / 0.4);
      stroke-width: 1;
      vector-effect: non-scaling-stroke;
    }
    /* hoje: um traço de lápis de cima a baixo, com "hoje" embaixo */
    .hoje {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 0;
      border-left: 1.5px solid rgb(21 21 21 / 0.35);

      /* na linha dos nomes do eixo (e sem o nome perto do fim do mês, onde o último dia já está escrito) */
      &.sem-nome::after {
        content: none;
      }
      &::after {
        content: 'hoje';
        position: absolute;
        bottom: -19px;
        left: 0;
        translate: -50% 0;
        font-family: var(--f-label);
        font-weight: 800;
        font-size: 0.66rem;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--ink);
      }
    }
    .baixo-nota {
      position: absolute;
      translate: -50% 4px;
      padding: 0 3px;
      border-radius: 2px;
      background: rgb(251 252 246 / 0.9);
      font-family: var(--f-label);
      font-weight: 700;
      font-size: 0.72rem;
      color: var(--red-deep);
      white-space: nowrap;
      pointer-events: none;
      font-variant-numeric: tabular-nums;

      &.direita {
        translate: -100% 4px;
      }
      /* perto do pé do papel, a nota fica em cima do ponto */
      &.acima {
        translate: -50% calc(-100% - 5px);
      }
      &.acima.direita {
        translate: -100% calc(-100% - 5px);
      }
    }
    .dica {
      @include gk.dica;
      top: -6px;
      translate: -50% -100%;

      &.direita {
        translate: -100% -100%;
      }
    }
    .eixo {
      display: flex;
      justify-content: space-between;
      margin-top: 4px;
      @include gk.eixo-nome;
    }
  `,
})
export class SpendingSummary {
  /** "Saldo do mês". */
  readonly name = input.required<string>();
  readonly totals = input.required<{ income: number; spent: number; balance: number }>();
  /** O terceiro número, já escrito ("Dá" "R$ 45/dia"). */
  readonly extra = input<{ name: string; value: string } | null>(null);
  /** O saldo dia a dia, na vista de um mês. */
  readonly days = input<DayBalance[]>([]);
  readonly month = input.required<string>();

  protected readonly brl = brl;
  protected readonly brlShort = brlShort;
  protected readonly hovered = signal<number | null>(null);
  private static seq = 0;
  protected readonly ids = { up: `gs-cima-${++SpendingSummary.seq}`, down: `gs-baixo-${SpendingSummary.seq}` };

  protected readonly monthShort = computed(() => MONTHS_SHORT[Number(this.month().slice(5, 7)) - 1]);
  private readonly lastDay = computed(() => new Date(Date.UTC(+this.month().slice(0, 4), +this.month().slice(5, 7), 0)).getUTCDate());

  /** O dia debaixo do mouse, se ele existe no mês aberto (trocar de mês pode deixar menos dias). */
  protected readonly over = computed(() => {
    const i = this.hovered();
    return i !== null && i < this.days().length ? { i } : null;
  });

  protected readonly chart = computed(() => {
    const points = this.days();
    if (points.length < 2 || points.every((p) => p.balance === 0)) return null;
    const values = points.map((p) => p.balance);
    const max = Math.max(0, ...values);
    const min = Math.min(0, ...values);
    const span = max - min || 1;
    const y = (v: number) => 6 + ((max - v) / span) * 68;
    // o eixo é o mês inteiro, mesmo no mês de hoje (a linha para em hoje)
    const last = this.lastDay();
    const xs = points.map((_, i) => (i / Math.max(1, last - 1)) * 300);
    const line = points.map((p, i) => `${xs[i].toFixed(1)},${y(p.balance).toFixed(1)}`).join(' ');
    const zero = y(0);
    const area = `M0,${zero} L${line.replace(/ /g, ' L')} L${xs[xs.length - 1].toFixed(1)},${zero} Z`;
    const lowest = points.reduce((a, b) => (b.balance < a.balance ? b : a));
    const lowIndex = points.indexOf(lowest);
    const end = points[points.length - 1];
    const stops = points.length < last;
    const label =
      `Saldo dia a dia${stops ? ` até hoje, dia ${points.length}` : ''}: termina em ${brl(end.balance)}` +
      (lowest.balance < 0 ? `, o mais baixo foi ${brl(lowest.balance)} no dia ${Number(lowest.day.slice(8))}` : '') +
      '.';
    return {
      points,
      xs,
      line,
      zero,
      area,
      label,
      lastDay: last,
      today: stops ? (xs[xs.length - 1] / 300) * 100 : null,
      // o último dia já é o saldo, escrito em cima
      low: lowest.balance < 0 && lowIndex < points.length - 1 ? { x: (xs[lowIndex] / 300) * 100, y: (y(lowest.balance) / 80) * 100, balance: lowest.balance, day: Number(lowest.day.slice(8)) } : null,
    };
  });

  protected hover(e: PointerEvent, n: number): void {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * (this.lastDay() - 1));
    this.hovered.set(Math.max(0, Math.min(n - 1, i)));
  }
}
