import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { forecast, monthlyInvestment, parseSaved, rate, rateAt, rateText, savedMonths, savedTotals, scaleTicks } from '../core/guardado';
import { brl, brlShort, moneyShort, monthLabel, monthShort, plainMoney, shiftMonth } from '../core/spending';
import { MonthRange, periodLabel } from '../core/spending-period';
import { SpendingStore } from '../core/spending-store';
import { ICON, IconModule } from './icons';
import { CurvePoint, SpendingCurve } from './spending-curve';
import { ForecastBar, SpendingForecast } from './spending-forecast';

/** Os prazos da previsão, em meses, todos à vista. */
const HORIZONS = [
  { n: 6, label: '6 meses' },
  { n: 12, label: '1 ano' },
  { n: 24, label: '2 anos' },
  { n: 60, label: '5 anos' },
  { n: 120, label: '10 anos' },
] as const;

/**
 * O Guardado, na Visão geral: por alto, quanto dinheiro a pessoa tem investido (core/guardado.ts). Responde, nesta
 * ordem: quanto tenho (o número de hoje, a taxa, que fica salva, e quanto ela põe sozinha na próxima virada), como
 * cheguei aqui (a curva dos meses do filtro, nas listras do investido, com os acertos em pontinhos e, embaixo, o que
 * entrou, saiu e rendeu neles) e aonde vou chegar (uma coluna por prazo, ui/spending-forecast.ts). Um botão só, o
 * Ajustar, que abre a engrenagem (a taxa e o valor de verdade), e uma lacuna para brincar de "e se": quanto pôr por
 * mês. Tudo é estimativa, e o "≈" diz isso.
 *
 * É o saldo do livro inteiro: os filtros da fita não mudam nada nele, e por isso ele não tem o "Relativo ao filtrado"
 * das outras peças (filtrar por Comida não tem o que dizer sobre ele). O intervalo de meses, sim.
 */
