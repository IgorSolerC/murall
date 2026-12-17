import { CALLOUT_PAPERS } from './callouts';
import { commonPairs } from './merge3';

/**
 * Os marca-páginas de uma anotação (PLANO-MARCA-PAGINAS.md): a fita na margem da leitura, na altura de uma linha do
 * texto, para achar de novo onde se estava. Puro: guardar, achar a linha, acompanhar o texto que muda e juntar.
 *
 * Cada fita aponta para a linha do texto (a do `data-l` da leitura) e guarda a linha como estava (`text`, sem as
 * marcas de lista, tarefa, título e card): o texto mexido em outro lugar (outra pessoa, a API) muda os números, e a
 * fita acha a linha de novo pelo texto (`placeOf`). Quem salva um texto novo já as leva junto (`rebaseBookmarks`).
 *
 * Quem vê: sem `public`, só quem marcou (na sua anotação, ela mora na anotação e não vai para o mural público; na
 * compartilhada, mora no lugar de cada um, ver core/shared-notes.ts). Pública, vai com a anotação para quem a vê.
 */
export interface Bookmark {
  /** 'b' e de 6 a 24 letras. */
  id: string;
  /** A linha do texto (a contar de 0). */
  line: number;
  /** A linha como estava (`lineKey`), para achá-la de novo. */
  text: string;
  /** A palavra da cor (a das cores dos cards, `CALLOUT_PAPERS`); sem ela, a de sempre (`BOOKMARK_COLOR`). */
  color?: string;
  /** A nota curta da fita. */
  note?: string;
  /** Pública: quem vê a anotação vê a fita. Sem o campo, só quem marcou. */
  public?: true;
  /** Quando mudou por último (ISO): na junção, fica a mais nova. */
  at: string;
}

/** A cor da fita sem cor escrita: o vermelho do marca-página de cetim. */
export const BOOKMARK_COLOR = 'vermelho';
/** As cores que se escolhem, na ordem do bilhete (a de sempre primeiro; o resto na ordem dos cards). */
export const BOOKMARK_COLORS: readonly { word: string; name: string; paper: string }[] = [
  ...CALLOUT_PAPERS.filter((c) => c.word === BOOKMARK_COLOR),
  ...CALLOUT_PAPERS.filter((c) => c.word !== BOOKMARK_COLOR),
];
/** Quantas fitas uma anotação guarda (as mais novas ficam). */
export const BOOKMARKS_MAX = 60;
/** O tamanho da nota curta. */
export const BOOKMARK_NOTE_MAX = 140;
/** Quanto da linha se guarda para achá-la de novo. */
const TEXT_MAX = 120;

const ID_RE = /^b[0-9a-z]{6,24}$/;
const isStamp = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v));

/** Um id novo de fita. */
export function newBookmarkId(): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().replace(/-/g, '').slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `b${Date.now().toString(36)}${rand}`.toLowerCase().slice(0, 25);
}

/**
 * A linha como a fita a guarda: sem o recuo, as marcas do começo (a citação ou o card "> ", o título "# ", a lista
 * "- " ou "1. ", a caixinha da tarefa, feita ou não) e os espaços repetidos. Marcar a tarefa como feita não perde a
 * fita dela.
 */
export function lineKey(line: string): string {
  let s = line.trim();
  for (let before = ''; before !== s; ) {
    before = s;
    s = s
      .replace(/^>\s?/, '')
      .replace(/^#{1,6}\s+/, '')
      .replace(/^(?:[-*+]|\d{1,9}[.)])\s+/, '')
      .replace(/^\[[ xX]\]\s*/, '')
      .trim();
  }
  return s.replace(/\s+/g, ' ').slice(0, TEXT_MAX);
}

/** As linhas do texto, cada uma como a fita guarda. */
export function lineKeys(text: string): string[] {
  return text.split('\n').map(lineKey);
}

/**
 * Em que linha a fita está agora (de 0 a `keys.length - 1`; -1 num texto sem linhas): a dela, se ainda tem o mesmo
 * texto; senão a de mesmo texto mais perto dela (na dúvida, a de cima); senão a mesma linha (ou a última).
 */
export function placeOf(b: Pick<Bookmark, 'line' | 'text'>, keys: readonly string[]): number {
  if (!keys.length) return -1;
  if (keys[b.line] === b.text) return b.line;
  if (b.text) {
    for (let d = 1; d < keys.length; d++) {
      if (keys[b.line - d] === b.text) return b.line - d;
      if (keys[b.line + d] === b.text) return b.line + d;
      if (b.line - d < 0 && b.line + d >= keys.length) break;
    }
  }
  return Math.min(Math.max(b.line, 0), keys.length - 1);
}

/**
 * As fitas de um texto que mudou (`before` → `after`), cada uma na linha para onde a dela foi (pelo diff de linhas);
 * a linha mexida no lugar continua com a fita, e a apagada a passa para a próxima que ficou (ou a última). A fita que não muda de lugar continua o
 * mesmo objeto, e a hora (`at`) não muda: mudar de linha não é mexer na fita.
 */
