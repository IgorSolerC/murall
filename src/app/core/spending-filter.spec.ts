import { DEFAULT_CATEGORIES, DEFAULT_PERSON, Entry, rowsIn, spentByCategory, totals } from './spending';
import { FilterContext, SpendingFilter, filterChips, filterCount, filterEntries, filterGroups, filterRows, isFiltered, onlyIn, pickPart, toggleFilter, withGroup } from './spending-filter';

let seq = 0;
function entry(over: Partial<Entry>): Entry {
  seq++;
  const at = `2026-10-01T10:${String(Math.floor(seq / 60) % 60).padStart(2, '0')}:${String(seq % 60).padStart(2, '0')}.000Z`;
  return { id: `f${seq}`, title: 'Coisa', amount: 1000, flow: 'saida', category: 'outros', pay: 'avista', date: '2026-10-05', createdAt: at, at, ...over };
}

const jantar = entry({ title: 'Jantar', category: 'comida', people: ['eu', 'bruna'], need: 'conforto' });
const entries = [
  jantar,
  entry({ title: 'Uber', pay: 'pix', category: 'transporte' }),
  entry({ title: 'Violão', pay: 'parcelado', installments: 10, date: '2026-08-03', category: 'luxo', need: 'luxo' }),
  entry({ title: 'Aluguel', monthly: true, date: '2026-01-10', category: 'aluguel', need: 'indispensavel' }),
  entry({ title: 'Salário', flow: 'entrada', pay: undefined, monthly: true, category: 'renda', date: '2026-01-05' }),
  entry({ title: 'Pix da Bruna', flow: 'entrada', pay: undefined, category: 'reembolso', refundOf: jantar.id }),
  entry({ title: 'Tênis', date: '2026-11-03', shift: -1, category: 'luxo' }),
];
const rows = rowsIn(entries, '2026-10');
const ctx: FilterContext = {
  categories: DEFAULT_CATEGORIES,
  people: [DEFAULT_PERSON, { id: 'bruna', name: 'Bruna', at: '2026-10-01T00:00:00.000Z' }],
  refunds: new Map([[jantar.id, 500]]),
  entries,
};
const titles = (f: Parameters<typeof filterRows>[1]) => filterRows(rows, f, ctx).map((r) => r.entry.title).sort();

