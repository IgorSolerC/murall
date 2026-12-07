import { STOCKS } from './review';
import {
  DEFAULT_CATEGORIES,
  Entry,
  SpendingState,
  activeMonths,
  brl,
  dailyBalance,
  daysLeft,
  dayIn,
  drawCategoryColor,
  firstMonth,
  fixedValue,
  installmentsAhead,
  isDay,
  mergeSpending,
  monthsBetween,
  openPlans,
  moneyInput,
  moneyShort,
  parseMoney,
  refundKey,
  refundsByExpense,
  rowIn,
  rowsByMonths,
  rowsIn,
  sanitizeEntry,
  sanitizeSpending,
  shareOf,
  shiftMonth,
  spendingToSync,
  splitAmount,
  spentByCategory,
  spentByNeed,
  spentByPerson,
  suggestions,
  titleKey,
  totals,
  INVESTMENT,
  REDEMPTION,
  isFixedCategory,
  withoutSavings,
} from './spending';

let seq = 0;
function entry(over: Partial<Entry>): Entry {
  seq++;
  const at = `2026-10-01T10:${String(Math.floor(seq / 60) % 60).padStart(2, '0')}:${String(seq % 60).padStart(2, '0')}.000Z`;
  return { id: `g${seq}`, title: 'Coisa', amount: 1000, flow: 'saida', category: 'outros', pay: 'avista', date: '2026-10-05', createdAt: at, at, ...over };
}

describe('Gastos: dinheiro', () => {
  it('lê o valor como se escreve no Brasil', () => {
    expect(parseMoney('44,90')).toBe(4490);
    expect(parseMoney('1.234,56')).toBe(123456);
    expect(parseMoney('R$ 4.559')).toBe(455900);
    expect(parseMoney('12.5')).toBe(1250);
    expect(parseMoney('12.50')).toBe(1250);
    expect(parseMoney('1.399')).toBe(139900);
    expect(parseMoney('44,')).toBe(4400);
    expect(parseMoney('0')).toBeNull();
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('1,2,3')).toBeNull();
    // aritmética inteira exata nos limites e em valores chatos de ponto flutuante
    expect(parseMoney('0,01')).toBe(1);
    expect(parseMoney('19,99')).toBe(1999);
    expect(parseMoney('1.15')).toBe(115);
    expect(parseMoney('9.999.999,99')).toBe(999_999_999);
    expect(parseMoney('10.000.000,00')).toBe(1_000_000_000);
    expect(parseMoney('10.000.000,01')).toBeNull();
    expect(moneyInput(1)).toBe('0,01');
    expect(moneyInput(1999)).toBe('19,99');
    expect(moneyInput(1_000_000_000)).toBe('10000000,00');
  });

  it('escreve com o R$ e o sinal na frente', () => {
    expect(brl(123456)).toBe('R$ 1.234,56');
    expect(brl(-1200)).toBe('−R$ 12,00');
  });
});

describe('Gastos: meses', () => {
  it('anda pelos meses e conta a distância', () => {
    expect(shiftMonth('2026-11', 3)).toBe('2027-02');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('0026-01', -1)).toBe('0025-12');
    expect(shiftMonth('0000-01', -5)).toBe('0000-01');
    expect(monthsBetween('2026-05', '2027-02')).toBe(9);
    expect(dayIn('2027-02', '2026-01-31')).toBe('2027-02-28');
    expect(dayIn('2028-02', '2026-01-31')).toBe('2028-02-29');
  });

  it('rowsByMonths produz o mesmo resultado exato de rowsIn em vários meses (virada de ano, fatura, parcelas e fixos)', () => {
    const list = [
      entry({ title: 'Avulso', amount: 1500, date: '2026-12-15' }),
      entry({ title: 'Fatura +1', amount: 2500, date: '2026-12-30', shift: 1 }),
      entry({ title: 'Parcela -1', amount: 3000, installments: 3, pay: 'parcelado', date: '2027-01-03', shift: -1 }),
      entry({ title: 'Fixo', amount: 4000, monthly: true, date: '2026-11-31', values: { '2027-01': 4500 }, skip: ['2026-12'], until: '2027-02' }),
    ];
    const months = ['2026-11', '2026-12', '2027-01', '2027-02', '2027-03'];
    const grouped = rowsByMonths(list, months, true);
    for (const m of months) expect(grouped.get(m)).withContext(m).toEqual(rowsIn(list, m));
  });
});

