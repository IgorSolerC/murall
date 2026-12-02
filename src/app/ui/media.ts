import { DestroyRef, Signal, inject, signal } from '@angular/core';

/** A tela cabe nesta consulta? Acompanha quem gira o celular ou estica a janela. Chamada no contexto de injeção. */
export function mediaSignal(query: string): Signal<boolean> {
  const mq = typeof matchMedia === 'function' ? matchMedia(query) : null;
  const on = signal(mq?.matches ?? false);
  const change = (e: MediaQueryListEvent) => on.set(e.matches);
  mq?.addEventListener('change', change);
  inject(DestroyRef).onDestroy(() => mq?.removeEventListener('change', change));
  return on.asReadonly();
}
