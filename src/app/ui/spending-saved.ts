import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { forecast, monthlyInvestment, parseRate, parseSaved, rate, rateText, savedMonths, yearly } from '../core/guardado';
import { brl, brlShort, moneyInput, monthLabel, monthShort, monthsBetween } from '../core/spending';
import { SpendingStore } from '../core/spending-store';
import { readText, writeText } from '../core/storage';
import { ICON, IconModule } from './icons';
import { CurvePoint, SpendingCurve } from './spending-curve';

/** Até onde a previsão vai, em meses; a escolha fica neste aparelho. */
const HORIZONS = [
  { n: 6, label: '6 meses' },
  { n: 12, label: '1 ano' },
  { n: 24, label: '2 anos' },
  { n: 60, label: '5 anos' },
  { n: 120, label: '10 anos' },
] as const;
const HORIZON_KEY = 'meu-mural:gastos-horizonte:v1';
const DEFAULT_HORIZON = HORIZONS[3];

/**
 * O Guardado: por alto, quanto dinheiro a pessoa tem investido e quanto vai ter (core/guardado.ts). O número de hoje
 * (ou, com um mês que ainda vem aberto, o previsto para ele), a curva mês a mês (até hoje, cheia e com as listras do
 * investido embaixo; dali em diante, a previsão tracejada; os acertos são pontinhos na linha) e, embaixo, a taxa, o
 * aporte de todo mês e até onde prever. Tudo é estimativa, e o "≈" diz isso.
 *
 * É o saldo do livro inteiro: os filtros não mudam nada nele, e por isso ele não tem o "Relativo ao filtrado" das
 * outras peças (filtrar por Comida não tem o que dizer sobre ele).
 */
