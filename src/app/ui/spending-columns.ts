import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { brl, brlShort, monthLabel, monthShort } from '../core/spending';
import { PeriodMonth } from '../core/spending-period';

/** Uma coluna, já medida (alturas em % do papel). */
interface Column {
  month: string;
  short: string;
  label: string;
  spent: number;
  income: number;
  balance: number;
  /** A coluna inteira (o que saiu). */
  height: number;
  /** O pedaço de baixo: os fixos e as parcelas, ou a categoria escolhida. */
  base: number;
  /** Onde chegou o que entrou (null sem entrada). */
  tick: number | null;
  /** O valor escrito em cima da coluna (só nas que cabem e nas que importam). */
  showValue: boolean;
  /** O valor da coluna: o que saiu ou, só com entradas na tela, o que entrou. */
  value: number;
  /** Nenhum lançamento no mês. */
  empty: boolean;
  /** Onde a dica fica: começando na coluna (à esquerda), no meio, ou terminando nela (à direita). */
  anchor: 'inicio' | 'meio' | 'fim';
}

/**
 * O mês a mês, dentro da peça do saldo: uma coluna de papel kraft por mês, do tamanho do que saiu, todas
 * na mesma escala, no papel quadriculado (com os filtros ligados, o que passou por eles; só com entradas, o que
 * entrou). Embaixo de cada coluna, o mais escuro é o que já estava marcado (fixos e parcelas). Um risco de caneta
 * vermelha onde chegou o que entrou no mês (a coluna que passa do risco gastou mais do que recebeu). Na
 * vista de vários meses, também um fio da média e, embaixo, o saldo de cada mês; na de um mês, a peça é
 * pequena (`compact`), sem os dois. Passar o mouse (ou o foco) mostra os números; tocar abre o mês.
 */
