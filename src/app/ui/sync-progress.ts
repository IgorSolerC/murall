import { Injectable, effect, inject, untracked } from '@angular/core';
import { CloudSync } from '../core/cloud-sync';
import { SharedStore } from '../core/shared-store';
import { QuietWork, Toasts } from './toast';

/** A linha do bilhete: primeiro o que está na tela, depois o resto. */
export function incomingLine(here: { done: number; total: number }, all: { done: number; total: number }): string {
  const left = (n: number) => (n === 1 ? 'falta 1' : `faltam ${n}`);
  const rest = all.total - all.done;
  if (here.total && here.done < here.total) return `Este grupo: ${left(here.total - here.done)} · ao todo, ${left(rest)}`;
  if (!rest) return 'Terminando';
  return `${here.total ? 'Este grupo já está pronto' : 'O que está aberto já está pronto'} · ${left(rest)} de outros`;
}

/**
 * O andamento da sincronização no bilhete (PLANO-GRANDES-VOLUMES.md): as anotações compartilhadas que chegam, e o mural
 * descendo num aparelho novo. Só o grande que demora aparece, e a pessoa pode esconder. A raiz do app o cria.
 */
@Injectable({ providedIn: 'root' })
export class SyncProgress {
  private readonly toasts = inject(Toasts);
  private readonly shared = inject(SharedStore);
  private readonly cloud = inject(CloudSync);
  private readonly notes = new QuietWork(this.toasts);
  private readonly mural = new QuietWork(this.toasts);

  constructor() {
    effect(() => {
      const i = this.shared.incoming();
      untracked(() => {
        if (i) this.notes.update({ title: 'Atualizando as anotações', line: incomingLine(i.here, i), done: i.done, total: i.total });
        else this.notes.end();
      });
    });
    effect(() => {
      const on = this.cloud.firstDownload();
      untracked(() => {
        if (on) this.mural.update({ title: 'Trazendo o seu mural', line: 'A primeira vez neste aparelho leva um instante', done: 0, total: 0 });
        else this.mural.end();
      });
    });
  }
}
