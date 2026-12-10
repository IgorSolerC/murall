import { canonicalJson } from './canonical-json';

/**
 * A aba velha não joga fora o que não conhece (PLANO-ABA-VELHA.md, D1). Cada build só sabe os campos que existiam
 * nela, e o saneamento de cada loja tira o resto. Uma aba aberta antes de um deploy que regravasse o que uma build
 * mais nova escreveu apagaria os campos novos. Antes, para evitar isso, ela travava: deixava fazer tudo só na
 * memória e desfazia segundos depois. Agora ela grava normalmente, e este passo devolve o que ela não conhece:
 *
 * - `unknownOf(raw, known)`: a diferença entre o que está guardado (`raw`, cru) e o que esta build entende dele
 *   (`known`, o saneamento do cru). São os campos que ela não conhece, os itens de lista que ela tiraria e os valores
 *   que ela trocaria (um papel novo vira o padrão). Listas de coisas com nome (`id`, ou `note` nos cartões) vão item a item. Num site em dia, null.
 * - `withUnknown(mine, extras)`: o que a aba grava agora, com essa diferença de volta. O campo desconhecido volta ao
 *   item que ainda existe; o valor trocado volta só se a pessoa não o mudou aqui; o item que ela nem via volta ao
 *   fim da lista.
 *
 * O que a pessoa fez vale; o que só a build nova sabe fica como estava. Quem lê depois numa build nova converte o que
 * precisar (core/migrations.ts). Mudança de formato de verdade não passa por aqui: ela sobe o `SYNC_SCHEMA`, e a
 * aba velha para (ver core/newer-build.ts).
 */

