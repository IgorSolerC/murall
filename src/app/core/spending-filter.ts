import { FacetGroup, FacetOption } from './facets';
import { Entry, NEEDS, NEED_LABEL, Row, SpendingCategory, SpendingPerson, peopleOf, shareOf } from './spending';
import { HOW, HOW_LABEL, howOf, kindOf } from './spending-period';

/**
 * Os filtros da fita dos Gastos, como os do mural: cada grupo tem as suas opções; dentro de um grupo vale
 * qualquer uma das ligadas, entre grupos, todas juntas. O número de cada opção é quantos lançamentos ela
 * mostraria com os outros grupos como estão, e a que não mostraria nenhum fica apagada.
 *
 * "Só as parcelas" é ligar Parcela; "sem as parcelas", ligar Uma vez e Todo mês (o parcelado é o Tipo, não o
 * Pagamento, ou então uma fatia do Pagamento, que também diz quem é parcelado e quem é de todo mês). Os
 * gráficos escolhem aqui também (`pickPart`), e todos eles e os totais seguem o que está ligado (`filterEntries`).
 */

export type FilterKey = 'flow' | 'kind' | 'pay' | 'need' | 'category' | 'person' | 'entry' | 'other';

/** As opções ligadas de cada grupo; um grupo sem nada (ou vazio) não filtra. */
export type SpendingFilter = Partial<Record<FilterKey, string[]>>;

export const NO_FILTER: SpendingFilter = {};

/** Uma opção e uma linha da folha dos filtros (ui/facet-filters.ts, a mesma do Dicionário Japonês). */
export type FilterOption = FacetOption;
export type FilterGroup = FacetGroup<FilterKey>;

/** O que os filtros precisam além das linhas: os nomes, e quanto já voltou de cada gasto. */
export interface FilterContext {
  categories: readonly SpendingCategory[];
  people: readonly SpendingPerson[];
  refunds: ReadonlyMap<string, number>;
  /** O livro inteiro: o nome de um lançamento escolhido. */
  entries: readonly Entry[];
}

const TITLES: Record<FilterKey, string> = {
  flow: 'Saiu ou entrou',
  kind: 'Tipo',
  pay: 'Pagamento',
  need: 'Precisava?',
  category: 'Categoria',
  person: 'Com quem',
  entry: 'Lançamento',
  other: 'Marcas',
};
/** O que cada linha faz, embaixo do nome dela (como nas Configurações e nos filtros das Anotações). */
const DESC: Record<FilterKey, string> = {
  flow: 'Só o que saiu, só o que entrou, ou os dois.',
  kind: 'Parcela mostra só as parcelas; Uma vez e Todo mês, o mês sem elas.',
  pay: 'Como a saída foi paga.',
  need: 'A resposta de cada gasto.',
  category: 'As categorias do mês.',
  person: 'A parte da pessoa nos gastos em que ela estava.',
  entry: 'Só ele.',
  other: 'Os reembolsos e o que é de um dia de outro mês.',
};
const ORDER: readonly FilterKey[] = ['flow', 'kind', 'pay', 'need', 'category', 'person', 'entry', 'other'];
const FIXED: Record<'flow' | 'kind' | 'pay' | 'need' | 'other', readonly { value: string; label: string }[]> = {
  flow: [
    { value: 'saida', label: 'Saídas' },
    { value: 'entrada', label: 'Entradas' },
  ],
  kind: [
    { value: 'uma', label: 'Uma vez' },
    { value: 'parcela', label: 'Parcela' },
    { value: 'fixo', label: 'Todo mês' },
  ],
  pay: HOW.map((h) => ({ value: h, label: HOW_LABEL[h] })),
  need: [...NEEDS.map((n) => ({ value: n, label: NEED_LABEL[n] })), { value: 'sem', label: 'Sem resposta' }],
  other: [
    { value: 'reembolso', label: 'Volta de um gasto' },
    { value: 'voltou', label: 'Voltou dinheiro' },
    { value: 'outro-mes', label: 'De outro mês' },
  ],
};

