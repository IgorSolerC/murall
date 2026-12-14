import { ImageSync } from '../core/image-sync';
import { ApiRequests } from '../core/api-requests';
import { SharedGroupsStore } from '../core/shared-groups-store';
import { DestroyRef, Injectable, effect, inject, untracked } from '@angular/core';
import { CloudSync } from '../core/cloud-sync';
import { SharedStore } from '../core/shared-store';
import { QuietWork, Toasts } from './toast';

/** A linha do bilhete: primeiro o que está na tela, depois o resto. */
export function incomingLine(here: { done: number; total: number }, all: { done: number; total: number }): string {
  const left = (n: number) => (n === 1 ? 'falta 1' : `faltam ${n}`);
  const rest = all.total - all.done;
  // tudo o que falta é do grupo aberto: uma conta só
  if (rest && here.total - here.done === rest) return `${all.done === 1 ? '1 chegou' : `${all.done} chegaram`} · ${left(rest)}`;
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
  private readonly groups = inject(SharedGroupsStore);
  private readonly requests = inject(ApiRequests);
  private readonly sharing = new QuietWork(this.toasts);
  /** Quantas havia para levar no começo desta vez (o que entra no meio aumenta). */
  private sharingTotal = 0;
  private readonly images = inject(ImageSync);
  private readonly up = new QuietWork(this.toasts, { min: 12 });
  private readonly down = new QuietWork(this.toasts, { min: 40, after: 1_500 });
  private readonly asked = new QuietWork(this.toasts, { min: 10 });
  private readonly notes = new QuietWork(this.toasts);
  private readonly mural = new QuietWork(this.toasts);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const work of [this.sharing, this.up, this.down, this.asked, this.notes, this.mural]) work.dispose();
    });
    effect(() => {
      const i = this.shared.incoming();
      untracked(() => {
        if (i) this.notes.update({ title: 'Atualizando as anotações', line: incomingLine(i.here, i), done: i.done, total: i.total });
        else this.notes.end();
      });
    });
    effect(() => {
      const m = this.groups.moving();
      untracked(() => {
        if (!m) {
          this.sharingTotal = 0;
          return this.sharing.end();
        }
        this.sharingTotal = Math.max(this.sharingTotal, m.faltam);
        const name = this.groups.names().get(m.grupo);
        this.sharing.update({ title: name ? `Levando para ${name}` : 'Levando para o grupo', line: m.faltam === 1 ? 'Falta 1' : `Faltam ${m.faltam}`, done: this.sharingTotal - m.faltam, total: this.sharingTotal });
      });
    });
    effect(() => {
      const a = this.requests.applying();
      untracked(() => {
        if (a) this.asked.update({ title: 'Recebendo os pedidos das AIs', line: `${a.done} de ${a.total} entraram`, done: a.done, total: a.total });
        else this.asked.end();
      });
    });
    effect(() => {
      const p = this.images.uploading();
      untracked(() => {
        if (p) this.up.update({ title: 'Enviando as imagens para a nuvem', line: `${p.done} de ${p.total} subiram`, done: p.done, total: p.total });
        else this.up.end();
      });
    });
    effect(() => {
      const p = this.images.downloading();
      untracked(() => {
        if (p) this.down.update({ title: 'Baixando as imagens', line: `${p.done} de ${p.total} chegaram · as da tela primeiro`, done: p.done, total: p.total });
        else this.down.end();
      });
    });
    effect(() => {
      const on = this.cloud.firstDownload();
      untracked(() => {
        if (on) this.mural.update({ title: 'Trazendo o seu mural', line: 'Primeira vez neste aparelho', done: 0, total: 0 });
        else this.mural.end();
      });
    });
  }
}
