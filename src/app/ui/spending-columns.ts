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
  /** Do que saiu, o investido; do que entrou, o resgate. */
  invested: number;
  redeemed: number;
  /** O que saiu (ou, só com entradas na tela, o que entrou). */
  value: number;
  /** A coluna inteira. */
  height: number;
  /** Os pedaços da coluna (em % dela), de baixo para cima: o investido, depois os fixos e as parcelas. */
  invest: number;
  base: number;
  /** Só com entradas na tela: o pedaço de cima, o resgate. */
  rescue: number;
  /**
   * Até onde chegou o que entrou (null sem entrada): `real` sem o resgate (o risco verde), `height` com ele (o
   * risco vermelho); e se cada um passa do alto do papel. Só o risco mais alto fica na frente da coluna.
   */
  came: { real: number; realOver: boolean; height: number; over: boolean } | null;
  /** Nenhum lançamento no mês. */
  empty: boolean;
  /** Onde a dica fica: começando na coluna (à esquerda), no meio, ou terminando nela (à direita). */
  anchor: 'inicio' | 'meio' | 'fim';
}

/** Quanto do papel (%) vai até o topo da escala. */
const TOP = 94;
/** Até quantas vezes a maior coluna a escala cresce para caber o que entrou. */
const ROOM = 1.3;

