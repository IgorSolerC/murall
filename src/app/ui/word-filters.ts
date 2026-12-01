import { Signal, computed, inject, signal } from '@angular/core';
import { DictFilter, FACETS, FacetKey, MarkLookup, SORTS, SortKey, Word, facetChips, facetGroups, matcher, passes, sortWords, toggleFacet } from '../core/dictionary/dictionary';
import { DictionaryMarks, markLookup } from '../core/dictionary/marks-store';
import { dictionaryWords } from '../core/dictionary/words';
import { FilterChip } from './filter-sheet';
import { OptionRow, PickerFacets, PickerSection, PlaceRow } from './picker-filters';
import { TagChip } from './tag-chips';

/** As linhas que viram chaves do "Mostrar só" (as marcas de quem escolhe); as outras são partes do índice. */
const MARKS: readonly { value: string; key: FacetKey; of: string; label: string }[] = [
  { value: 'aprendidas', key: 'learned', of: 'sim', label: 'Aprendidas' },
  { value: 'para-aprender', key: 'learned', of: 'nao', label: 'Para aprender' },
  { value: 'favoritas', key: 'favorite', of: 'sim', label: 'Favoritas' },
];
const SECTIONS = FACETS.filter((f) => f.key !== 'learned' && f.key !== 'favorite');
/** As ordens da lista (a relevância vale sozinha, com a busca). */
const ORDERS = SORTS.filter((s) => s.value !== 'relevance');

/**
 * Os filtros do seletor de palavras (ui/word-picker.ts), na mesma folha do seletor de anotações (`PickerFilters`): as
 * marcas de quem escolhe como chaves, e uma parte do índice por linha dos filtros do dicionário (JLPT, uso, classe,
 * tema…), com as mesmas contas (`facetGroups`): dentro de uma parte vale qualquer um, entre as partes, todos juntos.
 */
export class WordFilters implements PickerFacets {
  readonly filter = signal<DictFilter>({});
  readonly order = signal<SortKey>('priority');
  readonly noun = signal<readonly [string, string]>(['palavra', 'palavras']);
  readonly placeRows = signal<readonly PlaceRow[]>([]);
  readonly stateTitle = '';
  readonly stateRows = signal<readonly OptionRow<string>[]>([]);
  readonly whenRows = signal<readonly OptionRow<never>[]>([]);
  readonly tagChips = signal<readonly TagChip[]>([]);
  readonly orders = ORDERS;

  private readonly marks: Signal<MarkLookup> = markLookup(inject(DictionaryMarks));
  private readonly keys = dictionaryWords().keys;

  constructor(
    /** As palavras que podem ser escolhidas. */
    private readonly words: Signal<readonly Word[]>,
    private readonly query: Signal<string>,
  ) {}

  /** As que a busca acha, e quanto cada uma combina (null: sem busca). */
  private readonly found = computed(() => {
    const q = this.query().trim();
    if (!q) return { list: this.words(), scores: null };
    const score = matcher(q);
    const scores = new Map<string, number>();
    for (const w of this.words()) {
      const s = score(this.keys.get(w.id)!);
      if (s) scores.set(w.id, s);
    }
    return { list: this.words().filter((w) => scores.has(w.id)), scores };
  });

  private readonly groups = computed(() => facetGroups(this.words(), this.found().list, this.filter(), this.marks()));

  readonly markRows = computed<OptionRow<string>[]>(() =>
    MARKS.map((m) => {
      const o = this.groups()
        .find((g) => g.key === m.key)
        ?.options.find((x) => x.value === m.of);
      return { value: m.value, label: m.label, n: o?.n ?? 0, on: o?.on ?? false };
    }),
  );

  readonly sections = computed<PickerSection[]>(() =>
    SECTIONS.map((f) => ({ key: f.key, title: f.title, rows: this.groups().find((g) => g.key === f.key)?.options ?? [] })).filter((s) => s.rows.length > 1),
  );

  toggleSection(key: string, value: string): void {
    this.filter.update((f) => toggleFacet(f, key as FacetKey, value));
  }

  toggleMark(value: string): void {
    const m = MARKS.find((x) => x.value === value);
    if (m) this.toggleSection(m.key, m.of);
  }

  readonly chips = computed<FilterChip[]>(() => facetChips(this.filter(), this.words()));

  removeChip(c: FilterChip): void {
    this.toggleSection(c.key, c.value);
  }

  readonly active = computed(() => this.chips().length > 0);
  readonly before = computed(() => this.found().list.length);
  readonly matching = computed<Word[]>(() => {
    const { list, scores } = this.found();
    const f = this.filter();
    const marks = this.marks();
    const kept = list.filter((w) => passes(w, f, undefined, marks));
    return scores ? sortWords(kept, 'relevance', 'asc', (w) => scores.get(w.id) ?? 0) : sortWords(kept, this.order(), 'asc');
  });

  setOrder(value: string): void {
    const o = ORDERS.find((s) => s.value === value);
    if (o) this.order.set(o.value);
  }

  clear(): void {
    this.filter.set({});
  }

  // o que as palavras não têm: lugar, estado, quando e tags
  choosePlace(): void {}
  stateIcon(): null {
    return null;
  }
  toggleState(): void {}
  toggleWhen(): void {}
  toggleTag(): void {}
  excludeTag(): void {}
}
