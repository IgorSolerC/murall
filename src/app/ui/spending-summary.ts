import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MONTHS_SHORT } from '../core/dates';
import { DayBalance, Flow, brl, brlShort } from '../core/spending';
import { PartPick, SpendingFilter, adds, isFiltered, isOn } from '../core/spending-filter';
import { FilteredMark } from './filtered-mark';
import { CurveNote, CurvePoint, SpendingCurve } from './spending-curve';

/**
 * O saldo, do mês ou de vários meses: o número (negativo em vermelho e sublinhado duas vezes, como no fim de
 * uma conta), quanto entrou e saiu e o terceiro número que a vista der (quanto ainda dá por dia, a média por
 * mês). Num mês, o saldo dia a dia: uma linha de caneta sobre o papel quadriculado, vermelha onde passa do
 * zero para baixo, com o eixo do mês inteiro e "hoje" onde ela para. Embaixo, o que quem usa puser dentro: as
 * colunas do mês a mês.
 */
@Component({
  selector: 'app-spending-summary',
  imports: [FilteredMark, SpendingCurve],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let t = totals();
    @if (filtered()) {
      <app-filtered-mark (clear)="clear.emit()" />
    }
    <div class="conta">
      <h2 class="saldo">
        <span class="saldo-nome">{{ only() === 'saida' ? 'Saiu' : only() === 'entrada' ? 'Entrou' : name() }}</span>
        <span class="numero" [class.negativo]="!only() && t.balance < 0" [class.entrou]="only() === 'entrada'">{{ brl(only() === 'saida' ? t.spent : only() === 'entrada' ? t.income : t.balance) }}</span>
      </h2>
      <p class="contas">
        @if (!only()) {
          <button type="button" class="total" [title]="hint" [attr.aria-pressed]="on('entrada')" (click)="pickFlow('entrada', $event)">Entrou <b class="entrou">{{ brl(t.income) }}</b></button>
          <button type="button" class="total" [title]="hint" [attr.aria-pressed]="on('saida')" (click)="pickFlow('saida', $event)">Saiu <b>{{ brl(t.spent) }}</b></button>
        } @else {
          <span><b class="parte">{{ partOf() }}</b> de <b>{{ brl(only() === 'saida' ? whole().spent : whole().income) }}</b></span>
        }
        @if (extra(); as x) {
          <span>{{ x.name }} <b>{{ x.value }}</b></span>
        }
      </p>
    </div>

    @if (chart(); as c) {
      <app-spending-curve [points]="c.points" [slots]="c.lastDay" [today]="c.today" [notes]="c.notes" [label]="c.label" [ends]="['1 ' + monthShort(), c.lastDay + ' ' + monthShort()]" />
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

    .total {
      margin: -2px -4px;
      padding: 2px 4px;
      border: 0;
      border-radius: 2px;
      background: none;
      color: inherit;
      font: inherit;
      letter-spacing: inherit;
      text-transform: inherit;
      user-select: none;
      cursor: pointer;

      &:hover {
        background: rgb(21 21 21 / 0.05);
      }
      &:focus-visible {
        outline: 2.5px solid var(--ink);
        outline-offset: -1px;
      }
      &[aria-pressed='true'] {
        background: rgb(255 218 66 / 0.38);
      }
      @media (pointer: coarse) {
        min-height: 36px;
      }
    }
    .contas .parte {
      margin-left: 0;
    }
    .numero.entrou {
      color: var(--tinta-entrada);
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
  readonly filter = input<SpendingFilter>({});
  /** Os totais sem os filtros ("12% de R$ 4.635,73"). */
  readonly whole = input<{ income: number; spent: number }>({ income: 0, spent: 0 });
  readonly pick = output<PartPick>();
  readonly clear = output<void>();

  protected readonly hint = 'Ver só isto · com Ctrl ou Shift, somar ao filtro';
  protected readonly filtered = computed(() => isFiltered(this.filter()));
  /** Filtrado, só sobrou o que saiu (ou o que entrou): o número é ele, e não um saldo que seria só a conta dele. */
  protected readonly only = computed<Flow | null>(() => {
    const { income, spent } = this.totals();
    return !this.filtered() || !income === !spent ? null : spent ? 'saida' : 'entrada';
  });
  /** A parte do que saiu (ou entrou) sem os filtros. */
  protected readonly partOf = computed(() => {
    const t = this.totals();
    const w = this.whole();
    const p = this.only() === 'saida' ? (t.spent / (w.spent || 1)) * 100 : (t.income / (w.income || 1)) * 100;
    return p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%`;
  });

  protected on(flow: Flow): boolean {
    return isOn(this.filter(), 'flow', [flow]);
  }

  protected pickFlow(flow: Flow, e: MouseEvent): void {
    this.pick.emit({ key: 'flow', values: [flow], add: adds(e) });
  }

  protected readonly brl = brl;

  protected readonly monthShort = computed(() => MONTHS_SHORT[Number(this.month().slice(5, 7)) - 1]);
  private readonly lastDay = computed(() => new Date(Date.UTC(+this.month().slice(0, 4), +this.month().slice(5, 7), 0)).getUTCDate());

  /** O saldo dia a dia, para a curva (ui/spending-curve.ts). */
  protected readonly chart = computed(() => {
    // só com saídas, a linha sobe: quanto já saiu até cada dia
    const days = this.only() === 'saida' ? this.days().map((d) => ({ ...d, balance: -d.balance })) : this.days();
    if (!days.length) return null;
    const points: CurvePoint[] = days.map((d) => ({ value: d.balance, label: `${d.day.slice(8)} ${this.monthShort()}`, tip: brl(d.balance) }));
    // o eixo é o mês inteiro, mesmo no mês de hoje (a linha para em hoje)
    const lastDay = this.lastDay();
    const stops = days.length < lastDay;
    const lowest = days.reduce((a, b) => (b.balance < a.balance ? b : a));
    const lowIndex = days.indexOf(lowest);
    const label =
      `${this.only() === 'saida' ? 'O que saiu' : this.only() === 'entrada' ? 'O que entrou' : 'Saldo'} dia a dia${stops ? ` até hoje, dia ${days.length}` : ''}: termina em ${brl(days[days.length - 1].balance)}` +
      (lowest.balance < 0 ? `, o mais baixo foi ${brl(lowest.balance)} no dia ${Number(lowest.day.slice(8))}` : '') +
      '.';
    // o ponto mais baixo (o último dia já é o saldo, escrito em cima)
    const notes: CurveNote[] = lowest.balance < 0 && lowIndex < days.length - 1 ? [{ i: lowIndex, text: `${brlShort(lowest.balance)} dia ${Number(lowest.day.slice(8))}` }] : [];
    return { points, lastDay, today: stops ? days.length - 1 : null, notes, label };
  });
}