/**
 * O mês a mês, dentro da peça do saldo: uma coluna rosa por mês, do tamanho do que saiu, todas na mesma escala,
 * no papel quadriculado (com os filtros ligados, o que passou por eles; só com entradas, o que entrou). Embaixo de
 * cada coluna, o rosa queimado é o que já estava marcado (fixos e parcelas). Atrás dela, uma faixa verde-clara até
 * onde chegou o que entrou: a coluna que passa da faixa gastou mais do que recebeu. Quem manda na escala é o que
 * saiu: uma entrada muito maior some no alto do papel, em vez de achatar os meses.
 *
 * Investir é dinheiro que sai, mas é bom; resgatar é dinheiro que entra, mas é ruim: o investido (`INVESTMENT`) é
 * o pé da coluna, em listras verdes, e os fixos e as parcelas ficam em cima dele; a faixa verde vai só até o que
 * entrou de verdade, e o resgate (`REDEMPTION`) a continua nas mesmas listras, em vermelho. Só o risco mais alto
 * fica na frente da coluna, tracejado (o vermelho do resgate, ou o verde sem ele); com resgate, o verde passa por
 * trás dela, cheio. A coluna que passa do risco verde gastou mais do que recebeu; abaixo do vermelho, foi o resgate
 * que cobriu.
 *
 * Os números ficam numa linha embaixo, alinhados, com o mês em cima: nada escrito por cima das colunas. Na vista
 * de vários meses, também um fio da média e o saldo de cada mês; na de um mês, a peça é pequena (`compact`).
 * Passar o mouse (ou o foco) mostra o resto; tocar abre o mês.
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
        @if (hasInvested()) {
          <span><span class="amostra investido"></span>investido</span>
        }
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
      @if (hasRedeemed()) {
        <span><span class="amostra resgate" [class.cheia]="incomes()"></span>resgate</span>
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
          @if (c.came; as came) {
            @if (came.real) {
              <span class="faixa" [class.alem]="came.realOver" [style.height.%]="came.real" aria-hidden="true"></span>
            }
            <!-- o resgate continua a faixa, por cima do que entrou de verdade -->
            @if (c.redeemed && !came.realOver) {
              <span class="faixa faixa-resgate" [class.alem]="came.over" [style.bottom.%]="came.real" [style.height.%]="came.height - came.real" aria-hidden="true"></span>
            }
          }
          @if (c.value) {
            <span class="barra" [class.entrada]="incomes()" [style.height.%]="c.height" aria-hidden="true">
              @if (c.rescue) {
                <span class="parte-resgate" [style.height.%]="c.rescue"></span>
              }
              <span class="base" [style.height.%]="c.base"></span>
              @if (c.invest) {
                <span class="parte-investida" [style.height.%]="c.invest"></span>
              }
            </span>
          }
          @if (c.came; as came) {
            @if (came.real && !came.realOver) {
              <!-- o risco mais alto fica na frente, tracejado; o de baixo passa por trás da coluna -->
              <span class="chegou" [class.atras]="c.redeemed && !came.over" [style.bottom.%]="came.real" aria-hidden="true"></span>
            }
            @if (c.redeemed && !came.over) {
              <span class="chegou risco-resgate" [style.bottom.%]="came.height" aria-hidden="true"></span>
            }
          }
        </button>
      }
      @if (over(); as c) {
        <span class="dica" [attr.data-ancora]="c.anchor" [style.left.%]="((c.anchor === 'inicio' ? hovered()! : c.anchor === 'fim' ? hovered()! + 1 : hovered()! + 0.5) / columns().length) * 100">
          <!-- o que saiu está escrito embaixo de cada coluna -->
          <b>{{ c.short }}</b> entrou {{ brl(c.income) }}
          @if (c.redeemed) {
            · resgate {{ brl(c.redeemed) }}
          }
          @if (c.invested) {
            · investido {{ brl(c.invested) }}
          }
          · saldo {{ brl(c.balance) }}
        </span>
      }
    </div>
    <div class="pe" [style.--n]="columns().length" [class.muitos]="columns().length > 6" aria-hidden="true">
      @for (c of columns(); track c.month) {
        <span class="mes" [class.aberta]="c.month === month()">
          <span class="mes-nome">{{ c.short }}</span>
          <span class="valor">{{ c.value ? whole(c.value) : '—' }}</span>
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
      /* o gasto em rosa: claro no que foi uma vez, queimado (bem mais escuro) nos fixos e parcelas */
      --uma-vez: #f1c2bb;
      --marcado: #d8968f;
      /* o risco do que entrou: um verde mais fundo que o da tinta, para aparecer sobre o rosa queimado */
      --risco-entrou: #0a5a32;
      /* o investido (sai, mas é bom) em listras verdes grossas e calmas; o resgate (entra, mas é ruim) nas mesmas
         listras, em vermelho: o desenho os separa do resto mesmo sem ver a cor */
      --listras-investido: #{gk.hachura(#7cc596, #a6dab8, 5px, 11px, -45deg)};
      --listras-resgate: #{gk.hachura(rgb(200 90 82 / 0.45), rgb(200 90 82 / 0.08), 3px, 8px, -45deg)};
      /* só com entradas, o resgate é o alto da coluna verde: as listras num papel que cobre a coluna */
      --parte-resgate: #{gk.hachura(rgb(200 90 82 / 0.45), #f6e1dd, 3px, 8px, -45deg)};
      display: block;
      margin-top: 18px;
      padding-top: 12px;
      border-top: 1.5px dashed rgb(21 21 21 / 0.16);
      container: colunas / inline-size;
    }
    .legenda {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 14px;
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
      background: var(--uma-vez);

      &.marcado {
        background: var(--marcado);
      }
      &.entrada {
        background: var(--tinta-entrada);
      }
      &.entrou {
        border-top: 2px dashed var(--risco-entrou);
        background: rgb(13 107 60 / 0.13);
      }
      &.investido {
        background: var(--listras-investido);
      }
      &.resgate {
        border-top: 2px dashed var(--tinta-resgate);
        background: var(--listras-resgate);
      }
      /* só com entradas, o resgate é o alto da coluna: a amostra é como ele */
      &.resgate.cheia {
        border: 0;
        background: var(--parte-resgate);
      }
      &.media-amostra {
        width: 14px;
        height: 0;
        border-top: 1.5px dashed rgb(21 21 21 / 0.55);
        background: none;
      }
    }

    /* o papel quadriculado, com uma coluna por mês */
    .papel {
      @include gk.papel-grafico;
      position: relative;
      display: grid;
      grid-template-columns: repeat(var(--n), minmax(0, 1fr));
      height: 220px;
      border-bottom: 1.5px solid rgb(21 21 21 / 0.4);
      border-radius: 2px 2px 0 0;
    }
    @container colunas (max-width: 420px) {
      .papel {
        height: 170px;
      }
    }
    :host(.pequena) .papel {
      height: 156px;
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
    }
    /* a coluna rosa, presa no pé do papel; o pedaço de baixo, o marcado, colado no de cima. Fica entre os dois
       riscos do que entrou: o de baixo passa por trás dela, o de cima por cima */
    .barra {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      width: min(52%, 44px);
      min-height: 3px;
      border-radius: 2px 2px 0 0;
      background-color: var(--uma-vez);
      overflow: hidden;
    }
    .barra.entrada {
      background-color: var(--tinta-entrada);
    }
    .base {
      width: 100%;
      background-color: var(--marcado);
    }
    .parte-investida,
    .parte-resgate {
      flex: none;
      width: 100%;
    }
    .parte-investida {
      background: var(--listras-investido);
    }
    /* só com entradas: o resgate é o alto da coluna verde */
    .parte-resgate {
      /* a coluna empilha do pé: a margem empurra o resgate para o alto dela */
      margin-bottom: auto;
      background: var(--parte-resgate);
    }
    /* o que entrou: a faixa verde-clara atrás da coluna e o risco de tinta onde ele chegou (a coluna que passa do
       risco gastou mais do que recebeu) */
    .faixa,
    .chegou {
      position: absolute;
      bottom: 0;
      left: 50%;
      width: min(78%, 66px);
      translate: -50% 0;
      pointer-events: none;
    }
    /* o risco mais alto: tracejado, na frente da coluna */
    .chegou {
      z-index: 2;
      border-top: 2.5px dashed var(--risco-entrou);
      translate: -50% 1px;
    }
    /* com o resgate em cima, o risco verde passa por trás da coluna, cheio (só as pontas aparecem) */
    .chegou.atras {
      z-index: 0;
      border-top-style: solid;
    }
    .risco-resgate {
      border-top-color: var(--tinta-resgate);
    }
    .faixa {
      background: rgb(13 107 60 / 0.1);

      /* passa do alto do papel: some nele, sem o risco */
      &.alem {
        background: linear-gradient(to top, rgb(13 107 60 / 0.1) 75%, rgb(13 107 60 / 0));
      }
    }
    /* o resgate: as listras vermelhas, logo acima do que entrou de verdade */
    .faixa-resgate {
      background: var(--listras-resgate);

      &.alem {
        mask-image: linear-gradient(to top, #000 75%, transparent);
      }
    }
    /* a média de todos os meses: um fio de lápis de ponta a ponta */
    .media {
      position: absolute;
      z-index: 3;
      left: 0;
      right: 0;
      height: 0;
      border-top: 1.5px dashed rgb(21 21 21 / 0.45);
      pointer-events: none;
    }
    /* a dica fica em cima do papel (por cima da legenda): os números e as colunas continuam à vista */
    .dica {
      @include gk.dica;
      z-index: 4;
      bottom: calc(100% + 4px);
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

    /* embaixo, numa linha só: o mês, o que saiu nele e, em vários meses, o saldo */
    .pe {
      display: grid;
      grid-template-columns: repeat(var(--n), minmax(0, 1fr));
      margin-top: 6px;
    }
    .mes {
      display: grid;
      justify-items: center;
      gap: 2px;
      min-width: 0;
      @include gk.eixo-nome;
      font-size: 0.78rem;

      .valor {
        @include gk.valor;
        font-size: 0.94rem;
        letter-spacing: 0;
        color: var(--ink);
      }
      /* o mês aberto: o nome em tinta cheia, sublinhado (sem mancha no papel) */
      &.aberta {
        color: var(--ink);

        .mes-nome {
          font-weight: 800;
          box-shadow: 0 2px 0 var(--ink);
        }
        .valor {
          font-weight: 800;
        }
      }
      small {
        @include gk.valor;
        font-size: 0.74rem;
        letter-spacing: 0;
        text-transform: none;
        color: var(--ink-2);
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
      .pe.muitos .mes .valor {
        font-size: 0.78rem;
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
  protected readonly hasOnce = computed(() => this.months().some((m) => m.spent > m.planned + m.invested));
  protected readonly hasIncome = computed(() => this.months().some((m) => m.income > 0));
  protected readonly hasInvested = computed(() => this.months().some((m) => m.invested > 0));
  protected readonly hasRedeemed = computed(() => this.months().some((m) => m.redeemed > 0));

  /** O alto da escala: a maior saída, com lugar para as entradas até `ROOM` vezes ela. */
  private readonly max = computed(() => {
    const income = Math.max(1, ...this.months().map((m) => m.income));
    const spent = Math.max(0, ...this.months().map((m) => m.spent));
    return spent ? Math.max(spent, Math.min(income, spent * ROOM)) : income;
  });

  private at(cents: number): number {
    return (cents / this.max()) * TOP;
  }

  /** "5.836": redondo e sem o R$ (a linha toda é de dinheiro). */
  protected whole(cents: number): string {
    return brlShort(cents).replace(/R\$\s/, '');
  }

  protected readonly columns = computed<Column[]>(() => {
    const ms = this.months();
    const year = Number(this.month().slice(0, 4));
    const incomes = this.incomes();
    const valueOf = (m: PeriodMonth) => (incomes ? m.income : m.spent);
    return ms.map((m, i) => {
      return {
        month: m.month,
        // doze meses: o mês sem o ano (o nome do período já diz os anos)
        short: ms.length > 6 ? monthShort(m.month) : monthShort(m.month, year),
        label:
          `${monthLabel(m.month)}: saiu ${brl(m.spent)}` +
          (m.invested ? `, investido ${brl(m.invested)}` : '') +
          `, entrou ${brl(m.income)}` +
          (m.redeemed ? `, resgate ${brl(m.redeemed)}` : '') +
          `, saldo ${brl(m.balance)}. Abrir o mês`,
        spent: m.spent,
        value: valueOf(m),
        income: m.income,
        balance: m.balance,
        invested: m.invested,
        redeemed: m.redeemed,
        height: this.at(valueOf(m)),
        invest: m.spent ? Math.min(100, (m.invested / m.spent) * 100) : 0,
        base: m.spent ? Math.min(100, (m.planned / m.spent) * 100) : 0,
        rescue: incomes && m.income ? Math.min(100, (m.redeemed / m.income) * 100) : 0,
        came:
          m.income && !incomes
            ? {
                real: Math.min(100, this.at(m.income - m.redeemed)),
                realOver: m.income - m.redeemed > this.max(),
                height: Math.min(100, this.at(m.income)),
                over: m.income > this.max(),
              }
            : null,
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
    return value ? this.at(value) : null;
  });
}
