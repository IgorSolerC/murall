import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { brl, brlShort, monthLabel, monthShort } from '../core/spending';
import { PeriodMonth } from '../core/spending-period';

/** Uma coluna, já medida (alturas em % do papel). */
interface Column {
  month: string;
  short: string;
  /** "setembro de 2026": o título da dica. */
  long: string;
  label: string;
  /** O que saiu, o que entrou e o saldo, como a engrenagem pede: sem investir e resgatar (à parte) ou com eles. */
  spent: number;
  income: number;
  /** O número embaixo da coluna: o saldo do mês. */
  balance: number;
  /** Do que saiu, o investido; do que entrou, o resgate. */
  invested: number;
  redeemed: number;
  /** O que saiu (ou, só com entradas na tela, o que entrou): a altura da coluna. */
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
 * Embaixo de cada coluna, um número só, alinhado, com o mês em cima: o saldo do mês (entrou menos saiu), em verde
 * ou vermelho e com o sinal. Com investir e resgatar à parte (o padrão da engrenagem), ele fica sem os dois; com os
 * totais 100% reais, com eles. A legenda tem duas linhas, Saídas e Entradas. Na vista de vários meses, também um
 * fio da média; na de um mês, a peça é pequena (`compact`). Passar o mouse (ou o foco, ou tocar no número) mostra a
 * conta do mês numa ficha: entrou, saiu e o saldo, com o investido e o resgate dentro (100% reais) ou embaixo, à
 * parte. Tocar na coluna abre o mês.
 */
@Component({
  selector: 'app-spending-columns',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.pequena]': 'compact()', '(document:pointerdown)': 'away($event)' },
  template: `
    <h3 class="sr-only">Mês a mês</h3>
    <!-- a legenda em duas linhas, cada uma com o nome na margem: o que saiu e o que entrou -->
    <div class="legenda" aria-hidden="true">
      @if (!incomes() && (hasInvested() || hasPlanned() || hasOnce() || avg())) {
        <p class="grupo">
          <span class="grupo-nome">Saídas</span>
          <span class="itens">
            @if (hasInvested()) {
              <span><span class="amostra investido"></span>investido</span>
            }
            @if (hasPlanned()) {
              <span><span class="amostra marcado"></span>fixos e parcelas</span>
            }
            @if (hasOnce()) {
              <span><span class="amostra kraft"></span>uma vez</span>
            }
            @if (avg()) {
              <span><span class="amostra media-amostra"></span>média</span>
            }
          </span>
        </p>
      }
      @if (hasIncome()) {
        <p class="grupo">
          <span class="grupo-nome">Entradas</span>
          <span class="itens">
            <!-- só com resgate, nada entrou de verdade: a faixa é toda vermelha -->
            @if (hasEarned()) {
              <span><span class="amostra" [class.entrada]="incomes()" [class.entrou]="!incomes()"></span>entrou</span>
            }
            @if (hasRedeemed()) {
              <span><span class="amostra resgate" [class.cheia]="incomes()"></span>resgate</span>
            }
          </span>
        </p>
      }
    </div>

    <div class="papel" [style.--n]="columns().length" (pointerleave)="hovered.set(null)">
      @if (avg(); as at) {
        <span class="media" [style.bottom.%]="at" aria-hidden="true"></span>
      }
      @for (c of columns(); track c.month; let i = $index) {
        <button
          type="button"
          class="coluna"
          [class.aberta]="c.month === month()"
          [class.apontada]="hovered() === i"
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
        <!-- a conta do mês numa ficha de tinta: os nomes de um lado, os valores alinhados do outro. Com os totais
             100% reais, o resgate e o investido estão dentro do que entrou e do que saiu (recuados embaixo deles);
             à parte, vêm depois do saldo, separados por um fio -->
        <span class="dica" [attr.data-ancora]="c.anchor" [style.left.%]="((c.anchor === 'inicio' ? hovered()! : c.anchor === 'fim' ? hovered()! + 1 : hovered()! + 0.5) / columns().length) * 100">
          <span class="dica-mes">{{ c.long }}</span>
          <span class="dica-conta">
            <span>Entrou</span><span class="num entrou">{{ brl(c.income) }}</span>
            @if (!apart() && c.redeemed) {
              <span class="dentro"><span class="amostra resgate"></span>resgate</span><span class="num dentro">{{ brl(c.redeemed) }}</span>
            }
            <span>Saiu</span><span class="num">{{ brl(c.spent) }}</span>
            @if (!apart() && c.invested) {
              <span class="dentro"><span class="amostra investido"></span>investido</span><span class="num dentro">{{ brl(c.invested) }}</span>
            }
            <span class="fio conta" aria-hidden="true"></span>
            <span class="saldo">Saldo</span><span class="num saldo" [class.positivo]="c.balance > 0" [class.negativo]="c.balance < 0">{{ signed(c.balance, brl) }}</span>
            @if (apart() && (c.invested || c.redeemed)) {
              <span class="fio" aria-hidden="true"></span>
              @if (c.invested) {
                <span><span class="amostra investido"></span>Investido</span><span class="num">{{ brl(c.invested) }}</span>
              }
              @if (c.redeemed) {
                <span><span class="amostra resgate"></span>Resgate</span><span class="num">{{ brl(c.redeemed) }}</span>
              }
            }
          </span>
        </span>
      }
    </div>
    <div class="pe" [style.--n]="columns().length" [class.muitos]="columns().length > 6" [class.denso]="dense()" [class.denso-demais]="columns().length > 36" aria-hidden="true">
      @for (c of columns(); track c.month; let i = $index) {
        <!-- o saldo do mês; passar o mouse (ou tocar) nele mostra a conta -->
        <span class="mes" [class.aberta]="c.month === month()" (pointerenter)="peek(i, $event)" (pointerleave)="unpeek($event)" (click)="tap(i)">
          <span class="mes-nome">{{ dense() ? c.short[0] : c.short }}</span>
          @if (dense()) {
            @if (yearShown(i, c.month)) {
              <span class="mes-ano">{{ c.month.slice(0, 4) }}</span>
            }
          } @else {
            <span class="valor" [class.positivo]="!c.empty && c.balance > 0" [class.negativo]="!c.empty && c.balance < 0">{{ c.empty ? '—' : signed(c.balance, whole) }}</span>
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
      --risco-entrou: #205928;
      /* o investido (sai, mas é bom) em listras verdes grossas e calmas; o resgate (entra, mas é ruim) nas mesmas
         listras, em vermelho: o desenho os separa do resto mesmo sem ver a cor */
      --listras-investido: #{gk.$listras-investido};
      --listras-resgate: #{gk.hachura(rgb(200 90 82 / 0.45), rgb(200 90 82 / 0.08), 3px, 8px, -45deg)};
      /* só com entradas, o resgate é o alto da coluna verde: as listras num papel que cobre a coluna */
      --parte-resgate: #{gk.hachura(rgb(200 90 82 / 0.45), #f6e1dd, 3px, 8px, -45deg)};
      display: block;
      margin-top: 18px;
      padding-top: 12px;
      border-top: 1.5px dashed rgb(21 21 21 / 0.16);
      container: colunas / inline-size;
    }
    /* duas linhas, Saídas e Entradas: os nomes numa coluna na margem, as amostras quebrando dentro da sua linha */
    .legenda {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr);
      gap: 5px 14px;
      margin: 0 0 10px;
    }
    .grupo {
      display: grid;
      grid-column: 1 / -1;
      grid-template-columns: subgrid;
      align-items: center;
      margin: 0;
    }
    /* o nome da linha em tinta cheia e sem caixa-alta: não se confunde com as amostras */
    .grupo-nome {
      font-family: var(--f-label);
      font-weight: 800;
      font-size: 0.8rem;
      letter-spacing: 0.03em;
      line-height: 1.1;
      color: var(--ink);
    }
    .itens {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 14px;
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
        background: oklch(from var(--tinta-entrada) l c h / 0.13);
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
      &.apontada,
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
      background: oklch(from var(--tinta-entrada) l c h / 0.1);

      /* passa do alto do papel: some nele, sem o risco */
      &.alem {
        background: linear-gradient(to top, oklch(from var(--tinta-entrada) l c h / 0.1) 75%, oklch(from var(--tinta-entrada) l c h / 0));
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
    /* a dica: uma ficha de tinta em cima do papel (por cima da legenda), com a conta do mês em duas colunas: os
       nomes à esquerda, os valores alinhados à direita. As colunas e os números continuam à vista embaixo dela */
    .dica {
      @include gk.dica;
      z-index: 4;
      bottom: calc(100% + 6px);
      @include gk.dica-ficha;
      translate: -50% 0;

      &[data-ancora='inicio'] {
        translate: 0 0;
      }
      &[data-ancora='fim'] {
        translate: -100% 0;
      }
    }
    .dica-mes {
      @include gk.dica-ficha-nome;
    }
    .dica-conta {
      @include gk.dica-ficha-conta;

      /* com os totais 100% reais: o resgate e o investido estão dentro do que entrou e do que saiu */
      .dentro {
        padding-left: 12px;
        font-size: 0.78rem;
        color: rgb(247 244 236 / 0.72);
      }
      .num.dentro {
        padding-left: 0;
      }
      .entrou {
        color: #a8dbaa;
      }
      /* o saldo: o total, embaixo do fio de conta */
      .saldo {
        font-weight: 800;
      }
      .num.saldo.positivo {
        color: #a8dbaa;
      }
      .num.saldo.negativo {
        color: #ffa49c;
      }
      /* à parte: o investido e o resgate depois do saldo, separados por um fio tracejado */
      .fio {
        grid-column: 1 / -1;
        height: 0;
        margin: 2px 0;
        border-top: 1px dashed rgb(247 244 236 / 0.35);

        &.conta {
          border-top-style: solid;
        }
      }
      .amostra {
        flex: none;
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
        position: relative;
        font-size: 0.94rem;
        letter-spacing: 0;
        color: var(--ink);
      }
      /* o saldo do mês: com o sinal, em verde quando sobrou e em vermelho quando faltou */
      .positivo {
        color: var(--tinta-entrada);
      }
      .negativo {
        color: var(--red-deep);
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
    }
    /* mais de doze meses: a inicial de cada um, o ano embaixo de janeiro, e os números ficam na dica */
    .pe.denso .mes {
      position: relative;
      min-height: 34px;
      align-content: start;
      font-size: 0.72rem;
      letter-spacing: 0;
    }
    .mes-ano {
      position: absolute;
      top: 17px;
      left: 0;
      padding-left: 3px;
      border-left: 1.5px solid rgb(21 21 21 / 0.35);
      font-size: 0.72rem;
      letter-spacing: 0.04em;
      color: var(--ink);
    }
    .pe.denso-demais .mes-nome {
      visibility: hidden;
    }
    @container colunas (max-width: 520px) {
      .pe.denso .mes-nome {
        font-size: 0.56rem;
      }
    }
    /* doze meses no celular: cada mês tem uns 27px, e os números apertam para não encostar no vizinho */
    @container colunas (max-width: 520px) {
      .pe.muitos .mes .valor {
        font-size: 0.72rem;
        letter-spacing: -0.02em;
      }
      /* o da ponta não passa da borda do papel */
      .pe.muitos .mes:last-child {
        grid-template-columns: minmax(0, 1fr);
        justify-items: unsafe end;
      }
    }
  `,
})
export class SpendingColumns {
  readonly months = input.required<PeriodMonth[]>();
  /** O mês aberto (na Visão geral, o de hoje). */
  readonly month = input.required<string>();
  /** O que saiu em média por mês (o fio). */
  readonly average = input<number | null>(null);
  /** Pequena, na vista de um mês: sem a média e sem o saldo de cada mês. */
  readonly compact = input(false);
  /**
   * Investir e resgatar à parte (a engrenagem dos Gastos): o número embaixo da coluna e o saldo dela ficam sem os
   * dois, e o * diz que o investido ficou de fora. Com os totais 100% reais (false), são o que saiu e o saldo de
   * verdade. As colunas desenham os dois à parte de um jeito ou de outro.
   */
  readonly apart = input(true);
  readonly go = output<string>();

