import type { Acerto, GuardadoConfig, Taxa } from './guardado';
import { MONTHS_LONG, MONTHS_SHORT } from './dates';
import { IconChoice, isIconChoice } from './icon-choices';
import { STOCKS, Stock, isPastelStock } from './review';
import { cleanLabel, fold } from './text';

/**
 * Os Gastos (`/extras/gastos`): o dinheiro do mês. Cada lançamento é uma saída ou uma entrada de
 * dinheiro, com um nome, o valor, uma categoria e, nas saídas, como foi pago (à vista, Pix ou
 * parcelado) e se precisava (luxo, conforto ou indispensável).
 *
 * O que a planilha pedia à mão vira regra aqui:
 * - **parcelado** guarda o valor de cada parcela e quantas são, a partir do mês da primeira: cada mês
 *   mostra a dele ("7/10") sem ninguém lançar de novo;
 * - **fixo** (salário, aluguel, as contas) se repete todo mês desde o primeiro; mudar o valor num mês vale
 *   dali em diante (`values`), e um mês pode ficar de fora (`skip`) ou ser o último (`until`);
 * - o **reembolso** (uma entrada) pode dizer de que gasto ele é (`refundOf`): o gasto mostra quanto voltou,
 *   e as contas por categoria usam o que ele custou de verdade;
 * - um lançamento de uma vez ou parcelado pode **contar noutro mês** (`shift`): a compra do dia 3 de
 *   outubro que vem na fatura de setembro conta em setembro (o mês de antes ou o de depois do dia dele);
 * - cada saída é **com alguém** (`people`): você, por padrão, e quem mais estava junto. Por pessoa, o gasto
 *   conta dividido em partes iguais (o jantar de R$ 600 com três vale R$ 200 para cada um).
 *
 * Os valores são em centavos (inteiros, sempre positivos; a direção diz o sinal), os dias 'AAAA-MM-DD' e
 * os meses 'AAAA-MM'. Tudo aqui é puro.
 *
 * Guardado neste navegador e no mural privado da nuvem (`gastos`), lançamento a lançamento e categoria a
 * categoria: vale o mudado por último, e os apagados são lembrados (ver `mergeSpending`). Nunca no mural
 * público nem no arquivo de backup, como o Calendário.
 */

/** Saída (gastou) ou entrada (recebeu). */
export type Flow = 'saida' | 'entrada';
export const FLOWS: readonly Flow[] = ['saida', 'entrada'];

/** Como a saída foi paga. */
export type PayMethod = 'avista' | 'pix' | 'parcelado';
export const PAY_METHODS: readonly PayMethod[] = ['avista', 'pix', 'parcelado'];
export const PAY_LABEL: Record<PayMethod, string> = { avista: 'À vista', pix: 'Pix', parcelado: 'Parcelado' };

/**
 * Se a saída precisava, do supérfluo ao que não tem como contornar: luxo (dava para não ter), conforto
 * (um luxo, mas que faz falta) ou indispensável (sem escolha). Sem nada, a pessoa ainda não disse.
 */
export type Need = 'luxo' | 'conforto' | 'indispensavel';
export const NEEDS: readonly Need[] = ['luxo', 'conforto', 'indispensavel'];
export const NEED_LABEL: Record<Need, string> = { luxo: 'Luxo', conforto: 'Conforto', indispensavel: 'Indispensável' };

/** As palavras que marcam a necessidade na linha de anotar ("#luxo", "#conforto"), já sem acento. */
export const NEED_WORDS: Readonly<Record<string, Need>> = {
  luxo: 'luxo',
  superfluo: 'luxo',
  conforto: 'conforto',
  indispensavel: 'indispensavel',
  essencial: 'indispensavel',
  necessario: 'indispensavel',
  necessaria: 'indispensavel',
};

export function isNeed(v: unknown): v is Need {
  return typeof v === 'string' && (NEEDS as readonly string[]).includes(v);
}

export const TITLE_MAX = 80;
export const CATEGORY_NAME_MAX = 24;
export const PERSON_NAME_MAX = 24;
/** Até quantas pessoas num gasto. */
export const MAX_PEOPLE = 20;
/** Até R$ 10 milhões num lançamento. */
export const AMOUNT_MAX = 1_000_000_000;
export const MAX_INSTALLMENTS = 72;
const MAX_ENTRIES = 20_000;
const MAX_CATEGORIES = 80;
const MAX_ACERTOS = 500;
/** O id da taxa do Guardado que começa no mês (ou, sem ele, desde sempre). */
export function rateId(from: string): string {
  return from ? `taxa-${from}` : 'taxa-base';
}
/** Uma taxa por mês, no máximo: cem anos delas. */
const MAX_TAXAS = 1200;
/** A taxa mais alta do Guardado: 100% ao mês (em centésimos de ponto percentual). */
export const TAXA_MAX = 10_000;
const MAX_PERSONS = 120;

export interface SpendingCategory {
  id: string;
  name: string;
  flow: Flow;
  /** A cartolina da categoria: o selo na fita e o pedaço nas réguas. */
  color: Stock;
  /** O desenho escolhido para ela (a cartela do site). Sem nada, o automático: ver `categoryIconId`. */
  icon?: IconChoice;
  /** O limite do mês (centavos), só nas saídas: passou, o valor fica vermelho. */
  budget?: number;
  /** Quando mudou por último (a junção entre aparelhos). */
  at: string;
}

/** Alguém com quem se gasta (a Bruna, o Biel). Você é a pessoa `eu`, que está em todo livro. */
export interface SpendingPerson {
  id: string;
  name: string;
  /** Quando mudou por último (a junção entre aparelhos). */
  at: string;
}

/** Você: a pessoa de todo gasto que não diz outra coisa. */
export const ME = 'eu';

export interface Entry {
  id: string;
  title: string;
  /** Em centavos. No parcelado, o valor de cada parcela; no fixo, o do primeiro mês. */
  amount: number;
  flow: Flow;
  /** O id da categoria (uma que sumiu conta como "Sem categoria"). */
  category: string;
  /** Só nas saídas. */
  pay?: PayMethod;
  /** Só nas saídas: se precisava. */
  need?: Need;
  /** Só nas saídas: com quem foi (ids das pessoas, ao menos uma). Sem nada, só você (`[ME]`). */
  people?: string[];
  /** O dia: no parcelado, o da primeira parcela; no fixo, o do primeiro mês. */
  date: string;
  /** Parcelado: quantas parcelas (2 ou mais). */
  installments?: number;
  /**
   * Uma vez só ou parcelado: conta no mês de antes (-1) ou no de depois (1) do mês de `date` (a fatura do
   * cartão que vira no dia 8). As parcelas seguintes andam junto. Sem nada, no mês do dia.
   */
  shift?: Shift;
  /** Fixo: repete todo mês, a partir do mês de `date`. */
  monthly?: true;
  /** Fixo: o último mês ('AAAA-MM'). */
  until?: string;
  /** Fixo: o valor a partir de um mês ('AAAA-MM' → centavos), até o próximo. */
  values?: Record<string, number>;
  /** Fixo: os meses que ficaram de fora. */
  skip?: string[];
  /** Entrada: o gasto que ela paga de volta (o reembolso do churrasco). */
  refundOf?: string;
  /** O mês da linha que ela paga de volta, quando o gasto se repete (um fixo, uma parcela). */
  refundMonth?: string;
  createdAt: string;
  at: string;
}