@Component({
  selector: 'app-spending-columns',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.pequena]': 'compact()' },
  template: `
    <h3 class="sr-only">Mês a mês</h3>
    <p class="legenda" aria-hidden="true">
      @if (incomes()) {
        <span><span class="amostra entrada"></span>entrou</span>
      } @else {
        @if (hasPlanned()) {
          <span><span class="amostra marcado"></span>fixos e parcelas</span>
        }
        @if (hasOnce()) {
          <span><span class="amostra kraft"></span>uma vez</span>
        }
        @if (hasIncome()) {
          <span><span class="amostra entrou"></span>entrou</span>
        }
      }
      @if (avg()) {
        <span><span class="amostra media-amostra"></span>média</span>
      }
    </p>

    <div class="papel" [style.--n]="columns().length" (pointerleave)="hovered.set(null)">
      @if (avg(); as at) {
        <span class="media" [style.bottom.%]="at" aria-hidden="true"></span>
      }
      @for (c of columns(); track c.month; let i = $index) {
        <button
          type="button"
          class="coluna"
          [class.aberta]="c.month === month()"
          [attr.aria-label]="c.label"
          (pointerenter)="hovered.set(i)"
          (focus)="hovered.set(i)"
          (blur)="hovered.set(null)"
          (click)="go.emit(c.month)"
        >
          <span class="barra" [class.entrada]="incomes()" [style.height.%]="c.height" aria-hidden="true">
            @if (c.showValue && c.value) {
              <span class="valor">{{ brlShort(c.value) }}</span>
            }
            <span class="base" [style.height.%]="c.base" [class.vazia]="!c.base"></span>
          </span>
          @if (c.tick !== null) {
            <span class="risco" [style.bottom.%]="c.tick" aria-hidden="true"></span>
          }
        </button>
      }
      @if (over(); as c) {
        <span class="dica" [attr.data-ancora]="c.anchor" [style.left.%]="((c.anchor === 'inicio' ? hovered()! : c.anchor === 'fim' ? hovered()! + 1 : hovered()! + 0.5) / columns().length) * 100">
          <!-- na pequena, o que saiu já está em cima de cada coluna -->
          <b>{{ c.short }}</b> @if (!compact()) { saiu {{ brl(c.spent) }} · } entrou {{ brl(c.income) }} · saldo {{ brl(c.balance) }}
        </span>
      }
    </div>
    <div class="pe" [style.--n]="columns().length" [class.muitos]="columns().length > 6" aria-hidden="true">
      @for (c of columns(); track c.month) {
        <span class="mes" [class.aberta]="c.month === month()">
          {{ c.short }}
          <!-- só com saídas (ou só com entradas), o saldo repetiria a coluna -->
          @if (!compact() && hasIncome() && !incomes()) {
            <small [class.negativo]="c.balance < 0" [class.positivo]="c.balance > 0">{{ c.empty ? '—' : (c.balance > 0 ? '+' : '') + brlShort(c.balance) }}</small>
          }
        </span>
      }
    </div>
  `,
  styles: `
    @use 'spending-kit' as gk;

    :host {
      --focus: var(--ink);
      display: block;
      margin-top: 18px;
      padding-top: 12px;
      border-top: 1.5px dashed rgb(21 21 21 / 0.16);
      container: colunas / inline-size;
    }
    .legenda {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 12px;
      margin: 0 0 8px;
      @include gk.eixo-nome;

      > span {
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }
    }
    .amostra {
      width: 10px;
      height: 10px;
      border-radius: 2px;
      background: #c9a878;

      &.marcado {
        background: #8a6a2f;
      }
      &.entrada {
        background: var(--tinta-entrada);
      }
      &.entrou,
      &.media-amostra {
        width: 12px;
        height: 0;
        border-top: 2px solid var(--red-deep);
        border-radius: 0;
        background: none;
      }
      &.media-amostra {
        border-top: 1px solid rgb(21 21 21 / 0.6);
      }
    }

    /* o papel quadriculado, com uma coluna por mês */
    .papel {
      @include gk.papel-grafico;
      position: relative;
      display: grid;
      grid-template-columns: repeat(var(--n), minmax(0, 1fr));
      height: 190px;
      padding: 0 4px;
    }
    @container colunas (max-width: 420px) {
      .papel {
        height: 150px;
      }
    }
    :host(.pequena) .papel {
      height: 116px;
    }
    .coluna {
      position: relative;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      min-width: 0;
      height: 100%;
      padding: 0;
      border: 0;
      background: none;
      cursor: pointer;

      &:hover,
      &:focus-visible {
        background: rgb(21 21 21 / 0.05);
      }
      &:focus-visible {
        outline: 2.5px solid var(--ink);
        outline-offset: -2px;
      }
      &.aberta {
        background: rgb(255 218 66 / 0.32);
      }
    }
    /* a coluna de kraft, presa no pé do papel; o pedaço de baixo, o marcado (ou a categoria) */
    .barra {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      width: min(64%, 46px);
      min-height: 1px;
      border-radius: 4px 4px 0 0;
      background-color: #c9a878;
      background-image: var(--paper-grain);
      background-blend-mode: multiply;
      box-shadow: 0 1px 1px rgb(0 0 0 / 0.25);
    }
    .barra.entrada {
      background-color: var(--tinta-entrada);
    }
    .base {
      width: 100%;
      background-color: #8a6a2f;
      border-top: 2px solid #fbfcf6;
      border-radius: 0;

      &.vazia {
        border-top: 0;
      }
    }
    .valor {
      position: absolute;
      bottom: calc(100% + 3px);
      left: 50%;
      translate: -50% 0;
      @include gk.valor;
      padding: 0 2px;
      border-radius: 2px;
      background: rgb(251 252 246 / 0.88);
      font-size: 0.74rem;
      color: var(--ink);
    }
    /* o que entrou: um risco de caneta vermelha atravessando a coluna */
    .risco {
      position: absolute;
      left: 14%;
      right: 14%;
      height: 0;
      border-top: 2px solid var(--red-deep);
      pointer-events: none;
    }
    /* a média de todos os meses: um fio de lápis de ponta a ponta, com o valor na ponta */
    .media {
      position: absolute;
      left: 0;
      right: 0;
      height: 0;
      border-top: 1px solid rgb(21 21 21 / 0.45);
      pointer-events: none;
    }
    /* a dica fica dentro do papel, no alto (não cobre a legenda) */
    .dica {
      @include gk.dica;
      top: 6px;
      width: max-content;
      max-width: 100%;
      white-space: normal;
      translate: -50% 0;

      &[data-ancora='inicio'] {
        translate: 0 0;
      }
      &[data-ancora='fim'] {
        translate: -100% 0;
      }
    }

    /* embaixo: o mês e o saldo dele */
    .pe {
      display: grid;
      grid-template-columns: repeat(var(--n), minmax(0, 1fr));
      margin-top: 4px;
      padding: 0 4px;
    }
    .mes {
      display: grid;
      justify-items: center;
      gap: 1px;
      min-width: 0;
      @include gk.eixo-nome;

      &.aberta {
        color: var(--ink);
      }
      small {
        @include gk.valor;
        font-size: 0.68rem;
        letter-spacing: 0;
        text-transform: none;
        color: var(--ink-2);
        overflow: hidden;
        max-width: 100%;
        text-overflow: clip;
      }
      .positivo {
        color: var(--tinta-entrada);
      }
      .negativo {
        color: var(--red-deep);
      }
    }
    /* doze meses no celular: o saldo só na dica */
    @container colunas (max-width: 520px) {
      .pe.muitos small {
        display: none;
      }
    }
  `,
})
export class SpendingColumns {
  readonly months = input.required<PeriodMonth[]>();
  /** O mês aberto (o último do período). */
  readonly month = input.required<string>();
  /** O que saiu em média por mês (o fio). */
  readonly average = input<number | null>(null);
  /** Pequena, na vista de um mês: sem a média e sem o saldo de cada mês. */
  readonly compact = input(false);
  readonly go = output<string>();

