import { Injectable, effect, inject, untracked } from '@angular/core';
import { CardLook, withLook } from './card-look';
import { KanbanBoard, dressBoard } from './kanban';
import { KanbanStore } from './kanban-store';
import { ReviewStore } from './review-store';
import { SharedGroupsStore } from './shared-groups-store';
import { canWrite } from './shared-notes';
import { SharedStore } from './shared-store';

/**
 * O card padrão das colunas do Kanban, na prática: sempre que um quadro ou as anotações mudam (mover,
 * mudar o card padrão, ligar ou desligar, um Desfazer, o que chegou da nuvem), veste as anotações que
 * acabaram de chegar numa coluna com card. O visual fica delas: saindo da coluna, continuam vestidas;
 * só um Desfazer devolve o visual de antes (ver `dressBoard`). Rodar de novo sem mudança nenhuma não
 * faz nada.
 *
 * Num quadro só seu, as anotações compartilhadas ficam como estão: o visual delas é de todos que dividem
 * a anotação, e o quadro é só seu. Num quadro de um grupo compartilhado, quem escreve nele veste as
 * anotações do próprio grupo (para todos no grupo); quem só lê não muda nada, e compartilhadas soltas
 * continuam intocadas.
 */
@Injectable({ providedIn: 'root' })
export class KanbanDresser {
  private readonly kanban = inject(KanbanStore);
  private readonly store = inject(ReviewStore);
  private readonly shared = inject(SharedStore);
  private readonly groups = inject(SharedGroupsStore);

  constructor() {
    effect(() => {
      const boards = this.kanban.boards();
      const notes = this.kanban.notesById();
      this.groups.entries();
      this.shared.entries();
      untracked(() => this.run(boards, notes));
    });
  }

  /**
   * Esta anotação pode ser vestida pelo card padrão deste quadro?
   * - Quadro de grupo compartilhado: só quem escreve no grupo, e só anotações do próprio grupo (ou ainda
   *   locais a caminho dele); compartilhadas soltas ficam fora.
   * - Quadro pessoal: só anotações que não são compartilhadas.
   */
  canDress(boardId: string, noteId: string): boolean {
    const group = this.groups.groupOfBoard(boardId);
    const entry = this.shared.get(noteId);
    if (group) {
      if (!canWrite(group.papel)) return false;
      return !entry || (entry.grupo === group.id && canWrite(entry.papel));
    }
    return !entry;
  }

  private run(boards: readonly KanbanBoard[], notes: ReturnType<KanbanStore['notesById']>): void {
    const at = new Date().toISOString();
    for (const b of boards) {
      const group = this.groups.groupOfBoard(b.id);
      if (group && !canWrite(group.papel)) continue;
      const { board, looks } = dressBoard(b, notes, at, (id) => !this.canDress(b.id, id));
      if (board === b) continue;
      this.kanban.update(b.id, () => board);
      this.paint(b.id, looks, at);
    }
  }

  /** Grava o visual nas anotações (em lote quando há várias, para não regravar o armazenamento a cada ficha). */
  private paint(boardId: string, looks: readonly { note: string; look: CardLook }[], at: string): void {
    if (!looks.length) return;
    const apply = () => {
      for (const { note, look } of looks) {
        const r = this.store.get(note);
        if (!r || !this.canDress(boardId, note)) continue;
        this.store.update({ ...withLook(r, look), updatedAt: at }, r);
      }
    };
    if (looks.length > 1) this.shared.batch(apply);
    else apply();
  }
}