/** Para que mês o lançamento conta, perto do mês do dia dele: o de antes ou o de depois. */
export type Shift = -1 | 1;

export interface SpendingState {
  entries: Entry[];
  categories: SpendingCategory[];
  /** As pessoas dos gastos; você (`ME`) está sempre. */
  people: SpendingPerson[];
  /** Os lançamentos, as categorias e as pessoas apagados (id → quando). */
  removed: Record<string, string>;
  /** As configurações do livro (nenhuma mudada: não existe). */
  settings?: SpendingSettings;
  /** O Guardado: os acertos ("no dia tal, eu tinha R$ X"), sem nenhum: não existe (ver core/guardado.ts). */
  acertos?: Acerto[];
  /** O Guardado: o rendimento ao mês, uma taxa por começo de validade (nenhuma: não existe). */
  taxas?: Taxa[];
  /** O Guardado: o aporte da previsão, com a hora dele (nunca mudado: não existe). */
  guardado?: GuardadoConfig;
}

export interface SpendingSettings {
  /** O dia em que a pessoa começou a anotar: os meses antes do mês dele não aparecem. */
  start?: string;
  /**
   * Os totais 100% reais: o investido conta no que saiu e o resgate no que entrou. Sem nada, os dois ficam à parte
   * (`withoutSavings`): guardar não é gastar, e tirar do guardado não é ganhar.
   */
  real?: true;
  /**
   * Quando `real` mudou por último: a opção se junta sozinha (mudar a data de início num aparelho e a opção no outro
   * não perde nenhuma das duas).
   */
  realAt?: string;
  /** Quando mudaram por último (a junção entre aparelhos). */
  at: string;
}

/** As categorias de sempre nascem com esta data: qualquer mudança da pessoa é mais nova. */
const BORN = '2026-01-01T00:00:00.000Z';

/** As categorias com que todo livro começa (as da planilha da pessoa), com ids fixos: iguais em todo aparelho. */
export const DEFAULT_CATEGORIES: readonly SpendingCategory[] = [
  { id: 'comida', name: 'Comida', flow: 'saida', color: 'laranja', at: BORN },
  { id: 'mercado', name: 'Mercado', flow: 'saida', color: 'amarelo', at: BORN },
  { id: 'conta', name: 'Conta', flow: 'saida', color: 'azul', at: BORN },
  { id: 'aluguel', name: 'Aluguel', flow: 'saida', color: 'cinza', at: BORN },
  { id: 'luxo', name: 'Item', flow: 'saida', color: 'lilas', at: BORN },
  { id: 'eventos', name: 'Eventos', flow: 'saida', color: 'rosa', at: BORN },
  { id: 'presente', name: 'Presente', flow: 'saida', color: 'vermelho', at: BORN },
  { id: 'estudos', name: 'Estudos', flow: 'saida', color: 'verde', at: BORN },
  { id: 'transporte', name: 'Transporte', flow: 'saida', color: 'azul-escuro', at: BORN },
  { id: 'mensalidade', name: 'Mensalidade', flow: 'saida', color: 'lilas-escuro', at: BORN },
  { id: 'investimento', name: 'Investimento', flow: 'saida', color: 'verde-escuro', at: BORN },
  { id: 'outros', name: 'Outros', flow: 'saida', color: 'cinza-escuro', at: BORN },
  { id: 'renda', name: 'Renda', flow: 'entrada', color: 'verde', at: BORN },
  { id: 'pix', name: 'Pix', flow: 'entrada', color: 'azul', at: BORN },
  { id: 'reembolso', name: 'Reembolso', flow: 'entrada', color: 'amarelo', at: BORN },
  { id: 'resgate', name: 'Resgate', flow: 'entrada', color: 'vermelho', at: BORN },
  { id: 'outras-entradas', name: 'Outros', flow: 'entrada', color: 'cinza', at: BORN },
];

/**
 * O dinheiro investido: uma saída que é guardar, e não gastar. Conta no que saiu (o saldo é o mesmo), mas o mês a mês
 * mostra a parte dele à parte.
 */
export const INVESTMENT = 'investimento';
/** O dinheiro resgatado de um investimento: uma entrada que não é ganhar. O mês a mês mostra a parte dele à parte. */
export const REDEMPTION = 'resgate';

/**
 * As categorias que não se apagam: os Outros de cada direção (recebem os lançamentos das apagadas) e as que o mês a
 * mês reconhece pelo id (uma criada de novo teria outro).
 */
export function isFixedCategory(id: string): boolean {
  return id === 'outros' || id === 'outras-entradas' || id === INVESTMENT || id === REDEMPTION;
}

/**
 * O livro sem investir e resgatar, para os totais que ficam com eles à parte (a engrenagem): os lançamentos de
 * Investimento e de Resgate saem, e um reembolso ligado a um deles sai junto. As categorias em `keep` (as que o
 * filtro escolheu) ficam: quem filtrou por Investimento quer ver o investido.
 */
export function withoutSavings(entries: readonly Entry[], keep: readonly string[] = []): readonly Entry[] {
  const apart = [INVESTMENT, REDEMPTION].filter((id) => !keep.includes(id));
  if (!apart.length) return entries;
  const out = new Set(entries.filter((e) => apart.includes(e.category)).map((e) => e.id));
  if (!out.size) return entries;
  return entries.filter((e) => !out.has(e.id) && !(e.refundOf && out.has(e.refundOf)));
}

/** Você, como nasce em todo livro (o nome pode mudar; apagar, não). */
export const DEFAULT_PERSON: SpendingPerson = { id: ME, name: 'Eu', at: BORN };

export const EMPTY_SPENDING: SpendingState = { entries: [], categories: [...DEFAULT_CATEGORIES], people: [DEFAULT_PERSON], removed: {} };

// ── Dinheiro ────────────────────────────────────────────────────────────────────────────────────────

const moneyFmt = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const wholeFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** "1.234,56" (sem o R$). */
export function money(cents: number): string {
  return moneyFmt.format(cents / 100);
}