/** Os valores de um lançamento num grupo (pode ter vários: as pessoas, as marcas). Nenhum: fica de fora se o grupo filtra. */
function valuesOf(e: Entry, key: FilterKey, ctx: FilterContext): string[] {
  switch (key) {
    case 'flow':
      return [e.flow];
    case 'kind':
      return [kindOf(e)];
    case 'pay':
      return e.flow === 'saida' ? [howOf(e)] : [];
    case 'need':
      return e.flow === 'saida' ? [e.need ?? 'sem'] : [];
    case 'category':
      return [e.category];
    case 'person':
      return e.flow === 'saida' ? peopleOf(e) : [];
    case 'entry':
      return [e.id];
    case 'other': {
      const out: string[] = [];
      if (e.flow === 'entrada' && e.refundOf) out.push('reembolso');
      if (ctx.refunds.get(e.id)) out.push('voltou');
      if (e.shift && !e.monthly) out.push('outro-mes');
      return out;
    }
  }
}

function passes(e: Entry, f: SpendingFilter, ctx: FilterContext, skip?: FilterKey): boolean {
  for (const key of ORDER) {
    const on = f[key];
    if (key === skip || !on?.length) continue;
    if (!valuesOf(e, key, ctx).some((v) => on.includes(v))) return false;
  }
  return true;
}

/**
 * O livro como os filtros o deixam, para as contas dos gráficos e dos totais (as mesmas de sempre, só com menos
 * lançamentos). O reembolso ligado acompanha o gasto dele, senão o gasto voltaria ao valor cheio. Com pessoas no
 * filtro, cada valor é a parte delas. `skip`: o grupo do próprio gráfico, que ele ignora (o gráfico continua
 * inteiro, com o escolhido aceso, para dar para trocar ou somar outro). Sem nada ligado, a mesma lista.
 */
export function filterEntries(entries: readonly Entry[], f: SpendingFilter, ctx: FilterContext, skip?: FilterKey): readonly Entry[] {
  if (!isFiltered(f, skip)) return entries;
  const byId = new Map(entries.map((e) => [e.id, e]));
  const who = skip !== 'person' && f.person?.length ? f.person : null;
  const out: Entry[] = [];
  for (const e of entries) {
    const of = e.flow === 'entrada' && e.refundOf ? byId.get(e.refundOf) : undefined;
    const expense = of?.flow === 'saida' ? of : e;
    if (!passes(expense, f, ctx, skip) && !passes(e, f, ctx, skip)) continue;
    if (!who || expense.flow !== 'saida') out.push(e);
    else {
      const part = (amount: number) => shareOf(expense, amount, who);
      out.push({ ...e, amount: part(e.amount), ...(e.values ? { values: Object.fromEntries(Object.entries(e.values).map(([m, v]) => [m, part(v)])) } : {}) });
    }
  }
  return out;
}

/** As linhas que passam em todos os filtros. */
export function filterRows(rows: readonly Row[], f: SpendingFilter, ctx: FilterContext): Row[] {
  return isFiltered(f) ? rows.filter((r) => passes(r.entry, f, ctx)) : [...rows];
}

/** Há algum filtro ligado (fora o do grupo `skip`). */
export function isFiltered(f: SpendingFilter, skip?: FilterKey): boolean {
  return ORDER.some((k) => k !== skip && !!f[k]?.length);
}

/** O que se escolhe num gráfico: um valor (ou vários, num pedaço só) de um grupo; `add`: somar ao que já está ligado. */
export interface PartPick {
  key: FilterKey;
  values: readonly string[];
  add: boolean;
}

/** O clique com Ctrl, ⌘ ou Shift soma ao filtro; sem, substitui. */
export function adds(e: MouseEvent | KeyboardEvent): boolean {
  return e.ctrlKey || e.metaKey || e.shiftKey;
}

/** O pedaço está ligado nos filtros. */
export function isOn(f: SpendingFilter, key: FilterKey, values: readonly string[]): boolean {
  const on = f[key] ?? [];
  return values.length > 0 && values.every((v) => on.includes(v));
}

/**
 * Escolher num gráfico. O clique mostra só aquilo (e, se já era só aquilo, tira); somando, o pedaço entra nos
 * filtros (ou sai deles): no mesmo grupo vale qualquer um, entre os grupos, todos juntos.
 */
export function pickPart(f: SpendingFilter, p: PartPick): SpendingFilter {
  const on = f[p.key] ?? [];
  const has = isOn(f, p.key, p.values);
  if (p.add) return withGroup(f, p.key, has ? on.filter((v) => !p.values.includes(v)) : [...on, ...p.values.filter((v) => !on.includes(v))]);
  return has && on.length === p.values.length && !isFiltered(f, p.key) ? {} : { [p.key]: [...p.values] };
}

