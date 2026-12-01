import { Acerto, firstSavedMonth, forecast, monthlyInvestment, parseRate, rateText, savedMonths, yearly } from './guardado';
import { Entry, INVESTMENT, REDEMPTION } from './spending';

let seq = 0;
function entry(over: Partial<Entry>): Entry {
  seq++;
  const at = `2026-10-01T10:00:${String(seq % 60).padStart(2, '0')}.000Z`;
  return { id: `gd${seq}`, title: 'Coisa', amount: 1000, flow: 'saida', category: INVESTMENT, pay: 'pix', date: '2026-10-05', createdAt: at, at, ...over };
}
const acerto = (day: string, amount: number, at = '2026-11-01T10:00:00.000Z'): Acerto => ({ id: `ac${day}${amount}`, day, amount, at });
const values = (list: { value: number }[]) => list.map((m) => m.value);

/** O Guardado (core/guardado.ts): por alto, quanto dinheiro está investido, mês a mês, e a previsão. */
describe('Guardado: as contas', () => {
  it('sem taxa, é a soma do investido menos o resgatado; o aporte não rende no mês em que entra', () => {
    const list = [
      entry({ title: 'Tesouro', amount: 100000, date: '2026-08-10', monthly: true }),
      entry({ title: 'Ações', amount: 50000, date: '2026-09-12' }),
      entry({ title: 'Resgate', amount: 30000, flow: 'entrada', category: REDEMPTION, date: '2026-10-20', pay: undefined }),
      entry({ title: 'Ifood', amount: 9999, category: 'comida', date: '2026-09-01' }),
    ];
    const months = savedMonths(list, [], undefined, '2026-10');
    expect(months.map((m) => m.month)).toEqual(['2026-08', '2026-09', '2026-10']);
    expect(values(months)).toEqual([100000, 250000, 320000]);
    expect(months.map((m) => [m.invested, m.redeemed])).toEqual([
      [100000, 0],
      [150000, 0],
      [100000, 30000],
    ]);
  });

  it('com a taxa, cada mês rende sobre o fim do mês de antes', () => {
    const list = [entry({ amount: 100000, date: '2026-08-10' })];
    // 1% ao mês: 1.000 → 1.010 → 1.020,10
    expect(values(savedMonths(list, [], 100, '2026-10'))).toEqual([100000, 101000, 102010]);
  });

  it('um acerto manda: o valor dele, mais o que entrou e menos o que saiu depois do dia; o do mesmo dia já está nele', () => {
    const list = [
      entry({ amount: 100000, date: '2026-08-10' }),
      entry({ title: 'Mesmo dia', amount: 20000, date: '2026-09-15' }),
      entry({ title: 'Depois', amount: 5000, date: '2026-09-20' }),
      entry({ title: 'Antes', amount: 7000, date: '2026-09-02' }),
      entry({ title: 'Resgate depois', amount: 1000, flow: 'entrada', category: REDEMPTION, date: '2026-09-25', pay: undefined }),
    ];
    const months = savedMonths(list, [acerto('2026-09-15', 4000000)], 100, '2026-10');
    // em setembro, sem rendimento: 40.000 + 50 − 10; outubro rende 1%
    expect(values(months)).toEqual([100000, 4004000, 4044040]);
    expect(months[1].acerto?.amount).toBe(4000000);
  });

  it('o acerto de antes do primeiro investimento é o "já tinha antes do site"; dois no mês, vale o do dia mais tarde', () => {
    const list = [entry({ amount: 50000, date: '2026-10-05' })];
    const months = savedMonths(list, [acerto('2026-09-30', 200000), acerto('2026-09-10', 999900)], undefined, '2026-10');
    expect(months.map((m) => m.month)).toEqual(['2026-09', '2026-10']);
    expect(values(months)).toEqual([200000, 250000]);
    expect(firstSavedMonth([], [acerto('2025-01-01', 1)])).toBe('2025-01');
    expect(firstSavedMonth([entry({ category: 'comida' })], [])).toBeNull();
    // a compra que vira para a fatura do mês seguinte começa nele
    expect(firstSavedMonth([entry({ date: '2026-10-28', shift: 1 })], [])).toBe('2026-11');
    expect(firstSavedMonth([entry({ date: '2026-10-03', shift: -1 })], [])).toBe('2026-09');
  });

  it('resgatar mais do que havia deixa em zero, e não negativo', () => {
    const list = [
      entry({ amount: 10000, date: '2026-09-05' }),
      entry({ title: 'Resgate', amount: 50000, flow: 'entrada', category: REDEMPTION, date: '2026-10-05', pay: undefined }),
      entry({ amount: 3000, date: '2026-11-05' }),
    ];
    expect(values(savedMonths(list, [], undefined, '2026-11'))).toEqual([10000, 0, 3000]);
  });

  it('parcelas de um investimento contam cada uma no seu mês, e o reembolso ligado a ele desconta uma vez, no mês dele', () => {
    const cdb = entry({ amount: 30000, date: '2026-09-05', installments: 3, pay: 'parcelado' });
    const taxa = entry({ title: 'Taxa de volta', amount: 5000, flow: 'entrada', category: 'reembolso', date: '2026-09-06', pay: undefined, refundOf: cdb.id });
    expect(values(savedMonths([cdb, taxa], [], undefined, '2026-12'))).toEqual([25000, 55000, 85000, 85000]);
  });

  it('nada para o Guardado: nenhum mês', () => {
    expect(savedMonths([entry({ category: 'comida' })], [], 100, '2026-10')).toEqual([]);
  });

  it('a previsão: rende e soma o aporte; o aportado é o de hoje mais os aportes, e o resto rendeu', () => {
    const f = forecast(100000, 100, 50000, '2026-11', 3);
    expect(f.map((m) => m.month)).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(values(f)).toEqual([151000, 202510, 254535]);
    expect(f.map((m) => m.aportado)).toEqual([150000, 200000, 250000]);
    expect(f[2].rendeu).toBe(4535);
    // sem taxa e sem aporte, fica parada
    expect(values(forecast(100000, 0, 0, '2026-11', 2))).toEqual([100000, 100000]);
  });

  it('a taxa ao ano é composta, e o aporte de partida é o que o livro investe todo mês', () => {
    expect(yearly(100)).toBe(1268);
    expect(yearly(0)).toBe(0);
    const list = [entry({ amount: 60000, date: '2026-06-10', monthly: true }), entry({ amount: 90000, date: '2026-11-12' }), entry({ amount: 1, category: 'comida', monthly: true })];
    expect(monthlyInvestment(list, '2026-11')).toBe(60000);
  });
});

