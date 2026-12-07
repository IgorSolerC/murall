import { DEFAULT_CATEGORIES, DEFAULT_PERSON, Entry, SpendingCategory, rowsIn } from './spending';
import { DimensionId, breakdown, isOver, smallParts } from './spending-breakdown';
import { SpendingFilter, filterEntries, filterRows } from './spending-filter';

let seq = 0;
function entry(over: Partial<Entry>): Entry {
  seq++;
  const at = `2026-10-01T10:00:00.${String(seq).padStart(3, '0')}Z`;
  return { id: `b${seq}`, title: 'Coisa', amount: 1000, flow: 'saida', category: 'outros', pay: 'avista', date: '2026-10-05', createdAt: at, at, ...over };
}

const AT = '2026-10-01T00:00:00.000Z';
const people = [DEFAULT_PERSON, { id: 'bruna', name: 'Bruna', at: AT }];
const categories = [...DEFAULT_CATEGORIES];
const book = { categories, people };
const withBudget = (id: string, budget: number): SpendingCategory[] => categories.map((c) => (c.id === id ? { ...c, budget } : c));
const dims = (entries: Entry[], b: Parameters<typeof breakdown>[2] = book, months = ['2026-10'], filter: SpendingFilter = {}) =>
  breakdown((id?: DimensionId) => (id ? filterEntries(entries, filter, { ...b, entries, refunds: new Map() }, id) : entries), months, b);
const brief = (d: ReturnType<typeof breakdown>[number]) => d.parts.map((p) => [p.name, p.amount, Math.round(p.share * 100)]);