  protected readonly brl = brl;
  protected readonly hovered = signal<number | null>(null);

  /** Só há entradas na tela (o filtro tirou o que saiu): as colunas são o que entrou. */
  protected readonly incomes = computed(() => this.hasIncome() && this.months().every((m) => !m.spent));
  protected readonly hasPlanned = computed(() => this.months().some((m) => m.planned > 0));
  protected readonly hasOnce = computed(() => this.months().some((m) => m.spent > m.planned + m.invested));
  protected readonly hasIncome = computed(() => this.months().some((m) => m.income > 0));
  /** Entrou algo além do resgate. */
  protected readonly hasEarned = computed(() => this.months().some((m) => m.income > m.redeemed));
  protected readonly hasInvested = computed(() => this.months().some((m) => m.invested > 0));
  protected readonly hasRedeemed = computed(() => this.months().some((m) => m.redeemed > 0));

  /** O alto da escala: a maior saída, com lugar para as entradas até `ROOM` vezes ela. */
  private readonly max = computed(() => {
    const income = Math.max(1, ...this.months().map((m) => m.income));
    const spent = Math.max(0, ...this.months().map((m) => m.spent));
    return spent ? Math.max(spent, Math.min(income, spent * ROOM)) : income;
  });

  /** Mais de doze meses não têm lugar para os números embaixo: eles ficam na dica. */
  protected readonly dense = computed(() => this.months().length > 12);