describe('Guardado: os limites', () => {
  it('uma taxa absurda não vira um número sem fim, e um ano digitado errado não para a soma', () => {
    const end = forecast(4000000, 10000, 0, '2026-12', 2000).at(-1)!;
    expect([end.value, end.rendeu]).toEqual([1e14, 1e14 - 4000000]);
    expect(savedMonths([], [acerto('1990-01-01', 100)], 10000, '2026-12').at(-1)!.value).toBe(1e14);
    const list = [entry({ amount: 5, date: '0026-01-05' }), entry({ amount: 1000, date: '2026-10-05' })];
    expect(savedMonths(list, [], undefined, '2026-12').at(-1)!.value).toBe(1000);
  });
});

describe('Guardado: a taxa digitada', () => {
  it('lê vírgula, ponto e o %; vazio é sem taxa; o que não dá para ler não vale', () => {
    const read = [['1', 100], ['1,05', 105], ['0.8 %', 80], [',5', 50], ['1,', 100], ['', 0], ['0', 0], ['100', 10000]] as const;
    for (const [raw, taxa] of read) expect(parseRate(raw)).withContext(raw).toBe(taxa);
    for (const raw of ['abc', '-1', '1,2,3', '101', '.']) expect(parseRate(raw)).withContext(raw).toBeNull();
    expect([100, 105, 80, 1268].map(rateText)).toEqual(['1', '1,05', '0,8', '12,68']);
  });
});
