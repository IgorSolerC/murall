import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Draft, Review, Wish, sanitizeReview, todayISO } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { AnaliseRascunho } from './analise-rascunho';
import { NotaRascunho } from './nota-rascunho';

/**
 * A parte da análise do rascunho (PLANO-TELA-UNICA-EM-TUDO.md, D2 e R4): montar a ficha como o editor de sempre montava, o
 * "mudou?", o que falta para pregar, a rejogada mais antiga que troca de original e o pendente e o desejo que saem ao
 * pregar.
 */

const AT = '2026-01-01T00:00:00.000Z';
const GAME = { name: 'Hollow Knight', coverUrl: null, source: 'manual' as const };

function game(id: string, extra: Partial<Review> = {}): Review {
  return sanitizeReview({
    id,
    kind: 'jogos',
    game: GAME,
    scores: { final: 8, historia: 8, diversao: 8, jogabilidade: 8, visual: 8 },
    status: 'finalizado',
    difficulty: 'nenhuma',
    verdict: null,
    text: 'Bom.',
    completedAt: '2026-03-14',
    stock: 'amarelo',
    createdAt: AT,
    updatedAt: AT,
    ...extra,
  })!;
}

describe('AnaliseRascunho: a parte da análise do rascunho (PLANO-TELA-UNICA-EM-TUDO.md, R4)', () => {
  let store: ReviewStore;
  let r: NotaRascunho;
  let a: AnaliseRascunho;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    store = TestBed.inject(ReviewStore);
    store.reviews.set([]);
    store.drafts.set([]);
    store.wishes.set([]);
    TestBed.runInInjectionContext(() => {
      r = new NotaRascunho();
      a = new AnaliseRascunho(r);
    });
  });

  afterEach(() => localStorage.clear());

  /** Começa como o editor de sempre começa uma ficha (a que existe, ou a nova com a obra escolhida). */
  function comeca(review: Review | null, o: { draft?: Draft; wish?: Wish; revisitOf?: string } = {}): void {
    r.kind.set('jogos');
    r.editing.set(review);
    r.id.set(review?.id ?? o.draft?.id ?? o.wish?.id ?? 'nova');
    r.revisitRoot.set(review?.revisitOf ?? o.revisitOf ?? null);
    r.artId.set(review?.id ?? o.revisitOf ?? r.id());
    r.stock.set(review?.stock ?? 'azul');
    r.setLook(review ?? {});
    r.game.set(review?.game ?? o.draft?.game ?? o.wish?.game ?? GAME);
    r.today.set(todayISO());
    r.setDateParts(review ? review.completedAt : '2026-03-14');
    r.text.set(review?.text ?? '');
    a.start(review, o.draft ?? null, o.wish ?? null);
  }
  const notaEmTudo = (n: number) => a.categories().forEach((k) => a.setScore(k, n));

  it('começa como a ficha está e a monta de volta igual: as notas, os pesos, os bônus, a nota na mão, as horas', () => {
    const k = 'diversao';
    const r0 = game('hk', { weights: { historia: 'nao-tem' }, finalOverride: 9.5, hoursPlayed: 42.5, verdict: 'recomendo' as Review['verdict'], scores: { final: 9.5, historia: null, diversao: 9, jogabilidade: 8, visual: 7 } });
    comeca(r0);
    expect(a.scoreOf(k)).toBe(9);
    expect(a.overrideOn()).toBeTrue();
    expect(a.overrideText()).toBe('9,5');
    expect(a.hours()).toBe('42,5');
    expect(a.status()).toBe('finalizado');
    const built = a.build('visivel')!;
    expect(built.scores).toEqual(r0.scores);
    expect(built.weights).toEqual({ historia: 'nao-tem' });
    expect(built.finalOverride).toBe(9.5);
    expect(built.hoursPlayed).toBe(42.5);
    expect(built.verdict).toBe(r0.verdict);
    expect(built.createdAt).toBe(AT);
  });

  it('o "mudou?": a nota, o peso, o status, a nota na mão e as horas mudam o estado; voltar ao que era, não', () => {
    comeca(game('hk'));
    const antes = JSON.stringify(a.state());
    a.setScore('diversao', 5);
    expect(JSON.stringify(a.state())).not.toBe(antes);
    a.setScore('diversao', 8);
    expect(JSON.stringify(a.state())).toBe(antes);
    for (const muda of [() => a.setWeight('historia', 'nao-tem'), () => a.status.set('incompleto'), () => a.setOverride(true), () => a.hours.set('3')]) {
      comeca(game('hk'));
      muda();
      expect(JSON.stringify(a.state())).not.toBe(antes);
    }
  });

  it('a nota na mão abre com a média escrita; a média e o efeito dos bônus andam com as notas', () => {
    comeca(null);
    expect(a.shown()).toBeNull();
    notaEmTudo(8);
    expect(a.final()).toBe(8);
    a.setOverride(true);
    expect(a.overrideText()).toBe('8');
    a.overrideText.set('12');
    expect(a.shown()).toBeNull();
    a.overrideText.set('7,3');
    expect(a.shown()).toBe(7.3);
  });

  it('o que falta não deixa pregar: sem status, sem nota, com as horas erradas ou tudo "Não tem"; e nada se grava', () => {
    comeca(null);
    notaEmTudo(8);
    expect(a.blocked()).withContext('sem status').toBeTrue();
    a.status.set('finalizado');
    expect(a.blocked()).toBeFalse();
    a.hours.set('abc');
    expect(a.blocked()).withContext('horas erradas').toBeTrue();
    a.hours.set('');
    a.setScore('diversao', null);
    expect(a.missingScores()).toEqual(['diversao']);
    expect(a.blocked()).withContext('nota que falta').toBeTrue();
    a.categories().forEach((k) => a.setWeight(k, 'nao-tem'));
    expect(a.noneCounts()).toBeTrue();
    expect(a.blocked()).withContext('nada conta').toBeTrue();
    expect(a.blocked(true)).toBeTrue();
    expect(a.saveReview('visivel')).toBeNull();
    expect(store.reviews()).toEqual([]);
  });

  it('a nova prega no mural; a que existia grava com a base de quando se começou, sem virar nova', () => {
    comeca(null);
    notaEmTudo(8);
    a.status.set('finalizado');
    const nova = a.saveReview('visivel')!;
    expect(nova.isNew).toBeTrue();
    expect(store.get('nova')!.scores.final).toBe(8);
    comeca(store.get('nova')!);
    a.setScore('diversao', 10);
    const editada = a.saveReview('visivel')!;
    expect(editada.isNew).toBeFalse();
    expect(store.get('nova')!.scores['diversao']).toBe(10);
    expect(store.get('nova')!.createdAt).toBe(nova.review.createdAt);
  });

  it('o pendente e o desejo saem ao pregar (a ficha fica com o id deles), e ficam se falta algo', () => {
    const draft: Draft = { id: 'pend', kind: 'jogos', game: GAME, createdAt: AT, updatedAt: AT };
    const wish = { id: 'desejo', kind: 'jogos', game: { ...GAME, name: 'Silksong' }, createdAt: AT, updatedAt: AT } as Wish;
    store.drafts.set([draft]);
    store.wishes.set([wish]);
    comeca(null, { draft });
    expect(a.fromDraft()).toBe(draft);
    expect(a.saveReview('visivel')).withContext('falta o status e as notas').toBeNull();
    expect(store.drafts().length).toBe(1);
    notaEmTudo(7);
    a.status.set('finalizado');
    expect(a.saveReview('visivel')!.review.id).toBe('pend');
    expect(store.drafts()).toEqual([]);
    comeca(null, { wish });
    expect(a.fromWish()).toBe(wish);
    notaEmTudo(7);
    a.status.set('finalizado');
    a.saveReview('visivel');
    expect(store.wishes()).toEqual([]);
    expect(store.get('desejo')!.game.name).toBe('Silksong');
  });

  it('a rejogada mais antiga que a original troca as duas, e o "Manter notas" traz as notas de lá', () => {
    store.add(game('orig', { completedAt: '2026-03-14' }));
    comeca(null, { revisitOf: 'orig' });
    r.id.set('rej');
    r.setDateParts('2025-01-10');
    a.keepNotes(store.get('orig')!);
    expect(a.keptNotes()).toBeTrue();
    expect(a.scoreOf('diversao')).toBe(8);
    expect(a.status()).toBe('finalizado');
    const g = a.saveReview('visivel')!;
    expect(g.swap).withContext('a troca, para o aviso').not.toBeNull();
    expect(store.get('rej')!.revisitOf).toBeUndefined();
    expect(store.get('orig')!.revisitOf).toBe('rej');
  });

  it('o pendente perde o que foi preenchido: "algo além da obra" vê as notas, o status, as horas e o texto', () => {
    comeca(null);
    expect(a.hasContent()).toBeFalse();
    a.hours.set('2');
    expect(a.hasContent()).toBeTrue();
    a.hours.set('');
    r.text.set('Gostei.');
    expect(a.hasContent()).toBeTrue();
  });
});