  protected readonly brl = brl;
  protected readonly brlShort = brlShort;
  protected readonly hovered = signal<number | null>(null);

  /** Só há entradas na tela (o filtro tirou o que saiu): as colunas são o que entrou. */
  protected readonly incomes = computed(() => this.hasIncome() && this.months().every((m) => !m.spent));
  protected readonly hasPlanned = computed(() => this.months().some((m) => m.planned > 0));
  protected readonly hasOnce = computed(() => this.months().some((m) => m.spent > m.planned));
  protected readonly hasIncome = computed(() => this.months().some((m) => m.income > 0));

  /** Até onde do papel (%) vai a maior coluna: o valor escrito em cima dela cabe na folga. */
  private readonly scale = computed(() => (this.compact() ? 80 : 86));
  private readonly max = computed(() => Math.max(1, ...this.months().map((m) => Math.max(m.spent, m.income))));

  protected readonly columns = computed<Column[]>(() => {
    const ms = this.months();
    const max = this.max();
    const year = Number(this.month().slice(0, 4));
    const incomes = this.incomes();
    const valueOf = (m: PeriodMonth) => (incomes ? m.income : m.spent);
    const most = ms.reduce((a, m) => Math.max(a, valueOf(m)), 0);
    // poucos meses: todos com o valor; doze: só o maior e o aberto
    const all = ms.length <= 6;
    return ms.map((m, i) => {
      return {
        month: m.month,
        // doze meses: o mês sem o ano (o nome do período já diz os anos)
        short: ms.length > 6 ? monthShort(m.month) : monthShort(m.month, year),
        label: `${monthLabel(m.month)}: saiu ${brl(m.spent)}, entrou ${brl(m.income)}, saldo ${brl(m.balance)}. Abrir o mês`,
        spent: m.spent,
        value: valueOf(m),
        income: m.income,
        balance: m.balance,
        height: (valueOf(m) / max) * this.scale(),
        base: m.spent ? Math.min(100, (m.planned / m.spent) * 100) : 0,
        tick: m.income && !incomes ? (m.income / max) * this.scale() : null,
        showValue: all || valueOf(m) === most || m.month === this.month(),
        empty: !m.rows.length,
        anchor: i < ms.length / 3 ? 'inicio' : i >= (ms.length * 2) / 3 ? 'fim' : 'meio',
      };
    });
  });

  /** A coluna debaixo do mouse (ou do foco), se ela ainda existe: trocar de mês pode deixar menos colunas. */
  protected readonly over = computed(() => this.columns()[this.hovered() ?? -1] ?? null);

  /** Onde fica no papel a média do que saiu. */
  protected readonly avg = computed(() => {
    const value = this.average();
    return value ? (value / this.max()) * this.scale() : null;
  });
}
