import { Stock } from './review';
import { Entry, ME, NEEDS, NEED_LABEL, Row, SpendingCategory, SpendingPerson, rowsIn, spentByCategory, spentByNeed, spentByPerson } from './spending';
import { SpendingFilter, isOn } from './spending-filter';
import { HOW, HOW_LABEL, spentByHow } from './spending-period';

/**
 * Para onde foi: o que saiu, dividido de quatro jeitos (a categoria, se precisava, o pagamento e a pessoa).
 * Cada divisão parte o mesmo total em pedaços que não se sobrepõem, e cada pedaço sabe o filtro da fita que
 * mostra só ele. Puro, em centavos, com as contas de `core/spending.ts` (o reembolso já descontado).
 */

/** Cada divisão é um grupo dos filtros. */
export type DimensionId = 'category' | 'need' | 'pay' | 'person';
export const DIMENSIONS: readonly DimensionId[] = ['category', 'need', 'pay', 'person'];
const NAMES: Record<DimensionId, string> = { category: 'Categoria', need: 'Precisava?', pay: 'Pagamento', person: 'Pessoas' };
/** Um pedaço de uma divisão. */
export interface BreakdownPart {
  id: string;
  name: string;
  amount: number;
  /** A parte do que saiu (0 a 1). */
  share: number;
  /** O que ele liga no grupo da divisão (os filtros; `Sem categoria` liga todas as que sumiram). */
  values: readonly string[];
  /** A cartolina, nas categorias (as outras divisões têm a tinta delas). */
  color?: Stock;
  /** O limite do mês, nas categorias que têm. */
  budget?: number;
}

export interface Dimension {
  id: DimensionId;
  name: string;
  parts: BreakdownPart[];
}

type Book = { categories: readonly SpendingCategory[]; people: readonly SpendingPerson[] };
type Draft = Omit<BreakdownPart, 'share'>;

/** Os pedaços de uma divisão nos meses dados, do livro dado. */
function draftOf(id: DimensionId, entries: readonly Entry[], months: readonly string[], book: Book): Draft[] {
  const sum = <K>(of: (rows: readonly Row[]) => Iterable<[K, number]>): Map<K, number> => {
    const out = new Map<K, number>();
    for (const m of months) for (const [k, v] of of(rowsIn(entries, m))) out.set(k, (out.get(k) ?? 0) + v);
    return out;
  };
  switch (id) {
    case 'category': {
      const sums = sum((rows) => spentByCategory(rows, entries).map((s): [string, number] => [s.id, s.amount]));
      const out: Draft[] = [];
      for (const c of book.categories) {
        if (c.flow !== 'saida') continue;
        out.push({ id: c.id, name: c.name, amount: sums.get(c.id) ?? 0, values: [c.id], color: c.color, ...(c.budget ? { budget: c.budget } : {}) });
        sums.delete(c.id);
      }
      // gastos de categorias que foram apagadas: um pedaço só, "Sem categoria"
      const orphans = [...sums].filter(([, amount]) => amount > 0);
      out.push({ id: '', name: 'Sem categoria', amount: orphans.reduce((t, [, v]) => t + v, 0), values: orphans.map(([c]) => c).sort(), color: 'branco' });
      return out.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'pt-BR'));
    }
    case 'need': {
      const sums = sum((rows) => spentByNeed(rows, entries));
      return [...NEEDS, null].map((n) => ({ id: n ?? 'sem', name: n ? NEED_LABEL[n] : 'Sem resposta', amount: sums.get(n) ?? 0, values: [n ?? 'sem'] }));
    }
    case 'pay': {
      const sums = sum((rows) => spentByHow(rows, entries));
      return HOW.map((how) => ({ id: how, name: HOW_LABEL[how], amount: sums.get(how) ?? 0, values: [how] }));
    }
    case 'person':
      return [...sum((rows) => spentByPerson(rows, entries))]
        .map(([p, amount]) => ({ id: p, name: book.people.find((x) => x.id === p)?.name ?? (p === ME ? 'Eu' : 'Alguém'), amount, values: [p] }))
        .sort((a, b) => b.amount - a.amount || (a.id === ME ? -1 : b.id === ME ? 1 : a.name.localeCompare(b.name, 'pt-BR')));
  }
}

/**
 * As divisões do que saiu nos meses dados (um, ou vários somados). `of(id)` é o livro que cada uma conta: o
 * filtrado pelos grupos das outras (ver `filterEntries`). Quem decide se a divisão aparece é o livro sem filtro
 * (`of()`): a Categoria sempre (é nela que se ajustam as categorias), o resto só com o que separar. Um pedaço sem
 * nada some, a não ser a categoria com limite, quando nenhum filtro a esconde.
 */
export function breakdown(of: (id?: DimensionId) => readonly Entry[], months: readonly string[], book: Book): Dimension[] {
  const out: Dimension[] = [];
  for (const id of DIMENSIONS) {
    const entries = of(id);
    const whole = of();
    // só você em tudo (no livro sem filtro): nada a separar
    if (id === 'person' && !months.some((m) => rowsIn(whole, m).some((r) => r.entry.flow === 'saida' && !!r.entry.people))) continue;
    const drafts = draftOf(id, entries, months, book);
    const total = drafts.reduce((t, p) => t + p.amount, 0);
    const parts = drafts.filter((p) => p.amount > 0 || (p.budget && entries === whole)).map((p) => ({ ...p, share: p.amount / (total || 1) }));
    if (id === 'category' || parts.length || (entries !== whole && draftOf(id, whole, months, book).some((p) => p.amount > 0))) out.push({ id, name: NAMES[id], parts });
  }
  return out;
}

/** Passou do limite do mês. */
export function isOver(p: BreakdownPart): boolean {
  return !!p.budget && p.amount > p.budget;
}

/** Abaixo disto (5% do que saiu), o pedaço vai para a linha Menores. */
const SMALL = 0.05;
/** Quantos ficam à mostra quando todos são pequenos. */
const KEPT = 5;

/**
 * Os pequenos que se juntam em Menores (na Categoria e nas Pessoas): menos de 5%, dois ou mais; nunca o
 * escolhido nem o que passou do limite.
 */
export function smallParts(d: Dimension, filter: SpendingFilter): BreakdownPart[] {
  if (d.id !== 'category' && d.id !== 'person') return [];
  let small = d.parts.filter((p) => p.share < SMALL && !isOn(filter, d.id, p.values) && !isOver(p));
  if (small.length === d.parts.length) small = small.slice(KEPT);
  return small.length >= 2 ? small : [];
}
