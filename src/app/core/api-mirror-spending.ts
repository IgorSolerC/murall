import {
  CONTEXTO_GASTOS,
  MESES_PARA_FRENTE,
  MESES_PARA_TRAS,
  visaoDoMes,
  type ContextoGastosV1,
  type EnvelopeV1,
  type LancamentoV1,
  type MesV1,
  type PessoaV1,
} from '../../../contrato/api-v1/gastos';
import {
  Entry,
  EntryIndex,
  ME,
  Row,
  SpendingCategory,
  SpendingState,
  activeMonths,
  firstMonth,
  incomeByCategory,
  indexEntries,
  installmentsAhead,
  monthOfDay,
  openPlans,
  peopleOf,
  rowsByMonths,
  rowsIn,
  shiftMonth,
  spentByCategory,
  spentByNeed,
  spentByPerson,
  totals,
  withoutSavings,
} from './spending';

/**
 * Os Gastos no formato público v1, para o espelho da API das AIs (PLANO-API.md, rodada 6): cada
 * lançamento, o vocabulário (envelopes e pessoas) e o mês pronto, feito com as mesmas contas da tela
 * (core/spending.ts). A API não refaz conta nenhuma: serve o que vai daqui.
 */

interface MirrorLookups {
  categories: ReadonlyMap<string, SpendingCategory>;
  people: ReadonlyMap<string, string>;
}

function lookupsOf(state: SpendingState): MirrorLookups {
  return {
    categories: new Map(state.categories.map((c) => [c.id, c])),
    people: new Map(state.people.map((p) => [p.id, p.name])),
  };
}

/** O nome de quem está no livro (você, pelo nome que deu nos Gastos). */
function nameOf(people: ReadonlyMap<string, string>, id: string): string {
  return people.get(id) ?? (id === ME ? 'Eu' : 'Alguém');
}

function envelopeRef(categories: ReadonlyMap<string, SpendingCategory>, id: string): { id: string; nome: string } | null {
  const c = categories.get(id);
  return c ? { id: c.id, nome: c.name } : null;
}

/** Um lançamento em v1. */
export function lancamentoV1(e: Entry, state: SpendingState, lookups?: MirrorLookups): LancamentoV1 {
  const l = lookups ?? lookupsOf(state);
  const out = e.flow === 'saida';
  return {
    id: e.id,
    titulo: e.title,
    centavos: e.amount,
    tipo: e.flow,
    envelope: envelopeRef(l.categories, e.category),
    pagamento: out ? (e.pay ?? null) : null,
    parcelas: e.installments && e.installments > 1 ? e.installments : null,
    precisava: out ? (e.need ?? null) : null,
    pessoas: out ? peopleOf(e).map((id) => nameOf(l.people, id)) : [],
    dia: e.date,
    mes: firstMonth(e),
    fatura: e.monthly ? 0 : (e.shift ?? 0),
    mensal: e.monthly ? { ate: e.until ?? null, valores: { ...(e.values ?? {}) }, pulados: [...(e.skip ?? [])] } : null,
    reembolso_de: e.refundOf ?? null,
    criado_em: e.createdAt,
    versao: e.at,
  };
}

export function envelopeV1(c: SpendingCategory): EnvelopeV1 {
  return { id: c.id, nome: c.name, tipo: c.flow, cor: c.color, limite_centavos: c.flow === 'saida' ? (c.budget ?? null) : null, versao: c.at };
}

/** O vocabulário dos Gastos: os envelopes, as pessoas (você primeiro) e os meses com lançamento. */
export function contextoGastosV1(state: SpendingState): ContextoGastosV1 {
  const people: PessoaV1[] = state.people.map((p) => ({ id: p.id, nome: p.name, eu: p.id === ME }));
  return {
    envelopes: state.categories.map(envelopeV1),
    pessoas: [...people.filter((p) => p.eu), ...people.filter((p) => !p.eu)],
    meses: activeMonths(state.entries),
  };
}

interface MonthPrepared {
  lookups: MirrorLookups;
  counting: readonly Entry[];
  countingIndex: EntryIndex;
  countingRows: readonly Row[];
  allRows: readonly Row[];
}

