import { todayISO } from './dates';
import { DEFAULT_PATTERN_INK, DEFAULT_LOOK, DEFAULT_SCRIBBLE_INK, pairOf, splitDamages } from './paper';
import { Review, sanitizeReview } from './review';

/**
 * O visual de uma ficha (a cartolina e o que vai nela), à parte do resto: a cor, o papel, a estampa e
 * os ajustes dela, o rabisco, o estrago, as manchas e as decorações, cada um com o sorteio dele. É o
 * que o "Card padrão" de uma coluna do Kanban guarda e veste nas anotações que chegam (ver
 * core/kanban.ts, `dressBoard`).
 *
 * O desenho de cada sorteio sai também do id da ficha (ver `artIdOf`): o mesmo rabisco, em duas
 * anotações, cai em lugares diferentes de cada uma, como feito à mão; a estampa sai igual.
 */
export const LOOK_FIELDS = [
  'stock',
  'paper',
  'paperSeed',
  'pattern',
  'patternSpacing',
  'patternSize',
  'patternJitter',
  'patternInk',
  'patternSeed',
  'patternTone',
  'scribble',
  'scribbleSeed',
  'scribbleInk',
  'scribbleTone',
  'damage',
  'damageSeed',
  'wear',
  'wearSeed',
  'stains',
  'decors',
] as const;
export type LookField = (typeof LOOK_FIELDS)[number];
export type CardLook = Partial<Pick<Review, LookField>>;

/** O visual da ficha: só os campos que ela tem, na ordem de `LOOK_FIELDS`. */
export function lookFrom(r: CardLook): CardLook {
  const out: Record<string, unknown> = {};
  for (const k of LOOK_FIELDS) if (r[k] !== undefined) out[k] = r[k];
  return out as CardLook;
}

/** Um visual que veio guardado ou da nuvem: passa pelo mesmo saneamento das fichas. */
export function sanitizeLook(raw: unknown): CardLook {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const shell = sanitizeReview({ kind: 'anotacoes', game: { name: 'x' }, ...lookFrom(raw as CardLook) });
  return shell ? lookFrom(shell) : {};
}

/** O mesmo visual? (campo a campo, as listas também) */
export function sameLook(a: CardLook, b: CardLook): boolean {
  return JSON.stringify(lookFrom(a)) === JSON.stringify(lookFrom(b));
}

/** A ficha com o visual trocado por `look` (o que `look` não tem volta ao de sempre). */
export function withLook<T extends CardLook>(r: T, look: CardLook): T {
  const out: Record<string, unknown> = { ...r };
  for (const k of LOOK_FIELDS) delete out[k];
  return { ...out, ...lookFrom(look) } as T;
}

/** Uma anotação de mentira com o visual dado, para a prévia (o card padrão do Kanban, a folha do conflito). */
export function sampleNote(id: string, name: string, look: CardLook): Review {
  const r = sanitizeReview({ kind: 'anotacoes', game: { name }, text: 'Assim fica cada anotação que chega aqui.', completedAt: todayISO(), ...look })!;
  return { ...r, id };
}

// ===== Mudar só partes do visual, em várias fichas de uma vez (PLANO-ESTETICA-EM-MASSA.md, 3) =====

/** As partes do estojo que se mexem cada uma por si: as escolhas e, nas estampas e rabiscos, cada ajuste. */
export const LOOK_PARTS = ['stock', 'paper', 'pattern', 'spacing', 'size', 'jitter', 'ink', 'tone', 'scribble', 'scribbleInk', 'scribbleTone', 'destructive', 'aesthetic', 'stains', 'decors'] as const;
export type LookPart = (typeof LOOK_PARTS)[number];

/** Os ajustes: o campo de cada um, e a camada sem a qual ele não vale nada. */
const ADJUST = {
  spacing: ['patternSpacing', 'pattern'],
  size: ['patternSize', 'pattern'],
  jitter: ['patternJitter', 'pattern'],
  ink: ['patternInk', 'pattern'],
  tone: ['patternTone', 'pattern'],
  scribbleInk: ['scribbleInk', 'scribble'],
  scribbleTone: ['scribbleTone', 'scribble'],
} as const satisfies Partial<Record<LookPart, readonly [LookField, 'pattern' | 'scribble']>>;
const isAdjust = (p: LookPart): p is keyof typeof ADJUST => p in ADJUST;
const ADJUST_DEFAULT: Record<keyof typeof ADJUST, unknown> = { spacing: DEFAULT_LOOK.spacing, size: DEFAULT_LOOK.size, jitter: DEFAULT_LOOK.jitter, ink: DEFAULT_PATTERN_INK, tone: '', scribbleInk: DEFAULT_SCRIBBLE_INK, scribbleTone: '' };

/**
 * O que se escolheu no estojo para várias fichas: só as `parts` de `look` valem. `base`: o visual de que o estojo
 * partiu (o que as fichas têm igual); a mancha que não foi sorteada de novo fica, em cada ficha, com o sorteio dela.
 */
