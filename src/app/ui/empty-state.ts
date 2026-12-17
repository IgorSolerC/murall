import { ChangeDetectionStrategy, Component, ViewEncapsulation, input } from '@angular/core';
import { Pin } from './pin';

let ids = 0;

/**
 * O cartão de quando um mural não tem nada à mostra (PLANO-VAZIOS.md): o primeiro uso (o mural, o Kanban, os
 * Flashcards, a Wishlist, o Pra depois, as Pixel arts, os Gastos, Amigos, a visita) e o "nada aqui" (a busca que
 * não achou, a pasta ou o grupo vazio). Um desenho só para todos: a cartolina pregada, reta como as fichas de hoje,
 * o título à caneta (o nome das fichas), o texto em Barlow e os botões na voz do pé da leitura.
 *
 *     <app-empty-state titulo="Seu mural está vazio">
 *       <p>O que é e de onde vem.</p>
 *       <div vazio-acoes>
 *         <button class="principal">…</button>   (um só: o que começa)
 *         <button>…</button>                     (os outros, quietos)
 *       </div>
 *       <ol vazio-vagas>                          (opcional: onde as próximas vão ficar, ao lado)
 *         <li class="vazio-vaga"></li>
 *       </ol>
 *     </app-empty-state>
 *
 * Quem usa escreve só o texto, os botões e, se quiser, a forma das vagas; o desenho mora aqui (empty-state.scss,
 * sem encapsulamento, para vestir o que vem de fora: tudo começa em `app-empty-state`).
 */
@Component({
  selector: 'app-empty-state',
  imports: [Pin],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { '[attr.data-tom]': 'tom()' },
  template: `
    <section
      class="vazio-cartao cartolina"
      [attr.data-cor]="tom() === 'nada' ? 'laranja' : 'verde'"
      [attr.aria-labelledby]="id"
      [attr.aria-live]="anuncia() ? 'polite' : null"
    >
      <app-pin class="pin" [color]="tom() === 'comeco' ? '#e62e2d' : '#f4f4f0'" />
      <h2 class="vazio-titulo" [id]="id">{{ titulo() }}</h2>
      <div class="vazio-texto"><ng-content /></div>
      <div class="vazio-acoes"><ng-content select="[vazio-acoes]" /></div>
    </section>
    <ng-content select="[vazio-vagas]" />
  `,
  styleUrl: './empty-state.scss',
})
export class EmptyState {
  /** O que falta, em poucas palavras ("Seu mural está vazio", "Nada com “x”"). */
  readonly titulo = input.required<string>();
  /**
   * `comeco`: o primeiro uso, na cartolina verde; `nada`: a busca, o filtro ou a pasta sem nada, na laranja, no meio
   * da parede; `feito`: o "tudo finalizado", que não é falta (verde, no meio, com o pé livre para a fita da finalizada).
   */
  readonly tom = input<'comeco' | 'nada' | 'feito'>('comeco');
  /** O leitor de tela diz o cartão quando ele aparece (a busca que esvaziou o mural). */
  readonly anuncia = input(false);

  protected readonly id = `vazio-titulo-${++ids}`;
}
