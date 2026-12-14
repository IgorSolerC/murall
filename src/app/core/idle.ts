/** O que o navegador conta quando fica à toa: quanto tempo sobra, e se o prazo venceu antes disso. */
export interface IdleDeadlineLike {
  timeRemaining(): number;
  didTimeout?: boolean;
}

type RequestIdle = (cb: (d: IdleDeadlineLike) => void, opts?: { timeout: number }) => number;

/**
 * Roda com o navegador à toa (`requestIdleCallback`, com `timeout` como prazo máximo). Onde não há
 * como saber (Safari antigo), roda depois de `fallback.after` ms com o prazo de `fallback.deadline`.
 * Devolve o número para `cancelIdle`.
 */
export function whenIdle(
  run: (deadline: IdleDeadlineLike) => void,
  timeout: number | undefined,
  fallback: { after: number; deadline: IdleDeadlineLike },
): number {
  const g = globalThis as { requestIdleCallback?: RequestIdle; cancelIdleCallback?: (id: number) => void };
  if (g.requestIdleCallback && g.cancelIdleCallback) {
    return timeout === undefined ? g.requestIdleCallback.call(globalThis, run) : g.requestIdleCallback.call(globalThis, run, { timeout });
  }
  return setTimeout(() => run(fallback.deadline), fallback.after) as unknown as number;
}

/** Desmarca o que `whenIdle` marcou, pelo mesmo caminho. */
export function cancelIdle(id: number): void {
  const g = globalThis as { requestIdleCallback?: RequestIdle; cancelIdleCallback?: (id: number) => void };
  if (g.requestIdleCallback && g.cancelIdleCallback) g.cancelIdleCallback.call(globalThis, id);
  else clearTimeout(id);
}
