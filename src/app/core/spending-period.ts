import {
  CategorySum,
  Entry,
  Row,
  rowsIn,
  shiftMonth,
  spentBy,
  spentByCategory,
  totals,
} from './spending';

/**
 * As contas dos Gastos que olham além de um mês só: a vista de vários meses (os últimos 3, 6 ou 12 até o
 * mês aberto) e como o dinheiro saiu (à vista, Pix, parcelado ou todo mês). Tudo puro, em centavos, com as
 * mesmas regras do mês: um reembolso ligado a um gasto desconta do que saiu (nunca abaixo de zero), no pedaço
 * do gasto.
 */

/** Quantos meses a vista ampla mostra. */
export type Span = 3 | 6 | 12;
export const SPANS: readonly Span[] = [3, 6, 12];

export function isSpan(v: unknown): v is Span {
  return v === 3 || v === 6 || v === 12;
}

/** O jeito de uma saída: uma vez só, uma parcela ou todo mês. */
export type Kind = 'uma' | 'parcela' | 'fixo';

export function kindOf(e: Pick<Entry, 'monthly' | 'installments'>): Kind {
  return e.monthly ? 'fixo' : e.installments && e.installments > 1 ? 'parcela' : 'uma';
}

/** Um mês na vista ampla. */
export interface PeriodMonth {
  month: string;
  rows: Row[];
  /** O que entrou (sem os reembolsos ligados). */
  income: number;
  /** O que saiu, já sem o que voltou. */
  spent: number;
  balance: number;
  /** Do que saiu, o que já vinha de antes (fixos e parcelas depois da primeira). */
  committed: number;
  /** Do que saiu, os fixos e todas as parcelas (a primeira também). */
  planned: number;
  byCategory: CategorySum[];
}

/** Os `n` meses que acabam em `end`, o mais antigo primeiro. */
export function periodMonths(entries: readonly Entry[], end: string, n: number): PeriodMonth[] {
  const out: PeriodMonth[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const month = shiftMonth(end, -i);
    const rows = rowsIn(entries, month);
    const t = totals(rows, entries);
    const how = spentByHow(rows, entries);
    out.push({ month, rows, ...t, planned: (how.get('parcela') ?? 0) + (how.get('fixo') ?? 0), byCategory: spentByCategory(rows, entries) });
  }
  return out;
}

/** O período inteiro somado. */
export interface PeriodTotals {
  income: number;
  spent: number;
  balance: number;
  /** Quantos meses do período tiveram algum lançamento. */
  active: number;
  /** A média do que saiu por mês com lançamento. */
  avgSpent: number;
  /** O mês em que mais saiu e o em que menos saiu (dos que tiveram saída). */
  most: PeriodMonth | null;
  least: PeriodMonth | null;
}

export function periodTotals(months: readonly PeriodMonth[]): PeriodTotals {
  const active = months.filter((m) => m.rows.length);
  const withSpent = months.filter((m) => m.spent > 0);
  const spent = months.reduce((s, m) => s + m.spent, 0);
  const income = months.reduce((s, m) => s + m.income, 0);
  const pick = (better: (a: PeriodMonth, b: PeriodMonth) => boolean) => withSpent.reduce<PeriodMonth | null>((x, m) => (!x || better(m, x) ? m : x), null);
  return {
    income,
    spent,
    balance: income - spent,
    active: active.length,
    avgSpent: active.length ? Math.round(spent / active.length) : 0,
    most: pick((a, b) => a.spent > b.spent),
    least: withSpent.length > 1 ? pick((a, b) => a.spent < b.spent) : null,
  };
}

/** Como uma saída saiu: de uma vez (à vista ou no Pix), numa parcela ou todo mês. Cada saída é de um só. */
export type How = 'avista' | 'pix' | 'parcela' | 'fixo';
export const HOW: readonly How[] = ['avista', 'pix', 'parcela', 'fixo'];
export const HOW_LABEL: Record<How, string> = { avista: 'À vista', pix: 'Pix', parcela: 'Parcelado', fixo: 'Todo mês' };