describe('Gastos: o mês', () => {
  it('a parcela de cada mês, com o número dela', () => {
    const violao = entry({ title: 'Violão', amount: 13990, pay: 'parcelado', installments: 10, date: '2026-04-15' });
    expect(rowIn(violao, '2026-03')).toBeNull();
    expect(rowIn(violao, '2026-10')!.part).toEqual({ n: 7, of: 10 });
    expect(rowIn(violao, '2026-10')!.day).toBe('2026-10-15');
    expect(rowIn(violao, '2027-01')!.part).toEqual({ n: 10, of: 10 });
    expect(rowIn(violao, '2027-02')).toBeNull();
  });

  it('o fixo se repete, muda de valor dali em diante, pula um mês e acaba', () => {
    const luz = entry({ title: 'Luz', amount: 14505, monthly: true, date: '2026-08-10', values: { '2026-10': 16000 }, skip: ['2026-11'], until: '2027-01' });
    expect(rowIn(luz, '2026-07')).toBeNull();
    expect(rowIn(luz, '2026-09')!.amount).toBe(14505);
    expect(rowIn(luz, '2026-10')!.amount).toBe(16000);
    expect(rowIn(luz, '2026-11')).toBeNull();
    expect(rowIn(luz, '2026-12')!.amount).toBe(16000);
    expect(rowIn(luz, '2027-02')).toBeNull();
    expect(fixedValue(luz, '2026-09')).toBe(14505);
  });

  it('os totais, o que já vinha de antes e o saldo dia a dia', () => {
    const list = [
      entry({ title: 'Salário', amount: 455900, flow: 'entrada', category: 'renda', date: '2026-10-05', pay: undefined }),
      entry({ title: 'Aluguel', amount: 219172, monthly: true, date: '2026-09-10' }),
      entry({ title: 'Violão', amount: 13990, installments: 10, pay: 'parcelado', date: '2026-04-15' }),
      entry({ title: 'Ifood', amount: 4454, date: '2026-10-02' }),
    ];
    const rows = rowsIn(list, '2026-10');
    expect(rows.map((r) => r.entry.title)).toEqual(['Violão', 'Aluguel', 'Salário', 'Ifood']);
    expect(totals(rows)).toEqual({ income: 455900, spent: 219172 + 13990 + 4454, balance: 455900 - 237616, committed: 219172 + 13990, redeemed: 0 });
    const days = dailyBalance(rows, '2026-10');
    expect(days.length).toBe(31);
    expect(days[0].balance).toBe(0);
    expect(days[1].balance).toBe(-4454);
    expect(days[4].balance).toBe(455900 - 4454);
    expect(days[30].balance).toBe(455900 - 237616);
    expect(dailyBalance(rows, '2026-10', '2026-10-03').length).toBe(3);
    expect(daysLeft('2026-10', '2026-10-26')).toBe(6);
    expect(daysLeft('2026-09', '2026-10-26')).toBe(0);
  });

  it('o reembolso ligado tira o valor da categoria do gasto', () => {
    const churras = entry({ title: 'Churrasco', amount: 42200, category: 'eventos' });
    const list = [
      churras,
      entry({ title: 'Reembolso', amount: 7218, flow: 'entrada', category: 'reembolso', refundOf: churras.id, pay: undefined }),
      entry({ title: 'Reembolso', amount: 50000, flow: 'entrada', category: 'reembolso', refundOf: churras.id, pay: undefined }),
      entry({ title: 'Show', amount: 6700, category: 'eventos' }),
    ];
    expect(spentByCategory(rowsIn(list, '2026-10'), list)).toEqual([{ id: 'eventos', amount: 0 }]);
    // nos totais também: desconta do que saiu (o mesmo que os envelopes somam, nunca abaixo de zero); o que
    // passa do que saiu na categoria conta como entrada, e o saldo é o mesmo
    const t = totals(rowsIn(list, '2026-10'), list);
    expect([t.income, t.spent, t.balance]).toEqual([57218 - 48900, 0, -(42200 + 6700) + 57218]);
    expect(totals(rowsIn(list, '2026-10')).income).toBe(57218);
  });

  it('o reembolso de um fixo ou de uma parcela é do mês que ele diz; sem dizer, do mês dele', () => {
    const netflix = entry({ title: 'Netflix', amount: 5590, monthly: true, date: '2026-08-05' });
    const violao = entry({ title: 'Violão', amount: 13990, installments: 10, pay: 'parcelado', date: '2026-09-12' });
    const volta = (over: Partial<Entry>) => entry({ title: 'Volta', amount: 1000, flow: 'entrada', category: 'reembolso', pay: undefined, date: '2026-11-03', ...over });
    const list = [netflix, violao, volta({ refundOf: netflix.id, refundMonth: '2026-10' }), volta({ refundOf: netflix.id, amount: 300 }), volta({ refundOf: violao.id, refundMonth: '2026-09', amount: 500 })];
    const back = refundsByExpense(list);
    expect(['2026-09', '2026-10', '2026-11'].map((m) => back.get(refundKey(netflix, m)) ?? 0)).toEqual([0, 1000, 300]);
    expect(['2026-09', '2026-10'].map((m) => back.get(refundKey(violao, m)) ?? 0)).toEqual([500, 0]);
    // o total continua pelo id (o filtro "voltou")
    expect(back.get(netflix.id)).toBe(1300);
    // as contas são as de sempre: desconta na categoria do gasto, no mês do reembolso
    expect(totals(rowsIn(list, '2026-11'), list).spent).toBe(5590 + 13990 - 1800);
    // o mês só vale com o gasto, e numa entrada
    const kept = sanitizeSpending({ entries: list }).entries.find((e) => e.refundMonth === '2026-10');
    expect(kept?.refundOf).toBe(netflix.id);
    expect(sanitizeEntry({ ...volta({}), refundMonth: '2026-10' })!.refundMonth).toBeUndefined();
    expect(sanitizeEntry({ ...volta({ refundOf: 'x' }), refundMonth: 'ontem' as string })!.refundMonth).toBeUndefined();
  });

  it('os meses com lançamento, do mais antigo ao mais novo', () => {
    const list = [entry({ date: '2026-10-02' }), entry({ date: '2026-07-02' }), entry({ date: '2026-09-02' })];
    expect(activeMonths(list)).toEqual(['2026-07', '2026-09', '2026-10']);
  });

  it('os carnês abertos e o que ainda vem pela frente', () => {
    const list = [
      entry({ title: 'Violão', amount: 13990, installments: 10, pay: 'parcelado', date: '2026-04-15' }),
      entry({ title: 'Steam', amount: 6096, installments: 3, pay: 'parcelado', date: '2026-08-15' }),
      entry({ title: 'Mic', amount: 14308, installments: 2, pay: 'parcelado', date: '2026-12-01' }),
    ];
    expect(openPlans(list, '2026-10').map((p) => [p.entry.title, p.current, p.of, p.left, p.last])).toEqual([
      ['Steam', 3, 3, 0, '2026-10'],
      // no mesmo último mês, o que ainda deve mais primeiro
      ['Violão', 7, 10, 3 * 13990, '2027-01'],
      ['Mic', 1, 2, 2 * 14308, '2027-01'],
    ]);
    expect(installmentsAhead(list, '2026-10')).toEqual({ total: 3 * 13990 + 2 * 14308, nextMonth: 13990, last: '2027-01' });
  });
});