/** "R$ 1.234,56", com o sinal na frente quando negativo ("−R$ 12,00"). */
export function brl(cents: number): string {
  return (cents < 0 ? '−' : '') + 'R$ ' + money(Math.abs(cents));
}

/** "1.234,56", sem o "R$": onde o título da peça já diz a moeda. */
export function plainMoney(cents: number): string {
  return (cents < 0 ? '−' : '') + money(Math.abs(cents));
}

/** O valor em duas partes, sem o "R$", para as listas: os reais ("1.234") e os centavos (",56"), que vêm mais leves. */
export function moneyParts(cents: number): { whole: string; cents: string } {
  const text = plainMoney(cents);
  const comma = text.lastIndexOf(',');
  return { whole: text.slice(0, comma), cents: text.slice(comma) };
}

/** "R$ 1.235": arredondado, para os gráficos. */
export function brlShort(cents: number): string {
  return (cents < 0 ? '−' : '') + 'R$ ' + wholeFmt.format(Math.round(Math.abs(cents) / 100));
}

/** Um valor por alto, sem o "R$": "850", "7,3 mil", "246 mil", "1,2 mi" (a escala de um gráfico, as colunas da previsão). */
export function moneyShort(cents: number): string {
  const v = Math.round(Math.abs(cents) / 100);
  const unit = [
    { at: 1e9, name: 'bi' },
    { at: 1e6, name: 'mi' },
    { at: 1e3, name: 'mil' },
    // 999.950 já se escreve 1 mi
  ].find((u) => v >= u.at * (u.at > 1e3 ? 0.9995 : 1));
  const n = unit ? v / unit.at : v;
  return (cents < 0 ? '−' : '') + n.toLocaleString('pt-BR', { maximumFractionDigits: unit && n < 10 ? 1 : 0 }) + (unit ? ` ${unit.name}` : '');
}

/**
 * O valor digitado, em centavos: "1.234,56", "1234,5", "1234.56", "R$ 44", "44,". Vírgula é sempre a dos
 * centavos; um ponto só é dos centavos quando é o único e tem uma ou duas casas depois dele ("12.5"). Nada
 * que dê para ler, ou zero: null.
 */
export function parseMoney(raw: string): number | null {
  let s = raw.replace(/r\$|\s| /gi, '');
  if (!s || /[^\d.,]/.test(s)) return null;
  if (s.includes(',')) {
    const [int, ...rest] = s.split(',');
    if (rest.length > 1) return null;
    s = int.replace(/\./g, '') + '.' + (rest[0] ?? '');
  } else if ((s.match(/\./g) ?? []).length === 1 && /\.\d{1,2}$/.test(s)) {
    // "12.5" e "12.50": centavos
  } else {
    s = s.replace(/\./g, '');
  }
  if (s.endsWith('.')) s = s.slice(0, -1);
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= AMOUNT_MAX ? cents : null;
}

/** O valor no campo, para editar: "1234,56" (sem os pontos de milhar, que atrapalham ao apagar). */
export function moneyInput(cents: number): string {
  const abs = Math.abs(Math.trunc(cents));
  return `${cents < 0 ? '-' : ''}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}

// ── Meses ───────────────────────────────────────────────────────────────────────────────────────────

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function isMonth(v: unknown): v is string {
  return typeof v === 'string' && MONTH_RE.test(v);
}

/** Um dia que existe ('2026-02-28' sim; '2026-02-31' não). */
export function isDay(v: unknown): v is string {
  return typeof v === 'string' && DAY_RE.test(v) && Number(v.slice(8, 10)) <= daysIn(v.slice(0, 7));
}

/** O mês de um dia. */
export function monthOfDay(day: string): string {
  return day.slice(0, 7);
}

/** O mês `n` meses depois (ou antes, com `n` negativo). Sempre 'AAAA-MM' (mínimo '0000-01'). */
export function shiftMonth(month: string, n: number): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const i = Math.max(0, y * 12 + (m - 1) + n);
  return `${String(Math.floor(i / 12)).padStart(4, '0')}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/** Quantos meses de `from` até `to` (negativo se `to` vem antes). */
export function monthsBetween(from: string, to: string): number {
  const y1 = Number(from.slice(0, 4));
  const m1 = Number(from.slice(5, 7));
  const y2 = Number(to.slice(0, 4));
  const m2 = Number(to.slice(5, 7));
  return (y2 - y1) * 12 + (m2 - m1);
}

/** "outubro de 2026". */
export function monthLabel(month: string): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return `${MONTHS_LONG[m - 1]} de ${y}`;
}

/** "out" (e "out/25" quando o ano não é `year`). */
export function monthShort(month: string, year?: number): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return MONTHS_SHORT[m - 1] + (year !== undefined && y !== year ? `/${String(y).slice(2)}` : '');
}

function daysIn(month: string): number {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  if (m === 2) return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28;
  return m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31;
}

/** O mesmo dia do mês em outro mês (o 31 cai no último dia dos meses mais curtos). */
export function dayIn(month: string, day: string): string {
  const d = Math.min(Number(day.slice(8, 10)), daysIn(month));
  return `${month}-${String(d).padStart(2, '0')}`;
}

// ── O mês ───────────────────────────────────────────────────────────────────────────────────────────

/** Um lançamento como ele aparece num mês. */
export interface Row {
  entry: Entry;
  /** O dia, dentro do mês. */
  day: string;
  /** O valor neste mês, em centavos. */
  amount: number;
  /** Parcelado: esta parcela (1 é a primeira) e quantas são. */
  part?: { n: number; of: number };
  /** Fixo: repete todo mês. */
  fixed?: true;
}

/** O valor de um fixo num mês: o último valor mudado até ele (ou o de quando nasceu). */
export function fixedValue(e: Pick<Entry, 'amount' | 'values'>, month: string): number {
  let best: string | null = null;
  for (const m of Object.keys(e.values ?? {})) if (m <= month && (best === null || m > best)) best = m;
  return best === null ? e.amount : e.values![best];
}

/** O mês em que o lançamento conta pela primeira vez: o do dia, ou o de antes ou de depois (`shift`). */
export function firstMonth(e: Pick<Entry, 'date' | 'shift' | 'monthly'>): string {
  const m = monthOfDay(e.date);
  return e.shift && !e.monthly ? shiftMonth(m, e.shift) : m;
}

/**
 * O lançamento num mês, se ele aparece lá. O dia da linha é sempre o de verdade: a compra de 3 de outubro
 * que conta em setembro aparece em setembro com o dia 3 de outubro (e cada parcela seguinte, um mês depois).
 */
