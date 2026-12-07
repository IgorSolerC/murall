import {
  CategorySum,
  Entry,
  EntryIndex,
  INVESTMENT,
  Row,
  indexEntries,
  isMonth,
  monthLabel,
  monthsBetween,
  rowsByMonths,
  shiftMonth,
  spentBy,
  spentByCategory,
  totals,
} from './spending';

/**
 * As contas dos Gastos que olham além de um mês só: a Visão geral (um intervalo de meses, escolhido no planner) e como o dinheiro saiu (à vista, Pix, parcelado ou todo mês). Tudo puro, em centavos, com as
 * mesmas regras do mês: um reembolso ligado a um gasto desconta do que saiu (nunca abaixo de zero), no pedaço
 * do gasto.
 */

/** Um intervalo de meses, as duas pontas dentro. */
export interface MonthRange {
  from: string;
  to: string;
}

/** Os intervalos prontos da Visão geral: todos acabam no mês de hoje, e rolam com ele. */
export const PRESETS = [
  { id: '3', label: '3 meses' },
  { id: '6', label: '6 meses' },
  { id: '12', label: '12 meses' },
  { id: 'ano', label: 'Este ano' },
  { id: 'tudo', label: 'Tudo' },
] as const;
export type Preset = (typeof PRESETS)[number]['id'];

export function isPreset(v: unknown): v is Preset {
  return PRESETS.some((p) => p.id === v);
}

/** Até quantos meses de uma vez (o endereço aceita qualquer um: 20 anos não travam a página). */
const RANGE_MAX = 240;

export function rangeLength(r: MonthRange): number {
  return monthsBetween(r.from, r.to) + 1;
}

/** O intervalo entre dois meses, na ordem que vierem. */
export function orderedRange(a: string, b: string): MonthRange {
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}

/** O intervalo do endereço (`de` e `ate`); sem os dois, ou com um que não é mês, null. */
export function readRange(de: string | null, ate: string | null): MonthRange | null {
  return isMonth(de) && isMonth(ate) ? orderedRange(de, ate) : null;
}

/** Os meses de um pronto: `first` é o primeiro mês do livro. */
export function presetRange(id: Preset, now: string, first: string): MonthRange {
  if (id === 'tudo') return { from: first < now ? first : now, to: now };
  return { from: id === 'ano' ? `${now.slice(0, 4)}-01` : shiftMonth(now, 1 - Number(id)), to: now };
}

/** O intervalo sem os meses de antes do primeiro do livro (não diriam nada), e sem passar do limite. */
export function clipRange(r: MonthRange, first: string): MonthRange {
  const to = r.to < first ? first : r.to;
  const floor = shiftMonth(to, 1 - RANGE_MAX);
  return { from: [r.from, first, floor].reduce((a, b) => (a > b ? a : b)), to };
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
  /** Do que saiu, os fixos e todas as parcelas (a primeira também), menos o investido: ele tem a parte dele. */
  planned: number;
  /** Do que saiu, o que foi investido (`INVESTMENT`), de uma vez, parcelado ou todo mês. */
  invested: number;
  /** Do que entrou, o que veio de resgate. */
  redeemed: number;
  byCategory: CategorySum[];
}

/** Os `n` meses que acabam em `end`, o mais antigo primeiro. */
export function periodMonths(entries: readonly Entry[], end: string, n: number): PeriodMonth[] {
  const months: string[] = [];
  for (let i = n - 1; i >= 0; i--) months.push(shiftMonth(end, -i));
  const grouped = rowsByMonths(entries, months, true);
  const byId = indexEntries(entries);
  const out: PeriodMonth[] = [];
  for (const month of months) {
    const rows = grouped.get(month) ?? [];
    const t = totals(rows, byId);
    // o investido é uma parte só dele, nunca também um fixo ou uma parcela: as partes somam o que saiu
    const how = spentBy(rows, byId, (e) => (e.category === INVESTMENT ? 'investido' : howOf(e)));
    out.push({
      month,
      rows,
      ...t,
      planned: (how.get('parcela') ?? 0) + (how.get('fixo') ?? 0),
      invested: how.get('investido') ?? 0,
      byCategory: spentByCategory(rows, byId),
    });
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
}

export function periodTotals(months: readonly PeriodMonth[]): PeriodTotals {
  const active = months.filter((m) => m.rows.length);
  const spent = months.reduce((s, m) => s + m.spent, 0);
  const income = months.reduce((s, m) => s + m.income, 0);
  return {
    income,
    spent,
    balance: income - spent,
    active: active.length,
    avgSpent: active.length ? Math.round(spent / active.length) : 0,
  };
}

/** Como uma saída saiu: de uma vez (à vista ou no Pix), numa parcela ou todo mês. Cada saída é de um só. */
export type How = 'avista' | 'pix' | 'parcela' | 'fixo';
export const HOW: readonly How[] = ['avista', 'pix', 'parcela', 'fixo'];
export const HOW_LABEL: Record<How, string> = { avista: 'À vista', pix: 'Pix', parcela: 'Parcelado', fixo: 'Todo mês' };

export function howOf(e: Pick<Entry, 'monthly' | 'installments' | 'pay'>): How {
  const kind = kindOf(e);
  return kind === 'uma' ? (e.pay === 'pix' ? 'pix' : 'avista') : kind;
}

/** Como o que saiu foi pago (à vista, Pix, parcelado ou todo mês), já sem o que voltou. */
export function spentByHow(rows: readonly Row[], entries: readonly Entry[] | EntryIndex): Map<How, number> {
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

/**
 * As categorias de saída do período, a de mais gasto primeiro, com o valor de cada mês. A média é pelos meses
 * com lançamento (`active`: com os filtros ligados, os meses do livro, e não só os que sobraram).
 */
export function categoryLines(months: readonly PeriodMonth[], active = months.filter((m) => m.rows.length).length): CategoryLine[] {
  const byCat = new Map<string, { cells: number[]; total: number }>();
  const len = months.length;
  for (let i = 0; i < len; i++) {
    for (const c of months[i].byCategory) {
      if (c.amount <= 0) continue;
      let line = byCat.get(c.id);
      if (!line) {
        line = { cells: new Array<number>(len).fill(0), total: 0 };
        byCat.set(c.id, line);
      }
      line.cells[i] = c.amount;
      line.total += c.amount;
    }
  }
  const denom = Math.max(1, active);
  return [...byCat]
    .map(([id, { cells, total }]) => ({ id, cells, total, avg: Math.round(total / denom) }))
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
export function periodSpends(months: readonly PeriodMonth[], _entries?: readonly Entry[]): PeriodSpend[] {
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
      if (r.entry.flow !== 'entrada' || !r.entry.refundOf) continue;
      const s = sums.get(r.entry.refundOf);
      if (s) s.total = Math.max(0, s.total - r.amount);
    }
  }
  return [...sums.values()].sort((a, b) => b.total - a.total || (a.entry.createdAt < b.entry.createdAt ? 1 : -1));
}

/** "mai a out de 2026", "nov/25 a out/26" quando passa de um ano para outro, ou o mês, quando é um só. */
export function periodLabel({ from: start, to: end }: MonthRange): string {
  if (start === end) return monthLabel(end);
  const short = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const [y1, m1] = start.split('-').map(Number);
  const [y2, m2] = end.split('-').map(Number);
  if (y1 === y2) return `${short[m1 - 1]} a ${short[m2 - 1]} de ${y2}`;
  return `${short[m1 - 1]}/${String(y1).slice(2)} a ${short[m2 - 1]}/${String(y2).slice(2)}`;
}
