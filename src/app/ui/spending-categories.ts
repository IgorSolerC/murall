import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { ICON, ICON_CHOICE, ICON_CHOICE_LABEL, IconModule } from './icons';
import type { IconChoice } from '../core/icon-choices';
import { STOCKS, STOCK_LABEL, Stock, isDarkStock } from '../core/review';
import { CATEGORY_NAME_MAX, Flow, INVESTMENT, SpendingCategory, brl, isFixedCategory, moneyInput, parseMoney } from '../core/spending';
import { categoryIconId } from '../core/spending-icons';
import { SpendingStore } from '../core/spending-store';
import { Confirm } from './confirm';
import { IconChart } from './icon-chart';

/**
 * A parte Categorias das configurações dos gastos: as de saída e de entrada, cada uma com a cartolina e o ícone dela, o nome e,
 * nas saídas, o limite do mês (vazio, sem limite). Tudo vale na hora, como nos Ajustes. Apagar uma
 * categoria passa os lançamentos dela para "Outros"; os "Outros" de cada lado, o Investimento e o Resgate ficam sempre.
 */
@Component({
  selector: 'app-spending-categories',
  imports: [IconChart, IconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (g of groups(); track g.flow) {
      <section class="grupo" [attr.aria-labelledby]="'ge-' + g.flow">
        <h3 class="grupo-titulo" [id]="'ge-' + g.flow">{{ g.title }}</h3>
        @if (g.flow === 'saida') {
          <p class="dica">O limite é quanto você quer gastar por mês: passou, o valor fica vermelho.</p>
        }
        <ul class="lista">
          @for (c of g.list; track c.id) {
            <li class="cat" [class.sem-limite]="g.flow === 'entrada' || c.id === investment">
              <label class="cor" [style.--cor]="'var(--stock-' + c.color + ')'" [title]="'Cor: ' + stockLabel[c.color]">
                <span class="sr-only">Cor de {{ c.name }}</span>
                <select (change)="setColor(c, $any($event.target).value)">
                  @for (s of stocks; track s) {
                    <option [value]="s" [selected]="s === c.color">{{ stockLabel[s] }}</option>
                  }
                </select>
              </label>
              <button
                #icone
                type="button"
                class="icone"
                [class.escuro]="isDark(c.color)"
                [style.--cor]="'var(--stock-' + c.color + ')'"
                aria-haspopup="dialog"
                [attr.aria-label]="'Ícone de ' + c.name + ': ' + labelOf[iconOf(c)]"
                [title]="'Ícone: ' + labelOf[iconOf(c)]"
                (click)="chooseIcon(c, icone)"
              >
                <lucide-icon [img]="drawing[iconOf(c)]" [size]="20" aria-hidden="true" />
              </button>
              <label class="campo nome">
                <span class="sr-only">Nome</span>
                <input type="text" [maxLength]="nameMax" [value]="c.name" (change)="rename(c, $any($event.target).value, $any($event.target))" />
              </label>
              <!-- investir mais que o planejado é bom: o limite que fica vermelho não serve a ele -->
              @if (g.flow === 'saida' && c.id !== investment) {
                <label class="campo limite">
                  <span class="rs" aria-hidden="true">R$</span>
                  <span class="sr-only">Limite do mês de {{ c.name }}</span>
                  <input
                    type="text"
                    inputmode="decimal"
                    placeholder="sem limite"
                    [value]="c.budget ? money(c.budget) : ''"
                    (change)="setBudget(c, $any($event.target).value, $any($event.target))"
                  />
                </label>
              }
              @if (fixed(c.id)) {
                <span class="sem-apagar" aria-hidden="true"></span>
              } @else {
                <button type="button" class="icon-btn apagar" [attr.aria-label]="'Apagar ' + c.name" (click)="remove(c)">
                  <lucide-icon [img]="DeleteIcon" [size]="18" aria-hidden="true" />
                </button>
              }
            </li>
          }
        </ul>
        <form class="nova" (submit)="$event.preventDefault(); add(g.flow, nova)">
          <label class="campo">
            <span class="sr-only">Nova categoria de {{ g.flow === 'saida' ? 'saída' : 'entrada' }}</span>
            <input #nova type="text" [maxLength]="nameMax" placeholder="Nova categoria" autocomplete="off" />
          </label>
          <button type="submit" class="botao-papel">
            <lucide-icon [img]="AddIcon" [size]="16" aria-hidden="true" />
            Criar
          </button>
        </form>
      </section>
    }

    <!-- a cartela de ícones do site, uma para todas as linhas -->
    <app-icon-chart #cartela [row]="false" [value]="pickingIcon()" [none]="picking()?.icon ? 'O recomendado para o nome' : null" [heading]="'Ícone de ' + (picking()?.name ?? '')" (pick)="setIcon($event)" />
  `,
  styleUrl: './spending-lists.scss',
})
export class SpendingCategories {
  private readonly store = inject(SpendingStore);
  private readonly confirm = inject(Confirm);

  protected readonly DeleteIcon = ICON.apagar;
  protected readonly AddIcon = ICON.adicionar;
  protected readonly stocks = STOCKS;
  protected readonly stockLabel = STOCK_LABEL;
  protected readonly nameMax = CATEGORY_NAME_MAX;
  protected readonly money = moneyInput;

  protected readonly groups = computed(() => [
    { flow: 'saida' as Flow, title: 'Saídas', list: this.store.categories().filter((c) => c.flow === 'saida') },
    { flow: 'entrada' as Flow, title: 'Entradas', list: this.store.categories().filter((c) => c.flow === 'entrada') },
  ]);

  protected readonly fixed = isFixedCategory;
  protected readonly investment = INVESTMENT;

  protected readonly iconOf = categoryIconId;
  protected readonly isDark = isDarkStock;
  protected readonly drawing = ICON_CHOICE;
  protected readonly labelOf = ICON_CHOICE_LABEL;
  private readonly chart = viewChild.required<IconChart>('cartela');
  private readonly pickingId = signal<string | null>(null);
  /** A categoria com a cartela aberta, como está agora. */
  protected readonly picking = computed(() => this.store.categories().find((c) => c.id === this.pickingId()) ?? null);

  /** O desenho marcado na cartela: o escolhido ou o recomendado para o nome. */
  protected readonly pickingIcon = computed(() => (this.picking() ? categoryIconId(this.picking()!) : null));

  protected chooseIcon(c: SpendingCategory, opener: HTMLElement): void {
    this.pickingId.set(c.id);
    this.chart().openFrom(opener);
  }

  /** O desenho escolhido; nenhum é o recomendado para o nome (nada guardado). Tocar no que já está não muda nada. */
  protected setIcon(icon: IconChoice | null): void {
    const c = this.picking();
    if (!c || icon === categoryIconId(c) || (!icon && !c.icon)) return;
    const { icon: _, ...rest } = c;
    this.store.saveCategory(icon ? { ...rest, icon } : rest);
  }

  protected setColor(c: SpendingCategory, color: Stock): void {
    this.store.saveCategory({ ...c, color });
  }

  protected rename(c: SpendingCategory, name: string, el: HTMLInputElement): void {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (!clean) {
      el.value = c.name;
      return;
    }
    if (clean !== c.name) this.store.saveCategory({ ...c, name: clean });
  }

  protected setBudget(c: SpendingCategory, raw: string, el: HTMLInputElement): void {
    if (!raw.trim()) {
      if (c.budget) {
        const next = { ...c };
        delete next.budget;
        this.store.saveCategory(next);
      }
      return;
    }
    const cents = parseMoney(raw);
    if (!cents) {
      el.value = c.budget ? moneyInput(c.budget) : '';
      return;
    }
    if (cents !== c.budget) this.store.saveCategory({ ...c, budget: cents });
    el.value = moneyInput(cents);
  }

  protected add(flow: Flow, el: HTMLInputElement): void {
    if (!el.value.trim()) return;
    this.store.addCategory(el.value, flow);
    el.value = '';
  }

  protected async remove(c: SpendingCategory): Promise<void> {
    const n = this.store.entries().filter((e) => e.category === c.id).length;
    if (n) {
      const ok = await this.confirm.ask({
        title: `Apagar “${c.name}”?`,
        text: `${n === 1 ? 'O lançamento dela passa' : `Os ${n} lançamentos dela passam`} para “Outros”${c.budget ? `, e o limite de ${brl(c.budget)} sai junto` : ''}.`,
        confirm: 'Apagar a categoria',
      });
      if (!ok) return;
    }
    this.store.removeCategory(c.id);
  }
}
