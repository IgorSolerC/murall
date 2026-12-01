import { DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import type { ImportQueue } from '../core/import-queue';
import { Toasts } from './toast';

/** A linha do bilhete de andamento: quantas já chegaram e quantas faltam. */
export function progressLine(made: number, waiting: number): string {
  const came = made === 1 ? '1 chegou' : `${made} chegaram`;
  return `${came} · ${!waiting ? 'terminando' : waiting === 1 ? 'falta 1' : `faltam ${waiting}`}`;
}

/**
 * O bilhete de andamento de uma fila de arquivos (core/import-queue.ts), na galeria e no mural de anotações: logo numa
 * leva grande, depois de um instante numa pequena (a rápida nem pisca), com o Parar; some no fim, quando vem o aviso de
 * sempre. Fechar a aba (ou recarregar) com a fila andando pergunta antes. Para criar num construtor (usa o `inject`).
 */
export class QueueProgress {
  private readonly toasts = inject(Toasts);
  private readonly shown = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** O bilhete à mostra é o desta fila (a que está parada não tira o de outra). */
  private mine = false;

  constructor(
    private readonly queue: Pick<ImportQueue<unknown, unknown, unknown>, 'running' | 'total' | 'read' | 'made' | 'waiting' | 'stop'>,
    cfg: {
      /** O título do bilhete ("Trazendo 12 imagens"). */
      title: (total: number) => string;
      /** Some por enquanto (a folha das grandes pergunta, e ela diz quantas esperam). */
      hidden?: () => boolean;
    },
  ) {
    effect(() => {
      const on = queue.running() && this.shown() && !cfg.hidden?.();
      const total = queue.total();
      const read = queue.read();
      const made = queue.made();
      const waiting = queue.waiting();
      untracked(() => {
        if (on) this.toasts.progress.set({ title: cfg.title(total), line: progressLine(made, waiting), done: read, total, stop: { label: 'Parar', run: () => queue.stop() } });
        else if (this.mine) this.toasts.progress.set(null);
        this.mine = on;
      });
    });
    const unloading = (e: BeforeUnloadEvent) => {
      if (queue.running()) e.preventDefault();
    };
    addEventListener('beforeunload', unloading);
    inject(DestroyRef).onDestroy(() => {
      removeEventListener('beforeunload', unloading);
      clearTimeout(this.timer);
      if (this.mine) this.toasts.progress.set(null);
    });
  }

  /** Vai entrar uma leva de `n` arquivos: com a fila parada, o bilhete aparece logo (muitos) ou depois de um instante. */
  starting(n: number): void {
    if (this.queue.running()) return;
    clearTimeout(this.timer);
    this.shown.set(false);
    this.timer = setTimeout(() => this.shown.set(true), n > 3 ? 0 : 400);
  }

  /** A leva acabou. */
  ended(): void {
    clearTimeout(this.timer);
    this.shown.set(false);
  }
}