/** O mês como a tela mostra: os totais, os envelopes, o Precisava?, as pessoas, os carnês e as linhas. */
export function mesV1(state: SpendingState, month: string, prepared?: MonthPrepared): MesV1 {
  const lookups = prepared?.lookups ?? lookupsOf(state);
  const counting = prepared?.counting ?? (state.settings?.real ? state.entries : withoutSavings(state.entries));
  const countingIndex = prepared?.countingIndex ?? indexEntries(counting);
  const countingRows = prepared?.countingRows ?? rowsIn(counting, month);
  const allRows = prepared?.allRows ?? (counting === state.entries ? countingRows : rowsIn(state.entries, month));
  const t = totals(countingRows, countingIndex);
  const nome = (id: string) => lookups.categories.get(id)?.name ?? 'Sem categoria';
  const need = spentByNeed(countingRows, countingIndex);
  const ahead = installmentsAhead(counting, month);
  return {
    mes: month,
    entradas: t.income,
    saidas: t.spent,
    saldo: t.balance,
    comprometido: t.committed,
    por_envelope: spentByCategory(countingRows, countingIndex).map((s) => ({
      id: s.id,
      nome: nome(s.id),
      centavos: s.amount,
      limite_centavos: lookups.categories.get(s.id)?.budget ?? null,
    })),
    entradas_por_envelope: incomeByCategory(countingRows).map((s) => ({ id: s.id, nome: nome(s.id), centavos: s.amount })),
    precisava: {
      luxo: need.get('luxo') ?? 0,
      conforto: need.get('conforto') ?? 0,
      indispensavel: need.get('indispensavel') ?? 0,
      sem_resposta: need.get(null) ?? 0,
    },
    por_pessoa: [...spentByPerson(countingRows, countingIndex)]
      .sort((a, b) => (a[0] === ME ? -1 : b[0] === ME ? 1 : b[1] - a[1]))
      .map(([id, centavos]) => ({ nome: nameOf(lookups.people, id), centavos })),
    carnes: openPlans(counting, month).map((p) => ({ id: p.entry.id, titulo: p.entry.title, parcela: p.current, de: p.of, falta: p.left, ultimo_mes: p.last })),
    parcelas_a_frente: { total: ahead.total, proximo_mes: ahead.nextMonth, ultimo_mes: ahead.last },
    linhas: allRows.map((r) => ({
      id: r.entry.id,
      titulo: r.entry.title,
      dia: r.day,
      centavos: r.amount,
      tipo: r.entry.flow,
      envelope: lookups.categories.get(r.entry.category)?.name ?? null,
      parcela: r.part ? { n: r.part.n, de: r.part.of } : null,
      mensal: !!r.fixed,
    })),
  };
}

/**
 * Os meses que vão como visão: os 24 mais recentes com lançamento até o mês de hoje (o de hoje sempre)
 * e os 3 seguintes (as parcelas e os mensais que já vêm), do mais antigo ao mais novo.
 */
export function mirrorMonths(entries: readonly Entry[], today: string): string[] {
  const now = monthOfDay(today);
  const past = [...new Set([...activeMonths(entries).filter((m) => m <= now), now])].sort().slice(-MESES_PARA_TRAS);
  const ahead = Array.from({ length: MESES_PARA_FRENTE }, (_, i) => shiftMonth(now, i + 1));
  return [...past, ...ahead];
}

/** O que os Gastos mandam ao espelho, sem as impressões: os lançamentos, as visões e o contexto. */
export function spendingMirror(state: SpendingState, today: string): { tipo: 'lancamento' | 'visao' | 'contexto-gastos'; id: string; dados: LancamentoV1 | MesV1 | ContextoGastosV1 }[] {
  const lookups = lookupsOf(state);
  const months = mirrorMonths(state.entries, today);
  const counting = state.settings?.real ? state.entries : withoutSavings(state.entries);
  const countingIndex = indexEntries(counting);
  const countingByMonth = rowsByMonths(counting, months, true);
  const allByMonth = counting === state.entries ? countingByMonth : rowsByMonths(state.entries, months, true);
  return [
    ...state.entries.map((e) => ({ tipo: 'lancamento' as const, id: e.id, dados: lancamentoV1(e, state, lookups) })),
    ...months.map((m) => ({
      tipo: 'visao' as const,
      id: visaoDoMes(m),
      dados: mesV1(state, m, {
        lookups,
        counting,
        countingIndex,
        countingRows: countingByMonth.get(m) ?? [],
        allRows: allByMonth.get(m) ?? [],
      }),
    })),
    { tipo: 'contexto-gastos' as const, id: CONTEXTO_GASTOS, dados: contextoGastosV1(state) },
  ];
}
