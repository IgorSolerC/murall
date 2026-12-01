import { Entry, INVESTMENT, REDEMPTION, Row, TAXA_MAX, firstMonth, monthOfDay, parseMoney, rowsIn, shiftMonth } from './spending';

/**
 * O Guardado (PLANO-GUARDADO.md): por alto, quanto dinheiro a pessoa tem investido. "Uma vaga sensação, e não uma
 * conta exata": todo Investimento soma, todo Resgate tira, uma taxa ao mês faz crescer, e um acerto (o valor que a
 * pessoa viu na corretora, num dia) manda a partir do dia dele. Tudo aqui é puro: o livro entra, os meses saem.
 *
 * A taxa tem história (PLANO-VISAO-GERAL.md): virou o mês, o que havia no fim do de antes rende pela taxa do mês que
 * chega, e o rendimento soma sozinho. Uma taxa nova vale da próxima virada em diante: o que já rendeu fica.
 */

/** Um acerto: "no dia tal, eu tinha R$ X guardado". */
export interface Acerto {
  id: string;
  /** O dia ('AAAA-MM-DD'). */
  day: string;
  /** Em centavos. */
  amount: number;
  at: string;
}

/** O rendimento ao mês, desde um mês até o começo da taxa seguinte. */
export interface Taxa {
  /** `taxa-base` (a desde sempre) ou `taxa-2027-01` (`rateId`): dois aparelhos que mudam no mesmo mês caem na mesma. */
  id: string;
  /** O primeiro mês que rende por ela; vazio é desde sempre. */
  from: string;
  /** Em centésimos de ponto percentual: 1,05% ao mês é 105. */
  taxa: number;
  at: string;
}

/** A taxa que vale para o mês: a que começou por último até ele. */
export function rateAt(taxas: readonly Taxa[], month: string): number {
  let best: Taxa | null = null;
  for (const t of taxas) if (t.from <= month && (!best || t.from > best.from)) best = t;
  return best?.taxa ?? 0;
}

/** O aporte do Guardado, com a hora própria (a junção não briga com as outras configurações). */
export interface GuardadoConfig {
  /** O aporte hipotético da previsão, em centavos por mês. Sem nada: o que o livro já investe todo mês. */
  aporte?: number;
  at: string;
}

/** Até onde o guardado cresce (uma taxa absurda não vira um número sem fim): R$ 1 trilhão, em centavos. */
const VALUE_MAX = 1e14;
/** Até quantos meses para trás se conta (um ano digitado errado, 0026, não é de mês nenhum). */
const MONTHS_BACK = 1200;

/** A taxa como fração: 105 → 0,0105. */
export function rate(taxa = 0): number {
  return Math.max(0, Math.min(TAXA_MAX, taxa)) / 10_000;
}

/** A mesma taxa ao ano, composta: 1% ao mês ≈ 12,68% ao ano (em centésimos de ponto, como a do mês). */
export function yearly(taxa = 0): number {
  return Math.round((Math.pow(1 + rate(taxa), 12) - 1) * 10_000);
}

/**
 * A taxa digitada: "1", "1,05", "0.8%" → centésimos de ponto. Vazio é sem taxa (0); o que não dá para ler, ou passa
 * de 100%, null.
 */
export function parseRate(raw: string): number | null {
  const s = raw.replace(/[%\s]/g, '').replace(',', '.');
  if (!s) return 0;
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const taxa = Math.round(parseFloat(s) * 100);
  return taxa <= TAXA_MAX ? taxa : null;
}

/** A taxa escrita, sem zeros à toa: 105 → "1,05", 100 → "1", 1268 → "12,68". */
export function rateText(taxa: number): string {
  return String(taxa / 100).replace('.', ',');
}

