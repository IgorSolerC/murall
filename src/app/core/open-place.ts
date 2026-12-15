import { Injectable, computed, signal } from '@angular/core';

/**
 * O que a pessoa tem aberto agora (PLANO-GRANDES-VOLUMES.md): quem mostra diz (a aba do mural, que o Kanban e os
 * Flashcards acompanham; o canvas aberto), e quem sincroniza começa por aí. À parte para nenhum dos dois depender do outro.
 */
@Injectable({ providedIn: 'root' })
export class OpenPlace {
  /** O grupo da aba aberta no mural de anotações, pela chave (`lookKey`; "" é o sem grupo); null: nenhum em particular. */
  readonly wall = signal<string | null>(null);
  /** O grupo que a página aberta mostra (o Kanban, os Flashcards), quando não é o da aba do mural. */
  readonly page = signal<string | null>(null);
  /** O grupo do quadro Kanban aberto agora (`lookKey`); null fora da página do Kanban. */
  readonly kanban = signal<string | null>(null);
  /** O grupo aberto. */
  readonly group = computed(() => this.page() ?? this.wall());
  /** O quadro livre (o canvas) aberto. */
  readonly board = signal<string | null>(null);
}