describe('Gastos: semelhanças', () => {
  it('a chave do nome ignora acento, caixa e a parcela escrita à mão', () => {
    expect(titleKey('Steam 3/3')).toBe('steam');
    expect(titleKey('Violão (7/10)')).toBe('violao');
    expect(titleKey('  IFOOD ')).toBe('ifood');
  });

  it('sugere pelo começo de qualquer palavra, o mais usado primeiro, com o último valor', () => {
    const list = [
      entry({ title: 'Ifood', amount: 4939, category: 'comida', createdAt: '2026-10-01T00:00:00.000Z' }),
      entry({ title: 'iFood', amount: 4454, category: 'comida', createdAt: '2026-10-03T00:00:00.000Z' }),
      entry({ title: 'Compras Extra', amount: 8177, category: 'mercado' }),
    ];
    const s = suggestions(list, 'if');
    expect(s.map((x) => [x.title, x.amount, x.times])).toEqual([['iFood', 4454, 2]]);
    expect(suggestions(list, 'ext')[0].category).toBe('mercado');
  });
});

describe('Gastos: guardar e juntar', () => {
  it('começa com as categorias da planilha e só vai para a nuvem com algo da pessoa', () => {
    const empty = sanitizeSpending(null);
    expect(empty.categories.map((c) => c.id)).toEqual(DEFAULT_CATEGORIES.map((c) => c.id));
    expect(spendingToSync(empty)).toBeNull();
    expect(spendingToSync({ ...empty, entries: [entry({})] })).not.toBeNull();
  });

  it('confere cada peça: valor inteiro positivo, dia válido, parcelas só nas saídas', () => {
    const st = sanitizeSpending({
      entries: [
        entry({ amount: -5 }),
        entry({ amount: 10.5 }),
        entry({ date: '2026-13-01' }),
        { ...entry({ title: 'Ok', flow: 'entrada', category: 'renda' }), installments: 3, pay: 'pix' },
        { ...entry({ title: 'Parcelado sem parcelas' }), pay: 'parcelado' },
      ],
      categories: [{ id: 'sushi', name: 'Sushi', flow: 'saida', color: 'rosa', at: '2026-10-01T00:00:00.000Z', budget: 60000 }],
    });
    expect(st.entries.map((e) => [e.title, e.installments, e.pay])).toEqual([
      ['Ok', undefined, undefined],
      ['Parcelado sem parcelas', undefined, 'avista'],
    ]);
    expect(st.categories.find((c) => c.id === 'sushi')!.budget).toBe(60000);
  });

  it('junta dois aparelhos: o mudado por último vence, o apagado fica apagado, nos dois sentidos', () => {
    const a = entry({ title: 'A' });
    const b = entry({ title: 'B' });
    const here: SpendingState = sanitizeSpending({ entries: [a, b] });
    const there: SpendingState = sanitizeSpending({
      entries: [{ ...a, title: 'A mudado', at: '2026-10-02T00:00:00.000Z' }],
      removed: { [b.id]: '2026-10-02T00:00:00.000Z' },
      categories: [{ ...DEFAULT_CATEGORIES[0], name: 'Rango', at: '2026-10-02T00:00:00.000Z' }],
    });
    const ab = mergeSpending(here, there);
    const ba = mergeSpending(there, here);
    expect(ab).toEqual(ba);
    expect(ab.entries.map((e) => e.title)).toEqual(['A mudado']);
    expect(ab.categories[0].name).toBe('Rango');
  });
});