export function rowIn(e: Entry, month: string): Row | null {
  const first = firstMonth(e);
  if (e.monthly) {
    if (month < first || (e.until && month > e.until) || e.skip?.includes(month)) return null;
    return { entry: e, day: dayIn(month, e.date), amount: fixedValue(e, month), fixed: true };
  }
  if (e.installments && e.installments > 1) {
    const k = monthsBetween(first, month);
    if (k < 0 || k >= e.installments) return null;
    return { entry: e, day: dayIn(shiftMonth(month, -(e.shift ?? 0)), e.date), amount: e.amount, part: { n: k + 1, of: e.installments } };
  }
  return first === month ? { entry: e, day: e.date, amount: e.amount } : null;
}

const byRowOrder = (a: Row, b: Row): number => (a.day !== b.day ? (a.day < b.day ? 1 : -1) : a.entry.createdAt < b.entry.createdAt ? 1 : -1);

/** Os lançamentos do mês, do dia mais recente para o mais antigo (no mesmo dia, o lançado por último antes). */
export function rowsIn(entries: readonly Entry[], month: string): Row[] {
  const out: Row[] = [];
  for (const e of entries) {
    const r = rowIn(e, month);
    if (r) out.push(r);
  }
  return out.sort(byRowOrder);
}

/**
 * Os lançamentos agrupados para vários meses numa passada única sobre `entries` (evita O(M × E) na Visão geral e
 * no Para onde foi): avulsos caem direto no mês deles, parcelados só percorrem as parcelas dentro do intervalo.
 */
export function rowsByMonths(entries: readonly Entry[], months: readonly string[], sort = true): Map<string, Row[]> {
  const out = new Map<string, Row[]>();
  if (!months.length) return out;
  let min = months[0];
  let max = months[0];
  for (const m of months) {
    out.set(m, []);
    if (m < min) min = m;
    if (m > max) max = m;
  }
  for (const e of entries) {
    const first = firstMonth(e);
    if (first > max) continue;
    if (e.monthly) {
      const end = e.until && e.until < max ? e.until : max;
      if (end < min) continue;
      const skipped = e.skip?.length ? new Set(e.skip) : null;
      for (const m of months) {
        if (m < first || m > end || skipped?.has(m)) continue;
        out.get(m)!.push({ entry: e, day: dayIn(m, e.date), amount: fixedValue(e, m), fixed: true });
      }
    } else if (e.installments && e.installments > 1) {
      const last = shiftMonth(first, e.installments - 1);
      if (last < min) continue;
      const startK = Math.max(0, monthsBetween(first, min));
      const endK = Math.min(e.installments - 1, monthsBetween(first, max));
      const shiftBack = -(e.shift ?? 0);
      for (let k = startK; k <= endK; k++) {
        const m = shiftMonth(first, k);
        const bucket = out.get(m);
        if (bucket) bucket.push({ entry: e, day: dayIn(shiftBack ? shiftMonth(m, shiftBack) : m, e.date), amount: e.amount, part: { n: k + 1, of: e.installments } });
      }
    } else {
      const bucket = out.get(first);
      if (bucket) bucket.push({ entry: e, day: e.date, amount: e.amount });
    }
  }
  if (sort) for (const rows of out.values()) rows.sort(byRowOrder);
  return out;
}

/** Índice por id dos lançamentos, para reutilizar entre várias contas sem recriar o Map. */
export type EntryIndex = ReadonlyMap<string, Entry>;

export function indexEntries(entries: readonly Entry[]): EntryIndex {
  return new Map(entries.map((e) => [e.id, e]));
}

const EMPTY_INDEX: EntryIndex = new Map();

/** Só monta o índice quando `rows` tem algum reembolso ligado e o chamador ainda não passou o Map. */
function resolveIndex(rows: readonly Row[], entries: readonly Entry[] | EntryIndex): EntryIndex {
  if (!Array.isArray(entries)) return entries as EntryIndex;
  if (!entries.length) return EMPTY_INDEX;
  for (const r of rows) if (r.entry.flow === 'entrada' && r.entry.refundOf) return indexEntries(entries);
  return EMPTY_INDEX;
}

/** Os meses em que há algum lançamento lançado de fato (o primeiro mês de cada um), do mais antigo ao mais novo. */
export function activeMonths(entries: readonly Entry[]): string[] {
  return [...new Set(entries.map((e) => firstMonth(e)))].sort();
}

export interface MonthTotals {
  /**
   * Quanto entrou (sem os reembolsos ligados a um gasto: esses descontam do que saiu; só o que passa do que
   * saiu na categoria do gasto no mês conta aqui).
   */
  income: number;
  /** Quanto saiu, já sem o que voltou. */
  spent: number;
  /** Entrou menos saiu. */
  balance: number;
  /** Do que saiu, o que já vinha de antes: fixos e parcelas. */
  committed: number;
  /** Do que entrou, o que veio de resgate (`REDEMPTION`). */
  redeemed: number;
}

/**
 * Os totais do mês. Um reembolso ligado a um gasto (de qualquer mês) não é dinheiro novo: ele desconta do
 * que saiu na categoria do gasto, como no Para onde foi e no mês a mês (o que saiu é sempre a soma deles), e
 * nunca abaixo de zero: o que passa do que saiu naquela categoria no mês conta como entrada. O saldo é o
 * mesmo de um jeito ou de outro. Sem `entries`, todo reembolso conta como entrada.
 */
export function totals(rows: readonly Row[], entries: readonly Entry[] | EntryIndex = []): MonthTotals {
  const byId = resolveIndex(rows, entries);
  const byCategory = new Map<string, number>();
  let income = 0;
  let spent = 0;
  let committed = 0;
  let redeemed = 0;
  for (const r of rows) {
    if (r.entry.flow !== 'saida') continue;
    spent += r.amount;
    byCategory.set(r.entry.category, (byCategory.get(r.entry.category) ?? 0) + r.amount);
    if (r.fixed || (r.part && r.part.n > 1)) committed += r.amount;
  }
  // na mesma ordem de spentBy: cada reembolso desconta o que ainda sobra na categoria do gasto
  for (const r of rows) {
    if (r.entry.flow !== 'entrada') continue;
    const of = r.entry.refundOf ? byId.get(r.entry.refundOf) : undefined;
    const back = of?.flow === 'saida' ? Math.min(r.amount, byCategory.get(of.category) ?? 0) : 0;
    if (back) byCategory.set(of!.category, byCategory.get(of!.category)! - back);
    spent -= back;
    income += r.amount - back;
    if (r.entry.category === REDEMPTION) redeemed += r.amount - back;
  }
  return { income, spent, balance: income - spent, committed, redeemed };
}