/** A do ano escrita, com uma casa só (o resto seria precisão demais para uma estimativa): 100 → "12,7". */
export function yearlyText(taxa: number): string {
  return (yearly(taxa) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

/** Um valor digitado que pode ser zero (quem tirou tudo, quem não vai pôr mais nada), em centavos. */
export function parseSaved(raw: string): number | null {
  return /^(r\$)?\s*0+([.,]0*)?$/i.test(raw.trim()) ? 0 : parseMoney(raw);
}

/** Um mês do Guardado. */
export interface SavedMonth {
  month: string;
  /** Quanto havia no fim do mês, em centavos (nunca abaixo de zero). */
  value: number;
  /** O que foi investido no mês, e o que saiu dele (resgates e o reembolso de um investimento). */
  invested: number;
  redeemed: number;
  /** O que rendeu na virada para o mês (zero no mês de um acerto: ele já diz o valor). */
  yielded: number;
  /** O que o acerto mudou: a diferença entre o valor dele e o que a conta daria (zero sem acerto). */
  adjusted: number;
  /** O acerto que manda no mês (o do dia mais tarde), se houve. */
  acerto?: Acerto;
}

/**
 * O que entrou e saiu do guardado numa linha do mês: + investido, − resgatado. O reembolso de um investimento (a
 * taxa que voltou) tira dele no mês do reembolso, uma vez, como nas outras contas dos Gastos.
 */
function moveOf(r: Row, refunded: ReadonlySet<string>): number {
  if (r.entry.category === INVESTMENT && r.entry.flow === 'saida') return r.amount;
  if (r.entry.flow === 'entrada' && (r.entry.category === REDEMPTION || (r.entry.refundOf && refunded.has(r.entry.refundOf)))) return -r.amount;
  return 0;
}

/** O primeiro mês com algo para o Guardado: um investimento, um resgate ou um acerto (null sem nada). */
export function firstSavedMonth(entries: readonly Entry[], acertos: readonly Acerto[]): string | null {
  let first: string | null = null;
  for (const a of acertos) {
    const m = monthOfDay(a.day);
    if (!first || m < first) first = m;
  }
  for (const e of entries) {
    if (e.category !== INVESTMENT && e.category !== REDEMPTION) continue;
    // o mês da primeira linha: o do dia, ou o de antes ou de depois (a fatura que vira)
    const start = firstMonth(e);
    if (!first || start < first) first = start;
  }
  return first;
}

/**
 * O guardado mês a mês, do primeiro mês com algo até `to`. Cada mês fecha com o do mês de antes × (1 + a taxa do mês), mais
 * o investido e menos o resgatado no mês; o aporte não rende no mês em que entra. Um acerto manda: no mês dele, o
 * valor é o do acerto, mais o investido e menos o resgatado **depois** do dia dele (o do mesmo dia já está no valor
 * que a pessoa viu), sem rendimento. Dois no mesmo mês: vale o do dia mais tarde. Nunca abaixo de zero.
 */
export function savedMonths(entries: readonly Entry[], acertos: readonly Acerto[], taxas: readonly Taxa[], to: string): SavedMonth[] {
  const floor = shiftMonth(to, -MONTHS_BACK);
  const oldest = firstSavedMonth(entries, acertos);
  if (!oldest || oldest > to) return [];
  const first = oldest < floor ? floor : oldest;
  const byMonth = new Map<string, Acerto>();
  for (const a of acertos) {
    const m = monthOfDay(a.day);
    const had = byMonth.get(m);
    if (!had || a.day > had.day || (a.day === had.day && a.at > had.at)) byMonth.set(m, a);
  }
  const investments = new Set(entries.filter((e) => e.category === INVESTMENT && e.flow === 'saida').map((e) => e.id));
  const savings = entries.filter((e) => e.category === INVESTMENT || e.category === REDEMPTION || (e.refundOf && investments.has(e.refundOf)));
  const out: SavedMonth[] = [];
  let value = 0;
  for (let month = first; month <= to; month = shiftMonth(month, 1)) {
    const rows = rowsIn(savings, month);
    let invested = 0;
    let redeemed = 0;
    let after = 0;
    const acerto = byMonth.get(month);
    for (const row of rows) {
      const move = moveOf(row, investments);
      if (move > 0) invested += move;
      else redeemed -= move;
      if (acerto && row.day > acerto.day) after += move;
    }
    const before = value;
    const yielded = acerto ? 0 : Math.round(before * rate(rateAt(taxas, month)));
    value = acerto ? acerto.amount + after : before + yielded + invested - redeemed;
    value = Math.max(0, Math.min(VALUE_MAX, value));
    const adjusted = acerto ? value - (before + invested - redeemed) : 0;
    out.push({ month, value, invested, redeemed, yielded, adjusted, ...(acerto ? { acerto } : {}) });
  }
  return out;
}

/** O que aconteceu em alguns meses, somado: o do começo + investiu − resgatou + rendeu ± os acertos = o do fim. */
export function savedTotals(months: readonly SavedMonth[]): Pick<SavedMonth, 'invested' | 'redeemed' | 'yielded' | 'adjusted'> {
  const sum = (key: 'invested' | 'redeemed' | 'yielded' | 'adjusted') => months.reduce((s, m) => s + m[key], 0);
  return { invested: sum('invested'), redeemed: sum('redeemed'), yielded: sum('yielded'), adjusted: sum('adjusted') };
}

/** Dois ou três valores redondos até o maior (em centavos), para a escala de um gráfico; nenhum para menos de R$ 10. */
export function scaleTicks(max: number): number[] {
  if (max < 1000) return [];
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  const step = [0.2, 0.5, 1, 2, 5].map((s) => s * pow).find((s) => max / s < 4)!;
  return Array.from({ length: Math.floor(max / step) }, (_, i) => Math.round((i + 1) * step));
}

/** Um mês da previsão: quanto haveria, quanto disso foi posto (o de hoje mais os aportes) e quanto rendeu. */
export interface ForecastMonth {
  month: string;
  value: number;
  aportado: number;
  rendeu: number;
}

/**
 * A previsão a partir do guardado de `from` (o mês de hoje): cada mês, × (1 + taxa) + o aporte, por `n` meses. Não
 * soma os fixos de Investimento que o livro prevê (eles já são o aporte de partida: somar os dois contaria duas vezes).
 */
export function forecast(start: number, taxa: number | undefined, aporte: number, from: string, n: number): ForecastMonth[] {
  const r = rate(taxa);
  const out: ForecastMonth[] = [];
  let value = Math.max(0, start);
  let aportado = value;
  for (let k = 1; k <= n; k++) {
    value = Math.min(VALUE_MAX, Math.round(value * (1 + r)) + aporte);
    aportado = Math.min(value, aportado + aporte);
    out.push({ month: shiftMonth(from, k), value, aportado, rendeu: value - aportado });
  }
  return out;
}

/** O aporte de partida da previsão: o que o livro investe todo mês (os fixos de Investimento que valem em `month`). */
export function monthlyInvestment(entries: readonly Entry[], month: string): number {
  return rowsIn(
    entries.filter((e) => e.category === INVESTMENT && e.flow === 'saida' && e.monthly),
    month,
  ).reduce((s, r) => s + r.amount, 0);
}