@Component({
  selector: 'app-spending-saved',
  imports: [IconModule, SpendingCurve, SpendingForecast],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="tinta-pequena ajustar" title="Quanto rende e quanto tem de verdade" (click)="adjust.emit()">
      <lucide-icon [img]="EditIcon" [size]="14" aria-hidden="true" />
      Ajustar
    </button>
    <div class="conta">
      <h2 class="saldo">
        <span class="saldo-nome">Guardado</span>
        <span class="numero">≈ {{ brlShort(now()) }}</span>
      </h2>
      <p class="contas alto">
        @if (rateNow(); as r) {
          <span>Rende <b>{{ rateText(r) }}% ao mês</b></span>
          @if (nextYield(); as y) {
            <span>Em {{ nextDay() }} <b class="entrou">+ {{ brlShort(y) }}</b></span>
          }
        } @else {
          <button type="button" class="tinta-link" (click)="adjust.emit()">Pôr quanto rende ao mês</button>
        }
      </p>
    </div>

    <div class="partes" [class.so-uma]="!past()">
      @if (past(); as p) {
        <section class="parte">
          <h3 class="nome">{{ p.name }}</h3>
          <app-spending-curve [points]="p.points" [filled]="true" [marks]="p.marks" [scale]="p.scale" [axis]="p.axis" [pickable]="p.points.length - 1" [label]="p.label" [ends]="['', '']" (pick)="open(p.months[$event])" />
          <p class="contas pe">
            @for (t of p.totals; track t.name) {
              <span>{{ t.name }} <b [class.entrou]="t.good">{{ t.value }}</b></span>
            }
          </p>
        </section>
      }
      <section class="parte">
        <h3 class="nome">
          <!-- a lacuna: o valor sublinhado a lápis; tocar nele escreve outro -->
          <label class="lacuna">
            <span>Pondo R$</span>
            <input #aporte type="text" inputmode="decimal" autocomplete="off" placeholder="0" title="Quanto pôr por mês" aria-label="Quanto pôr por mês, em reais, na previsão" [value]="monthlyText()" [style.width.ch]="width()" (input)="typed(aporte)" (change)="setMonthly(aporte)" (keydown.enter)="setMonthly(aporte)" (focus)="aporte.select()" />
            <span>por mês</span>
          </label>
        </h3>
        <app-spending-forecast [bars]="bars()" />
        <p class="contas pe legenda" aria-hidden="true">
          <span><span class="amostra posto"></span>posto</span>
          @if (rateNow()) {
            <span><span class="amostra"></span>rendeu</span>
          }
        </p>
      </section>
    </div>
  `,
  styles: `
    @use 'spending-kit' as gk;

    :host {
      @include gk.peca;
      display: block;
      padding: 14px 16px 14px;
      container: guardado / inline-size;
      --papel-altura: 170px;
      --curva-altura: 170px;
    }
    .saldo {
      @include gk.saldo;
    }
    .saldo-nome {
      @include gk.peca-titulo;
    }
    .numero {
      @include gk.numero;
    }
    .contas {
      @include gk.contas;
    }
    .tinta-pequena {
      @include gk.tinta-pequena;
    }
    /* no canto, ao lado do nome da peça */
    .ajustar {
      position: absolute;
      top: 5px;
      right: 8px;
      z-index: 1;

      @media (pointer: coarse) {
        top: 0;
      }
    }
    /* sem taxa: o convite, no lugar dela */
    .tinta-link {
      padding: 4px 0;
      border: 0;
      background: none;
      color: var(--ink);
      font: inherit;
      letter-spacing: inherit;
      text-transform: inherit;
      text-decoration: underline dotted 2px rgb(21 21 21 / 0.45);
      text-underline-offset: 4px;
      cursor: pointer;

      &:hover {
        text-decoration-color: var(--ink);
      }
      &:focus-visible {
        outline: 2.5px solid var(--ink);
        outline-offset: 2px;
      }
    }

    /* o que houve e o que vem: lado a lado, com os papéis na mesma linha */
    .partes {
      display: grid;
      gap: 22px;
      margin-top: 16px;
      padding-top: 14px;
      border-top: 1.5px dashed rgb(21 21 21 / 0.16);
    }
    .parte {
      min-width: 0;
    }
    .nome {
      display: flex;
      align-items: flex-end;
      min-height: 30px;
      margin: 0 0 8px;
      font-family: var(--f-label);
      font-weight: 800;
      font-size: 0.98rem;
      letter-spacing: 0.02em;
      line-height: 1.15;
      color: var(--ink);
    }
    app-spending-curve {
      --curva-margem: 0;
    }
    .lacuna {
      display: inline-flex;
      align-items: baseline;
      gap: 5px;
      cursor: text;

      input {
        @include gk.valor;
        min-width: 2.4ch;
        max-width: 12ch;
        padding: 2px 1px 1px;
        border: 0;
        border-bottom: 2px dotted rgb(21 21 21 / 0.5);
        border-radius: 2px 2px 0 0;
        background: linear-gradient(rgb(255 218 66 / 0.38) 0 0) bottom / 100% 24px no-repeat;
        color: inherit;
        font-size: 1.06rem;
        font-weight: 800;
        line-height: 1.1;
        text-align: center;

        &:hover {
          border-bottom-color: var(--ink);
        }
        &:focus-visible {
          border-bottom: 2px solid var(--ink);
          outline: 0;
          background-image: linear-gradient(rgb(255 218 66 / 0.8) 0 0);
        }
        @media (pointer: coarse) {
          /* 16px: o iOS não dá zoom ao tocar */
          min-height: 40px;
          font-size: 1.1rem;
        }
      }
    }
    .pe {
      margin-top: 10px;
      gap: 2px 18px;
      font-size: 0.8rem;
    }
    .legenda > span {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.78rem;
      letter-spacing: 0.08em;
    }
    .amostra {
      width: 10px;
      height: 10px;
      background: var(--tinta-entrada);

      &.posto {
        background: gk.$listras-investido;
      }
    }

    @container guardado (min-width: 640px) {
      .conta {
        display: flex;
        flex-wrap: wrap;
        align-items: last baseline;
        justify-content: space-between;
        gap: 2px 24px;
      }
      .partes:not(.so-uma) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 28px;
      }
    }
  `,
})
export class SpendingSaved {
  private readonly store = inject(SpendingStore);

  /** Os meses da Visão geral, e o de hoje. */
  readonly range = input.required<MonthRange>();
  readonly today = input.required<string>();
  /** Tocar num mês da curva abre o mês. */
  readonly go = output<string>();
  /** Ajustar: a engrenagem, na parte Guardado. */
  readonly adjust = output<void>();

  protected readonly EditIcon = ICON.editar;
  protected readonly brlShort = brlShort;
  protected readonly rateText = rateText;

  // ── Quanto tenho ──
  private readonly months = computed(() => savedMonths(this.store.entries(), this.store.acertos(), this.store.taxas(), this.today()));
  protected readonly now = computed(() => this.months().at(-1)?.value ?? 0);
  private readonly nextMonth = computed(() => shiftMonth(this.today(), 1));
  /** A taxa da próxima virada, e quanto ela põe. */
  protected readonly rateNow = computed(() => rateAt(this.store.taxas(), this.nextMonth()));
  protected readonly nextYield = computed(() => Math.round(this.now() * rate(this.rateNow())));
  protected readonly nextDay = computed(() => `1º de ${monthShort(this.nextMonth())}`);

  // ── Como cheguei aqui ──
  protected readonly past = computed(() => {
    const { from, to } = this.range();
    const all = this.months();
    const inside = all.filter((m) => m.month >= from && m.month <= to);
    if (!inside.length) return null;
    const year = Number(this.today().slice(0, 4));
    // a curva sai de como o mês de antes fechou; sem ele, um mês sozinho sai do zero
    const before = all[all.indexOf(inside[0]) - 1];
    const points: CurvePoint[] = inside.map((m) => ({
      value: m.value,
      label: monthLabel(m.month),
      rows: [
        { name: 'Guardado', value: `≈ ${brlShort(m.value)}` },
        ...(m.invested ? [{ name: 'Investiu', value: brl(m.invested) }] : []),
        ...(m.redeemed ? [{ name: 'Resgate', value: brl(m.redeemed) }] : []),
        ...(m.yielded ? [{ name: 'Rendeu', value: `≈ ${brlShort(m.yielded)}` }] : []),
        ...(m.acerto ? [{ name: `Acerto, dia ${Number(m.acerto.day.slice(8))}`, value: brl(m.acerto.amount) }] : []),
      ],
    }));
    const opened = before || inside.length === 1;
    if (opened) {
      const month = shiftMonth(inside[0].month, -1);
      points.unshift({ value: before?.value ?? 0, label: monthLabel(month), rows: [{ name: 'Guardado', value: `≈ ${brlShort(before?.value ?? 0)}` }] });
    }
    // tudo em zero: a curva não teria o que desenhar
    if (points.every((p) => !p.value)) return null;
    const lead = opened ? 1 : 0;
    const t = savedTotals(inside);
    const label = periodLabel({ from: inside[0].month, to: inside.at(-1)!.month });
    const name = label[0].toLocaleUpperCase('pt-BR') + label.slice(1);
    // os nomes dos meses embaixo, até sete, sem encostar um no outro
    const step = Math.ceil(inside.length / 7);
    return {
      name,
      points,
      // a ponta de antes só se abre se é um mês de verdade do livro
      months: [...(opened ? [before?.month ?? null] : []), ...inside.map((m) => m.month)],
      marks: inside.flatMap((m, i) => (m.acerto ? [i + lead] : [])),
      scale: scaleTicks(Math.max(...points.map((p) => p.value))).map((value) => ({ value, label: moneyShort(value) })),
      axis: inside.flatMap((m, i) => ((inside.length - 1 - i) % step === 0 ? [{ i: i + lead, label: monthShort(m.month, year) }] : [])),
      totals: [
        ...(t.invested || !(t.redeemed || t.yielded || t.adjusted) ? [{ name: 'Investiu', value: brlShort(t.invested), good: false }] : []),
        ...(t.redeemed ? [{ name: 'Resgate', value: brlShort(t.redeemed), good: false }] : []),
        ...(t.yielded ? [{ name: 'Rendeu', value: `≈ ${brlShort(t.yielded)}`, good: true }] : []),
        ...(t.adjusted ? [{ name: 'Acertos', value: (t.adjusted > 0 ? '+ ' : '− ') + brlShort(Math.abs(t.adjusted)), good: false }] : []),
      ],
      label: `Guardado, ${label}: terminou em cerca de ${brlShort(inside.at(-1)!.value)}.`,
    };
  });

  protected open(month: string | null): void {
    if (month) this.go.emit(month);
  }

  // ── Aonde vou chegar ──
  /** O aporte da previsão: o escolhido, ou o que o livro já investe todo mês. */
  private readonly monthly = computed(() => this.store.guardado()?.aporte ?? monthlyInvestment(this.store.entries(), this.today()));
  protected readonly bars = computed<ForecastBar[]>(() => {
    const months = forecast(this.now(), this.rateNow(), this.monthly(), this.today(), HORIZONS.at(-1)!.n);
    return [
      { label: 'Hoje', long: monthLabel(this.today()), value: this.now(), put: this.now(), yielded: 0 },
      ...HORIZONS.map((h) => {
        const m = months[h.n - 1];
        return { label: h.label, long: monthLabel(m.month), value: m.value, put: m.aportado, yielded: m.rendeu };
      }),
    ];
  });

  /** "1.000": sem os centavos, quando não há. */
  protected readonly monthlyText = computed(() => {
    const v = this.monthly();
    return v % 100 ? plainMoney(v) : brlShort(v).replace(/R\$\s/, '');
  });
  protected readonly width = computed(() => this.monthlyText().length + 1);

  /** A lacuna cresce com o que se escreve nela. */
  protected typed(el: HTMLInputElement): void {
    el.style.width = `${Math.max(2, el.value.length) + 1}ch`;
  }

  /** Vazio volta ao que o livro investe todo mês; zero é não pôr nada; o que não dá para ler não vale. */
  protected setMonthly(el: HTMLInputElement): void {
    const raw = el.value.trim();
    const aporte = parseSaved(raw);
    if (!raw) this.store.setAporte(null);
    else if (aporte !== null) this.store.setAporte(aporte);
    el.value = this.monthlyText();
    this.typed(el);
  }
}
