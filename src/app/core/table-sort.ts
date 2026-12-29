/**
 * A ordem das fileiras de uma tabela pela coluna tocada, na leitura (ui/rich-text.ts). Só o jeito de ver muda: o texto
 * da anotação continua como foi escrito.
 *
 * A coluna diz o que ela é pelo que tem escrito: números ("1.234,5", "94%", "R$ 18", "40 h", "2 mil"), datas
 * ("24/10/2026", "24 de out", "mar/26"), dias da semana, durações ("1h30", "3:45"), notas ("8/10") ou texto. O que
 * vale é a maioria; a célula que não se lê assim no meio de uma coluna de números entra como texto, depois deles. As
 * vazias (e as de "—") ficam sempre no fim, nos dois sentidos. O texto segue a ordem do português, com os números de
 * dentro dele contados como números ("Fase 2" antes de "Fase 10").
 */
export type SortDir = 'asc' | 'desc';

/** O que a coluna é, para dizer a ordem em palavras ("do menor para o maior", "do mais antigo…", "de A a Z"). */
export type ColumnKind = 'number' | 'date' | 'text';

/** A célula sem nada: vazia, só um traço, reticências ou "?", e o "n/a", "n/d". */
const EMPTY = /^(?:[-–—.…?/\s]*|n\/[ad])$/;

/**
 * O número de uma célula: o que pode vir antes (o sinal, "~", a moeda), o número e, no máximo, uma palavra curta ou
 * um símbolo depois ("%", "h", "horas", "€", "º"). Mais que isso já é texto ("2001: Uma odisseia").
 */