describe('Gastos: precisava?', () => {
  it('soma o que saiu em cada resposta, sem o que voltou de reembolso', () => {
    const cinema = entry({ amount: 4000, need: 'luxo' });
    const entries = [
      entry({ amount: 150000, need: 'indispensavel', monthly: true, date: '2026-09-05' }),
      cinema,
      entry({ amount: 13000, need: 'conforto' }),
      entry({ amount: 2500 }),
      entry({ flow: 'entrada', amount: 1500, category: 'reembolso', refundOf: cinema.id, pay: undefined }),
    ];
    const sums = spentByNeed(rowsIn(entries, '2026-10'), entries);
    expect([sums.get('indispensavel'), sums.get('luxo'), sums.get('conforto'), sums.get(null)]).toEqual([150000, 2500, 13000, 2500]);
  });

  it('a resposta fica guardada só nas saídas, e uma desconhecida sai', () => {
    const st = sanitizeSpending({
      entries: [
        entry({ need: 'conforto' }),
        { ...entry({ flow: 'entrada', category: 'renda', pay: undefined }), need: 'indispensavel' },
        { ...entry({}), need: 'talvez' },
      ],
    });
    expect(st.entries.map((e) => e.need)).toEqual(['conforto', undefined, undefined]);
  });

  it('o mesmo gasto de antes sugere a resposta dele', () => {
    expect(suggestions([entry({ title: 'Cinema', need: 'luxo' })], 'cin')[0].need).toBe('luxo');
  });

  it('"Luxo/Item" virou "Item", guardada ou vinda de um aparelho antigo, e um nome escolhido fica', () => {
    expect(DEFAULT_CATEGORIES.find((c) => c.id === 'luxo')!.name).toBe('Item');
    const old = { id: 'luxo', name: 'Luxo/Item', flow: 'saida', color: 'lilas', budget: 50000, at: '2026-10-20T10:00:00.000Z' };
    const st = sanitizeSpending({ categories: [old] });
    expect(st.categories.find((c) => c.id === 'luxo')).toEqual(jasmine.objectContaining({ name: 'Item', budget: 50000 }));
    expect(sanitizeSpending({ categories: [{ ...old, at: '2026-01-01T00:00:00.000Z', budget: undefined }] }).categories.find((c) => c.id === 'luxo')!.name).toBe('Item');
    expect(sanitizeSpending({ categories: [{ ...old, name: 'Coisas' }] }).categories.find((c) => c.id === 'luxo')!.name).toBe('Coisas');
  });
});

