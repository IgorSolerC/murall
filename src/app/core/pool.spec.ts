import { chunks, inPool } from './pool';

describe('pool', () => {
  it('parte a lista em pedaços (e não trava com tamanho <= 0)', () => {
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunks([], 3)).toEqual([]);
    expect(chunks([1, 2], 0)).toEqual([[1], [2]]);
    expect(chunks([1, 2], -5)).toEqual([[1], [2]]);
  });

  it('inPool com tamanho <= 0 roda com 1 worker e captura erro síncrono em next() esperando workers ativos', async () => {
    const items = [1, 2];
    const done: number[] = [];
    await inPool(0, () => items.shift() ?? null, async (n) => {
      done.push(n);
    });
    expect(done).toEqual([1, 2]);

    let calls = 0;
    const finished: number[] = [];
    await expectAsync(
      inPool(
        2,
        () => {
          calls++;
          if (calls === 1) return 1;
          throw new Error('next-falhou');
        },
        async (n) => {
          await new Promise((r) => setTimeout(r, 10));
          finished.push(n);
        },
      ),
    ).toBeRejectedWithError('next-falhou');
    expect(finished).toEqual([1]);
  });

  it('faz até N ao mesmo tempo, e o próximo é escolhido na hora', async () => {
    const list = [1, 2, 3, 4, 5];
    let now = 0;
    let most = 0;
    const done: number[] = [];
    await inPool(
      2,
      () => list.shift() ?? null,
      async (n) => {
        most = Math.max(most, ++now);
        await new Promise((r) => setTimeout(r, 5));
        now--;
        done.push(n);
        // o que passa na frente no meio é o próximo
        if (n === 1) list.unshift(99);
      },
    );
    expect(most).toBe(2);
    expect(done.indexOf(99)).toBeLessThan(done.indexOf(4));
    expect(done.length).toBe(6);
  });

  it('uma falha não segura os que já começaram, não começa outros, e sai no fim', async () => {
    const list = [1, 2, 3, 4, 5, 6];
    const done: number[] = [];
    await expectAsync(
      inPool(
        2,
        () => list.shift() ?? null,
        async (n) => {
          await new Promise((r) => setTimeout(r, n === 1 ? 2 : 10));
          if (n === 1) throw new Error('caiu');
          done.push(n);
        },
      ),
    ).toBeRejectedWithError('caiu');
    expect(done).toEqual([2]);
    expect(list).toEqual([3, 4, 5, 6]);
  });
});
