import { computed, inject, signal } from '@angular/core';
import {
  Audience,
  Bonus,
  Difficulty,
  Draft,
  Rated,
  RatedKey,
  Review,
  Status,
  Verdict,
  Weight,
  Weights,
  Wish,
  audienceFields,
  cleanArtist,
  computeFinal,
  counts,
  dayLabel,
  formatRawScore,
  formatShift,
  musicGame,
  PickedGame,
} from '../core/review';
import { isMusic, profileOf } from '../core/kinds';
import { OriginalSwap, ReviewStore } from '../core/review-store';
import { GameLookup, isJointCredit, isSteamCover } from '../core/game-lookup';
import { DEFAULT_SCRIBBLE_INK, isAgedPaper } from '../core/paper';
import type { NotaRascunho } from './nota-rascunho';


/** A análise gravada: a ficha como foi, se é nova e a troca com a original (a rejogada mais antiga que ela). */
export interface AnaliseGravada {
  review: Review;
  isNew: boolean;
  swap: OriginalSwap | null;
}

/**
 * A parte da análise do rascunho de uma ficha (PLANO-TELA-UNICA-EM-TUDO.md, D2 e R4): o que só a resenha tem (as notas e
 * os pesos, os bônus, a nota final na mão, o status, o veredito, a dificuldade, as horas ou as páginas) e de onde ela veio
 * (o pendente, o desejo), ao lado do que o `NotaRascunho` já tem (quem é, a obra, a data, o texto, a cartolina, quem vê).
 * Num arquivo à parte, para a anotação não carregar o que não usa. O salvar é um só (`saveReview`), com a base de quando
 * se começou e a troca da original na rejogada.
 *
 * Como o `NotaRascunho`, não é um componente: quem usa cria um (`new AnaliseRascunho(nota)`) no próprio contexto de
 * injeção.
 */
export class AnaliseRascunho {
  private readonly store = inject(ReviewStore);
  private readonly lookup = inject(GameLookup);
  /** A busca da capa da Steam (ou do artista principal), logo depois de escolher a obra. */
  private lookupAbort: AbortController | undefined;

  constructor(private readonly r: NotaRascunho) {}

  /** O pendente que está sendo terminado, se a ficha veio da fila. */
  readonly fromDraft = signal<Draft | null>(null);
  /** O desejo da wishlist que virou resenha, se a ficha veio de lá. */
  readonly fromWish = signal<Wish | null>(null);
  /** As notas da original já foram copiadas nesta rejogada (o aviso troca o convite). */
  readonly keptNotes = signal(false);

  /** O mural da ficha (o do rascunho). */
  readonly kind = computed(() => this.r.kind());
  readonly profile = computed(() => profileOf(this.r.kind()));
  readonly music = computed(() => isMusic(this.r.kind()));
  /** As notas do mural, na ordem do boletim. */
  readonly categories = computed<RatedKey[]>(() => this.profile().categories.map((c) => c.key));

  readonly scores = signal<Rated>({});
  readonly weights = signal<Weights>({});
  readonly bonuses = signal<Bonus[]>([]);
  /** A média se atualiza enquanto as notas, os pesos e os bônus mudam. */
  readonly final = computed(() => computeFinal(this.r.kind(), this.scores(), this.weights(), this.bonuses()));
  /** Só as notas, sem os bônus, para o seletor mostrar o efeito deles na média. */
  readonly base = computed(() => computeFinal(this.r.kind(), this.scores(), this.weights()));
  /** O que os bônus mudam na média ("+0,5"); vazio sem bônus. */
  readonly shift = computed(() => {
    if (!this.bonuses().length) return '';
    const f = this.final();
    const b = this.base();
    return f === null || b === null ? '' : formatShift(f - b);
  });

  /**
   * A nota final na mão: fechada por padrão (vale a média). Aberta, a pessoa escreve a nota que quiser de 0 a 11, com uma
   * casa, e ela vai para a ficha no lugar da média.
   */
  readonly overrideOn = signal(false);
  readonly overrideText = signal('');
  readonly overrideValue = computed(() => {
    const t = this.overrideText().trim().replace(',', '.');
    if (!/^\d{1,2}(\.\d+)?$/.test(t)) return null;
    const v = Number(t);
    return v >= 0 && v <= 11 ? Math.round(v * 10) / 10 : null;
  });
  /** A nota que vai para a ficha: a da mão, se aberta e válida; senão, a média. */
  readonly shown = computed(() => (this.overrideOn() ? this.overrideValue() : this.final()));