/** Um gasto que aparece em mais de um mês: um fixo ou uma compra parcelada. */
export function repeats(e: Pick<Entry, 'monthly' | 'installments'>): boolean {
  return !!e.monthly || (e.installments ?? 1) > 1;
}

/** A chave de um gasto num mês, para saber o que voltou dele: só o que se repete leva o mês. */
export function refundKey(e: Pick<Entry, 'id' | 'monthly' | 'installments'>, month: string): string {
  return repeats(e) ? `${e.id}@${month}` : e.id;
}

/**
 * Quanto já voltou de cada gasto, em qualquer mês: pelo id (o total), e o que se repete também por mês (`refundKey`).
 * O reembolso de um que se repete sem dizer o mês (o que veio pela API, ou de antes disso) é o do mês dele mesmo.
 */
export function refundsByExpense(entries: readonly Entry[]): Map<string, number> {
  const out = new Map<string, number>();
  const byId = new Map(entries.map((e) => [e.id, e]));
  for (const e of entries) {
    if (e.flow !== 'entrada' || !e.refundOf || e.monthly || e.installments) continue;
    const of = byId.get(e.refundOf);
    const keys = new Set([e.refundOf, ...(of ? [refundKey(of, e.refundMonth ?? firstMonth(e))] : [])]);
    for (const k of keys) out.set(k, (out.get(k) ?? 0) + e.amount);
  }
  return out;
}

/** Uma categoria e quanto foi nela num mês. */
export interface CategorySum {
  id: string;
  amount: number;
}

/**
 * Quanto saiu em cada categoria no mês, do maior para o menor, já sem o que voltou: um reembolso ligado a
 * um gasto tira o valor dele da categoria do gasto, no mês em que o dinheiro voltou (nunca abaixo de zero).
 */
export function spentByCategory(rows: readonly Row[], entries: readonly Entry[] | EntryIndex): CategorySum[] {
  return [...spentBy(rows, entries, (e) => e.category)].map(([id, amount]) => ({ id, amount })).sort((a, b) => b.amount - a.amount || (a.id < b.id ? -1 : 1));
}

/** Quanto saiu no mês em cada necessidade (`null`: sem resposta), já sem o que voltou. Só as que tiveram gasto. */
export function spentByNeed(rows: readonly Row[], entries: readonly Entry[] | EntryIndex): Map<Need | null, number> {
  return spentBy(rows, entries, (e) => e.need ?? null);
}

/** Com quem foi a saída: as pessoas dela, ou só você. */
export function peopleOf(e: Pick<Entry, 'people'>): string[] {
  return e.people?.length ? e.people : [ME];
}

/**
 * Um valor dividido em partes iguais entre `n` pessoas, em centavos inteiros que somam o valor: os centavos
 * que sobram vão um para cada, a começar pela primeira (R$ 100 entre três: 33,34 + 33,33 + 33,33).
 */
export function splitAmount(amount: number, n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(amount / n);
  return Array.from({ length: n }, (_, i) => base + (i < amount - base * n ? 1 : 0));
}

/** A parte de uma pessoa num gasto (0 se ela não estava). */
export function shareOf(e: Pick<Entry, 'people'>, amount: number, persons: string | readonly string[]): number {
  const who = typeof persons === 'string' ? [persons] : persons;
  const people = peopleOf(e);
  return splitAmount(amount, people.length).reduce((t, v, i) => t + (who.includes(people[i]) ? v : 0), 0);
}

/**
 * Quanto saiu no mês com cada pessoa (id → centavos), cada gasto dividido em partes iguais entre as pessoas
 * dele, já sem o que voltou: o reembolso ligado desconta das mesmas pessoas, na mesma divisão (nunca abaixo
 * de zero). Só as pessoas que tiveram gasto.
 */
export function spentByPerson(rows: readonly Row[], entries: readonly Entry[] | EntryIndex): Map<string, number> {
  const byId = resolveIndex(rows, entries);
  const sums = new Map<string, number>();
  for (const r of rows) {
    if (r.entry.flow !== 'saida') continue;
    const people = peopleOf(r.entry);
    splitAmount(r.amount, people.length).forEach((v, i) => sums.set(people[i], (sums.get(people[i]) ?? 0) + v));
  }
  for (const r of rows) {
    const of = r.entry.flow === 'entrada' && r.entry.refundOf ? byId.get(r.entry.refundOf) : undefined;
    if (!of || of.flow !== 'saida') continue;
    const people = peopleOf(of);
    splitAmount(r.amount, people.length).forEach((v, i) => {
      if (sums.has(people[i])) sums.set(people[i], Math.max(0, sums.get(people[i])! - v));
    });
  }
  return sums;
}

/** Quanto saiu no mês em cada pedaço (`keyOf`), já sem o que voltou: o reembolso desconta do pedaço do gasto. */
export function spentBy<K>(rows: readonly Row[], entries: readonly Entry[] | EntryIndex, keyOf: (e: Entry) => K): Map<K, number> {
  const byId = resolveIndex(rows, entries);
  const sums = new Map<K, number>();
  for (const r of rows) {
    if (r.entry.flow === 'saida') sums.set(keyOf(r.entry), (sums.get(keyOf(r.entry)) ?? 0) + r.amount);
  }
  for (const r of rows) {
    const of = r.entry.flow === 'entrada' && r.entry.refundOf ? byId.get(r.entry.refundOf) : undefined;
    if (!of || of.flow !== 'saida') continue;
    const k = keyOf(of);
    if (sums.has(k)) sums.set(k, Math.max(0, sums.get(k)! - r.amount));
  }
  return sums;
}

/** O que entrou em cada categoria no mês, do maior para o menor. */
export function incomeByCategory(rows: readonly Row[]): CategorySum[] {
  const sums = new Map<string, number>();
  for (const r of rows) if (r.entry.flow === 'entrada') sums.set(r.entry.category, (sums.get(r.entry.category) ?? 0) + r.amount);
  return [...sums].map(([id, amount]) => ({ id, amount })).sort((a, b) => b.amount - a.amount || (a.id < b.id ? -1 : 1));
}

/** Um ponto do saldo dia a dia: o saldo no fim do dia. */
export interface DayBalance {
  day: string;
  balance: number;
}

/**
 * O saldo do mês dia a dia (o que entrou menos o que saiu, somado até o fim de cada dia), do dia 1 ao
 * último dia do mês (ou até `until`, para o mês corrente parar em hoje). O que conta neste mês mas é de
 * um dia de outro (`shift`) entra no último dia (o do mês seguinte) ou no primeiro (o do anterior).
 */
