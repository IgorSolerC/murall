import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FilteredMark } from './filtered-mark';
import { ICON } from './icons';
import { LinePart, SpendingLine } from './spending-line';
import { brl, monthLabel, monthShort } from '../core/spending';
import { PartPick, SpendingFilter, adds, isFiltered, isOn } from '../core/spending-filter';
import { PeriodSpend, kindOf } from '../core/spending-period';
import { SpendingStore } from '../core/spending-store';

/** Quantos aparecem antes do "Ver todos". */
const SHOWN = 10;

/**
 * Os maiores gastos do período: a fita curta da vista de vários meses. Cada lançamento uma vez só, com
 * tudo o que saiu dele nos meses (as parcelas e os meses de um fixo somados), o maior em cima. Os dez
 * maiores; "Ver todos" mostra o resto. Tocar num filtra a tela por ele (Ctrl ou Shift soma ao filtro).
 */
@Component({
  selector: 'app-spending-top',
  imports: [FilteredMark, SpendingLine],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (partial()) {
      <app-filtered-mark (clear)="clear.emit()" />
    }
    <header class="cabeca">
      <h2 class="titulo" id="gt-titulo">
        Maiores gastos
        <span class="n">{{ spends().length }}</span>
        <span class="moeda">em R$</span>
      </h2>
    </header>
    @if (lines().length) {
      <ol class="linhas" aria-labelledby="gt-titulo">
        @for (l of lines(); track l.s.entry.id; let i = $index) {
          <li>
            <button type="button" class="linha" [attr.aria-label]="l.label" [title]="hint" [attr.aria-pressed]="on(l.s)" (click)="toggle(l.s, $event)">
              <span class="pos" aria-hidden="true">{{ i + 1 }}</span>
              <app-spending-line aria-hidden="true" [tip]="false" [name]="l.s.entry.title" [amount]="l.s.total" [category]="l.category" [left]="l.left" [right]="l.right" />
            </button>
          </li>
        }
      </ol>
      @if (spends().length > shownCount) {
        <button type="button" class="mais" (click)="all.set(!all())">{{ all() ? 'Só os ' + shownCount + ' maiores' : 'Ver todos (' + spends().length + ')' }}</button>
      }
    } @else {
      <p class="vazio">{{ partial() ? 'Nada com esses filtros.' : 'Nada saiu nesses meses.' }}</p>
    }
  `,
  styles: `
    @use 'spending-kit' as gk;

    :host {
      @include gk.peca;
      display: block;
      padding: 12px 16px 10px;
      container: maiores / inline-size;
    }
    .titulo {
      @include gk.peca-titulo;
      margin-bottom: 6px;
    }
    .n {
      font-weight: 600;
      opacity: 0.75;
    }
    .moeda {
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: none;
      opacity: 0.75;
    }
    .linhas {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .linha {
      @include gk.linha-escolha;
      display: grid;
      grid-template-columns: 1.6em minmax(0, 1fr);
      gap: 0 12px;
      width: calc(100% + 12px);
      margin-inline: -6px;
      padding: 5px 6px;

      &[aria-pressed='true'] {
        background: #fffefa;
        box-shadow: var(--papel-solto-sombra);
      }
    }
    .pos {
      @include gk.valor;
      padding-top: 3px;
      font-size: 0.86rem;
      text-align: right;
      color: rgb(21 21 21 / 0.64);
    }
    .mais {
      @include gk.tinta-pequena;
      margin-top: 4px;
    }
    .vazio {
      margin: 6px 0 4px;
      font-family: var(--f-hand);
      font-size: 1rem;
      color: var(--ink-2);
    }
  `,
})
export class SpendingTop {
  private readonly store = inject(SpendingStore);

  readonly spends = input.required<PeriodSpend[]>();
  readonly filter = input<SpendingFilter>({});
  readonly pick = output<PartPick>();
  readonly clear = output<void>();

  protected readonly hint = 'Ver só isto · com Ctrl ou Shift, somar ao filtro';
  /** Há filtro além dos gastos escolhidos aqui: a lista é só uma parte. */
  protected readonly partial = computed(() => isFiltered(this.filter(), 'entry'));

  protected readonly shownCount = SHOWN;
  protected readonly all = signal(false);

  protected on(s: PeriodSpend): boolean {
    return isOn(this.filter(), 'entry', [s.entry.id]);
  }

  protected toggle(s: PeriodSpend, e: MouseEvent): void {
    this.pick.emit({ key: 'entry', values: [s.entry.id], add: adds(e) });
  }

  protected readonly lines = computed(() => {
    const list = this.spends().filter((s, i) => this.all() || i < SHOWN || this.on(s));
    return list.map((s) => {
      const category = this.store.category(s.entry.category);
      const kind = kindOf(s.entry);
      const name = category?.name ?? 'Sem categoria';
      const right: LinePart[] =
        kind === 'parcela'
          ? [{ text: `${s.months} de ${s.entry.installments} parcelas` }]
          : kind === 'fixo'
            ? [{ text: `${s.months} ${s.months === 1 ? 'mês' : 'meses'}`, icon: ICON.repetir }]
            : [{ text: monthShort(s.last) }];
      const extra = kind === 'parcela' ? `${s.months} parcelas de ${s.entry.installments} no período` : kind === 'fixo' ? `todo mês, ${s.months} meses no período` : `em ${monthLabel(s.last)}`;
      return { s, category, left: [{ text: name }] as LinePart[], right, label: `${s.entry.title}, ${brl(s.total)}, ${name}, ${extra}` };
    });
  });
}
