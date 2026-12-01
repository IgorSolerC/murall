/** A lista em pedaços de até `size`. */
export function chunks<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/**
 * Faz `work` com o que `next` der, até `size` ao mesmo tempo, até não haver mais (null). O próximo é escolhido na hora,
 * e não no começo: se a pessoa troca de aba no meio, o que ela abriu passa na frente (ver core/open-place.ts). Um
 * trabalho que falha não segura os outros que já começaram; nenhum novo começa, e a primeira falha sai no fim.
 */
export async function inPool<T>(size: number, next: () => T | null, work: (item: T) => Promise<void>): Promise<void> {
  let failed: { error: unknown } | null = null;
  const run = async () => {
    for (;;) {
      if (failed) return;
      const item = next();
      if (item === null) return;
      try {
        await work(item);
      } catch (error) {
        failed ??= { error };
        return;
      }
    }
  };
  await Promise.all(Array.from({ length: size }, run));
  // (lida assim para o compilador não achar que ninguém a mudou)
  const first = failed as { error: unknown } | null;
  if (first) throw first.error;
}
