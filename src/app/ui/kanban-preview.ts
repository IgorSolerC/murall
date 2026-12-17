import { ChangeDetectionStrategy, Component, booleanAttribute, computed, inject, input } from '@angular/core';
import { withLook } from '../core/card-look';
import { FRESH_AT, Importance, KanbanBoard, KanbanCard, belongs, cardsIn, readDense } from '../core/kanban';
import { Review } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { KanbanPeople } from '../core/kanban-people';

import { KanbanNote } from './kanban-note';
import { KanbanColumnHead } from './kanban-column-head';

/** O lugar escolhido na aba Kanban, como está agora (ainda sem salvar). */
export interface KanbanPlace {
  /** A coluna; null: ainda não é tarefa no quadro. */
  column: string | null;
  importance: Importance | null;
  status: string;
  deps: readonly string[];
  /** Quem está alocado (ver `KanbanCard.people`). */
  people: readonly string[];
}

/**
 * A anotação no palco do editor, na aba Kanban: a coluna escolhida do quadro do grupo, com a etiqueta
 * dela (o desenho, o nome, a conta e o selo "Finaliza"), e a anotação nela como vai ficar, com a
 * importância, a observação e as dependências de agora. Só ela: o palco é baixo, e as vizinhas de antes
 * empurravam a própria anotação para fora da vista (pedido do dono em 14/dez/2026); quantas há na coluna,
 * a etiqueta já diz. A coluna que veste o card padrão já a mostra vestida. Ainda não sendo tarefa, a coluna
 * onde ela entraria, apagada; sem grupo, só a ficha. Mostrar a coluna de verdade explica a aba sem nenhuma
 * frase, como a frente e o verso na aba Flashcard (ui/flashcard-preview.ts).
 */
@Component({
  selector: 'app-kanban-preview',
  imports: [KanbanColumnHead, KanbanNote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.ainda-nao]': '!on()', '[class.titulos]': 'dense()' },
  template: `
    @if (column(); as col) {
      <section class="coluna" [attr.data-cor]="col.color" [class.finaliza]="col.finishes" [attr.aria-label]="'Coluna ' + col.name" inert>
        <!-- a mesma etiqueta da coluna do quadro (a peça do quadro e da visita) -->
        <app-kanban-column-head [col]="col" [total]="total()" [ids]="false" />
        <ol class="fichas">
          <li><app-kanban-note [review]="dressed()" [card]="card()" [dense]="dense()" [still]="true" [team]="team()" /></li>
        </ol>
      </section>
    } @else {
      <div class="sozinha" inert>
        <app-kanban-note [review]="dressed()" [card]="card()" [dense]="dense()" [still]="true" [team]="team()" />
      </div>
    }
  `,
  styleUrl: './kanban-preview.scss',
})
export class KanbanPreview {
  private readonly store = inject(ReviewStore);

  /** O quadro do grupo da anotação; null sem grupo. */
  readonly board = input<KanbanBoard | null>(null);
  /** A anotação como está no editor. */
  readonly note = input.required<Review>();
  readonly place = input.required<KanbanPlace>();
  /** A coluna onde ela estava ao abrir: chegando numa coluna com card padrão, ela já aparece vestida. */
  readonly from = input<string | null>(null);
  /** A coluna onde entraria, ainda não sendo tarefa (a pedida pela coluna de onde a nova veio, ou a primeira). */
  readonly firstColumn = input<string | null>(null);


  /** As pessoas do grupo compartilhado do quadro: a ficha mostra os rostos de quem está alocado agora. */
  private readonly people = inject(KanbanPeople);
  protected readonly team = computed(() => this.people.of(this.board()?.id));

  /** É (ou vai ser, ao salvar) tarefa no quadro. */
  protected readonly on = computed(() => this.place().column !== null);
  /** O quadro na vista "Só os títulos" neste aparelho: a tira, no lugar da ficha. */
  private readonly denseBoards = readDense();
  protected readonly dense = computed(() => {
    const b = this.board();
    return !!b && this.denseBoards.includes(b.id);
  });

  protected readonly column = computed(() => {
    const b = this.board();
    if (!b) return null;
    const id = this.place().column ?? this.firstColumn() ?? b.columns[0]?.id;
    return b.columns.find((c) => c.id === id) ?? null;
  });

  /** A anotação vestida pelo card padrão da coluna onde chega (a que já estava nela fica como está). */
  protected readonly dressed = computed(() => {
    const col = this.column();
    const n = this.note();
    return this.on() && col?.dresses && col.look && col.id !== this.from() ? withLook(n, col.look) : n;
  });

  protected readonly card = computed<KanbanCard>(() => {
    const p = this.place();
    return { note: this.note().id, column: this.column()?.id ?? '', importance: p.importance, status: p.status, ...(p.deps.length ? { deps: [...p.deps] } : {}), ...(p.people.length ? { people: [...p.people] } : {}), at: FRESH_AT };
  });

  /** Quantas a coluna tem, contando esta (só as que estão no quadro de verdade, as do grupo dele, como na página). */
  protected readonly total = computed(() => {
    const b = this.board();
    const col = this.column();
    if (!b || !col) return 0;
    const me = this.note().id;
    const live = new Set<string>();
    for (const r of this.store.notes()) if (belongs(b, r)) live.add(r.id);
    return 1 + cardsIn(b, col.id).filter((c) => c.note !== me && live.has(c.note)).length;
  });
}
