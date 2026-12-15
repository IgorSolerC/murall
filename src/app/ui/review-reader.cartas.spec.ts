import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { Review, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { Settings } from '../core/settings';
import { SHARED_AUTO } from '../core/shared-store';
import { StudyStore } from '../core/study-store';
import { Confirm, ConfirmOptions } from './confirm';
import { ReviewReader } from './review-reader';

/**
 * As cartas na leitura que escreve (PLANO-TELA-UNICA-EM-TUDO.md, R1 e D10): o "Ver o progresso" de uma carta abre a
 * anotação escrevendo, com a folha dos Flashcards e o progresso aberto; a "Nova carta" de um baralho é a anotação nova com
 * a folha dos Flashcards já no baralho pedido, que fica só nos Estudos e não pergunta o grupo nem a tag; Cancelar larga o
 * pedido. Os casos de `review-editor.flashcard.spec.ts` que tratam disso, portados.
 */


class MemoryData {
  private readonly map = new Map<string, string>();
  readonly where = 'local';
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  onExternalChange(): void {
    /* sem outras abas */
  }
  takeForeign(): null {
    return null;
  }
}

function note(id: string, name: string, extra: Partial<Review> = {}): Review {
  return sanitizeReview({
    id,
    kind: 'anotacoes',
    game: { name, coverUrl: null, source: 'manual' },
    scores: { final: 0 },
    status: 'finalizado',
    difficulty: 'nenhuma',
    verdict: null,
    text: 'Farinha, água e sal.\n\nSovar por dez minutos.',
    completedAt: '2026-03-14',
    stock: 'amarelo',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  })!;
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('As cartas na leitura que escreve (ReviewReader, PLANO-TELA-UNICA-EM-TUDO.md, R1)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;
  let store: ReviewStore;
  let study: StudyStore;
  let asked: { options: ConfirmOptions; answer: (yes: boolean) => void }[];
  let largadas: number;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SPEECH, useValue: null },
        provideRouter([]),
        { provide: LocalData, useClass: MemoryData },
        { provide: SHARED_AUTO, useValue: false },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: signal(null) } },
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}), refresh: async () => undefined } },
      ],
    });
    asked = [];
    spyOn(TestBed.inject(Confirm), 'ask').and.callFake((options: ConfirmOptions) => new Promise<boolean>((answer) => asked.push({ options, answer })));
    fixture = TestBed.createComponent(ReviewReader);
    reader = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    store = TestBed.inject(ReviewStore);
    study = TestBed.inject(StudyStore);
    largadas = 0;
    reader.novaLargada.subscribe(() => largadas++);
  });

  afterEach(() => {
    el.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    study.pending.set(null);
    localStorage.clear();
  });

  const dialog = () => el.querySelector<HTMLDialogElement>('dialog.reader')!;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => dialog().querySelector<T>(s);
  const folha = () => q<HTMLElement>('aside.escrita-lado');
  const fita = () => q<HTMLElement>('.capa-fita')!;
  const etq = (id: string) => q<HTMLButtonElement>(`.trilho-escrita .etq-trilho[data-trilho="${id}"]`)!;

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null)));
    await wait(30);
    fixture.detectChanges();
    await fixture.whenStable();
  }
  /** Espera a folha da carta chegar (ela vem num pedaço à parte) e aparecer. */
  async function folhaDaCarta(): Promise<HTMLElement> {
    for (let i = 0; i < 80 && !(folha()?.querySelector('app-flashcard-tab') && !folha()!.hidden && !folha()!.classList.contains('chegando')); i++) {
      await wait(50);
      fixture.detectChanges();
    }
    await settle();
    return folha()!;
  }
  async function quadros(n = 3): Promise<void> {
    await wait(0);
    for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r));
  }

  it('"Ver o progresso" abre a anotação escrevendo, com a folha dos Flashcards e o progresso aberto e o foco nele; o Editar de outro jeito, recolhido', async () => {
    store.add(note('nsol', 'Sol', { category: 'Estudos' }));
    const deck = study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    study.addCard('nsol', [deck], { title: '日' }, true);
    study.answer('nsol', true, deck);
    expect(reader.escrever(store.get('nsol')!, 'flashcard', true)).toBeTrue();
    await settle();
    const lado = await folhaDaCarta();
    await quadros();
    expect(q('.foot.escrevendo')).withContext('escrevendo').not.toBeNull();
    expect(etq('flashcard').getAttribute('aria-pressed')).toBe('true');
    const box = lado.querySelector<HTMLDetailsElement>('details.progresso')!;
    expect(box.open).withContext('o progresso aberto').toBeTrue();
    expect(box.querySelector('app-study-report')).not.toBeNull();
    expect(document.activeElement).withContext('o foco no progresso, não na folha').toBe(box.querySelector('summary'));

    // sai sem mudar nada, e o Editar que abre a mesma folha de outro jeito começa com ele recolhido
    q<HTMLButtonElement>('.pe-cancelar')!.click();
    await settle();
    expect(asked).withContext('nada mudou: não pergunta').toEqual([]);
    expect(reader.escrever(store.get('nsol')!, 'flashcard')).toBeTrue();
    await settle();
    const de_novo = await folhaDaCarta();
    await quadros();
    expect(de_novo.querySelector<HTMLDetailsElement>('details.progresso')!.open).toBeFalse();
  });

  it('a Nova carta de um baralho: a nova com a folha dos Flashcards no baralho pedido, no grupo dele, só nos Estudos, e sem perguntar a tag', async () => {
    const s = TestBed.inject(Settings);
    s.askNoCategory.set(true);
    s.askNoTag.set(true);
    const deck = study.addDeck('Verbos', 'rosa', null, undefined, 'Japonês');
    // como a página dos Flashcards pede (StudyPage.newCard → Desk.newNoteIn → App.newNoteIn)
    study.pending.set({ decks: [deck] });
    reader.criar({ category: 'Japonês', parte: 'flashcard' });
    await settle();
    const lado = await folhaDaCarta();
    expect(etq('flashcard').getAttribute('aria-pressed')).withContext('a folha da carta aberta').toBe('true');
    expect(etq('flashcard').querySelector('.etq-marca')).withContext('já é uma carta').not.toBeNull();
    const pilulas = [...lado.querySelectorAll('.adesivo.dentro .adesivo-nome')].map((e) => e.textContent!.trim());
    expect(pilulas).withContext('o baralho pedido escolhido').toEqual(['Verbos']);
    // o cursor no nome, que falta; na janela estreita, onde a folha cobre o texto, na folha
    const cobre = !!q('.volta-ficha')?.getClientRects().length;
    if (cobre) expect(folha()!.contains(document.activeElement)).withContext('o foco na folha que cobre o texto').toBeTrue();
    else expect(document.activeElement).withContext('o cursor no nome, que falta').toBe(fita());

    fita().textContent = 'Comer';
    fita().dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    const frente = lado.querySelector<HTMLInputElement>('#fc-titulo');
    if (frente) {
      frente.value = '食べる';
      frente.dispatchEvent(new Event('input'));
      await settle();
    }
    q<HTMLButtonElement>('.pe-salvar')!.click();
    for (let i = 0; i < 12; i++) await settle();
    expect(asked).withContext('nem o grupo nem a tag perguntados').toEqual([]);
    const salva = store.notes().find((n) => n.game.name === 'Comer')!;
    expect(salva).withContext('pregada').toBeDefined();
    expect(salva.category).toBe('Japonês');
    const carta = study.cardOf().get(salva.id)!;
    expect(carta.decks).toEqual([deck]);
    if (frente) expect(carta.front.title).toBe('食べる');
    expect('wall' in carta).withContext('só nos Estudos: segue os baralhos').toBeFalse();
    expect(study.pending()).withContext('o pedido usado').toBeNull();
    expect(dialog().open).withContext('a nova pregada fecha a leitura').toBeFalse();
  });

  it('a Nova carta de um baralho num grupo trocado na escrita vai para o de mesmo nome do grupo novo', async () => {
    const verbos = study.addDeck('Verbos', 'rosa', null, undefined, 'Japonês');
    const twin = study.addDeck('Verbos', 'azul', null, undefined, 'Inglês');
    study.pending.set({ decks: [verbos] });
    reader.criar({ category: 'Japonês', parte: 'flashcard' });
    await settle();
    await folhaDaCarta();
    fita().textContent = 'To eat';
    fita().dispatchEvent(new Event('input', { bubbles: true }));
    // o grupo trocado na linha da cabeça (o rascunho é o mesmo da etiqueta Grupo)
    (reader as unknown as { nota: { noteCategory: { set(v: string): void } } }).nota.noteCategory.set('Inglês');
    await settle();
    q<HTMLButtonElement>('.pe-salvar')!.click();
    for (let i = 0; i < 12; i++) await settle();
    const salva = store.notes().find((n) => n.game.name === 'To eat')!;
    expect(salva.category).toBe('Inglês');
    expect(study.cardOf().get(salva.id)!.decks).toEqual([twin]);
  });

  it('Cancelar a Nova carta larga o pedido: nenhuma carta, nada no mural', async () => {
    const deck = study.addDeck('Verbos', 'rosa', null, undefined, 'Japonês');
    study.pending.set({ decks: [deck] });
    reader.criar({ category: 'Japonês', parte: 'flashcard' });
    await settle();
    await folhaDaCarta();
    q<HTMLButtonElement>('.pe-cancelar')!.click();
    await settle();
    expect(largadas).withContext('quem pediu larga o pedido (App.onNovaLargada limpa study.pending)').toBe(1);
    expect(store.notes().length).toBe(0);
    expect(study.state().cards.length).toBe(0);
  });

  it('a anotação nova comum (sem a parte pedida) não abre a folha nem vira carta', async () => {
    study.addDeck('Verbos', 'rosa', null, undefined, 'Japonês');
    reader.criar({ category: 'Japonês' });
    await settle();
    await wait(200);
    await settle();
    expect(folha()?.hidden ?? true).withContext('a folha fechada').toBeTrue();
    expect(etq('flashcard').querySelector('.etq-marca')).toBeNull();
  });
});
