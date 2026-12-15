import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { forgetNewerBuild, sawNewerBuild } from '../core/keep-unknown';
import { Review, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { SHARED_AUTO } from '../core/shared-store';
import { Confirm, ConfirmOptions } from './confirm';
import { ReviewReader } from './review-reader';

/**
 * A análise escrevendo na leitura com outras abas (PLANO-TELA-UNICA-EM-TUDO.md, R12): a aba de antes de um deploy salva
 * sem jogar fora o campo que só a build nova conhece (core/keep-unknown.ts, pelo LocalData de verdade), e a análise que
 * mudou em outra aba (ou aparelho) enquanto se escrevia fica guardada nas versões, não some calada.
 */

const KEY = 'mural-de-jogos:resenhas:v1';

function jogo(id: string, extra: Partial<Review> = {}): Review {
  return sanitizeReview({
    id,
    kind: 'jogos',
    game: { name: 'Hollow Knight', coverUrl: null, source: 'manual', by: 'Team Cherry', year: '2017' },
    scores: { final: 9, historia: 9, diversao: 9, jogabilidade: 9, visual: 9 },
    status: 'finalizado',
    difficulty: 'dificil',
    verdict: 'recomendo',
    hoursPlayed: 30,
    text: 'Um dos melhores.',
    completedAt: '2026-03-14',
    stock: 'azul',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  })!;
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('A análise escrevendo na leitura, com outras abas (ReviewReader, PLANO-TELA-UNICA-EM-TUDO.md, R12)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;

  function monta(): void {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SPEECH, useValue: null },
        provideRouter([]),
        { provide: SHARED_AUTO, useValue: false },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: signal(null) } },
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}), refresh: async () => undefined } },
      ],
    });
    spyOn(TestBed.inject(Confirm), 'ask').and.callFake((_: ConfirmOptions) => Promise.resolve(true));
    fixture = TestBed.createComponent(ReviewReader);
    reader = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    fixture.detectChanges();
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    forgetNewerBuild();
    el?.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    el?.remove();
    localStorage.clear();
  });

  const dialog = () => el.querySelector<HTMLDialogElement>('dialog.reader')!;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => dialog().querySelector<T>(s);
  const analise = () => (reader as unknown as { analise: { setScore(k: string, v: number): void } }).analise;

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null)));
    await wait(30);
    fixture.detectChanges();
    await fixture.whenStable();
  }
  async function abreEEdita(id: string): Promise<void> {
    reader.open(TestBed.inject(ReviewStore).get(id)!);
    await settle();
    [...dialog().querySelectorAll<HTMLButtonElement>('.foot .btn-ink')].find((b) => b.textContent?.includes('Editar'))!.click();
    await settle();
    for (let i = 0; i < 40 && !q('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
  }
  async function salvar(): Promise<void> {
    q<HTMLButtonElement>('.pe-salvar')!.click();
    for (let i = 0; i < 6; i++) await settle();
  }

  it('a aba de antes do deploy salva a análise com a nota mudada e mantém o campo que só a build nova conhece', async () => {
    localStorage.setItem(KEY, JSON.stringify([{ ...jogo('hkav'), campoNovo: { selo: 'ouro' } }]));
    sawNewerBuild();
    monta();
    const store = TestBed.inject(ReviewStore);
    expect((store.get('hkav') as unknown as Record<string, unknown>)['campoNovo']).withContext('esta build não o conhece').toBeUndefined();
    await abreEEdita('hkav');
    analise().setScore('visual', 4);
    await settle();
    await salvar();
    TestBed.tick();
    const [gravada] = JSON.parse(localStorage.getItem(KEY)!);
    expect(gravada.scores.visual).toBe(4);
    expect(gravada.campoNovo).withContext('o campo da build nova fica').toEqual({ selo: 'ouro' });
  });

  it('a análise que mudou em outra aba enquanto se escrevia fica guardada nas versões; vale a que se salvou aqui', async () => {
    localStorage.setItem(KEY, JSON.stringify([jogo('hkav')]));
    monta();
    const store = TestBed.inject(ReviewStore);
    await abreEEdita('hkav');
    // chegou de outra aba (ou aparelho) no meio da escrita
    store.update({ ...store.get('hkav')!, text: 'Escrito na outra aba.', updatedAt: '2026-06-01T00:00:00.000Z' });
    await settle();
    analise().setScore('visual', 4);
    await settle();
    await salvar();
    const agora = store.get('hkav')!;
    expect(agora.scores['visual']).toBe(4);
    expect(store.versions().some((v) => v.ficha.id === 'hkav' && v.ficha.text === 'Escrito na outra aba.')).withContext('a da outra aba guardada').toBeTrue();
  });
});