/** O que esta build não entende numa posição do valor guardado (só JSON: vai junto das compartilhadas guardadas). */
export interface Extras {
  /** Os campos que esta build não conhece, com o valor guardado. */
  only?: Record<string, unknown>;
  /** O valor guardado aqui e como esta build o entende (o saneamento o trocou). */
  was?: { raw: unknown; known: unknown };
  /** Dentro de cada campo que as duas conhecem. */
  fields?: Record<string, Extras>;
  /** Dentro de cada item de uma lista com nome (`i:` e o `id`, ou `t:` e o `note`). */
  items?: Record<string, Extras>;
  /** Os itens que o saneamento tirou da lista (esta build nem os mostra). */
  lost?: unknown[];
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** O nome de um item de lista: o `id` ou, nos cartões do Kanban, o `note` (como em core/merge-json.ts). */
function itemKey(v: unknown): string | null {
  if (!isObject(v)) return null;
  if (typeof v['id'] === 'string') return `i:${v['id']}`;
  if (typeof v['note'] === 'string') return `t:${v['note']}`;
  return null;
}

/** Os itens da lista pelo nome, ou null se algum não é item, não tem nome ou o repete. */
function byId(list: readonly unknown[]): Map<string, Record<string, unknown>> | null {
  const out = new Map<string, Record<string, unknown>>();
  for (const v of list) {
    const k = itemKey(v);
    if (k === null || out.has(k)) return null;
    out.set(k, v as Record<string, unknown>);
  }
  return out;
}

function same(x: unknown, y: unknown): boolean {
  if (x === y) return true;
  if (typeof x !== 'object' || typeof y !== 'object' || x === null || y === null) return false;
  return canonicalJson(x) === canonicalJson(y);
}

/**
 * A diferença entre o guardado (`raw`) e o que esta build entende dele (`known`), ou null sem diferença. `values`
 * false deixa de fora os valores trocados (só os campos e os itens que ela não conhece): para o que o saneamento
 * arredonda aos milhares, como as posições de um quadro, e que não vale guardar.
 */
export function unknownOf(raw: unknown, known: unknown, values = true): Extras | null {
  if (raw === known) return null;
  if (isObject(raw) && isObject(known)) {
    const out: Extras = {};
    for (const key of Object.keys(raw)) {
      const r = raw[key];
      if (r === undefined) continue;
      if (known[key] === undefined) {
        (out.only ??= {})[key] = r;
        continue;
      }
      const inner = unknownOf(r, known[key], values);
      if (inner) (out.fields ??= {})[key] = inner;
    }
    return out.only || out.fields ? out : null;
  }
  if (Array.isArray(raw) && Array.isArray(known)) {
    const r = byId(raw);
    const k = r && byId(known);
    if (r && k) {
      const out: Extras = {};
      for (const [id, item] of r) {
        const kept = k.get(id);
        if (!kept) {
          (out.lost ??= []).push(item);
          continue;
        }
        const inner = unknownOf(item, kept, values);
        if (inner) (out.items ??= {})[id] = inner;
      }
      return out.items || out.lost ? out : null;
    }
  }
  // de outro tipo (um texto onde esta build espera uma lista) não é um valor que ela não conhece, é lixo: vale o dela
  if (!values || typeof raw !== typeof known || raw === null || known === null || Array.isArray(raw) !== Array.isArray(known)) return null;
  return same(raw, known) ? null : { was: { raw, known } };
}

/** `v` tem a forma de uma diferença (o que vem guardado de outra visita: um registro estragado não derruba o envio). */
export function asExtras(v: unknown): Extras | null {
  if (!isObject(v)) return null;
  const map = (m: unknown) => isObject(m) && Object.values(m).every((x) => asExtras(x) !== null);
  if (v['only'] !== undefined && !isObject(v['only'])) return null;
  if (v['was'] !== undefined && !(isObject(v['was']) && 'raw' in v['was'] && 'known' in v['was'])) return null;
  if (v['fields'] !== undefined && !map(v['fields'])) return null;
  if (v['items'] !== undefined && !map(v['items'])) return null;
  if (v['lost'] !== undefined && !(Array.isArray(v['lost']) && v['lost'].every((x) => itemKey(x) !== null))) return null;
  return v as Extras;
}

/** O que a aba grava (`mine`), com o que ela não conhece de volta. O mesmo objeto, se não há nada a devolver. */
export function withUnknown<T>(mine: T, extras: Extras | null | undefined): T {
  if (!extras) return mine;
  if (extras.was) return (same(mine, extras.was.known) ? extras.was.raw : mine) as T;
  if (isObject(mine)) {
    let out: Record<string, unknown> | null = null;
    const put = (key: string, v: unknown) => ((out ??= { ...mine })[key] = v);
    for (const [key, v] of Object.entries(extras.only ?? {})) if (mine[key] === undefined) put(key, v);
    for (const [key, inner] of Object.entries(extras.fields ?? {})) {
      // o campo que a pessoa tirou aqui fica tirado
      if (mine[key] === undefined) continue;
      const v = withUnknown(mine[key], inner);
      if (v !== mine[key]) put(key, v);
    }
    return (out ?? mine) as T;
  }
  if (Array.isArray(mine) && (extras.items || extras.lost)) {
    let changed = false;
    const ids = new Set<string>();
    const list = mine.map((item: unknown) => {
      const id = itemKey(item);
      if (id === null) return item;
      ids.add(id);
      const v = withUnknown(item, extras.items?.[id]);
      if (v !== item) changed = true;
      return v;
    });
    // o que esta build nem mostra (não há como a pessoa ter tirado): volta, no fim
    for (const item of extras.lost ?? []) {
      if (ids.has(itemKey(item)!)) continue;
      list.push(item);
      changed = true;
    }
    return (changed ? list : mine) as T;
  }
  return mine;
}

/**
 * Esta aba é velha: viu uma build mais nova que a dela (neste navegador ou no mural da nuvem; ver
 * core/newer-build.ts). Só então as gravações passam pelo passo: num site em dia, gravar custa o de sempre.
 */
let old = false;

export function sawNewerBuild(): void {
  old = true;
}

export function isOldTab(): boolean {
  return old;
}

/** Só para os testes. */
export function forgetNewerBuild(): void {
  old = false;
}

/**
 * O passo para uma chave guardada como texto: a diferença do texto guardado é lembrada (o mesmo texto não é
 * conferido de novo, e a gravação desta aba não muda o que ela não conhece). `sanitize` lê o cru como esta build.
 */
export class UnknownKeeper {
  private text: string | null = null;
  private extras: Extras | null = null;

  constructor(private readonly sanitize: (raw: unknown) => unknown) {}

  /**
   * O texto a gravar: `mine` com o que o guardado (`stored`) tem e esta build não conhece. `text`: `mine` já em JSON,
   * se quem chama já o tem (sem nada a devolver, é ele que volta, sem serializar de novo).
   */
  keep(mine: unknown, stored: string | null, text?: string): string {
    this.read(stored);
    const out = withUnknown(mine, this.extras);
    const result = out === mine && text !== undefined ? text : JSON.stringify(out);
    // o que esta aba grava continua com a mesma diferença (os itens dela que saíram não voltam: não estão em `mine`)
    this.text = result;
    return result;
  }

  /** Como `keep`, com `mine` em texto: só é lido quando há o que devolver (gravar uma lista grande não a relê à toa). */
  keepText(text: string, stored: string | null): string {
    this.read(stored);
    if (!this.extras) {
      this.text = text;
      return text;
    }
    return this.keep(JSON.parse(text), stored, text);
  }

  /** A diferença do texto guardado, lida uma vez por texto. */
  private read(stored: string | null): void {
    if (stored !== this.text) {
      this.text = stored;
      this.extras = null;
      try {
        const raw: unknown = stored === null ? null : JSON.parse(stored);
        if (raw !== null) this.extras = unknownOf(raw, this.sanitize(raw));
      } catch {
        /* ilegível: não há o que guardar dele */
      }
    }
  }
}
