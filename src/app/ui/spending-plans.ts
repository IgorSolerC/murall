import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { OpenPlan, brl, brlShort, monthShort } from '../core/spending';
import { PartPick, SpendingFilter, adds, isFiltered, isOn } from '../core/spending-filter';
import { FilteredMark } from './filtered-mark';

/** Quantas compras aparecem antes do "e mais N". */
const SHOWN = 5;

/**
 * As parcelas: quanto sai por mês, o total que ainda vem depois deste mês e, embaixo, cada compra parcelada que
 * ainda não acabou, numa linha: o nome, em que parcela está, quanto falta e o último mês, com as colunas
 * alinhadas; embaixo dela, um canhoto por parcela (os pagos já destacados, o deste mês em tinta).
 */
@Component({
  selector: 'app-spending-plans',
  imports: [FilteredMark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (partial()) {
      <app-filtered-mark (clear)="clear.emit()" />
    }
    <h2 class="titulo" id="gc-carnes">
      <span class="nome-da-peca">Parcelas</span>
      <span class="soma">{{ brlShort(perMonth()) }}/mês</span>
      @if (ahead() > 0) {
        <span class="soma" title="O que ainda vem depois deste mês"><span class="soma-nome">Total</span> {{ brl(ahead()) }}</span>
      }
    </h2>
    <ul class="carnes" aria-labelledby="gc-carnes">
      @for (p of shown(); track p.entry.id) {
        <li>
          <button type="button" class="carne" [attr.aria-label]="label(p)" [title]="hint" [attr.aria-pressed]="on(p)" (click)="toggle(p, $event)">
          <span class="nome" aria-hidden="true">{{ p.entry.title }}</span>
          <span class="canhotos" aria-hidden="true">
            @for (i of stubs(p.of); track i) {
              <span class="canhoto" [class.pago]="!p.upcoming && i < p.current" [class.agora]="!p.upcoming && i === p.current"></span>
            }
          </span>
          <!-- a que ainda vai começar diz o mês da primeira no lugar da parcela de agora; a última não deve mais nada -->
          <span class="onde" aria-hidden="true">{{ p.upcoming ? 'em ' + short(p.upcoming.first) : p.current + '/' + p.of }}</span>
          <span class="falta" aria-hidden="true">{{ p.left ? brlShort(p.left) : '' }}</span>
          <span class="fim" aria-hidden="true">{{ p.left ? short(p.last) : 'última' }}</span>
          </button>
        </li>
      } @empty {
        <li class="vazio">Nada com esses filtros.</li>
      }
    </ul>
    @if (all() ? plans().length > shownMax : plans().length > shown().length) {
      <button type="button" class="mais" [attr.aria-expanded]="all()" (click)="all.set(!all())">
        {{ all() ? 'Mostrar menos' : 'e mais ' + (plans().length - shown().length) }}
      </button>
    }
  `,
  styles: `
    @use 'spending-kit' as gk;

    :host {
      @include gk.peca;
      display: block;
      padding: 12px 16px 12px;
    }
    .titulo {
      @include gk.peca-titulo;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }
    .nome-da-peca {
      margin-right: auto;
    }
    .soma {
      @include gk.valor;
      font-size: 0.9rem;
      color: var(--ink);
    }
    .soma-nome {
      color: var(--ink-2);
    }
    /* uma grade só: a parcela, o que falta e o último mês de cada uma começam e acabam juntos */
    .carnes {
      display: grid;
      grid-template-columns: minmax(0, 1fr) repeat(3, max-content);
      gap: 1px 12px;
      margin: 0 -6px;
      padding: 0;
      list-style: none;

      > li {
        display: grid;
        grid-column: 1 / -1;
        grid-template-columns: subgrid;
      }
      > .vazio {
        display: block;
        padding: 4px 6px;
        font-size: 0.94rem;
        color: var(--ink-2);
      }
    }
    .carne {
      @include gk.linha-escolha;
      display: grid;
      padding: 4px 6px 6px;
      grid-column: 1 / -1;
      grid-template-columns: subgrid;
      row-gap: 3px;
      align-items: baseline;
    }
    .nome {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 500;
      font-size: 0.94rem;
    }
    .onde,
    .falta,
    .fim {
      @include gk.valor;
      font-size: 0.84rem;
      text-align: right;
      color: var(--ink-2);
    }
    .falta {
      font-size: 0.94rem;
      color: var(--ink);
    }
    .fim {
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    /* os canhotos do carnê: cada parcela um tiquete; os pagos ficaram só o picote */
    .canhotos {
      grid-column: 1 / -1;
      grid-row: 2;
      display: flex;
      gap: 2px;
      height: 10px;
    }
    .canhoto {
      flex: 1 1 0;
      max-width: 22px;
      border-radius: 1px;
      background: #f5e1b5;
      box-shadow: inset 0 0 0 1px rgb(21 21 21 / 0.22);

      &.pago {
        background: none;
        box-shadow: none;
        border: 1.5px dashed rgb(21 21 21 / 0.28);
      }
      &.agora {
        background: var(--ink);
        box-shadow: none;
      }
    }
    .mais {
      @include gk.tinta-pequena;
      margin-top: 6px;
      margin-left: -8px;
      text-decoration: underline 2px;
      text-underline-offset: 3px;
    }
  `,
})
export class SpendingPlans {
  readonly plans = input.required<OpenPlan[]>();
  /** Quanto ainda vem em parcelas depois do mês aberto. */
  readonly ahead = input(0);
  readonly month = input.required<string>();
  readonly filter = input<SpendingFilter>({});
  readonly pick = output<PartPick>();
  readonly clear = output<void>();

  protected readonly hint = 'Ver só isto · com Ctrl ou Shift, somar ao filtro';
  /** Há filtro além das compras escolhidas aqui: a peça mostra só uma parte. */
  protected readonly partial = computed(() => isFiltered(this.filter(), 'entry'));

  protected readonly brl = brl;
  protected readonly brlShort = brlShort;
  protected readonly shownMax = SHOWN;

  /** Todas, ou só as que acabam primeiro. */
  protected readonly all = signal(false);
  protected readonly shown = computed(() => this.plans().filter((p, i) => this.all() || i < SHOWN || this.on(p)));
  /** O que sai em parcelas neste mês: as que ainda vão começar não contam. */
  protected readonly perMonth = computed(() => this.plans().reduce((t, p) => t + (p.upcoming ? 0 : p.entry.amount), 0));

  protected on(p: OpenPlan): boolean {
    return isOn(this.filter(), 'entry', [p.entry.id]);
  }

  protected toggle(p: OpenPlan, e: MouseEvent): void {
    this.pick.emit({ key: 'entry', values: [p.entry.id], add: adds(e) });
  }

  protected stubs(n: number): number[] {
    return Array.from({ length: n }, (_, i) => i + 1);
  }

  protected short(month: string): string {
    return monthShort(month, Number(this.month().slice(0, 4)));
  }

  protected label(p: OpenPlan): string {
    if (p.upcoming) return `${p.entry.title}: ${p.of} parcelas de ${brl(p.entry.amount)}, começa em ${this.short(p.upcoming.first)} e vai até ${this.short(p.last)}`;
    return `${p.entry.title}: parcela ${p.current} de ${p.of}, ${brl(p.entry.amount)} cada${p.left ? `, faltam ${brl(p.left)} até ${this.short(p.last)}` : ', a última'}`;
  }
}