export function dailyBalance(rows: readonly Row[], month: string, until?: string): DayBalance[] {
  const byDay = new Map<string, number>();
  const totalDays = daysIn(month);
  const first = `${month}-01`;
  const last = `${month}-${String(totalDays).padStart(2, '0')}`;
  for (const r of rows) {
    const day = r.day > last ? last : r.day < first ? first : r.day;
    byDay.set(day, (byDay.get(day) ?? 0) + (r.entry.flow === 'entrada' ? r.amount : -r.amount));
  }
  const out: DayBalance[] = [];
  let balance = 0;
  for (let d = 1; d <= totalDays; d++) {
    const day = `${month}-${String(d).padStart(2, '0')}`;
    if (until && day > until) break;
    balance += byDay.get(day) ?? 0;
    out.push({ day, balance });
  }
  return out;
}

/** Os dias que faltam no mês depois de `today` (contando hoje). */
export function daysLeft(month: string, today: string): number {
  if (monthOfDay(today) !== month) return 0;
  return daysIn(month) - Number(today.slice(8, 10)) + 1;
}

/** Uma compra parcelada que ainda não acabou: o carnê aberto. */
export interface OpenPlan {
  entry: Entry;
  /** A parcela deste mês (ou a primeira, se começa depois). */
  current: number;
  of: number;
  /** Quanto ainda falta pagar depois deste mês. */
  left: number;
  /** O mês da última parcela. */
  last: string;
  /** Começa depois deste mês: nenhuma parcela é deste mês. */
  upcoming?: { first: string };
}

/** Os carnês abertos no mês: as compras parceladas com parcela neste mês ou depois, a que acaba antes primeiro. */
export function openPlans(entries: readonly Entry[], month: string): OpenPlan[] {
  const out: OpenPlan[] = [];
  for (const e of entries) {
    if (e.monthly || !e.installments || e.installments < 2) continue;
    const first = firstMonth(e);
    const last = shiftMonth(first, e.installments - 1);
    if (last < month) continue;
    const k = monthsBetween(first, month);
    if (k < 0) out.push({ entry: e, current: 1, of: e.installments, left: e.installments * e.amount, last, upcoming: { first } });
    else out.push({ entry: e, current: k + 1, of: e.installments, left: (e.installments - k - 1) * e.amount, last });
  }
  return out.sort((a, b) => (a.last !== b.last ? (a.last < b.last ? -1 : 1) : b.left - a.left));
}

/** As parcelas que ainda vêm depois deste mês: quanto, no total, e o último mês com alguma. */
export function installmentsAhead(entries: readonly Entry[], month: string): { total: number; nextMonth: number; last: string | null } {
  let total = 0;
  let nextMonth = 0;
  let last: string | null = null;
  for (const e of entries) {
    if (e.monthly || !e.installments || e.installments < 2 || e.flow !== 'saida') continue;
    const first = firstMonth(e);
    const end = shiftMonth(first, e.installments - 1);
    const next = shiftMonth(month, 1);
    const start = next > first ? next : first;
    if (start > end) continue;
    total += (monthsBetween(start, end) + 1) * e.amount;
    if (rowIn(e, next)) nextMonth += e.amount;
    if (last === null || end > last) last = end;
  }
  return { total, nextMonth, last };
}

// ── Semelhanças ─────────────────────────────────────────────────────────────────────────────────────

/**
 * A chave do nome, para achar o mesmo gasto escrito de outro jeito: sem acento, caixa e espaço a mais,
 * e sem a parcela que a pessoa escrevia à mão no fim ("Steam 3/3", "Violão (7/10)").
 */
export function titleKey(title: string): string {
  return fold(title)
    .replace(/\(?\s*\d{1,2}\s*\/\s*\d{1,2}\s*\)?\s*$/, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** O que um gasto já lançado sugere ao escrever um nome parecido. */
export interface Suggestion {
  title: string;
  flow: Flow;
  category: string;
  pay?: PayMethod;
  need?: Need;
  amount: number;
  /** Quantas vezes ele já foi lançado. */
  times: number;
}

/**
 * Os lançamentos de antes com um nome que começa como o digitado (em qualquer palavra), um por nome, o
 * mais usado primeiro: escolher um preenche categoria, pagamento e o último valor.
 */
export function suggestions(entries: readonly Entry[], typed: string, max = 6): Suggestion[] {
  const q = titleKey(typed);
  if (!q) return [];
  const byKey = new Map<string, { last: Entry; times: number }>();
  for (const e of entries) {
    const key = titleKey(e.title);
    if (!key || !(key.startsWith(q) || key.includes(' ' + q))) continue;
    const seen = byKey.get(key);
    if (!seen) byKey.set(key, { last: e, times: 1 });
    else {
      seen.times++;
      if (e.createdAt > seen.last.createdAt) seen.last = e;
    }
  }
  return [...byKey.values()]
    .sort((a, b) => b.times - a.times || (a.last.createdAt < b.last.createdAt ? 1 : -1))
    .slice(0, max)
    .map(({ last, times }) => ({
      title: last.title.replace(/\s*\(?\s*\d{1,2}\s*\/\s*\d{1,2}\s*\)?\s*$/, ''),
      flow: last.flow,
      category: last.category,
      ...(last.pay && last.pay !== 'parcelado' ? { pay: last.pay } : {}),
      ...(last.need ? { need: last.need } : {}),
      amount: last.monthly ? fixedValue(last, '9999-12') : last.amount,
      times,
    }));
}

// ── Guardar e juntar ────────────────────────────────────────────────────────────────────────────────

const ID_RE = /^[\w-]{1,64}$/;

function isStamp(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v));
}

/** Um valor guardado: zero vale (o acerto de quem tirou tudo). */
function isSavedCents(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= AMOUNT_MAX;
}

export function sanitizeAcerto(raw: unknown): Acerto | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r['id'] !== 'string' || !ID_RE.test(r['id']) || !isDay(r['day']) || !isSavedCents(r['amount']) || !isStamp(r['at'])) return null;
  return { id: r['id'], day: r['day'], amount: r['amount'], at: r['at'] };
}

function sanitizeGuardado(raw: unknown): GuardadoConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!isStamp(r['at'])) return null;
  return {
    ...(isSavedCents(r['aporte']) ? { aporte: r['aporte'] } : {}),
    at: r['at'],
  };
}

function isRate(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= TAXA_MAX;
}

/** O id sai do começo: uma taxa por mês, em qualquer aparelho. */
export function sanitizeTaxa(raw: unknown): Taxa | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const from = r['from'];
  if (!(from === '' || isMonth(from)) || !isRate(r['taxa']) || !isStamp(r['at'])) return null;
  return { id: rateId(from), from, taxa: r['taxa'], at: r['at'] };
}