export interface LookChange {
  look: CardLook;
  parts: readonly LookPart[];
  base?: CardLook;
}

/**
 * O valor de uma parte, para comparar fichas: o que se vê escolhido, sem o sorteio (cada ficha tem o seu). Null: o
 * ajuste de uma camada que a ficha não tem, que não conta. Com `seeds`, o sorteio também.
 */
export function lookPartKey(r: CardLook, part: LookPart, seeds = false): string | null {
  if (isAdjust(part)) {
    const [field, layer] = ADJUST[part];
    return r[layer] ? String(r[field] ?? ADJUST_DEFAULT[part]) : null;
  }
  const seed = (v: number | null | undefined) => (seeds ? `#${v ?? ''}` : '');
  switch (part) {
    case 'stock':
      // (a de antes, sem cor guardada, é pintada pelo id: cada uma tem a sua)
      return r.stock ?? `?${(r as Partial<Review>).id ?? ''}`;
    case 'paper':
      return r.paper ?? 'cartolina';
    case 'pattern':
      return (r.pattern ?? '') + seed(r.patternSeed);
    case 'scribble':
      return (r.scribble ?? '') + seed(r.scribbleSeed);
    case 'destructive': {
      const d = splitDamages(r);
      return (d.destructive ?? '') + seed(d.destructiveSeed);
    }
    case 'aesthetic': {
      const d = splitDamages(r);
      return (d.aesthetic ?? '') + seed(d.aestheticSeed);
    }
    case 'stains':
      return (r.stains ?? []).map((m) => m.stain + seed(m.seed)).join();
    default:
      return (r.decors ?? []).map((m) => m.decor + seed(m.seed)).join();
  }
}

/** Os ajustes de uma camada. */
export function adjustsOf(layer: 'pattern' | 'scribble'): LookPart[] {
  return (Object.keys(ADJUST) as (keyof typeof ADJUST)[]).filter((p) => ADJUST[p][1] === layer);
}

/** As partes em que as fichas diferem. */
export function mixedParts(list: readonly CardLook[]): Set<LookPart> {
  const out = new Set<LookPart>();
  for (const part of LOOK_PARTS) {
    let first: string | null = null;
    for (const r of list) {
      const k = lookPartKey(r, part);
      if (k === null) continue;
      if (first === null) first = k;
      else if (k !== first) {
        out.add(part);
        break;
      }
    }
  }
  return out;
}

/** As marcas da folha, cada uma com o sorteio da ficha se o da folha é o de que ela partiu (não foi sorteada de novo). */
function keepSeeds<M extends { seed?: number }>(next: readonly M[] | undefined, own: readonly M[] | undefined, base: readonly M[] | undefined, name: (m: M) => string): M[] | undefined {
  if (!next?.length) return undefined;
  return next.map((m) => {
    const mine = own?.find((x) => name(x) === name(m));
    const from = base?.find((x) => name(x) === name(m));
    return mine && from && from.seed === m.seed ? mine : m;
  });
}

/**
 * A ficha com só as partes escolhidas trocadas (o resto fica como está, até a referência). A estampa e o rabisco que
 * ela já tem ficam com os ajustes dela; os de outra camada vêm com os da folha. `look` já vem saneado.
 */
export function withLookParts<T extends CardLook>(r: T, change: LookChange): T {
  const { look, base } = change;
  const parts = new Set(change.parts);
  const out: CardLook & Record<string, unknown> = { ...r };
  const put = (k: LookField, v: unknown) => {
    if (v === undefined) delete out[k];
    else out[k] = v as never;
  };
  if (parts.has('stock')) put('stock', look.stock);
  if (parts.has('paper')) {
    put('paper', look.paper);
    put('paperSeed', look.paperSeed);
  }
  for (const layer of ['pattern', 'scribble'] as const) {
    if (!parts.has(layer)) continue;
    const swap = r[layer] !== look[layer] || !look[layer];
    put(layer, look[layer]);
    put(`${layer}Seed`, look[`${layer}Seed`]);
    if (swap) for (const [field, of] of Object.values(ADJUST)) if (of === layer) put(field, look[field]);
  }
  for (const p of parts) if (isAdjust(p) && out[ADJUST[p][1]]) put(ADJUST[p][0], look[ADJUST[p][0]]);
  if (parts.has('destructive') || parts.has('aesthetic')) {
    const mine = splitDamages(r);
    const theirs = splitDamages(look);
    const d = parts.has('destructive') ? theirs : mine;
    const a = parts.has('aesthetic') ? theirs : mine;
    const pair = pairOf(d.destructive, d.destructiveSeed, a.aesthetic, a.aestheticSeed);
    for (const k of ['damage', 'damageSeed', 'wear', 'wearSeed'] as const) put(k, pair[k]);
  }
  if (parts.has('stains')) put('stains', keepSeeds(look.stains, r.stains, base?.stains, (m) => m.stain));
  if (parts.has('decors')) put('decors', keepSeeds(look.decors, r.decors, base?.decors, (m) => m.decor));
  return out as unknown as T;
}
