import { Review, fold, shownFinal } from './review';

export interface ReviewPair {
  key: string;
  mine: Review;
  theirs: Review;
  /** Minha nota menos a nota do colega, arredondada para evitar ruído de ponto flutuante. */
  difference: number;
}

export const workTitleKey = (name: string) =>
  fold(name)
    .replace(/\s*\(\d{4}\)\s*$/, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const titleKey = (r: Review) => workTitleKey(r.game.name);
const yearOf = (r: Review) =>
  r.game.year?.match(/\d{4}/)?.[0] ?? r.game.name.match(/\((\d{4})\)\s*$/)?.[1];
export const workCatalogKey = (kind: string, game: { source: string; sourceId?: string }) =>
  game.source !== 'manual' && game.sourceId
    ? `${kind}:${game.source}:${game.sourceId}`
    : null;
const catalogKey = (r: Review) => workCatalogKey(r.kind, r.game);

function compatible(a: Review, b: Review): boolean {
  // IDs distintos no mesmo catálogo são obras distintas, ainda que tenham o mesmo título.
  if (a.game.source === b.game.source && catalogKey(a) && catalogKey(b))
    return catalogKey(a) === catalogKey(b);
  if (a.kind === 'livros') {
    // Edições do mesmo livro podem ter anos diferentes; autoria conhecida protege homônimos.
    return (
      !a.game.by ||
      !b.game.by ||
      fold(a.game.by).trim() === fold(b.game.by).trim()
    );
  }
  return !yearOf(a) || !yearOf(b) || yearOf(a) === yearOf(b);
}

function latestFirst(list: readonly Review[]): Review[] {
  if (list.length <= 1) return [...list];
  const entries = list.map((r) => ({ r, ts: Date.parse(r.updatedAt) || 0 }));
  entries.sort((a, b) => b.ts - a.ts || a.r.id.localeCompare(b.r.id));
  return entries.map((e) => e.r);
}

/**
 * Uma avaliação por obra, a mais recente: a mesma regra da comparação, para contar e ranquear sem
 * repetir. Nunca compara adaptações entre murais.
 */
export function distinctReviews(list: readonly Review[]): Review[] {
  const keys = new Set<string>();
  return latestFirst(list).filter((r) => {
    const key =
      catalogKey(r) ??
      `${r.kind}:name:${titleKey(r)}:${r.kind === 'livros' ? fold(r.game.by ?? '') : (yearOf(r) ?? '')}`;
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  });
}

export interface Collections {
  /** As obras que os dois resenharam, uma ficha de cada lado. */
  pairs: ReviewPair[];
  /** O que só eu resenhei. Homônimos ambíguos ficam de fora: talvez o colega tenha a obra. */
  onlyMine: Review[];
  /** O que só o colega resenhou, com a mesma cautela. */
  onlyTheirs: Review[];
}

/** IDs de fichas não identificam obras; colegas podem ter importado o mesmo backup antigo. */
export function compareCollections(
  mine: readonly Review[],
  theirs: readonly Review[],
): Collections {
  const own = distinctReviews(mine);
  const other = distinctReviews(theirs);
  const byCatalog = new Map<string, Review>();
  const byTitle = new Map<string, Review[]>();
  const otherTitleOf = new Map<Review, string>();
  for (const r of other) {
    const catalog = catalogKey(r);
    if (catalog) byCatalog.set(catalog, r);
    const title = `${r.kind}:${titleKey(r)}`;
    otherTitleOf.set(r, title);
    let bucket = byTitle.get(title);
    if (!bucket) {
      bucket = [];
      byTitle.set(title, bucket);
    }
    bucket.push(r);
  }
  const matches = new Map<Review, Review>();
  const used = new Set<Review>();
  const ownTitleOf = new Map<Review, string>();
  // Catálogo primeiro: a correspondência exata tem prioridade sobre uma ficha manual homônima.
  for (const r of own) {
    ownTitleOf.set(r, `${r.kind}:${titleKey(r)}`);
    const key = catalogKey(r);
    const match = key ? byCatalog.get(key) : undefined;
    if (match && !used.has(match)) {
      matches.set(r, match);
      used.add(match);
    }
  }
  const proposals = new Map<Review, Review[]>();
  for (const r of own) {
    if (matches.has(r)) continue;
    const candidates = (byTitle.get(ownTitleOf.get(r)!) ?? []).filter(
      (t) => !used.has(t) && compatible(r, t),
    );
    if (candidates.length !== 1) continue;
    const match = candidates[0];
    let bucket = proposals.get(match);
    if (!bucket) {
      bucket = [];
      proposals.set(match, bucket);
    }
    bucket.push(r);
  }
  for (const [match, candidates] of proposals) {
    // Ano/autoria ausente com vários homônimos não adivinha qual das obras é.
    if (candidates.length === 1) {
      matches.set(candidates[0], match);
      used.add(match);
    }
  }
  const pairs = [...matches].map(([mine, theirs]) => ({
    key: `${mine.id}:${theirs.id}`,
    mine,
    theirs,
    // a diferença das notas como aparecem: 9 e 8,5 dão 0,5
    difference: Math.round((shownFinal(mine) - shownFinal(theirs)) * 10) / 10,
  }));
  // "Só um tem" é uma dica: na dúvida (um homônimo que não casou), não afirma que o outro não tem.
  const ownTitles = new Set(ownTitleOf.values());
  const otherTitles = new Set(byTitle.keys());
  return {
    pairs,
    onlyMine: own.filter(
      (r) => !matches.has(r) && !otherTitles.has(ownTitleOf.get(r)!) && !(catalogKey(r) && byCatalog.has(catalogKey(r)!)),
    ),
    onlyTheirs: other.filter(
      (r) => !used.has(r) && !ownTitles.has(otherTitleOf.get(r)!),
    ),
  };
}

/**
 * As fichas de outra pessoa sobre obras que eu ainda não resenhei: é delas que "Evitar spoilers"
 * esconde a nota. Aqui a dúvida pende para mostrar: basta eu ter uma ficha do mesmo catálogo, ou do
 * mesmo título compatível (mesmo ano, mesma autoria), para a obra contar como vista. As rejogadas
 * dela seguem a obra, então caem junto.
 */
export function unseenOf(mine: readonly Review[], theirs: readonly Review[]): Set<string> {
  const catalogs = new Set<string>();
  const titles = new Map<string, Review[]>();
  for (const r of mine) {
    const catalog = catalogKey(r);
    if (catalog) catalogs.add(catalog);
    const title = `${r.kind}:${titleKey(r)}`;
    let bucket = titles.get(title);
    if (!bucket) {
      bucket = [];
      titles.set(title, bucket);
    }
    bucket.push(r);
  }
  const out = new Set<string>();
  for (const t of theirs) {
    const catalog = catalogKey(t);
    if (catalog && catalogs.has(catalog)) continue;
    // o mesmo título: vale se for compatível (ids diferentes do mesmo catálogo são outra obra)
    const same = (titles.get(`${t.kind}:${titleKey(t)}`) ?? []).some((m) => compatible(m, t));
    if (!same) out.add(t.id);
  }
  return out;
}
