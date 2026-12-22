import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { IconModule } from './icons';
import { profileOf } from '../core/kinds';
import { Kind, STATUSES, Status } from '../core/review';
import { statusIcon, StatusLabel } from './status-label';

let uid = 0;

/**
 * O status da análise: os três à mostra, e o escolhido é a etiqueta de verdade, colada (a que vai na ficha). Os soltos são
 * da mão limpa (DESIGN.md): um papel liso de tinta rala, com o desenho e o nome.
 */
@Component({
  selector: 'app-status-picker',
  imports: [IconModule, StatusLabel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="opts" role="radiogroup" aria-label="Status">
      @for (s of statuses; track s) {
        <label class="opcao" [class.on]="value() === s">
          <input type="radio" [name]="name" [value]="s" [checked]="value() === s" (change)="value.set(s)" />
          @if (value() === s) {
            <app-status-label class="colado" [status]="s" [kind]="kind()" />
          } @else {
            <span class="solta">
              <lucide-icon [img]="icon(s)" [size]="16" aria-hidden="true" />
              <span>{{ labels()[s] }}</span>
            </span>
          }
        </label>
      }
    </div>
  `,
  styles: `
    @use 'mao-limpa' as limpa;

    :host {
      display: block;
    }
    .opts {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 8px;
    }
    .opcao {
      min-height: 38px;
    }
    .solta {
      @include limpa.opcao-solta;
      min-height: 38px;
      width: 100%;
      padding: 0 13px;
    }
    /* a colada tem as medidas da solta, para nada pular quando ela é escolhida */
    app-status-label {
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      min-height: 34px;
      padding: 0 13px;
      font: 800 0.88rem/1 var(--f-label);
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    app-status-label.colado {
      rotate: -2deg;
    }
    /* a etiqueta é de papel: no escuro ela segue creme, com a tinta de sempre */
    :host-context(.leitura-escura) app-status-label {
      --paper: #f7f4ec;
    }
    @media (pointer: coarse) {
      .opcao,
      .solta {
        min-height: 44px;
      }
      app-status-label {
        min-height: 40px;
      }
    }
  `,
})
export class StatusPicker {
  readonly value = model<Status | null>(null);
  readonly kind = input.required<Kind>();
  protected readonly statuses = STATUSES;
  protected readonly labels = computed(() => profileOf(this.kind()).status);
  protected icon(s: Status) {
    return statusIcon(this.kind(), s);
  }
  protected readonly name = `status-${++uid}`;
}