  /** O ano fica embaixo do primeiro mês e de cada janeiro, sem encostar no vizinho (com muitos anos, um sim, outros não). */
  protected yearShown(i: number, month: string): boolean {
    const n = this.months().length;
    const step = Math.ceil(n / 72);
    const until = 13 - Number(month.slice(5)); // quantas colunas até janeiro
    if (i === 0) return month.endsWith('-01') || until > n / 9;
    return month.endsWith('-01') && Number(month.slice(0, 4)) % step === 0;
  }

  private at(cents: number): number {
    return (cents / this.max()) * TOP;
  }

  /** "5.836": redondo e sem o R$ (a linha toda é de dinheiro). */
  protected whole(cents: number): string {
    return brlShort(cents).replace(/R\$\s/, '');
  }

  /** O saldo com o sinal na frente: "+4.800", "−R$ 3.200,00"; zero sem sinal. */
  protected signed(cents: number, format: (c: number) => string): string {
    return (cents > 0 ? '+' : cents < 0 ? '−' : '') + format(Math.abs(cents));
  }

  protected readonly columns = computed<Column[]>(() => {
    const ms = this.months();
    const year = Number(this.month().slice(0, 4));
    const incomes = this.incomes();
    const valueOf = (m: PeriodMonth) => (incomes ? m.income : m.spent);
    const apart = this.apart();
    return ms.map((m, i) => {
      const spent = apart ? m.spent - m.invested : m.spent;
      const income = apart ? m.income - m.redeemed : m.income;
      const balance = income - spent;
      return {
        month: m.month,
        // doze meses: o mês sem o ano (o nome do período já diz os anos)
        short: ms.length > 6 ? monthShort(m.month) : monthShort(m.month, year),
        label:
          `${monthLabel(m.month)}: entrou ${brl(income)}, saiu ${brl(spent)}, saldo ${brl(balance)}` +
          (m.invested ? `; investiu ${brl(m.invested)}` : '') +
          (m.redeemed ? `; resgate ${brl(m.redeemed)}` : '') +
          '. Abrir o mês',
        value: valueOf(m),
        long: monthLabel(m.month),
        spent,
        income,
        balance,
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

  /** O mouse nos números de um mês: a dica da coluna dele. */
  protected peek(i: number, e: PointerEvent): void {
    if (e.pointerType === 'mouse') this.hovered.set(i);
  }

  protected unpeek(e: PointerEvent): void {
    if (e.pointerType === 'mouse') this.hovered.set(null);
  }

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** O jeito do último aperto (o click do Safari antigo não diz se foi o mouse). */
  private pointer = 'mouse';

  /** No dedo, tocar nos números mostra a dica; tocar de novo a esconde. */
  protected tap(i: number): void {
    this.hovered.set(this.pointer !== 'mouse' && this.hovered() === i ? null : i);
  }

  /** Tocar fora dos números deste gráfico fecha a dica que o toque abriu. */
  protected away(e: PointerEvent): void {
    this.pointer = e.pointerType;
    const target = e.target instanceof Element ? e.target : null;
    const numbers = this.host.nativeElement.querySelector('.pe');
    if (e.pointerType !== 'mouse' && !numbers?.contains(target)) this.hovered.set(null);
  }

  /** A coluna debaixo do mouse (ou do foco), se ela ainda existe: trocar de mês pode deixar menos colunas. */
  protected readonly over = computed(() => this.columns()[this.hovered() ?? -1] ?? null);

  /** Onde fica no papel a média do que saiu. */
  protected readonly avg = computed(() => {
    const value = this.average();
    return value ? this.at(value) : null;
  });
}