/** As taxas do livro. A de antes da história (`guardado.taxa`, uma só para tudo) é a desde sempre. */
function sanitizeTaxas(raw: unknown, guardado: unknown, removed: Record<string, string>): Taxa[] {
  const legacy = guardado && typeof guardado === 'object' ? (guardado as Record<string, unknown>) : {};
  const list = Array.isArray(raw) ? raw.slice(-MAX_TAXAS) : [];
  const out = new Map<string, Taxa>();
  for (const item of 'taxa' in legacy ? [{ from: '', taxa: legacy['taxa'], at: legacy['at'] }, ...list] : list) {
    const t = sanitizeTaxa(item);
    if (t && !(removed[t.id] && removed[t.id] >= t.at) && newer(out.get(t.id), t)) out.set(t.id, t);
  }
  return [...out.values()].sort((a, b) => (a.from < b.from ? -1 : 1));
}

function isCents(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= AMOUNT_MAX;
}

function isStock(v: unknown): v is Stock {
  return typeof v === 'string' && (STOCKS as readonly string[]).includes(v);
}

export function sanitizeEntry(raw: unknown): Entry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const flow = r['flow'] === 'entrada' ? 'entrada' : r['flow'] === 'saida' ? 'saida' : null;
  const title = typeof r['title'] === 'string' ? cleanLabel(r['title'], TITLE_MAX) : '';
  if (!flow || !title || typeof r['id'] !== 'string' || !ID_RE.test(r['id'])) return null;
  if (!isCents(r['amount']) || typeof r['date'] !== 'string' || !DAY_RE.test(r['date']) || !isStamp(r['at'])) return null;
  const category = typeof r['category'] === 'string' && ID_RE.test(r['category']) ? r['category'] : flow === 'saida' ? 'outros' : 'outras-entradas';
  const e: Entry = {
    id: r['id'],
    title,
    amount: r['amount'],
    flow,
    category,
    // um dia que não existe (o 31 de fevereiro de antes) cai no último dia do mês dele
    date: dayIn(monthOfDay(r['date']), r['date']),
    createdAt: isStamp(r['createdAt']) ? r['createdAt'] : r['at'],
    at: r['at'],
  };
  if (flow === 'saida' && (PAY_METHODS as readonly unknown[]).includes(r['pay'])) e.pay = r['pay'] as PayMethod;
  if (flow === 'saida' && isNeed(r['need'])) e.need = r['need'];
  if (flow === 'saida' && Array.isArray(r['people'])) {
    const people = [...new Set(r['people'].filter((p): p is string => typeof p === 'string' && ID_RE.test(p)))].slice(0, MAX_PEOPLE);
    // só você é o padrão: não precisa ser guardado
    if (people.length && !(people.length === 1 && people[0] === ME)) e.people = people;
  }
  if (r['monthly'] === true) {
    e.monthly = true;
    if (isMonth(r['until']) && r['until'] >= monthOfDay(e.date)) e.until = r['until'];
    const values: Record<string, number> = {};
    if (r['values'] && typeof r['values'] === 'object') {
      for (const [m, v] of Object.entries(r['values'] as Record<string, unknown>)) if (isMonth(m) && isCents(v)) values[m] = v;
    }
    if (Object.keys(values).length) e.values = values;
    const skip = Array.isArray(r['skip']) ? [...new Set(r['skip'].filter(isMonth))].sort().slice(0, 600) : [];
    if (skip.length) e.skip = skip;
    if (e.pay === 'parcelado') delete e.pay;
  } else if (flow === 'saida' && typeof r['installments'] === 'number' && Number.isInteger(r['installments']) && r['installments'] >= 2) {
    e.installments = Math.min(r['installments'], MAX_INSTALLMENTS);
    e.pay = 'parcelado';
  } else if (e.pay === 'parcelado') e.pay = 'avista';
  if (!e.monthly && (r['shift'] === -1 || r['shift'] === 1)) e.shift = r['shift'];
  if (flow === 'entrada' && !e.monthly && typeof r['refundOf'] === 'string' && ID_RE.test(r['refundOf']) && r['refundOf'] !== e.id) {
    e.refundOf = r['refundOf'];
    if (isMonth(r['refundMonth'])) e.refundMonth = r['refundMonth'];
  }
  return e;
}

export function sanitizeCategory(raw: unknown): SpendingCategory | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = typeof r['name'] === 'string' ? cleanLabel(r['name'], CATEGORY_NAME_MAX) : '';
  const flow = r['flow'] === 'entrada' ? 'entrada' : r['flow'] === 'saida' ? 'saida' : null;
  if (!name || !flow || typeof r['id'] !== 'string' || !ID_RE.test(r['id']) || !isStamp(r['at'])) return null;
  // a de sempre "Luxo/Item" virou "Item": o luxo agora é a resposta de cada gasto ao "Precisava?"
  const c: SpendingCategory = { id: r['id'], name: r['id'] === 'luxo' && name === 'Luxo/Item' ? 'Item' : name, flow, color: isStock(r['color']) ? r['color'] : 'cinza', at: r['at'] };
  if (isIconChoice(r['icon'])) c.icon = r['icon'];
  // investir mais que o planejado é bom: o Investimento não tem o limite que fica vermelho
  if (flow === 'saida' && c.id !== INVESTMENT && isCents(r['budget'])) c.budget = r['budget'];
  return c;
}

export function sanitizePerson(raw: unknown): SpendingPerson | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = typeof r['name'] === 'string' ? cleanLabel(r['name'], PERSON_NAME_MAX) : '';
  if (!name || typeof r['id'] !== 'string' || !ID_RE.test(r['id']) || !isStamp(r['at'])) return null;
  return { id: r['id'], name, at: r['at'] };
}

function byCreation(a: Entry, b: Entry): number {
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** O vencedor entre duas versões da mesma coisa: a mudada por último; no empate, o maior texto (igual nos dois aparelhos). */
function newer<T extends { at: string }>(a: T | undefined, b: T): boolean {
  return !a || b.at > a.at || (b.at === a.at && JSON.stringify(b) > JSON.stringify(a));
}

/**
 * O livro como foi guardado (ou veio da nuvem), conferido peça por peça. As categorias de sempre que
 * faltam voltam (a não ser que tenham sido apagadas), e você (`ME`) está sempre. Uma pessoa apagada sai dos
 * gastos dela (o gasto que fica sem ninguém volta a ser só seu).
 */
function sanitizeSettings(raw: unknown): SpendingSettings | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  return isStamp(r['at']) ? { ...(isDay(r['start']) ? { start: r['start'] } : {}), ...(r['real'] === true ? { real: true as const } : {}), ...(isStamp(r['realAt']) ? { realAt: r['realAt'] } : {}), at: r['at'] } : null;
}

