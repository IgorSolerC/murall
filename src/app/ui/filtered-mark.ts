import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { ICON, IconModule } from './icons';

/**
 * A etiqueta "Relativo ao filtrado": uma tira amarela colada na borda de cima de uma peça dos Gastos (o amarelo
 * do "Filtrada" da fita), enquanto o que a peça mostra é só uma parte, por causa dos filtros. Fica por cima da
 * borda, então a peça não muda de tamanho quando ela aparece. Tocar nela tira os filtros.
 */
@Component({
  selector: 'app-filtered-mark',
  imports: [IconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" aria-label="Relativo ao filtrado. Tirar os filtros" title="Tirar os filtros" (click)="clear.emit()">
      Relativo ao filtrado
      <lucide-icon [img]="CloseIcon" [size]="13" aria-hidden="true" />
    </button>
  `,
  styles: `
    @use 'spending-kit' as gk;

    :host {
      position: absolute;
      z-index: 3;
      /* no vão entre as peças: o título embaixo dela fica inteiro */
      top: -15px;
      left: 12px;
      rotate: -0.6deg;
    }
    button {
      @include gk.tinta-pequena;
      position: relative;
      min-height: 22px;
      padding: 2px 7px 1px 8px;
      border-radius: 2px;
      background: var(--hi);
      box-shadow: 0 1px 2px rgb(0 0 0 / 0.35);
      font-size: 0.74rem;

      &:hover:not(:disabled) {
        background: var(--hi);
        text-decoration: line-through 2px;
      }
      /* o alvo do dedo é maior que o desenho */
      &::after {
        content: '';
        position: absolute;
        inset: -8px -4px;
      }
      @media (pointer: coarse) {
        min-height: 22px;
      }
    }
  `,
})
export class FilteredMark {
  readonly clear = output<void>();
  protected readonly CloseIcon = ICON.fechar;
}