/** Quantas opções estão ligadas, em todos os grupos (o número ao lado do Filtrar). */
export function filterCount(f: SpendingFilter): number {
  return ORDER.reduce((n, k) => n + (f[k]?.length ?? 0), 0);
}

/** Liga ou desliga uma opção. */
export function toggleFilter(f: SpendingFilter, key: FilterKey, value: string): SpendingFilter {
  const on = f[key] ?? [];
  const next = on.includes(value) ? on.filter((v) => v !== value) : [...on, value];
  return withGroup(f, key, next);
}

/** O grupo inteiro trocado (vazio: o grupo sai). */
export function withGroup(f: SpendingFilter, key: FilterKey, values: string[]): SpendingFilter {
  const out = { ...f };
  if (values.length) out[key] = values;
  else delete out[key];
  return out;
}

/** A única opção ligada no grupo, se for uma só (a categoria escolhida, a pessoa escolhida). */
export function onlyIn(f: SpendingFilter, key: FilterKey): string | null {
  const on = f[key];
  return on?.length === 1 ? on[0] : null;
}

/**
 * Os grupos da cartela, com as opções e quantos lançamentos cada uma mostraria. Categoria e Com quem só
 * com o que aparece na vista (ou está ligado); Precisava? e Pagamento só com alguma saída; Marcas e Com quem
 * só quando têm o que separar.
 */
export function filterGroups(entries: readonly Entry[], f: SpendingFilter, ctx: FilterContext): FilterGroup[] {
  const groups: FilterGroup[] = [];
  const hasOut = entries.some((e) => e.flow === 'saida');
  const catIds = new Set(ctx.categories.map((c) => c.id));
  for (const key of ORDER) {
    // um lançamento se escolhe nos gráficos (e se tira no adesivo dele), não na cartela
    if (key === 'entry') continue;
    const counts = new Map<string, number>();
    for (const e of entries) {
      if (!passes(e, f, ctx, key)) continue;
      for (const v of valuesOf(e, key, ctx)) counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    const on = f[key] ?? [];
    let options: { value: string; label: string; color?: string }[];
    if (key === 'category') {
      const seen = new Set(entries.map((e) => e.category));
      options = ctx.categories.filter((c) => seen.has(c.id) || on.includes(c.id)).map((c) => ({ value: c.id, label: c.name, color: c.color }));
      // a categoria que sumiu do livro
      for (const id of seen) if (!catIds.has(id)) options.push({ value: id, label: 'Sem categoria' });
    } else if (key === 'person') {
      const seen = new Set(entries.flatMap((e) => valuesOf(e, 'person', ctx)));
      options = ctx.people.filter((p) => seen.has(p.id) || on.includes(p.id)).map((p) => ({ value: p.id, label: p.name }));
      // só você nos gastos do mês: nada a separar
      if (options.length < 2 && !on.length) continue;
    } else options = [...FIXED[key]];
    const built = options.map((o) => ({ ...o, n: counts.get(o.value) ?? 0, on: on.includes(o.value) }));
    if (key === 'other' && built.every((o) => !o.n && !o.on)) continue;
    if ((key === 'pay' || key === 'need') && !hasOut && !on.length) continue;
    groups.push({ key, title: TITLES[key], desc: DESC[key], options: built });
  }
  return groups;
}

/** Os filtros ligados, como adesivos com X embaixo da pasta ("Pix", "Com Bruna", "Comida"). */
export function filterChips(f: SpendingFilter, ctx: FilterContext): { key: FilterKey; value: string; label: string }[] {
  const out: { key: FilterKey; value: string; label: string }[] = [];
  for (const key of ORDER) {
    for (const value of f[key] ?? []) {
      let label: string;
      if (key === 'category') label = ctx.categories.find((c) => c.id === value)?.name ?? 'Sem categoria';
      else if (key === 'person') label = `Com ${ctx.people.find((p) => p.id === value)?.name ?? 'alguém'}`;
      else if (key === 'entry') label = ctx.entries.find((e) => e.id === value)?.title ?? 'Lançamento';
      else label = FIXED[key].find((o) => o.value === value)?.label ?? value;
      out.push({ key, value, label });
    }
  }
  return out;
}