export function sanitizeSpending(raw: unknown): SpendingState {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_SPENDING, categories: [...DEFAULT_CATEGORIES], people: [DEFAULT_PERSON] };
  const r = raw as Record<string, unknown>;
  const removed: Record<string, string> = {};
  if (r['removed'] && typeof r['removed'] === 'object') {
    for (const [id, at] of Object.entries(r['removed'] as Record<string, unknown>)) if (ID_RE.test(id) && isStamp(at)) removed[id] = at;
  }
  const entries = new Map<string, Entry>();
  for (const item of Array.isArray(r['entries']) ? r['entries'].slice(0, MAX_ENTRIES) : []) {
    const e = sanitizeEntry(item);
    if (e && !(removed[e.id] && removed[e.id] >= e.at) && newer(entries.get(e.id), e)) entries.set(e.id, e);
  }
  const categories = new Map<string, SpendingCategory>(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
  for (const item of Array.isArray(r['categories']) ? r['categories'].slice(0, MAX_CATEGORIES) : []) {
    const c = sanitizeCategory(item);
    if (c && newer(categories.get(c.id), c)) categories.set(c.id, c);
  }
  for (const [id, c] of categories) if (!isFixedCategory(id) && removed[id] && removed[id] >= c.at) categories.delete(id);
  const people = new Map<string, SpendingPerson>([[ME, DEFAULT_PERSON]]);
  for (const item of Array.isArray(r['people']) ? r['people'].slice(0, MAX_PERSONS) : []) {
    const p = sanitizePerson(item);
    if (p && newer(people.get(p.id), p)) people.set(p.id, p);
  }
  for (const [id, p] of people) if (id !== ME && removed[id] && removed[id] >= p.at) people.delete(id);
  // quem não está mais no livro sai dos gastos dele (o gasto que fica sem ninguém volta a ser só seu)
  for (const [id, e] of entries) {
    if (!e.people?.some((p) => !people.has(p))) continue;
    const kept = e.people.filter((p) => people.has(p));
    const next = { ...e };
    if (kept.length && !(kept.length === 1 && kept[0] === ME)) next.people = kept;
    else delete next.people;
    entries.set(id, next);
  }
  const settings = sanitizeSettings(r['settings']);
  const acertos = new Map<string, Acerto>();
  // no limite, ficam os mais novos (o que acabou de entrar é o último da lista)
  for (const item of Array.isArray(r['acertos']) ? r['acertos'].slice(-MAX_ACERTOS) : []) {
    const a = sanitizeAcerto(item);
    if (a && !(removed[a.id] && removed[a.id] >= a.at) && newer(acertos.get(a.id), a)) acertos.set(a.id, a);
  }
  const taxas = sanitizeTaxas(r['taxas'], r['guardado'], removed);
  const guardado = sanitizeGuardado(r['guardado']);
  return {
    entries: [...entries.values()].sort(byCreation),
    categories: [...categories.values()],
    people: [...people.values()],
    removed,
    ...(settings ? { settings } : {}),
    // o livro sem o Guardado tem a mesma forma (e a mesma impressão na nuvem) de antes dele
    ...(acertos.size ? { acertos: [...acertos.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.at < b.at ? -1 : 1)) } : {}),
    ...(taxas.length ? { taxas } : {}),
    ...(guardado ? { guardado } : {}),
  };
}

/**
 * O livro de dois aparelhos juntos: cada lançamento e cada categoria vem de onde mudou por último, e um
 * apagado (depois da última mudança dele) fica apagado. O mesmo resultado dos dois lados, em qualquer ordem.
 */
export function mergeSpending(here: SpendingState, there: SpendingState): SpendingState {
  const removed: Record<string, string> = { ...here.removed };
  for (const [id, at] of Object.entries(there.removed)) if (!removed[id] || at > removed[id]) removed[id] = at;
  // cada id uma vez, antes de sanitizeSpending cortar no limite: o limite é do livro, não dos dois lados somados
  return sanitizeSpending({
    entries: newest([...here.entries, ...there.entries]),
    categories: newest([...here.categories, ...there.categories]),
    people: newest([...here.people, ...there.people]),
    removed,
    settings: mergeSettings(here.settings, there.settings),
    acertos: newest([...(here.acertos ?? []), ...(there.acertos ?? [])]),
    taxas: newest([...(here.taxas ?? []), ...(there.taxas ?? [])]),
    guardado: here.guardado && there.guardado ? (newer(here.guardado, there.guardado) ? there.guardado : here.guardado) : (here.guardado ?? there.guardado),
  });
}

/** As configurações dos dois lados: vale a mudada por último, e a opção dos totais pela hora dela (`realAt`). */
function mergeSettings(here?: SpendingSettings, there?: SpendingSettings): SpendingSettings | undefined {
  if (!here || !there) return here ?? there;
  const won = newer(here, there) ? there : here;
  const lost = won === here ? there : here;
  if (!lost.realAt || (won.realAt && won.realAt >= lost.realAt)) return won;
  const { real: _, realAt: __, ...rest } = won;
  return { ...rest, ...(lost.real ? { real: true as const } : {}), realAt: lost.realAt };
}

/** Cada id uma vez, na versão que ganha (`newer`), na ordem em que apareceu primeiro. */
function newest<T extends { id: string; at: string }>(list: readonly T[]): T[] {
  const out = new Map<string, T>();
  for (const x of list) if (newer(out.get(x.id), x)) out.set(x.id, x);
  return [...out.values()];
}

/** O que vai para a nuvem: null sem nada além das categorias de sempre (o mural de antes dos Gastos fica com a mesma impressão). */
export function spendingToSync(state: SpendingState): SpendingState | null {
  const untouched =
    state.categories.length === DEFAULT_CATEGORIES.length && state.categories.every((c) => c.at === BORN) && state.people.every((p) => p.at === BORN);
  return state.entries.length || Object.keys(state.removed).length || state.settings || state.acertos?.length || state.taxas?.length || state.guardado || !untouched ? state : null;
}

/** A cor de uma categoria nova: a cartolina menos usada pelas outras da mesma direção. */
export function drawCategoryColor(categories: readonly SpendingCategory[], flow: Flow, random = Math.random): Stock {
  // preto e branco nunca, nem as pastéis (as cores dos Gastos são as de antes): a menos usada é a das outras cartolinas
  const stocks = STOCKS.filter((s) => s !== 'preto' && s !== 'branco' && !isPastelStock(s));
  const used = new Map<Stock, number>(stocks.map((s) => [s, 0]));
  for (const c of categories) if (c.flow === flow && used.has(c.color)) used.set(c.color, used.get(c.color)! + 1);
  const least = Math.min(...used.values());
  const pool = stocks.filter((s) => used.get(s) === least);
  return pool[Math.floor(random() * pool.length)];
}