export function rebaseBookmarks(before: string, after: string, list: readonly Bookmark[]): Bookmark[] {
  if (before === after || !list.length) return [...list];
  const oldKeys = lineKeys(before);
  const newKeys = lineKeys(after);
  const pairs = commonPairs(oldKeys, newKeys);
  const moved = new Map<number, number>(pairs);
  // a linha que não ficou igual: no trecho trocado entre as duas iguais em volta, a mesma distância da de cima (a linha
  // corrigida no lugar continua marcada); se o trecho encolheu até ela sumir, a próxima igual (ou a última)
  const to = (from: number): number => {
    const here = moved.get(from);
    if (here !== undefined) return here;
    let prev: [number, number] | null = null;
    let next: [number, number] | null = null;
    for (const p of pairs) {
      if (p[0] < from) prev = p;
      else {
        next = p;
        break;
      }
    }
    const guess = (prev ? prev[1] : -1) + (from - (prev ? prev[0] : -1));
    const limit = next ? next[1] : newKeys.length;
    if (guess < limit) return guess;
    return next ? next[1] : newKeys.length - 1;
  };
  return list.map((b) => {
    const at = placeOf(b, oldKeys);
    const line = Math.max(0, at < 0 ? 0 : to(at));
    const text = newKeys[line] ?? '';
    return line === b.line && text === b.text ? b : { ...b, line, text };
  });
}

function sanitizeBookmark(raw: unknown): Bookmark | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r['id'] !== 'string' || !ID_RE.test(r['id']) || !isStamp(r['at'])) return null;
  if (!Number.isInteger(r['line']) || (r['line'] as number) < 0 || (r['line'] as number) > 200_000) return null;
  const b: Bookmark = { id: r['id'], line: r['line'] as number, text: typeof r['text'] === 'string' ? lineKey(r['text']) : '', at: r['at'] };
  const color = r['color'];
  if (typeof color === 'string' && color !== BOOKMARK_COLOR && CALLOUT_PAPERS.some((c) => c.word === color)) b.color = color;
  const note = typeof r['note'] === 'string' ? r['note'].replace(/\s+/g, ' ').trim().slice(0, BOOKMARK_NOTE_MAX) : '';
  if (note) b.note = note;
  if (r['public'] === true) b.public = true;
  return b;
}

/** As fitas guardadas ou vindas de fora, só as que servem, sem id repetido e até o teto (as mais novas); undefined sem nenhuma. */
export function sanitizeBookmarks(raw: unknown): Bookmark[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: Bookmark[] = [];
  for (const x of raw) {
    const b = sanitizeBookmark(x);
    if (!b || seen.has(b.id)) continue;
    seen.add(b.id);
    out.push(b);
  }
  if (out.length > BOOKMARKS_MAX) {
    const keep = new Set([...out].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, BOOKMARKS_MAX).map((b) => b.id));
    return out.filter((b) => keep.has(b.id));
  }
  return out.length ? out : undefined;
}

/** A cor da fita (a palavra), com a de sempre quando não tem. */
export const bookmarkColor = (b: Pick<Bookmark, 'color'>): string => b.color ?? BOOKMARK_COLOR;

/** As fitas que quem vê a anotação vê (as públicas). */
export function publicBookmarks(list: readonly Bookmark[] | undefined): Bookmark[] {
  return (list ?? []).filter((b) => b.public);
}

/** As fitas só de quem marcou. */
export function privateBookmarks(list: readonly Bookmark[] | undefined): Bookmark[] {
  return (list ?? []).filter((b) => !b.public);
}

const same = (x: Bookmark, y: Bookmark) => JSON.stringify(x) === JSON.stringify(y);

/**
 * A junção de três vias das fitas (a base `o` e as duas versões): fita a fita, pelo id. A que um lado apagou sai; a que
 * um lado pôs entra; a mexida dos dois lados fica a mais nova (no mesmo instante, a maior pelo texto, para os dois
 * aparelhos chegarem à mesma). Nunca briga: marcar não abre a folha de conflito de ninguém. A ordem é a de `a`, e as
 * que só `b` tem no fim.
 */
export function mergeBookmarks(o: unknown, a: unknown, b: unknown): Bookmark[] {
  const base = new Map((sanitizeBookmarks(o) ?? []).map((x) => [x.id, x]));
  const left = sanitizeBookmarks(a) ?? [];
  const right = new Map((sanitizeBookmarks(b) ?? []).map((x) => [x.id, x]));
  const inLeft = new Set(left.map((x) => x.id));
  const out: Bookmark[] = [];
  const pick = (x: Bookmark | undefined, y: Bookmark | undefined, was: Bookmark | undefined): Bookmark | null => {
    if (was && (!x || !y)) return null;
    if (!x || !y) return (x ?? y)!;
    if (same(x, y)) return x;
    if (was && same(x, was)) return y;
    if (was && same(y, was)) return x;
    if (x.at !== y.at) return x.at > y.at ? x : y;
    return JSON.stringify(x) > JSON.stringify(y) ? x : y;
  };
  for (const x of left) {
    const kept = pick(x, right.get(x.id), base.get(x.id));
    if (kept) out.push(kept);
  }
  for (const [id, y] of right) {
    if (inLeft.has(id)) continue;
    const kept = pick(undefined, y, base.get(id));
    if (kept) out.push(kept);
  }
  return sanitizeBookmarks(out) ?? [];
}

/**
 * A anotação que vai ser gravada (`next`) com as fitas levadas para onde as linhas delas foram, se o texto mudou desde
 * a que está guardada (`before`). Sem fita ou sem mudança no texto, a mesma anotação.
 */
export function withBookmarksMoved<T extends { text: string; bookmarks?: Bookmark[] }>(before: T | undefined, next: T): T {
  if (!before || !next.bookmarks?.length || before.text === next.text) return next;
  const moved = rebaseBookmarks(before.text, next.text, next.bookmarks);
  return moved.every((b, i) => b === next.bookmarks![i]) ? next : { ...next, bookmarks: moved };
}