describe('Gastos: com quem', () => {
  it('divide em partes iguais, em centavos que somam o valor', () => {
    expect(splitAmount(60000, 3)).toEqual([20000, 20000, 20000]);
    expect(splitAmount(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitAmount(10000, 0)).toEqual([]);
    expect(shareOf({ people: ['eu', 'bruna', 'biel'] }, 60000, 'biel')).toBe(20000);
    expect(shareOf({}, 60000, 'eu')).toBe(60000);
    expect(shareOf({}, 60000, 'biel')).toBe(0);
  });

  it('por pessoa: cada gasto conta a parte de cada um, sem o que voltou; sem ninguém, só você', () => {
    const jantar = entry({ title: 'Jantar', amount: 60000, people: ['eu', 'bruna', 'biel'] });
    const entries = [
      jantar,
      entry({ amount: 5000 }),
      entry({ amount: 9000, people: ['bruna'] }),
      entry({ flow: 'entrada', amount: 30000, category: 'reembolso', refundOf: jantar.id, pay: undefined }),
      entry({ flow: 'entrada', amount: 400000, category: 'renda', pay: undefined }),
    ];
    const sums = spentByPerson(rowsIn(entries, '2026-10'), entries);
    expect(Object.fromEntries(sums)).toEqual({ eu: 15000, bruna: 19000, biel: 10000 });
  });

  it('guarda as pessoas só nas saídas, sem repetir; só você não é guardado', () => {
    const st = sanitizeSpending({
      people: [{ id: 'bruna', name: '  Bruna ', at: '2026-10-02T00:00:00.000Z' }],
      entries: [
        entry({ people: ['eu', 'bruna', 'bruna', 'x y'] as string[] }),
        entry({ people: ['eu'] }),
        { ...entry({ flow: 'entrada', category: 'renda', pay: undefined }), people: ['bruna'] },
      ],
    });
    expect(st.entries.map((e) => e.people)).toEqual([['eu', 'bruna'], undefined, undefined]);
    expect(st.people.map((p) => [p.id, p.name])).toEqual([
      ['eu', 'Eu'],
      ['bruna', 'Bruna'],
    ]);
  });

  it('você está sempre; uma pessoa apagada sai dos gastos, e o que fica sem ninguém volta a ser seu', () => {
    const st = sanitizeSpending({
      people: [
        { id: 'bruna', name: 'Bruna', at: '2026-10-02T00:00:00.000Z' },
        { id: 'biel', name: 'Biel', at: '2026-10-02T00:00:00.000Z' },
      ],
      entries: [entry({ people: ['eu', 'biel', 'bruna'] }), entry({ people: ['biel'] }), entry({ people: ['ninguem'] })],
      removed: { biel: '2026-10-03T00:00:00.000Z', eu: '2026-10-03T00:00:00.000Z' },
    });
    expect(st.people.map((p) => p.id)).toEqual(['eu', 'bruna']);
    expect(st.entries.map((e) => e.people)).toEqual([['eu', 'bruna'], undefined, undefined]);
  });

  it('junta as pessoas de dois aparelhos, e só vai para a nuvem com alguém além de você', () => {
    const base = sanitizeSpending(null);
    expect(spendingToSync(base)).toBeNull();
    const here = sanitizeSpending({ people: [{ id: 'bruna', name: 'Bruna', at: '2026-10-02T00:00:00.000Z' }] });
    const there = sanitizeSpending({ people: [{ id: 'bruna', name: 'Bru', at: '2026-10-04T00:00:00.000Z' }, { id: 'eu', name: 'Igor', at: '2026-10-01T00:00:00.000Z' }] });
    const ab = mergeSpending(here, there);
    expect(ab).toEqual(mergeSpending(there, here));
    expect(ab.people.map((p) => p.name)).toEqual(['Igor', 'Bru']);
    expect(spendingToSync(here)).not.toBeNull();
  });
});

describe('Gastos: o mês da fatura', () => {
  it('a compra do dia 3 que vem na fatura de antes conta no mês de antes, com o dia de verdade', () => {
    const tenis = entry({ title: 'Tênis', amount: 39990, date: '2026-11-03', shift: -1 });
    expect(firstMonth(tenis)).toBe('2026-10');
    expect(rowIn(tenis, '2026-11')).toBeNull();
    expect(rowIn(tenis, '2026-10')!.day).toBe('2026-11-03');
    const late = entry({ amount: 1000, date: '2026-09-30', shift: 1 });
    expect(rowIn(late, '2026-10')!.day).toBe('2026-09-30');
    expect(activeMonths([tenis, late])).toEqual(['2026-10']);
  });

  it('o parcelado anda junto: cada parcela conta um mês antes, no dia de verdade dela', () => {
    const violao = entry({ amount: 13990, pay: 'parcelado', installments: 3, date: '2026-10-03', shift: -1 });
    expect(['2026-09', '2026-10', '2026-11', '2026-12'].map((m) => rowIn(violao, m)?.part?.n ?? null)).toEqual([1, 2, 3, null]);
    expect(rowIn(violao, '2026-10')!.day).toBe('2026-11-03');
    expect(openPlans([violao], '2026-10')[0].last).toBe('2026-11');
    expect(installmentsAhead([violao], '2026-09')).toEqual({ total: 27980, nextMonth: 13990, last: '2026-11' });
  });

  it('no saldo dia a dia, o de depois entra no último dia e o de antes no primeiro', () => {
    const entries = [entry({ amount: 5000, date: '2026-10-03', shift: -1 }), entry({ amount: 2000, date: '2026-08-31', shift: 1 }), entry({ amount: 1000, date: '2026-09-10' })];
    const days = dailyBalance(rowsIn(entries, '2026-09'), '2026-09');
    expect(days[0].balance).toBe(-2000);
    expect(days[9].balance).toBe(-3000);
    expect(days[29]).toEqual({ day: '2026-09-30', balance: -8000 });
    expect(totals(rowsIn(entries, '2026-09')).spent).toBe(8000);
  });

  it('guarda só -1 ou 1, e nunca no fixo', () => {
    const st = sanitizeSpending({
      entries: [entry({ shift: -1 }), { ...entry({}), shift: 2 }, entry({ shift: 1, monthly: true, pay: undefined })],
    });
    expect(st.entries.map((e) => e.shift)).toEqual([-1, undefined, undefined]);
  });
});

describe('Gastos: revisão (28/out)', () => {
  it('o que saiu nos totais é a soma das categorias, mesmo com o reembolso de um gasto de outro mês', () => {
    const comida = entry({ title: 'Jantar', amount: 20000, category: 'comida', date: '2026-10-05' });
    const list = [
      comida,
      entry({ title: 'Volta', amount: 5000, flow: 'entrada', category: 'reembolso', refundOf: comida.id, date: '2026-11-03', pay: undefined }),
      entry({ title: 'Mercado', amount: 30000, category: 'mercado', date: '2026-11-04' }),
    ];
    const rows = rowsIn(list, '2026-11');
    const t = totals(rows, list);
    const byCategory = spentByCategory(rows, list).reduce((s, c) => s + c.amount, 0);
    expect(t.spent).toBe(byCategory);
    expect([t.income, t.spent, t.balance]).toEqual([5000, 30000, -25000]);
    // só o reembolso no mês: nunca uma saída negativa
    const alone = [comida, list[1]];
    expect(totals(rowsIn(alone, '2026-11'), alone)).toEqual({ income: 5000, spent: 0, balance: 5000, committed: 0, redeemed: 0 });
  });

  it('o resgate é uma entrada como as outras, contada também à parte (sem o que pagou de volta um gasto)', () => {
    const tenis = entry({ title: 'Tênis', amount: 40000, category: 'luxo', date: '2026-11-02' });
    const list = [
      entry({ title: 'Salário', amount: 500000, flow: 'entrada', category: 'renda', date: '2026-11-05', pay: undefined }),
      entry({ title: 'Tesouro', amount: 120000, flow: 'entrada', category: REDEMPTION, date: '2026-11-08', pay: undefined }),
      tenis,
      // um resgate que paga de volta um gasto: só o que passa do gasto é dinheiro que entrou
      entry({ title: 'CDB', amount: 50000, flow: 'entrada', category: REDEMPTION, refundOf: tenis.id, date: '2026-11-09', pay: undefined }),
      entry({ title: 'Tesouro', amount: 80000, category: INVESTMENT, date: '2026-11-10' }),
    ];
    const t = totals(rowsIn(list, '2026-11'), list);
    expect([t.income, t.spent, t.redeemed]).toEqual([500000 + 120000 + 10000, 80000, 130000]);
    // o investido continua no que saiu: o saldo é o mesmo
    expect(t.balance).toBe(630000 - 80000);
  });

  it('o Investimento e o Resgate vêm com todo livro e, como os Outros, não se apagam', () => {
    const ids = DEFAULT_CATEGORIES.map((c) => c.id);
    expect(ids).toContain(INVESTMENT);
    expect(ids).toContain(REDEMPTION);
    expect(DEFAULT_CATEGORIES.find((c) => c.id === INVESTMENT)!.flow).toBe('saida');
    expect(DEFAULT_CATEGORIES.find((c) => c.id === REDEMPTION)!.flow).toBe('entrada');
    expect(['outros', 'outras-entradas', INVESTMENT, REDEMPTION].every(isFixedCategory)).toBeTrue();
    expect(['comida', 'renda', 'reembolso'].some(isFixedCategory)).toBeFalse();
    // um livro de antes delas ganha as duas, sem virar "mudado" (não vai para a nuvem por isso)
    const before = sanitizeSpending({ entries: [], categories: DEFAULT_CATEGORIES.filter((c) => !isFixedCategory(c.id) || c.id.startsWith('outr')), people: [], removed: {} });
    expect(before.categories.map((c) => c.id)).toEqual(ids);
    expect(spendingToSync(before)).toBeNull();
    // o Investimento não guarda limite (vindo da API ou de outro aparelho)
    const kept = sanitizeSpending({ entries: [], categories: [{ ...DEFAULT_CATEGORIES.find((c) => c.id === INVESTMENT)!, budget: 100000, at: '2026-12-01T10:00:00.000Z' }], people: [], removed: {} });
    expect(kept.categories.find((c) => c.id === INVESTMENT)!.budget).toBeUndefined();
    // mesmo que apareçam em removed (de um aparelho antigo ou backup), as categorias fixas nunca somem
    const protectedState = sanitizeSpending({
      removed: { outros: '2026-12-01T00:00:00.000Z', 'outras-entradas': '2026-12-01T00:00:00.000Z', [INVESTMENT]: '2026-12-01T00:00:00.000Z', [REDEMPTION]: '2026-12-01T00:00:00.000Z' },
    });
    for (const id of ['outros', 'outras-entradas', INVESTMENT, REDEMPTION]) expect(protectedState.categories.some((c) => c.id === id)).withContext(id).toBeTrue();
  });

  it('um dia que não existe não passa, e o guardado de antes cai no último dia do mês', () => {
    expect(isDay('2026-02-28')).toBeTrue();
    expect(isDay('2028-02-29')).toBeTrue();
    expect(isDay('2026-02-29')).toBeFalse();
    expect(isDay('2026-02-31')).toBeFalse();
    expect(isDay('2026-04-31')).toBeFalse();
    const st = sanitizeSpending({ entries: [entry({ title: 'Uber', date: '2026-02-31' })] });
    expect(st.entries.map((e) => e.date)).toEqual(['2026-02-28']);
  });

  it('a junção não corta o que veio do outro aparelho quando os dois juntos passam do limite', () => {
    const shared = Array.from({ length: 10_500 }, (_, i) => entry({ id: `s${i}`, title: `S${i}` }));
    const fresh = [entry({ id: 'novo1', title: 'Novo 1' }), entry({ id: 'novo2', title: 'Novo 2' })];
    const here: SpendingState = { ...sanitizeSpending(null), entries: shared };
    const there: SpendingState = { ...sanitizeSpending(null), entries: [...shared, ...fresh] };
    const ids = new Set(mergeSpending(here, there).entries.map((e) => e.id));
    expect(ids.size).toBe(10_502);
    expect(ids.has('novo1') && ids.has('novo2')).toBeTrue();
  });

  it('a cor de uma categoria nova é a menos usada, nunca preto nem branco (nem pastel)', () => {
    const others = STOCKS.filter((s) => s !== 'preto' && s !== 'branco' && !s.endsWith('-pastel') && s !== 'bege' && s !== 'marrom');
    const all = others.map((color, i) => ({ id: `c${i}`, name: `C${i}`, flow: 'saida' as const, color, at: '2026-10-01T00:00:00.000Z' }));
    // todas as outras já usadas uma vez, e uma delas duas: a nova é uma das usadas só uma vez
    const used = [...all, { ...all[0], id: 'dup' }];
    for (const r of [0, 0.3, 0.6, 0.99]) {
      const c = drawCategoryColor(used, 'saida', () => r);
      expect(c).not.toBe('preto');
      expect(c).not.toBe('branco');
      expect(others).toContain(c);
      expect(c).not.toBe(others[0]);
    }
  });

  it('o carnê que ainda vai começar não tem parcela neste mês', () => {
    const list = [entry({ title: 'Mic', amount: 14308, installments: 2, pay: 'parcelado', date: '2026-12-01' })];
    const [p] = openPlans(list, '2026-10');
    expect(p.upcoming).toEqual({ first: '2026-12' });
    expect([p.current, p.left]).toEqual([1, 2 * 14308]);
    expect(openPlans(list, '2026-12')[0].upcoming).toBeUndefined();
  });
});

describe('Gastos: investir e resgatar à parte (withoutSavings)', () => {
  const ifood = entry({ title: 'Ifood', amount: 4000, category: 'comida', date: '2026-10-02' });
  const tesouro = entry({ title: 'Tesouro', amount: 90000, category: INVESTMENT, date: '2026-10-03' });
  const resgate = entry({ title: 'Resgate', amount: 30000, flow: 'entrada', category: REDEMPTION, date: '2026-10-04', pay: undefined });
  const salario = entry({ title: 'Salário', amount: 500000, flow: 'entrada', category: 'renda', date: '2026-10-05', pay: undefined });
  // a taxa do investimento que voltou: um reembolso ligado a ele sai junto
  const volta = entry({ title: 'Taxa de volta', amount: 1000, flow: 'entrada', category: 'reembolso', date: '2026-10-06', pay: undefined, refundOf: tesouro.id });
  const list = [ifood, tesouro, resgate, salario, volta];

  it('tira os dois e o reembolso ligado a eles; os totais ficam só com o que é gasto e ganho', () => {
    const apart = withoutSavings(list);
    expect(apart.map((e) => e.title)).toEqual(['Ifood', 'Salário']);
    const t = totals(rowsIn(apart, '2026-10'), apart);
    expect([t.spent, t.income, t.balance, t.redeemed]).toEqual([4000, 500000, 496000, 0]);
    // 100% reais: o investido (sem o que voltou) no que saiu e o resgate no que entrou
    const real = totals(rowsIn(list, '2026-10'), list);
    expect([real.spent, real.income, real.redeemed]).toEqual([4000 + 89000, 500000 + 30000, 30000]);
  });

  it('a categoria que o filtro escolheu fica: quem filtrou por Investimento quer ver o investido', () => {
    expect(withoutSavings(list, [INVESTMENT]).map((e) => e.title)).toEqual(['Ifood', 'Tesouro', 'Salário', 'Taxa de volta']);
    expect(withoutSavings(list, [INVESTMENT, REDEMPTION])).toBe(list);
  });

  it('sem investir nem resgatar, o livro é o mesmo (nada é copiado)', () => {
    const plain = [ifood, salario];
    expect(withoutSavings(plain)).toBe(plain);
  });
});

describe('Gastos: um valor por alto', () => {
  it('mil, mi e bi, com uma casa só até dez', () => {
    const t = (reais: number) => moneyShort(reais * 100);
    expect([850, 999, 1000, 7351, 9960, 20963, 246000, 999700, 1250000, 12e6, 1e12].map(t)).toEqual(['850', '999', '1 mil', '7,4 mil', '10 mil', '21 mil', '246 mil', '1 mi', '1,3 mi', '12 mi', '1.000 bi']);
    expect(t(-7351)).toBe('−7,4 mil');
  });
});