const NUMBER = /^[~≈<>≤≥=#×±\s]*([-+]?)\s?(?:(?:r|us|u)?\$|[€£¥₩])?\s?([-+]?)(\d+(?:[.,' ]\d+)*)\s?([^\d\s]{0,12})$/;

/** As palavras que multiplicam o número. */
const TIMES: Record<string, number> = { mil: 1e3, k: 1e3, mi: 1e6, milhao: 1e6, milhoe: 1e6, bi: 1e9, bilhao: 1e9, bilhoe: 1e9 };

/** As unidades que se convertem entre si (só quando a coluna inteira é da mesma família: "500 MB" e "1 GB"). */
const UNITS: Record<string, readonly [family: string, factor: number]> = {
  s: ['tempo', 1], seg: ['tempo', 1], segundo: ['tempo', 1],
  min: ['tempo', 60], minuto: ['tempo', 60],
  h: ['tempo', 3600], hr: ['tempo', 3600], hora: ['tempo', 3600],
  dia: ['tempo', 86400], semana: ['tempo', 604800], mes: ['tempo', 2629800], mese: ['tempo', 2629800], ano: ['tempo', 31557600],
  mg: ['massa', 0.001], g: ['massa', 1], kg: ['massa', 1e3], t: ['massa', 1e6],
  mm: ['comprimento', 0.001], cm: ['comprimento', 0.01], m: ['comprimento', 1], km: ['comprimento', 1e3],
  ml: ['volume', 0.001], l: ['volume', 1],
  kb: ['dados', 1e3], mb: ['dados', 1e6], gb: ['dados', 1e9], tb: ['dados', 1e12],
};

const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WEEKDAYS = ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo'];

/** O texto da célula como ele se compara: sem acento, em minúsculas, com os espaços e os algarismos de sempre. */
function plain(text: string): string {
  return text
    .normalize('NFKC')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[−–—](?=\s?[\d$])/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Como a coluna escreve os números, quando dá para saber por uma célula que não deixa dúvida. */
interface Marks {
  /** O ponto separa os decimais ("9.5"): "1.234" ao lado dele é 1,234. */
  dotDecimal: boolean;
  /** A vírgula separa os milhares ("1,234.50"). */
  commaThousands: boolean;
}

function marksOf(cells: readonly string[]): Marks {
  const m: Marks = { dotDecimal: false, commaThousands: false };
  for (const c of cells) {
    const n = NUMBER.exec(c)?.[3];
    if (!n) continue;
    const dot = n.lastIndexOf('.');
    const comma = n.lastIndexOf(',');
    if (dot > -1 && comma > -1) {
      if (dot > comma) m.dotDecimal = m.commaThousands = true;
    } else if (dot > -1 && dot === n.indexOf('.') && n.length - dot !== 4) m.dotDecimal = true;
    else if (comma > -1 && comma !== n.indexOf(',')) m.commaThousands = true;
  }
  return m;
}

/** "1.234,5" → 1234,5. Null no que tem pontos demais para ser um número (a versão "1.2.10"). */
function readDigits(digits: string, marks: Marks): number | null {
  const spaced = /[' ]/.test(digits);
  if (spaced && !/^\d{1,3}(?:[' ]\d{3})+(?:[.,]\d+)?$/.test(digits)) return null;
  const s = digits.replace(/[' ]/g, '');
  const dot = s.lastIndexOf('.');
  const comma = s.lastIndexOf(',');
  if (dot === -1 && comma === -1) return Number(s);
  if (dot > -1 && comma > -1) {
    const [thousands, decimal] = dot > comma ? [',', '.'] : ['.', ','];
    const n = Number(s.split(thousands).join('').replace(decimal, '.'));
    return Number.isNaN(n) ? null : n;
  }
  const mark = dot > -1 ? '.' : ',';
  const groups = s.split(mark);
  const inThrees = groups[0].length <= 3 && groups.slice(1).every((g) => g.length === 3);
  if (groups.length > 2) return inThrees ? Number(groups.join('')) : null;
  const thousands = inThrees && !spaced && groups[0] !== '0' && (mark === '.' ? !marks.dotDecimal : marks.commaThousands);
  return Number(groups.join(thousands ? '' : '.'));
}

function readNumber(cell: string, marks: Marks): { value: number; unit: string } | null {
  const m = NUMBER.exec(cell);
  if (!m) return null;
  const n = readDigits(m[3], marks);
  if (n === null) return null;
  const word = m[4].replace(/\.$/, '');
  const unit = word.length > 2 ? word.replace(/s$/, '') : word;
  const times = Object.hasOwn(TIMES, unit) ? TIMES[unit] : 1;
  return { value: (m[1] === '-' || m[2] === '-' ? -n : n) * times, unit };
}

/** Os números da coluna; os de unidades da mesma família, todos na menor delas. */
function numbers(cells: readonly string[]): (number | null)[] {
  const marks = marksOf(cells);
  const read = cells.map((c) => readNumber(c, marks));
  const units = read.filter((r) => r !== null).map((r) => (Object.hasOwn(UNITS, r.unit) ? UNITS[r.unit] : null));
  const same = units.length > 0 && units.every((u) => u && u[0] === units[0]![0]);
  return read.map((r) => r && r.value * (same ? UNITS[r.unit][1] : 1));
}

/** O mês pelo nome ou pelo começo dele ("mar", "marco"), de 1 a 12; 0 no que não é mês. */
function monthOf(word: string): number {
  return word.length < 3 ? 0 : MONTHS.findIndex((m) => m.startsWith(word)) + 1;
}

function dayValue(y: string | undefined, m: number, d: number, h = 0, min = 0): number | null {
  if (m < 1 || m > 12 || d < 0 || d > 31 || h > 24 || min > 59) return null;
  const year = !y ? 0 : y.length === 2 ? 2000 + Number(y) : Number(y);
  return ((year * 12 + m) * 32 + d) * 1440 + h * 60 + min;
}

/** "24/10/2026", "24/10", "2026-10-24", "24 de out de 2026", "mar/26", com a hora ou sem ela. */
function readDate(cell: string): number | null {
  const iso = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?(?:[t ,]+(\d{1,2}):(\d{2})(?::\d{2})?)?$/.exec(cell);
  if (iso) return dayValue(iso[1], +iso[2], +(iso[3] ?? 0), +(iso[4] ?? 0), +(iso[5] ?? 0));
  const br = /^(\d{1,2})(?:\/(\d{1,2})(?:\/(\d{4}|\d{2}))?|[.-](\d{1,2})[.-](\d{4}|\d{2}))(?:,? (?:as )?(\d{1,2})[:h](\d{2})?)?$/.exec(cell);
  if (br) return dayValue(br[3] ?? br[5], +(br[2] ?? br[4]), +br[1] || 99, +(br[6] ?? 0), +(br[7] ?? 0));
  const named = /^(?:(\d{1,2})o? (?:de )?)?([a-z]{3,9})\.?(?:(?: de |[ /])(\d{4}|\d{2}))?$/.exec(cell);
  return named && dayValue(named[3], monthOf(named[2]), +(named[1] ?? 0));
}

function readWeekday(cell: string): number | null {
  const word = cell.replace(/[- ]feira$|\.$/, '');
  const at = word.length < 3 ? -1 : WEEKDAYS.findIndex((d) => d.startsWith(word));
  return at < 0 ? null : at;
}

/** "1h30", "2h 15min", "45 min", "3:45", "1:02:30", em segundos. Com uma de três partes na coluna, "3:45" é min:seg. */
function durations(cells: readonly string[]): (number | null)[] {
  const long = cells.some((c) => /^\d+:\d{2}:\d{2}$/.test(c));
  return cells.map((c) => {
    const clock = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(c);
    if (clock) {
      const [a, b, s] = [+clock[1], +clock[2], clock[3]];
      return s === undefined ? (a * 60 + b) * (long ? 1 : 60) : a * 3600 + b * 60 + +s;
    }
    const m = /^(?:(\d+) ?(?:h|hrs?|horas?)\b ?|(\d+)h(?=\d))?(?:e )?(?:(\d+) ?(?:m|min|minutos?)?(?![a-z]) ?)?(?:e )?(?:(\d+) ?(?:s|seg|segundos?))?$/.exec(c);
    if (!m || !/[a-z]/.test(c)) return null;
    return +(m[1] ?? m[2] ?? 0) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0);
  });
}

/** "8/10", "16/17": quanto vale a fração. */
function readScore(cell: string): number | null {
  const m = /^(\d+(?:[.,]\d+)?) ?\/ ?(\d+(?:[.,]\d+)?)$/.exec(cell);
  const [a, b] = m ? [m[1], m[2]].map((n) => Number(n.replace(',', '.'))) : [0, 0];
  return b ? a / b : null;
}

/** As leituras de uma coluna, na ordem em que ganham o empate ("24/12" é uma data antes de ser uma fração). */
const READINGS: readonly { kind: ColumnKind; read: (cells: readonly string[]) => (number | null)[] }[] = [
  { kind: 'number', read: numbers },
  { kind: 'date', read: (cells) => cells.map(readDate) },
  { kind: 'date', read: (cells) => cells.map(readWeekday) },
  { kind: 'number', read: durations },
  { kind: 'number', read: (cells) => cells.map(readScore) },
];

/** A coluna lida: o que ela é e quanto vale cada célula (null na que entra como texto ou está vazia). */
function readColumn(cells: readonly string[]): { kind: ColumnKind; values: (number | null)[]; empty: boolean[] } {
  const text = cells.map(plain);
  const empty = text.map((t) => EMPTY.test(t));
  const written = text.map((t, i) => (empty[i] ? '' : t));
  const total = empty.filter((e) => !e).length;
  let best: { kind: ColumnKind; values: (number | null)[]; count: number } = { kind: 'text', values: cells.map(() => null), count: 0 };
  for (const r of READINGS) {
    const values = r.read(written);
    const count = values.filter((v) => v !== null).length;
    if (count > best.count && count * 2 >= total) best = { kind: r.kind, values, count };
  }
  return { kind: best.kind, values: best.values, empty };
}

/** O que a coluna é, pelo que tem escrito nela. */
export function columnKind(cells: readonly string[]): ColumnKind {
  return readColumn(cells).kind;
}

let collator: Intl.Collator | null = null;

/**
 * A ordem das fileiras pela coluna `cells` (o texto de cada uma, na ordem em que foram escritas): os índices delas. As
 * iguais ficam na ordem escrita.
 */
export function columnOrder(cells: readonly string[], dir: SortDir): number[] {
  const { values, empty } = readColumn(cells);
  collator ??= new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
  const compare = collator.compare;
  const sign = dir === 'asc' ? 1 : -1;
  return cells
    .map((_, i) => i)
    .sort((a, b) => {
      if (empty[a] || empty[b]) return Number(empty[a]) - Number(empty[b]) || a - b;
      const [va, vb] = [values[a], values[b]];
      const by = va !== null && vb !== null ? va - vb : va === null && vb === null ? compare(cells[a].trim(), cells[b].trim()) : va === null ? 1 : -1;
      return sign * by || a - b;
    });
}