describe('Gastos: Para onde foi', () => {
  const book3 = [
    entry({ title: 'Aluguel', amount: 60000, category: 'aluguel', monthly: true, pay: 'pix', need: 'indispensavel', date: '2026-09-10' }),
    entry({ title: 'Violão', amount: 20000, category: 'luxo', installments: 10, pay: 'parcelado', need: 'luxo' }),
    entry({ title: 'Jantar', amount: 15000, category: 'comida', pay: 'pix', need: 'conforto', people: ['eu', 'bruna'] }),
    entry({ title: 'Café', amount: 5000, category: 'comida' }),
    entry({ title: 'Salário', amount: 900000, flow: 'entrada', category: 'renda', pay: undefined, monthly: true }),
  ];

  it('as quatro divisões partem o mesmo total, cada uma sem repetir nada', () => {
    const list = dims(book3);
    expect(list.map((d) => d.name)).toEqual(['Categoria', 'Precisava?', 'Pagamento', 'Pessoas']);
    expect(brief(list[0])).toEqual([
      ['Aluguel', 60000, 60],
      ['Comida', 20000, 20],
      ['Item', 20000, 20],
    ]);
    expect(brief(list[1])).toEqual([
      ['Luxo', 20000, 20],
      ['Conforto', 15000, 15],
      ['Indispensável', 60000, 60],
      ['Sem resposta', 5000, 5],
    ]);
    // o fixo no Pix é Todo mês: as fatias não se sobrepõem
    expect(brief(list[2])).toEqual([
      ['À vista', 5000, 5],
      ['Pix', 15000, 15],
      ['Parcelado', 20000, 20],
      ['Todo mês', 60000, 60],
    ]);
    expect(brief(list[3])).toEqual([
      ['Eu', 92500, 93],
      ['Bruna', 7500, 8],
    ]);
    for (const d of list) expect(d.parts.reduce((t, p) => t + p.amount, 0)).withContext(d.name).toBe(100000);
  });

  it('o filtro de cada pedaço deixa na fita os gastos que somam o valor dele', () => {
    const rows = rowsIn(book3, '2026-10');
    const ctx = { categories, people, refunds: new Map<string, number>(), entries: book3 };
    for (const d of dims(book3)) {
      if (d.id === 'person') continue;
      for (const p of d.parts) {
        const sum = filterRows(rows, { [d.id]: [...p.values] }, ctx).reduce((t, r) => t + r.amount, 0);
        expect(sum).withContext(`${d.name}: ${p.name}`).toBe(p.amount);
      }
    }
  });

  it('cada divisão ignora o filtro do próprio grupo, e segue o dos outros', () => {
    const list = dims(book3, book, ['2026-10'], { category: ['comida'] });
    expect(brief(list[0]).length).toBe(3);
    expect(brief(list[1])).toEqual([
      ['Conforto', 15000, 75],
      ['Sem resposta', 5000, 25],
    ]);
    expect(brief(list[2])).toEqual([
      ['À vista', 5000, 25],
      ['Pix', 15000, 75],
    ]);
    // com dois grupos ligados, cada um segue o outro
    const two = dims(book3, book, ['2026-10'], { category: ['comida'], need: ['conforto'] });
    expect(brief(two[0])).toEqual([['Comida', 15000, 100]]);
    expect(brief(two[1]).length).toBe(2);
    expect(brief(two[3])).toEqual([
      ['Eu', 7500, 50],
      ['Bruna', 7500, 50],
    ]);
  });

  it('com a Bruna escolhida, as outras divisões são a parte dela, e as Pessoas continuam inteiras', () => {
    const list = dims(book3, book, ['2026-10'], { person: ['bruna'] });
    expect(brief(list[0])).toEqual([['Comida', 7500, 100]]);
    expect(brief(list[3])).toEqual([
      ['Eu', 92500, 93],
      ['Bruna', 7500, 8],
    ]);
  });

  it('filtrado no que foi só com você, as Pessoas dizem isso (Eu, 100%)', () => {
    expect(brief(dims(book3, book, ['2026-10'], { category: ['aluguel'] })[3])).toEqual([['Eu', 60000, 100]]);
  });

  it('a divisão que o filtro esvaziou continua no lugar, vazia', () => {
    const list = dims(book3, book, ['2026-10'], { entry: ['nenhum'] });
    expect(list.map((d) => [d.id, d.parts.length])).toEqual([
      ['category', 0],
      ['need', 0],
      ['pay', 0],
      ['person', 0],
    ]);
  });

  it('só você em tudo: sem Pessoas; nada saiu: só a Categoria, vazia', () => {
    expect(dims([entry({})]).map((d) => d.id)).toEqual(['category', 'need', 'pay']);
    expect(dims([]).map((d) => [d.id, d.parts.length])).toEqual([['category', 0]]);
  });

  it('as categorias que sumiram do livro são um pedaço só, que escolhe todas', () => {
    const cat = dims([entry({ category: 'sumiu-b' }), entry({ category: 'sumiu-a', amount: 500 })])[0];
    expect(brief(cat)).toEqual([['Sem categoria', 1500, 100]]);
    expect(cat.parts[0].values).toEqual(['sumiu-a', 'sumiu-b']);
  });

  it('a categoria com limite aparece mesmo sem gasto, e a que passou dele avisa', () => {
    const cat = dims([entry({ category: 'comida', amount: 30000 })], { categories: withBudget('comida', 20000), people })[0];
    expect(isOver(cat.parts[0])).toBeTrue();
    const empty = dims([entry({ category: 'outros' })], { categories: withBudget('mercado', 20000), people })[0];
    expect(brief(empty)).toEqual([
      ['Outros', 1000, 100],
      ['Mercado', 0, 0],
    ]);
    expect(isOver(empty.parts[1])).toBeFalse();
  });

  it('vários meses: os pedaços somados', () => {
    const list = dims(book3, book, ['2026-09', '2026-10']);
    expect(brief(list.find((d) => d.id === 'pay')!).at(-1)).toEqual(['Todo mês', 120000, 75]);
    const onlyThree = breakdown(() => book3, ['2026-09', '2026-10'], book, ['need', 'pay', 'person']);
    expect(onlyThree.map((d) => d.id)).toEqual(['need', 'pay', 'person']);
    expect(onlyThree).toEqual(list.filter((d) => d.id !== 'category'));
  });

  it('o reembolso desconta do pedaço do gasto em todas as divisões', () => {
    const jantar = entry({ title: 'Jantar', amount: 60000, category: 'comida', pay: 'pix', people: ['eu', 'bruna'], need: 'luxo' });
    const back = entry({ title: 'Volta', amount: 20000, flow: 'entrada', category: 'reembolso', pay: undefined, refundOf: jantar.id });
    for (const d of dims([jantar, back])) expect(d.parts.reduce((t, p) => t + p.amount, 0)).withContext(d.name).toBe(40000);
  });

  describe('os menores', () => {
    const many = [entry({ category: 'aluguel', amount: 90000 }), entry({ category: 'comida', amount: 4000 }), entry({ category: 'mercado', amount: 3000 }), entry({ category: 'conta', amount: 3000 })];

    it('menos de 5%, dois ou mais, se juntam; o escolhido e o que passou do limite ficam', () => {
      const cat = dims(many)[0];
      expect(smallParts(cat, {}).map((p) => p.name)).toEqual(['Comida', 'Conta', 'Mercado']);
      expect(smallParts(cat, { category: ['conta'] }).map((p) => p.name)).toEqual(['Comida', 'Mercado']);
      const over = dims(many, { categories: withBudget('comida', 1000), people })[0];
      expect(smallParts(over, {}).map((p) => p.name)).toEqual(['Conta', 'Mercado']);
      expect(smallParts(dims(many.slice(0, 2))[0], {})).toEqual([]);
    });

    it('só na Categoria e nas Pessoas', () => {
      const tiny = [entry({ amount: 96000, need: 'luxo' }), entry({ amount: 2000, need: 'conforto' }), entry({ amount: 2000, pay: 'pix' })];
      const list = dims(tiny);
      for (const id of ['need', 'pay']) expect(smallParts(list.find((d) => d.id === id)!, {})).toEqual([]);
    });

    it('todos pequenos: os cinco maiores ficam à mostra', () => {
      const cats: SpendingCategory[] = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, name: `C${i}`, flow: 'saida', color: 'azul', at: AT }));
      const all = dims(cats.map((c, i) => entry({ category: c.id, amount: 1000 - i })), { categories: cats, people })[0];
      expect(smallParts(all, {}).length).toBe(25);
    });
  });
});