  readonly hours = signal('');
  /** A quantidade do mural (horas, páginas); null se vazia ou se o mural não tem; NaN se não é número. */
  readonly hoursValue = computed(() => {
    const a = this.profile().amount;
    const raw = this.hours().trim().replace(',', '.');
    if (!a || !raw) return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 99999 || (!a.decimals && !Number.isInteger(n))) return NaN;
    return Math.round(n * 10) / 10;
  });
  readonly hoursValid = computed(() => !Number.isNaN(this.hoursValue()));

  readonly status = signal<Status | null>(null);
  readonly verdict = signal<Verdict | null>(null);
  readonly difficulty = signal<Difficulty>('nenhuma');
  /** "Concluído em", "Jogado até": a palavra da data, pelo status. */
  readonly dateLabel = computed(() => (this.status() ? dayLabel(this.r.kind(), this.status()!) : 'Data'));

  /** As notas como vão para a ficha: a categoria que "não tem" vai sem nota. */
  readonly counted = computed<Rated>(() => {
    const w = this.weights();
    const s = this.scores();
    return Object.fromEntries(this.categories().map((k) => [k, counts(w, k) ? (s[k] ?? null) : null]));
  });
  /** As categorias que contam e estão sem nota. */
  readonly missingScores = computed(() => this.categories().filter((k) => counts(this.weights(), k) && (this.scores()[k] ?? null) === null));
  /** Todas as categorias como "Não tem" sem nota final na mão: sem nota que conte, não há média para pregar. */
  readonly noneCounts = computed(() => !this.overrideOn() && this.categories().every((k) => !counts(this.weights(), k)));

  /** O que a prévia da cartolina mostra da análise enquanto se escreve; sem nota ainda, a etiqueta mostra o tracinho. */
  readonly naPrevia = computed<Partial<Review>>(() => ({
    ...(this.artistValue() ? { category: this.artistValue() } : {}),
    scores: { final: (this.shown() ?? this.final()) as number, ...this.counted() },
    status: this.status() ?? 'finalizado',
    difficulty: this.profile().difficulty ? this.difficulty() : 'nenhuma',
    verdict: this.verdict(),
    weights: this.weights(),
    bonuses: this.bonuses(),
    hoursPlayed: this.hoursValid() ? this.hoursValue() : null,
  }));

  /** Começa a parte da análise: a de uma ficha que já existe, ou em branco (a nova, o pendente, o desejo, a rejogada). */
  start(review: Review | null, draft: Draft | null = null, wish: Wish | null = null): void {
    this.fromDraft.set(review ? null : draft);
    this.fromWish.set(review || draft ? null : wish);
    this.keptNotes.set(false);
    this.overrideOn.set(review?.finalOverride !== undefined);
    // a nota como foi dada: com "Inteiros" em Ajustes, um 8,5 escrito como 9 viraria 9 ao salvar
    this.overrideText.set(review?.finalOverride !== undefined ? formatRawScore(review.finalOverride) : '');
    const { final: _final, ...rated } = review?.scores ?? { final: 0 };
    this.scores.set(rated);
    this.status.set(review?.status ?? null);
    this.verdict.set(review?.verdict ?? null);
    this.difficulty.set(review?.difficulty ?? 'nenhuma');
    this.weights.set({ ...(review?.weights ?? {}) });
    this.bonuses.set([...(review?.bonuses ?? [])]);
    this.hours.set(review?.hoursPlayed === null || review?.hoursPlayed === undefined ? '' : String(review.hoursPlayed).replace('.', ','));
  }

  /**
   * "Manter notas": a rejogada pega as notas da original (as do boletim, os pesos, os bônus, a nota na mão, o veredito, a
   * dificuldade e o status). A data, a quantidade e o texto continuam desta vez.
   */
  keepNotes(o: Review): void {
    const { final: _final, ...rated } = o.scores;
    this.scores.set({ ...rated });
    this.weights.set({ ...o.weights });
    this.bonuses.set([...o.bonuses]);
    this.overrideOn.set(o.finalOverride !== undefined);
    this.overrideText.set(o.finalOverride !== undefined ? formatRawScore(o.finalOverride) : '');
    this.verdict.set(o.verdict);
    this.difficulty.set(this.profile().difficulty ? o.difficulty : 'nenhuma');
    this.status.set(o.status);
    this.keptNotes.set(true);
  }

  /**
   * A obra escolhida na busca. A música já vem com o artista do catálogo (dá para mudar; creditada a mais de um nome, a aba
   * é a do artista principal); o jogo achado na RAWG tenta logo a capa da Steam, que tem o título.
   */
  pick(game: PickedGame): void {
    this.stopLookup();
    this.r.game.set(game);
    if (this.music()) {
      const credited = game.by ? cleanArtist(game.by) : null;
      this.r.noteCategory.set(credited);
      if (credited && isJointCredit(credited)) void this.mainArtist(game, credited);
    }
    if (game.source === 'rawg') void this.steamCover(game);
  }

  /** Para a busca da capa ou do artista (a obra trocou, ou quem escreve saiu). */
  stopLookup(): void {
    this.lookupAbort?.abort();
  }

  private async mainArtist(game: PickedGame, credited: string): Promise<void> {
    const ctrl = new AbortController();
    this.lookupAbort = ctrl;
    try {
      const main = await this.lookup.primaryArtist(game, ctrl.signal);
      if (main && !ctrl.signal.aborted && this.r.game()?.sourceId === game.sourceId && this.r.noteCategory() === credited) this.r.noteCategory.set(cleanArtist(main));
    } catch {
      // sem o catálogo agora, fica o nome como veio
    }
  }

  private async steamCover(game: PickedGame): Promise<void> {
    const ctrl = new AbortController();
    this.lookupAbort = ctrl;
    try {
      const found = await this.lookup.withSteamCover(game, ctrl.signal);
      // a pessoa já escolheu outra capa (ou outra obra) enquanto procurava: fica a dela
      if (!ctrl.signal.aborted && this.r.game() === game && isSteamCover(found.coverUrl)) this.r.game.set(found);
    } catch {
      // sem a capa da Steam, a arte da RAWG serve
    }
  }

  scoreOf(k: RatedKey): number | null {
    return this.scores()[k] ?? null;
  }

  setScore(k: RatedKey, v: number | null): void {
    this.scores.update((cur) => ({ ...cur, [k]: v }));
  }

  setWeight(k: RatedKey, w: Weight): void {
    this.weights.update((cur) => {
      const next = { ...cur };
      if (w === 'normal') delete next[k];
      else next[k] = w;
      return next;
    });
  }

  /** Abre a nota na mão já com a média escrita, para a pessoa só ajustar; fechar volta à média. */
  setOverride(on: boolean): void {
    this.overrideOn.set(on);
    if (on && !this.overrideText().trim() && this.final() !== null) this.overrideText.set(formatRawScore(this.final()!));
  }

  /** Algo além da obra foi preenchido (e seria perdido num pendente)? */
  hasContent(): boolean {
    return (
      this.categories().some((k) => (this.scores()[k] ?? null) !== null) ||
      this.bonuses().length > 0 ||
      this.status() !== null ||
      this.verdict() !== null ||
      this.difficulty() !== 'nenhuma' ||
      this.hours().trim() !== '' ||
      this.r.text().trim() !== ''
    );
  }

  /** O que mora na ficha e é desta parte, para o "mudou?" (junto do `NotaRascunho.state`). */
  state(): unknown[] {
    return [
      this.overrideOn() ? this.overrideText().trim() : null,
      this.categories().map((k) => this.scores()[k] ?? null),
      this.status(),
      this.verdict(),
      this.weights(),
      this.bonuses().map((b) => b.id),
      this.hours().trim(),
      this.difficulty(),
    ];
  }

  /**
   * Falta algo para pregar (a obra, o status, uma data que valha, a quantidade, as notas, a nota na mão, o texto no
   * limite)? `extra`: o que só quem usa sabe (o link da música que não toca).
   */
  blocked(extra = false): boolean {
    return (
      !this.r.game() ||
      this.shown() === null ||
      !!this.missingScores().length ||
      this.noneCounts() ||
      !this.status() ||
      !this.r.dateValid() ||
      !this.hoursValid() ||
      this.r.textTooLong() ||
      extra
    );
  }

  /** O artista como vai para a ficha de música (a categoria dela); vazio, sem artista. */
  readonly artistValue = computed(() => (this.music() ? cleanArtist(this.r.noteCategory() ?? '') : ''));

  /**
   * A análise montada para gravar, como o `ReviewEditor.save()` montava (o de sempre da cartolina não vai para o
   * armazenamento). null: falta algo (ver `blocked`).
   */
  build(audience: Audience, now = new Date().toISOString()): Review | null {
    const r = this.r;
    const game = r.game();
    const final = this.shown();
    const status = this.status();
    if (!game || final === null || !status) return null;
    const prev = r.editing();
    const artist = this.artistValue();
    return {
      id: r.id(),
      kind: r.kind(),
      game: this.music() ? musicGame(game) : game,
      ...(artist ? { category: artist } : {}),
      scores: { final, ...this.counted() },
      weights: this.weights(),
      bonuses: this.bonuses(),
      hoursPlayed: this.hoursValue(),
      status,
      difficulty: this.profile().difficulty ? this.difficulty() : 'nenhuma',
      verdict: this.verdict(),
      stock: r.stock(),
      ...(r.paper() !== 'cartolina' ? { paper: r.paper() } : {}),
      ...(isAgedPaper(r.paper()) && r.paperSeed() ? { paperSeed: r.paperSeed()! } : {}),
      ...(r.pattern() ? { pattern: r.pattern()!, ...r.lookFields() } : {}),
      ...(r.pattern() && r.patternSeed() ? { patternSeed: r.patternSeed()! } : {}),
      ...(r.scribble() ? { scribble: r.scribble()! } : {}),
      ...(r.scribble() && r.scribbleSeed() ? { scribbleSeed: r.scribbleSeed()! } : {}),
      ...(r.scribble() && r.scribbleInk() !== DEFAULT_SCRIBBLE_INK ? { scribbleInk: r.scribbleInk() } : {}),
      ...(r.scribble() && r.scribbleTone() ? { scribbleTone: r.scribbleTone()! } : {}),
      ...(r.damage() ? { damage: r.damage()! } : {}),
      ...(r.damage() && r.damageSeed() ? { damageSeed: r.damageSeed()! } : {}),
      ...(r.damage() && r.wear() ? { wear: r.wear()!, ...(r.wearSeed() ? { wearSeed: r.wearSeed()! } : {}) } : {}),
      ...(r.stains().length ? { stains: r.stains() } : {}),
      ...(r.decors().length ? { decors: r.decors() } : {}),
      ...(this.overrideOn() ? { finalOverride: final } : {}),
      text: r.text().trim(),
      completedAt: r.dateValue(),
      ...(r.revisitRoot() ? { revisitOf: r.revisitRoot()! } : {}),
      ...r.artFields(),
      // passou a ser publicada agora: para quem segue, ela é nova a partir de hoje
      ...audienceFields(audience, prev, now),
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    };
  }

  /**
   * Grava a análise com a base de quando se começou (o que outro aparelho mudou no meio fica guardado pela loja) e tira o
   * pendente ou o desejo de onde ela veio. null: falta algo (ver `blocked`), e nada se grava.
   */
  saveReview(audience: Audience, extra = false): AnaliseGravada | null {
    if (this.blocked(extra)) return null;
    const review = this.build(audience);
    if (!review) return null;
    const prev = this.r.editing();
    const swap = prev ? this.store.update(review, prev) : this.store.add(review);
    const draft = this.fromDraft();
    if (draft) this.store.removeDraft(draft.id, false);
    const wish = this.fromWish();
    if (wish) this.store.removeWish(wish.id, false);
    return { review, isNew: !prev, swap };
  }
}