@Component({
  selector: 'app-spending-saved',
  imports: [IconModule, SpendingCurve],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let h = head();
    <button type="button" class="tinta-pequena acertar" title="Dizer quanto tem de verdade" (click)="adjust.emit()">
      <lucide-icon [img]="EditIcon" [size]="14" aria-hidden="true" />
      Acertar
    </button>
    <div class="conta">
      <h2 class="saldo">
        <span class="saldo-nome">{{ h.name }}</span>
        <span class="numero">≈ {{ brlShort(h.value) }}</span>
      </h2>
      @if (h.yields) {
        <p class="contas">
          <span>Rende <b class="entrou">≈ {{ brlShort(h.yields) }}/mês</b></span>
        </p>
      }
    </div>

    @let c = curve();
    <app-spending-curve [points]="c.points" [ahead]="c.now" [today]="c.now" [marks]="c.marks" [pickable]="c.now" [label]="c.label" [ends]="c.ends" (pick)="go.emit(c.months[$event])" />

    <div class="ajustes">
      <label class="ajuste">
        <span>Rende</span>
        <span class="campo taxa"><input #taxa type="text" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Rendimento ao mês, em %" [value]="rateValue()" (change)="setRate(taxa)" /></span>
        <span>% ao mês</span>
        @if (config()?.taxa; as t) {
          <span class="ano">≈ {{ yearText(t) }}% ao ano</span>
        }
      </label>
      <label class="ajuste">
        <span aria-hidden="true">+</span>
        <span class="campo aporte">
          <span class="rs" aria-hidden="true">R$</span>
          <input #aporte type="text" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Quanto pôr todo mês, na previsão" [value]="monthlyValue()" (change)="setMonthly(aporte)" />
        </span>
        <span>por mês</span>
      </label>
    </div>

    <div class="horizontes" role="group" aria-label="Até onde prever">
      @for (o of horizons; track o.n) {
        <button type="button" class="tinta-pequena" [attr.aria-pressed]="horizon().n === o.n" (click)="setHorizon(o)">{{ o.label }}</button>
      }
    </div>

    @let e = end();
    <p class="contas fim">
      <span>Em {{ horizon().label }} <b>≈ {{ brlShort(e.value) }}</b></span>
      @if (e.rendeu) {
        <span>Aportado <b>{{ brlShort(e.aportado) }}</b></span>
        <span>Rendeu <b class="entrou">{{ brlShort(e.rendeu) }}</b></span>
      }
    </p>
  `,
  styles: `
    @use 'spending-kit' as gk;
    @use 'paper-kit' as kit;

    :host {
      @include gk.peca;
      display: block;
      padding: 14px 16px 12px;
      container: guardado / inline-size;
      --curva-altura: 120px;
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

    /* a taxa e o aporte, como se lê: "Rende 1 % ao mês", "+ R$ 500 por mês" */
    .ajustes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 26px;
      margin-top: 14px;
    }
    .ajuste {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 7px;
      @include gk.eixo-nome;
      font-size: 0.82rem;
      letter-spacing: 0.06em;
    }
    .campo {
      @include kit.campo;
      min-height: 36px;
      padding: 0 4px 0 8px;

      input {
        @include gk.valor;
        height: 34px;
        font-size: 1rem;
        text-align: right;
        padding: 0 4px 5px 0;
      }
      @media (pointer: coarse) {
        min-height: 44px;

        input {
          height: 42px;
        }
      }
    }
    .taxa {
      width: 64px;
    }
    .aporte {
      width: 128px;
    }
    .rs {
      color: var(--ink-2);
    }
    .ano {
      color: var(--ink);
      font-variant-numeric: tabular-nums;
    }
    .horizontes {
      display: flex;
      flex-wrap: wrap;
      gap: 2px;
      margin: 8px -8px 0;
    }
    .tinta-pequena {
      @include gk.tinta-pequena;
    }
    /* no canto, ao lado do nome da peça (na largura, o Rende fica embaixo dele) */
    .acertar {
      position: absolute;
      top: 5px;
      right: 8px;
      z-index: 1;

      @media (pointer: coarse) {
        top: 0;
      }
    }
    .fim {
      margin-top: 6px;
      padding-top: 9px;
      border-top: 1.5px dashed rgb(21 21 21 / 0.16);
      gap: 6px 24px;

      /* o nome em cima do valor: os três cabem lado a lado numa coluna */
      span {
        display: grid;
      }
      b {
        margin-left: 0;
      }
    }

    /* peça larga (vários meses): as contas ao lado do número, e a curva mais alta */
    @container guardado (min-width: 640px) {
      .conta {
        display: flex;
        flex-wrap: wrap;
        align-items: last baseline;
        justify-content: space-between;
        gap: 2px 24px;
      }
      app-spending-curve {
        --curva-altura: 170px;
      }
    }
  `,
})
export class SpendingSaved {
  private readonly store = inject(SpendingStore);

  /** O mês aberto, e o de hoje. */
  readonly month = input.required<string>();
  readonly today = input.required<string>();
  /** Tocar num mês que já aconteceu abre o mês. */
  readonly go = output<string>();
  /** Acertar: a engrenagem, na parte Guardado. */
  readonly adjust = output<void>();

  protected readonly EditIcon = ICON.editar;

  protected readonly brlShort = brlShort;
  protected readonly horizons = HORIZONS;
  protected readonly config = this.store.guardado;

  // ── As contas ──
  private readonly past = computed(() => savedMonths(this.store.entries(), this.store.acertos(), this.config()?.taxa, this.today()));
  private readonly now = computed(() => this.past().at(-1)?.value ?? 0);
  /** O aporte da previsão: o escolhido, ou o que o livro já investe todo mês. */
  private readonly monthly = computed(() => this.config()?.aporte ?? monthlyInvestment(this.store.entries(), this.today()));
  private readonly next = computed(() => forecast(this.now(), this.config()?.taxa, this.monthly(), this.today(), this.horizon().n));

  protected readonly horizon = signal(HORIZONS.find((h) => String(h.n) === readText(HORIZON_KEY)) ?? DEFAULT_HORIZON);
  /** O fim da previsão: quanto haveria, quanto disso foi posto e quanto rendeu. */
  protected readonly end = computed(() => this.next().at(-1)!);

  /** O número: o de hoje ou, com um mês que ainda vem aberto, o previsto para ele. */
  protected readonly head = computed(() => {
    const ahead = monthsBetween(this.today(), this.month());
    const taxa = this.config()?.taxa;
    const value = ahead > 0 ? forecast(this.now(), taxa, this.monthly(), this.today(), ahead).at(-1)!.value : this.now();
    return { name: ahead > 0 ? `Guardado previsto · ${monthShort(this.month(), Number(this.today().slice(0, 4)))}` : 'Guardado', value, yields: Math.round(value * rate(taxa)) };
  });

  protected readonly curve = computed(() => {
    const start = this.store.startMonth(this.today() + '-01');
    const shown = this.past().filter((m) => !start || m.month >= start);
    // nada até hoje (o primeiro investimento ainda vem): a curva sai do zero de hoje
    const past = shown.length ? shown : [{ month: this.today(), value: 0, invested: 0, redeemed: 0 }];
    const name = (m: string) => monthLabel(m);
    const points: CurvePoint[] = [
      ...past.map((m) => ({
        value: m.value,
        label: name(m.month),
        rows: [
          { name: 'Guardado', value: `≈ ${brlShort(m.value)}` },
          ...(m.invested ? [{ name: 'Investiu', value: brl(m.invested) }] : []),
          ...(m.redeemed ? [{ name: 'Resgate', value: brl(m.redeemed) }] : []),
          ...('acerto' in m && m.acerto ? [{ name: `Acerto, dia ${Number(m.acerto.day.slice(8))}`, value: brl(m.acerto.amount) }] : []),
        ],
      })),
      ...this.next().map((m) => ({
        value: m.value,
        label: name(m.month),
        rows: [
          { name: 'Previsto', value: `≈ ${brlShort(m.value)}` },
          { name: 'Aportado', value: brlShort(m.aportado) },
          { name: 'Rendeu', value: brlShort(m.rendeu) },
        ],
      })),
    ];
    const now = past.length - 1;
    const year = Number(this.today().slice(0, 4));
    const short = (m: string) => monthShort(m, year);
    const end = this.end();
    return {
      points,
      months: past.map((m) => m.month),
      now,
      marks: past.flatMap((m, i) => ('acerto' in m && m.acerto ? [i] : [])),
      // com o hoje perto da beira, o nome dele fica no lugar do primeiro mês
      ends: [now / (points.length - 1) < 0.18 ? '' : short(past[0].month), short(end.month)] as const,
      label: `Guardado mês a mês, desde ${name(past[0].month)}: hoje, cerca de ${brlShort(this.now())}; previsto para ${name(end.month)}, cerca de ${brlShort(end.value)}.`,
    };
  });

  // ── Os botões ──
  protected readonly rateValue = computed(() => (this.config()?.taxa ? rateText(this.config()!.taxa!) : ''));
  protected readonly monthlyValue = computed(() => (this.monthly() ? moneyInput(this.monthly()) : this.config()?.aporte === 0 ? '0' : ''));

  /** Com uma casa só: 12,7% (o resto seria precisão demais para uma estimativa). */
  protected yearText(taxa: number): string {
    return (yearly(taxa) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  }

  /** O que não dá para ler não vale, e o campo volta ao que estava. */
  protected setRate(el: HTMLInputElement): void {
    const taxa = parseRate(el.value);
    if (taxa !== null) this.store.setGuardado({ taxa: taxa || null });
    el.value = this.rateValue();
  }

  /** Vazio volta ao que o livro investe todo mês; zero é não pôr nada. */
  protected setMonthly(el: HTMLInputElement): void {
    const raw = el.value.trim();
    const aporte = parseSaved(raw);
    if (!raw) this.store.setGuardado({ aporte: null });
    else if (aporte !== null) this.store.setGuardado({ aporte });
    el.value = this.monthlyValue();
  }

  protected setHorizon(h: (typeof HORIZONS)[number]): void {
    this.horizon.set(h);
    writeText(HORIZON_KEY, String(h.n));
  }
}
