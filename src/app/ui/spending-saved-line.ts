import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { rate, rateAt, savedMonths } from '../core/guardado';
import { brlShort, shiftMonth } from '../core/spending';
import { SpendingStore } from '../core/spending-store';

/**
 * O Guardado na vista do mês: uma tirinha de uma linha, quanto há e quanto rende por mês, e nada mais. Tocar nela leva à
 * peça inteira, na Visão geral (ui/spending-saved.ts).
 */
@Component({
  selector: 'app-spending-saved-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="tira" title="Ver na Visão geral" (click)="more.emit()">
      <span>Guardado <b>≈ {{ brlShort(now()) }}</b></span>
      @if (yields(); as y) {
        <span>Rende <b class="entrou">≈ {{ brlShort(y) }}/mês</b></span>
      }
    </button>
  `,
  styles: `
    @use 'spending-kit' as gk;

    :host {
      @include gk.peca;
      display: block;
    }
    .tira {
      @include gk.contas;
      justify-content: space-between;
      width: 100%;
      min-height: 46px;
      align-items: center;
      margin: 0;
      padding: 8px 16px 7px;
      border: 0;
      border-radius: 2px;
      background: none;
      text-align: left;
      cursor: pointer;

      &:hover {
        background: rgb(21 21 21 / 0.05);
      }
      &:focus-visible {
        outline: 2.5px solid var(--ink);
        outline-offset: -3px;
      }
    }
  `,
})
export class SpendingSavedLine {
  private readonly store = inject(SpendingStore);

  /** O mês de hoje. */
  readonly today = input.required<string>();
  readonly more = output<void>();

  protected readonly brlShort = brlShort;
  protected readonly now = computed(() => savedMonths(this.store.entries(), this.store.acertos(), this.store.taxas(), this.today()).at(-1)?.value ?? 0);
  protected readonly yields = computed(() => Math.round(this.now() * rate(rateAt(this.store.taxas(), shiftMonth(this.today(), 1)))));
}
