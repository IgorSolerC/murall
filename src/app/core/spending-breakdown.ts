import { Stock } from './review';
import { Entry, ME, NEEDS, NEED_LABEL, Row, SpendingCategory, SpendingPerson, spentByCategory, spentByNeed, spentByPerson } from './spending';
import { FilterKey, SpendingFilter } from './spending-filter';
import { HOW, HOW_LABEL, spentByHow } from './spending-period';

/**
 * Para onde foi: o que saiu, dividido de quatro jeitos (a categoria, se precisava, o pagamento e a pessoa).
 * Cada divisão parte o mesmo total em pedaços que não se sobrepõem, e cada pedaço sabe o filtro da fita que
 * mostra só ele. Puro, em centavos, com as contas de `core/spending.ts` (o reembolso já descontado).
 */

export type DimensionId = 'category' | 'need' | 'pay' | 'person';
export const DIMENSIONS: readonly DimensionId[] = ['category', 'need', 'pay', 'person'];
const NAMES: Record<DimensionId, string> = { category: 'Categoria', need: 'Precisava?', pay: 'Pagamento', person: 'Pessoas' };
/** Os grupos dos filtros que cada divisão escolhe. */
const KEYS: Record<DimensionId, readonly FilterKey[]> = { category: ['category'], need: ['need'], pay: ['flow', 'pay', 'kind'], person: ['person'] };

/** Um pedaço de uma divisão. */
export interface BreakdownPart {
  id: string;
  name: string;
  amount: number;
  /** A parte do que saiu (0 a 1). */
  share: number;
  /** O que fica nos filtros da fita com só este pedaço. */
  filter: SpendingFilter;
  /** A cartolina, nas categorias (as outras divisões têm a tinta delas). */
  color?: Stock;
  /** O limite do mês, nas categorias que têm. */
  budget?: number;
}

export interface Dimension {
  id: DimensionId;
  name: string;
  keys: readonly FilterKey[];
  parts: BreakdownPart[];
}

/** Os pedaços de todos os meses somados, um por chave. */
function sum<K>(months: readonly (readonly Row[])[], of: (rows: readonly Row[]) => Iterable<[K, number]>): Map<K, number> {
  const out = new Map<K, number>();
  for (const rows of months) for (const [k, v] of of(rows)) out.set(k, (out.get(k) ?? 0) + v);
  return out;
}

/**
 * As divisões do que saiu nos meses dados (um, ou vários somados). A Categoria aparece sempre (é nela que se
 * ajustam as categorias); o resto, só com o que separar: Pessoas, quando algum gasto foi com mais alguém.
 */
export function breakdown(
  months: readonly (readonly Row[])[],
  entries: readonly Entry[],
  book: { categories: readonly SpendingCategory[]; people: readonly SpendingPerson[] },
): Dimension[] {
  const parts: Record<DimensionId, Omit<BreakdownPart, 'share'>[]> = { category: [], need: [], pay: [], person: [] };

  const categories = sum(months, (rows) => spentByCategory(rows, entries).map((s): [string, number] => [s.id, s.amount]));
  for (const c of book.categories) {
    if (c.flow !== 'saida') continue;
    const amount = categories.get(c.id) ?? 0;
    categories.delete(c.id);
    if (amount || c.budget) parts.category.push({ id: c.id, name: c.name, amount, filter: { category: [c.id] }, color: c.color, ...(c.budget ? { budget: c.budget } : {}) });
  }
  // gastos de categorias que foram apagadas: um pedaço só, "Sem categoria"
  const orphans = [...categories].filter(([, amount]) => amount > 0);
  if (orphans.length) {
    parts.category.push({
      id: '',
      name: 'Sem categoria',
      amount: orphans.reduce((t, [, v]) => t + v, 0),
      filter: { category: orphans.map(([id]) => id).sort() },
      color: 'branco',
    });
  }
  parts.category.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'pt-BR'));

  const needs = sum(months, (rows) => spentByNeed(rows, entries));
  for (const need of [...NEEDS, null]) {
    const id = need ?? 'sem';
    parts.need.push({ id, name: need ? NEED_LABEL[need] : 'Sem resposta', amount: needs.get(need) ?? 0, filter: { need: [id] } });
  }

  const ways = sum(months, (rows) => spentByHow(rows, entries));
  for (const how of HOW) {
    // uma entrada também pode ser de todo mês (o salário): só as saídas
    parts.pay.push({ id: how, name: HOW_LABEL[how], amount: ways.get(how) ?? 0, filter: how === 'parcela' || how === 'fixo' ? { flow: ['saida'], kind: [how] } : { pay: [how], kind: ['uma'] } });
  }

  // só você em tudo: nada a separar
  if (months.some((rows) => rows.some((r) => r.entry.flow === 'saida' && !!r.entry.people))) {
    for (const [id, amount] of sum(months, (rows) => spentByPerson(rows, entries))) {
      parts.person.push({ id, name: book.people.find((p) => p.id === id)?.name ?? (id === ME ? 'Eu' : 'Alguém'), amount, filter: { person: [id] } });
    }
    parts.person.sort((a, b) => b.amount - a.amount || (a.id === ME ? -1 : b.id === ME ? 1 : a.name.localeCompare(b.name, 'pt-BR')));
  }

  return DIMENSIONS.map((id) => {
    const total = parts[id].reduce((t, p) => t + p.amount, 0) || 1;
    return {
      id,
      name: NAMES[id],
      keys: KEYS[id],
      parts: parts[id].filter((p) => p.amount > 0 || p.budget).map((p) => ({ ...p, share: p.amount / total })),
    };
  }).filter((d) => d.id === 'category' || d.parts.length);
}

/** O pedaço é a escolha dos filtros: os grupos da divisão dele têm exatamente o que ele pede. */
export function isPicked(d: Dimension, p: BreakdownPart, filter: SpendingFilter): boolean {
  return d.keys.every((key) => {
    const on = filter[key] ?? [];
    const want = p.filter[key] ?? [];
    return on.length === want.length && want.every((v) => on.includes(v));
  });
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
  let small = d.parts.filter((p) => p.share < SMALL && !isPicked(d, p, filter) && !isOver(p));
  if (small.length === d.parts.length) small = small.slice(KEPT);
  return small.length >= 2 ? small : [];
}