function howOf(e: Entry): How {
  const kind = kindOf(e);
  return kind === 'uma' ? (e.pay === 'pix' ? 'pix' : 'avista') : kind;
}

/** Como o que saiu foi pago (à vista, Pix, parcelado ou todo mês), já sem o que voltou. */
export function spentByHow(rows: readonly Row[], entries: readonly Entry[]): Map<How, number> {
  return spentBy(rows, entries, howOf);
}

/** Uma categoria mês a mês, na tabela da vista ampla. */
export interface CategoryLine {
  id: string;
  /** O que saiu em cada mês do período, na ordem dos meses. */
  cells: number[];
  total: number;
  /** A média por mês com lançamento. */
  avg: number;
}

/** As categorias de saída do período, a de mais gasto primeiro, com o valor de cada mês. */
export function categoryLines(months: readonly PeriodMonth[]): CategoryLine[] {
  const ids = new Set(months.flatMap((m) => m.byCategory.filter((c) => c.amount > 0).map((c) => c.id)));
  const active = Math.max(1, months.filter((m) => m.rows.length).length);
  return [...ids]
    .map((id) => {
      const cells = months.map((m) => m.byCategory.find((c) => c.id === id)?.amount ?? 0);
      const total = cells.reduce((s, v) => s + v, 0);
      return { id, cells, total, avg: Math.round(total / active) };
    })
    .sort((a, b) => b.total - a.total || (a.id < b.id ? -1 : 1));
}

/** Um gasto somado no período (as parcelas e os meses de um fixo juntos). */
export interface PeriodSpend {
  entry: Entry;
  /** Quanto saiu dele no período, já sem o que voltou. */
  total: number;
  /** Em quantos meses do período ele aparece. */
  months: number;
  /** O último mês do período em que ele aparece (para abrir). */
  last: string;
}

/** Os gastos do período, o maior primeiro: cada lançamento uma vez, com tudo o que saiu dele nos meses. */
export function periodSpends(months: readonly PeriodMonth[], entries: readonly Entry[]): PeriodSpend[] {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const sums = new Map<string, PeriodSpend>();
  for (const m of months) {
    for (const r of m.rows) {
      if (r.entry.flow !== 'saida') continue;
      const s = sums.get(r.entry.id);
      if (s) {
        s.total += r.amount;
        s.months++;
        s.last = m.month;
      } else sums.set(r.entry.id, { entry: r.entry, total: r.amount, months: 1, last: m.month });
    }
  }
  for (const m of months) {
    for (const r of m.rows) {
      const of = r.entry.flow === 'entrada' && r.entry.refundOf ? byId.get(r.entry.refundOf) : undefined;
      const s = of && sums.get(of.id);
      if (s) s.total = Math.max(0, s.total - r.amount);
    }
  }
  return [...sums.values()].sort((a, b) => b.total - a.total || (a.entry.createdAt < b.entry.createdAt ? 1 : -1));
}

/** Os `n` meses logo antes do período, somados, para comparar (null se lá não há lançamento nenhum). */
export function previousPeriod(entries: readonly Entry[], end: string, n: number): PeriodTotals | null {
  const before = periodMonths(entries, shiftMonth(end, -n), n);
  return before.some((m) => m.rows.length) ? periodTotals(before) : null;
}

/** "mai a out de 2026", ou "nov/25 a out/26" quando o período passa de um ano para outro. */
export function periodLabel(end: string, n: number): string {
  const start = shiftMonth(end, -(n - 1));
  const short = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const [y1, m1] = start.split('-').map(Number);
  const [y2, m2] = end.split('-').map(Number);
  if (y1 === y2) return `${short[m1 - 1]} a ${short[m2 - 1]} de ${y2}`;
  return `${short[m1 - 1]}/${String(y1).slice(2)} a ${short[m2 - 1]}/${String(y2).slice(2)}`;
}
