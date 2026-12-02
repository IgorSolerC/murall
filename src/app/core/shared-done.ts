import { Injectable, computed, effect, inject, untracked } from '@angular/core';
import { CloudAccount } from './cloud-account';
import { Review, settledDoneAt } from './review';
import { ReviewStore } from './review-store';
import { SharedGroupsStore } from './shared-groups-store';
import { canWrite, writersOf } from './shared-notes';
import { SharedEntry, SharedStore } from './shared-store';

/**
 * "Finalizar para mim" nas compartilhadas (PLANO-FINALIZAR-PARA-MIM.md): quem conta no "todos finalizaram" de cada
 * uma, se o check dela pergunta "para você ou para todos?", e o acerto que a deixa finalizada para todos quando a
 * última marca chegou de outro aparelho (D6).
 */
@Injectable({ providedIn: 'root' })
export class SharedDone {
  private readonly shared = inject(SharedStore);
  private readonly groups = inject(SharedGroupsStore);
  private readonly account = inject(CloudAccount);
  private readonly store = inject(ReviewStore);

  /** O código de quem está logado (null sem conta). */
  readonly me = computed(() => (this.account.signedIn() ? (this.account.account()?.codigo ?? null) : null));

  constructor() {
    // o acerto (D6): só quando chega algo da nuvem ou muda quem está nela, e só olha as que têm marca e estão abertas
    effect(() => {
      const list = [...this.shared.entries().values()].filter((e) => e.view.doneBy && !e.view.doneAt);
      const me = this.me();
      // (numa de grupo, as pessoas do grupo entram na conta: depois de os grupos chegarem)
      this.groups.entries();
      const synced = this.groups.synced();
      if (!list.length || !me) return;
      untracked(() => {
        for (const e of list) this.settle(e, me, synced);
      });
    });
  }

  /**
   * Quem conta na anotação `id` (os códigos de quem escreve nela agora, D4), ou null: ela não é compartilhada, ou a
   * lista ainda não está inteira (o grupo dela ainda não chegou).
   */
  writers(id: string): string[] | null {
    const e = this.shared.get(id);
    return e ? this.writersOf(e, this.me(), this.groups.synced()) : null;
  }

  /**
   * O check desta anotação pergunta "para você ou para todos?" (D5): é compartilhada, quem está aqui escreve nela e
   * há mais alguém que escreve.
   */
  asks(id: string): boolean {
    const e = this.shared.get(id);
    const me = this.me();
    if (!e || !me) return false;
    const state = this.groups.accessOf(e, me);
    if (!canWrite(state.me)) return false;
    // (numa de grupo ainda sem os grupos chegados, a lista sairia pela metade: sem pergunta, finaliza como sempre)
    const writers = this.writersOf(e, me, this.groups.synced());
    return !!writers && writers.some((w) => w !== me);
  }

  private writersOf(e: SharedEntry, me: string | null, synced: boolean): string[] | null {
    if (e.grupo && (!synced || !this.groups.entries().has(e.grupo))) return null;
    return writersOf(e.dono.codigo, this.groups.accessOf(e, me).members);
  }

  /** Todos que escrevem já finalizaram para si: fica finalizada para todos, no dia da última marca (D6). */
  private settle(e: SharedEntry, me: string, synced: boolean): void {
    if (!canWrite(this.groups.accessOf(e, me).me)) return;
    const writers = this.writersOf(e, me, synced);
    const at = writers && settledDoneAt(e.view, writers);
    const r = at ? this.store.get(e.id) : undefined;
    if (!at || !r || r.doneAt) return;
    this.store.update({ ...r, doneAt: at, updatedAt: new Date().toISOString() } as Review);
  }
}
