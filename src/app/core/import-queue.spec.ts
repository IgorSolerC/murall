import { ImportQueue, Lote, LoteLanded, QueueDone, QueueHost, QueueRead } from './import-queue';

/** A fila de trazer imagens (PLANO-FILA-IMAGENS.md), com uma página de mentira: lê o nome do arquivo e faz uma "obra" por imagem. */
describe('a fila de imagens da galeria', () => {
  const file = (name: string) => new File(['x'], name, { type: 'image/png' });
  const files = (n: number, prefix = 'f') => Array.from({ length: n }, (_, i) => file(`${prefix}${i}.png`));

  function host(over: Partial<QueueHost<string, string>> = {}) {
    const lotes: Lote<string>[] = [];
    const done: QueueDone<string>[] = [];
    const h: QueueHost<string, string> = {
      read: async (f): Promise<QueueRead<string>> => ({ image: f.name, bytes: 10 }),
      land: async (lote): Promise<LoteLanded<string>> => {
        lotes.push(lote);
        return { made: lote.images, left: [] };
      },
      full: () => false,
      done: (r) => done.push(r),
      ...over,
    };
    return { h, lotes, done };
  }

  it('lê em lotes: cada lote chega antes de o próximo ser lido, e o fim vem uma vez, com todas', async () => {
    const { h, lotes, done } = host();
    const order: string[] = [];
    const q = new ImportQueue<string, string>({ ...h, read: async (f) => (order.push(`ler ${f.name}`), { image: f.name, bytes: 1 }), land: async (l) => (order.push(`lote ${l.images.length}`), h.land(l)) }, { count: 3, bytes: 1e9 });
    await q.add(files(7), 'pasta');
    expect(lotes.map((l) => l.images.length)).toEqual([3, 3, 1]);
    expect(order.slice(0, 5)).toEqual(['ler f0.png', 'ler f1.png', 'ler f2.png', 'lote 3', 'ler f3.png']);
    expect(lotes.map((l) => l.first)).toEqual([true, false, false]);
    expect(lotes.map((l) => l.after)).toEqual([4, 1, 0]);
    expect(lotes[0].folder).toBe('pasta');
    expect(done.length).toBe(1);
    expect(done[0].made.length).toBe(7);
    expect([q.total(), q.read(), q.made(), q.running()]).toEqual([7, 7, 7, false]);
  });

  it('o lote fecha também pelo peso dos pixels guardados (a memória nunca guarda mais que um lote)', async () => {
    const { h, lotes } = host({ read: async (f) => ({ image: f.name, bytes: 100 }) });
    await new ImportQueue(h, { count: 50, bytes: 250 }).add(files(7), null);
    expect(lotes.map((l) => l.images.length)).toEqual([3, 3, 1]);
  });

  it('o que não abriu fica de fora com o nome e o motivo, e a fila segue (um erro no meio não cala a leva)', async () => {
    const { h, done } = host({
      read: async (f) => {
        if (f.name === 'f1.png') return { fail: 'nao-abriu' };
        if (f.name === 'f2.png') return { fail: 'grande' };
        if (f.name === 'f3.png') throw new Error('memória');
        return { image: f.name, bytes: 1 };
      },
    });
    await new ImportQueue(h).add(files(5), null, [{ name: 'nota.txt', why: 'nao-imagem' }]);
    expect(done[0].made).toEqual(['f0.png', 'f4.png']);
    expect(done[0].left).toEqual([
      { name: 'nota.txt', why: 'nao-imagem' },
      { name: 'f1.png', why: 'nao-abriu' },
      { name: 'f2.png', why: 'grande' },
      { name: 'f3.png', why: 'nao-abriu' },
    ]);
  });

  it('outra leva no meio entra no fim da fila (com a pasta dela), e a leva toda acaba num fim só', async () => {
    const { h, lotes, done } = host();
    const q = new ImportQueue(h, { count: 2, bytes: 1e9 });
    const first = q.add(files(3, 'a'), null);
    const second = q.add(files(2, 'b'), 'pasta');
    expect(q.total()).toBe(5);
    await Promise.all([first, second]);
    expect(lotes.map((l) => [l.folder, l.images.join()])).toEqual([
      [null, 'a0.png,a1.png'],
      [null, 'a2.png'],
      ['pasta', 'b0.png,b1.png'],
    ]);
    expect(done.length).toBe(1);
    expect(done[0].made.length).toBe(5);
  });

  it('Parar: o que chegou fica; o lote no meio e o resto não vêm, com o motivo', async () => {
    let q!: ImportQueue<string, string>;
    const { h, done } = host({
      read: async (f) => {
        if (f.name === 'f4.png') q.stop();
        return { image: f.name, bytes: 1 };
      },
    });
    q = new ImportQueue(h, { count: 3, bytes: 1e9 });
    await q.add(files(9), null);
    expect(done[0].made).toEqual(['f0.png', 'f1.png', 'f2.png']);
    expect(done[0].left.map((l) => l.why)).toEqual(Array(6).fill('parou'));
    expect(done[0].left.map((l) => l.name)).toContain('f3.png');
    expect(q.read()).toBe(9);
  });

  it('a leva solta logo depois do Parar não conta como parada: vem depois, numa leva nova', async () => {
    let q!: ImportQueue<string, string>;
    let second: Promise<void> | undefined;
    const { h, done } = host({
      read: async (f) => {
        if (f.name === 'f1.png') {
          q.stop();
          second = q.add(files(2, 'novo'), null);
        }
        return { image: f.name, bytes: 1 };
      },
    });
    q = new ImportQueue(h, { count: 3, bytes: 1e9 });
    await q.add(files(4), null);
    await second;
    expect(done.length).toBe(2);
    expect(done[0].left.map((l) => l.name)).not.toContain('novo0.png');
    expect(done[1].made).toEqual(['novo0.png', 'novo1.png']);
  });

  it('a pergunta cancelada para a fila: o lote dela e o resto ficam de fora como cancelados', async () => {
    let n = 0;
    const { h, done } = host({ land: async (l) => (++n === 2 ? { made: [], left: [], cancelled: true } : { made: l.images, left: [] }) });
    await new ImportQueue(h, { count: 2, bytes: 1e9 }).add(files(6), null);
    expect(done[0].made).toEqual(['f0.png', 'f1.png']);
    expect(done[0].left.map((l) => `${l.name} ${l.why}`)).toEqual(['f2.png cancelou', 'f3.png cancelou', 'f4.png cancelou', 'f5.png cancelou']);
  });

  it('a página que sai no meio da pergunta: o que não veio é "saiu", não "cancelou"', async () => {
    let q!: ImportQueue<string, string>;
    const { h, done } = host({
      land: async (l) => {
        if (l.first) return { made: l.images, left: [] };
        q.stop('saiu');
        return { made: [], left: [], cancelled: true };
      },
    });
    q = new ImportQueue(h, { count: 2, bytes: 1e9 });
    await q.add(files(5), null);
    expect(done[0].left.map((l) => l.why)).toEqual(['saiu', 'saiu', 'saiu']);
  });

  it('a galeria cheia para a fila na hora: o resto nem é lido', async () => {
    let made = 0;
    const read = jasmine.createSpy('read').and.callFake(async (f: File) => ({ image: f.name, bytes: 1 }));
    const { h, done } = host({
      read,
      full: () => made >= 2,
      land: async (l) => {
        made += l.images.length;
        return { made: l.images, left: [] };
      },
    });
    await new ImportQueue(h, { count: 2, bytes: 1e9 }).add(files(7), null);
    expect(read).toHaveBeenCalledTimes(2);
    expect(done[0].left.map((l) => l.why)).toEqual(Array(5).fill('cheia'));
  });

  it('cada leva começa a contar do zero', async () => {
    const { h, done } = host();
    const q = new ImportQueue(h);
    await q.add(files(3), null);
    await q.add(files(2), null);
    expect(done.map((d) => d.made.length)).toEqual([3, 2]);
    expect([q.total(), q.read(), q.made()]).toEqual([2, 2, 2]);
  });
});
