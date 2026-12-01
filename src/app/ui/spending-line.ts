import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { LucideIconData } from 'lucide-angular';
import { SpendingCategory, moneyParts } from '../core/spending';
import { categoryIconId } from '../core/spending-icons';
import { isDarkStock } from '../core/review';
import { ICON_CHOICE, IconModule } from './icons';

/** Uma palavra embaixo do nome ou do valor: o texto, o desenho na frente e a tinta, se tem uma só dela. */
export interface LinePart {
  text: string;
  icon?: LucideIconData;
  tone?: 'luxo' | 'conforto' | 'entrada';
}

/** Com mais letras que isto, o pé do valor não cabe ao lado do pé do nome no celular: um item por linha. */
const STACK_FROM = 14;

/**
 * Um lançamento numa lista (a fita do mês, os Maiores gastos): o quadro da cor da categoria com o desenho dela,
 * o nome e o valor, as duas coisas que falam alto, e embaixo as palavras quietas, separadas por bolinhas: à
 * esquerda o que ele é (a categoria, com quem, se precisava), à direita só o valor e o pagamento (a parte de
 * alguém, quanto voltou, a parcela, todo mês, Pix). Só desenha: quem usa põe num botão e diz o resto.
 */
@Component({
  selector: 'app-spending-line',
  imports: [IconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="quadro" [class.escuro]="dark()" [style.--cor]="color()"><lucide-icon [img]="icon()" [size]="20" /></span>
    <span class="cima">
      <span class="nome" [attr.title]="tip() ? name() : null">{{ name() }}</span>
      <span class="valor" [class.entrada]="income()">{{ income() ? '+' : '' }}{{ value().whole }}<small>{{ value().cents }}</small></span>
    </span>
    <span class="baixo">
      <span class="pe">
        @for (p of left(); track $index) {
          <span class="item" [attr.data-tom]="p.tone">
            @if (p.icon) {
              <lucide-icon [img]="p.icon" [size]="14" />
            }
            <span class="texto">{{ p.text }}</span>
          </span>
        }
      </span>
      @if (right().length) {
        <span class="pe direita" [class.empilha]="stacks()">
          @for (p of right(); track $index) {
            <span class="item" [attr.data-tom]="p.tone">
              @if (p.icon) {
                <lucide-icon [img]="p.icon" [size]="14" />
              }
              <span class="texto">{{ p.text }}</span>
            </span>
          }
        </span>
      }
    </span>
  `,
  styleUrl: './spending-line.scss',
})
export class SpendingLine {
  readonly name = input.required<string>();
  /** Em centavos. */
  readonly amount = input.required<number>();
  /** O nome inteiro ao parar o mouse nele (desligado onde o botão em volta tem a dica dele). */
  readonly tip = input(true);
  readonly income = input(false);
  /** A categoria (sem nenhuma, o quadro cinza com a etiqueta). */
  readonly category = input<SpendingCategory | undefined>();
  readonly left = input<readonly LinePart[]>([]);
  readonly right = input<readonly LinePart[]>([]);

  protected readonly value = computed(() => moneyParts(this.amount()));
  protected readonly icon = computed(() => ICON_CHOICE[categoryIconId(this.category())]);
  protected readonly color = computed(() => `var(--stock-${this.category()?.color ?? 'cinza'})`);
  /** A cartolina escura leva o desenho claro. */
  protected readonly dark = computed(() => isDarkStock(this.category()?.color));
  protected readonly stacks = computed(() => this.right().length > 1 && this.right().reduce((n, p) => n + p.text.length, 0) > STACK_FROM);
}
