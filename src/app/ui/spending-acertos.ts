import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { todayISO } from '../core/dates';
import { Acerto, parseSaved } from '../core/guardado';
import { brl, isDay } from '../core/spending';
import { SpendingStore } from '../core/spending-store';
import { ICON, IconModule } from './icons';
import { Toasts } from './toast';

/** O primeiro dia que vale (como na data de início: o ano digitado aos poucos passa por 0002 e 0020). */
const FIRST_DAY = '1970-01-01';

/**
 * A parte Guardado das configurações dos gastos: quanto a pessoa tem de verdade, num dia (o acerto, ver
 * core/guardado.ts), e os acertos feitos, do mais novo ao mais velho, cada um com o seu apagar. Editar é apagar e
 * acertar de novo: são poucos. O mesmo estilo das categorias e das pessoas (`spending-lists.scss`).
 */
@Component({
  selector: 'app-spending-acertos',
  imports: [IconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="grupo" aria-label="Quanto você tem guardado">
      <p class="dica">O que conta é o valor deste dia; o que você investir ou resgatar depois soma e tira dele.</p>
      <form class="nova acerto" (submit)="$event.preventDefault(); add(valor, dia)">
        <label class="campo limite" [class.errado]="problem()">
          <span class="rs" aria-hidden="true">R$</span>
          <span class="sr-only">Quanto tem guardado</span>
          <input #valor type="text" inputmode="decimal" autocomplete="off" placeholder="quanto tem" autofocus [attr.aria-invalid]="problem() ? 'true' : null" [attr.aria-describedby]="problem() ? 'gac-erro' : null" (input)="problem.set(null)" />
        </label>
        <label class="campo dia">
          <span class="sr-only">No dia</span>
          <input #dia type="date" [min]="first" [max]="today" [value]="today" (input)="problem.set(null)" />
        </label>
        <button type="submit" class="botao-papel">Acertar</button>
      </form>
      @if (problem(); as p) {
        <p class="erro" id="gac-erro" role="alert">{{ p }}</p>
      }
    </section>

    @if (list().length) {
      <section class="grupo" aria-labelledby="gac-feitos">
        <h3 class="grupo-titulo" id="gac-feitos">Acertos</h3>
        <ul class="lista acertos">
          @for (a of list(); track a.id) {
            <li class="acerto-linha">
              <span>{{ dayText(a.day) }}</span>
              <span class="valor">{{ brl(a.amount) }}</span>
              <button type="button" class="icon-btn apagar" [attr.aria-label]="'Apagar o acerto de ' + dayText(a.day)" (click)="remove(a)">
                <lucide-icon [img]="DeleteIcon" [size]="18" aria-hidden="true" />
              </button>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styleUrl: './spending-lists.scss',
})
export class SpendingAcertos {
  private readonly store = inject(SpendingStore);
  private readonly toasts = inject(Toasts);

  protected readonly DeleteIcon = ICON.apagar;
  protected readonly brl = brl;
  protected readonly first = FIRST_DAY;
  protected readonly today = todayISO();
  protected readonly list = computed(() => [...this.store.acertos()].reverse());
  /** O que falta para o acerto valer, dito depois de tentar. */
  protected readonly problem = signal<string | null>(null);

  protected dayText(day: string): string {
    return day.split('-').reverse().join('/');
  }

  protected add(value: HTMLInputElement, day: HTMLInputElement): void {
    const amount = parseSaved(value.value);
    if (amount === null) {
      this.problem.set('Falta o valor (assim: 52.300).');
      value.focus();
    } else if (!isDay(day.value) || day.value < FIRST_DAY || day.value > todayISO()) {
      this.problem.set('O dia precisa ser hoje ou um que já passou.');
      day.focus();
    } else {
      this.store.addAcerto(day.value, amount);
      this.problem.set(null);
      value.value = '';
      day.value = todayISO();
    }
  }

  protected remove(a: Acerto): void {
    const gone = this.store.removeAcerto(a.id);
    if (gone) this.toasts.show(`O acerto de ${this.dayText(a.day)} foi apagado`, { label: 'Desfazer', run: () => this.store.restoreAcerto(gone) });
  }
}