describe('Gastos: os filtros da fita', () => {
  it('dentro do grupo vale qualquer uma; entre grupos, todas', () => {
    expect(titles({ flow: ['entrada'] })).toEqual(['Pix da Bruna', 'Salário']);
    expect(titles({ kind: ['parcela'] })).toEqual(['Violão']);
    // sem as parcelas e sem os fixos
    expect(titles({ kind: ['uma'] })).toEqual(['Jantar', 'Pix da Bruna', 'Tênis', 'Uber']);
    expect(titles({ kind: ['uma', 'fixo'], flow: ['saida'] })).toEqual(['Aluguel', 'Jantar', 'Tênis', 'Uber']);
    expect(titles({ pay: ['pix'] })).toEqual(['Uber']);
    // as fatias do Pagamento não se sobrepõem, e nenhuma traz entradas
    expect(titles({ pay: ['fixo'] })).toEqual(['Aluguel']);
    expect(titles({ pay: ['parcela', 'pix'] })).toEqual(['Uber', 'Violão']);
    expect(titles({ entry: [jantar.id] })).toEqual(['Jantar']);
    expect(titles({ need: ['sem'] })).toEqual(['Tênis', 'Uber']);
    expect(titles({ person: ['bruna'] })).toEqual(['Jantar']);
    expect(titles({ person: ['eu'], category: ['luxo'] })).toEqual(['Tênis', 'Violão']);
    expect(titles({ other: ['reembolso', 'voltou'] })).toEqual(['Jantar', 'Pix da Bruna']);
    expect(titles({ other: ['outro-mes'] })).toEqual(['Tênis']);
  });

  it('cada opção conta o que mostraria com os outros grupos como estão; a zerada fica apagada', () => {
    const f = { flow: ['saida'] };
    const groups = filterGroups(rows.map((r) => r.entry), f, ctx);
    const flow = groups.find((g) => g.key === 'flow')!;
    expect(flow.options.map((o) => [o.value, o.n, o.on])).toEqual([
      ['saida', 5, true],
      ['entrada', 2, false],
    ]);
    const kind = groups.find((g) => g.key === 'kind')!;
    expect(kind.options.map((o) => o.n)).toEqual([3, 1, 1]);
    // só as categorias do mês
    expect(groups.find((g) => g.key === 'category')!.options.map((o) => o.value)).toEqual(['comida', 'aluguel', 'luxo', 'transporte', 'renda', 'reembolso']);
    expect(groups.map((g) => g.key)).toEqual(['flow', 'kind', 'pay', 'need', 'category', 'person', 'other']);
  });

  it('Com quem e Marcas só aparecem quando têm o que separar', () => {
    const plain = [entry({})];
    expect(filterGroups(plain, {}, ctx).map((g) => g.key)).toEqual(['flow', 'kind', 'pay', 'need', 'category']);
  });

  it('ligar, desligar, contar e os adesivos com X', () => {
    let f = toggleFilter({}, 'pay', 'pix');
    f = toggleFilter(f, 'person', 'bruna');
    expect(filterCount(f)).toBe(2);
    expect(onlyIn(f, 'person')).toBe('bruna');
    expect(filterChips(f, ctx).map((c) => c.label)).toEqual(['Pix', 'Com Bruna']);
    f = toggleFilter(f, 'pay', 'pix');
    expect(f).toEqual({ person: ['bruna'] });
    expect(withGroup(f, 'person', [])).toEqual({});
    // um lançamento escolhido tem adesivo, e não tem linha na cartela
    expect(filterChips({ entry: [jantar.id, 'sumiu'] }, ctx).map((c) => c.label)).toEqual(['Jantar', 'Lançamento']);
    expect(filterGroups(entries, { entry: [jantar.id] }, ctx).some((g) => g.key === 'entry')).toBeFalse();
  });

  describe('o livro filtrado (o que os gráficos e os totais contam)', () => {
    const net = (f: SpendingFilter, skip?: Parameters<typeof filterEntries>[3]) => {
      const list = filterEntries(entries, f, ctx, skip);
      const t = totals(rowsIn(list, '2026-10'), list);
      return [t.income, t.spent];
    };

    it('sem nada ligado (ou só o grupo ignorado), é a mesma lista', () => {
      expect(filterEntries(entries, {}, ctx)).toBe(entries);
      expect(filterEntries(entries, { category: ['comida'] }, ctx, 'category')).toBe(entries);
      expect(filterEntries(entries, { category: [] }, ctx)).toBe(entries);
    });

    it('o reembolso acompanha o gasto dele, mesmo sem passar no filtro', () => {
      // o jantar de 1000 voltou inteiro (o Pix da Bruna é de 1000)
      const back = { ...entries[5], amount: 400 };
      const list = [...entries.slice(0, 5), back, entries[6]];
      const shown = filterEntries(list, { category: ['comida'] }, ctx);
      expect(shown.map((e) => e.title)).toEqual(['Jantar', 'Pix da Bruna']);
      expect(spentByCategory(rowsIn(shown, '2026-10'), shown)).toEqual([{ id: 'comida', amount: 600 }]);
      // e não aparece sozinho quando o gasto ficou de fora
      expect(filterEntries(list, { category: ['transporte'] }, ctx).map((e) => e.title)).toEqual(['Uber']);
    });

    it('a entrada escolhida por ela mesma conta como entrada (o total é a soma do que a fita mostra)', () => {
      expect(net({ other: ['reembolso'] })).toEqual([1000, 0]);
      expect(net({ flow: ['entrada'] })).toEqual([2000, 0]);
    });

    it('com pessoas, cada valor é a parte delas; com todas, o gasto inteiro', () => {
      const dinner = { ...jantar, amount: 1001, refundOf: undefined };
      const list = [dinner, entry({ title: 'Só meu', amount: 300 })];
      const amounts = (person: string[]) => filterEntries(list, { person }, ctx).map((e) => [e.title, e.amount]);
      expect(amounts(['bruna'])).toEqual([['Jantar', 500]]);
      expect(amounts(['eu'])).toEqual([['Jantar', 501], ['Só meu', 300]]);
      expect(amounts(['eu', 'bruna'])).toEqual([['Jantar', 1001], ['Só meu', 300]]);
    });

    it('a parte da pessoa vale no reembolso do gasto e nos valores de um fixo mês a mês', () => {
      const rent = entry({ title: 'Casa', monthly: true, amount: 1000, values: { '2026-11': 2000 }, people: ['eu', 'bruna'] });
      const back = entry({ title: 'Volta', flow: 'entrada', amount: 200, refundOf: rent.id, pay: undefined });
      const shown = filterEntries([rent, back], { person: ['bruna'] }, ctx);
      expect(shown.map((e) => e.amount)).toEqual([500, 100]);
      expect(rowsIn(shown, '2026-11')[0].amount).toBe(1000);
      // o livro não muda
      expect([rent.amount, rent.values]).toEqual([1000, { '2026-11': 2000 }]);
    });

    it('o total filtrado é a soma das fatias escolhidas', () => {
      const [, a] = net({ pay: ['pix'] });
      const [, b] = net({ pay: ['fixo'] });
      expect(net({ pay: ['pix', 'fixo'] })[1]).toBe(a + b);
    });
  });

  describe('escolher num gráfico', () => {
    const comida = { key: 'category', values: ['comida'], add: false } as const;

    it('o clique mostra só aquilo, no lugar do que estava; de novo, tira', () => {
      expect(pickPart({ need: ['luxo'], category: ['luxo'] }, comida)).toEqual({ category: ['comida'] });
      expect(pickPart({ category: ['comida'] }, comida)).toEqual({});
      // ligado junto de outra coisa, o clique deixa só ele
      expect(pickPart({ category: ['comida'], need: ['luxo'] }, comida)).toEqual({ category: ['comida'] });
      expect(pickPart({ category: ['comida', 'luxo'] }, comida)).toEqual({ category: ['comida'] });
    });

    it('com Ctrl ou Shift, soma (ou tira): no mesmo grupo e entre os grupos', () => {
      const add = { ...comida, add: true };
      expect(pickPart({ category: ['luxo'] }, add)).toEqual({ category: ['luxo', 'comida'] });
      expect(pickPart({ need: ['luxo'] }, add)).toEqual({ need: ['luxo'], category: ['comida'] });
      expect(pickPart({ need: ['luxo'], category: ['comida'] }, add)).toEqual({ need: ['luxo'] });
      expect(pickPart({}, add)).toEqual({ category: ['comida'] });
    });

    it('um pedaço de vários valores (Sem categoria) entra e sai inteiro', () => {
      const orphan = { key: 'category', values: ['x', 'y'], add: true } as const;
      expect(pickPart({ category: ['x'] }, orphan)).toEqual({ category: ['x', 'y'] });
      expect(pickPart({ category: ['x', 'y', 'comida'] }, orphan)).toEqual({ category: ['comida'] });
    });

    it('um gráfico só mostra uma parte quando há filtro de outro grupo', () => {
      expect(isFiltered({ category: ['comida'] }, 'category')).toBeFalse();
      expect(isFiltered({ category: ['comida'] }, 'need')).toBeTrue();
      expect(isFiltered({ category: [] })).toBeFalse();
    });
  });
});
