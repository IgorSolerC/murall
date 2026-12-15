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
import type { SavedEvent } from './saved-event';
import { StudyStore } from '../core/study-store';
import { canvasNoteId } from '../core/canvas-id';
import { Confirm, ConfirmOptions } from './confirm';
import { ReviewReader } from './review-reader';

/**
 * O canvas na leitura que escreve (PLANO-TELA-UNICA-EM-TUDO.md, R3 e D8): o Detalhes da página do canvas abre a leitura
 * dele escrevendo, com a fita do nome e a linha (Grupo, Pasta, Tags, Data, Quem vê) e o quadro parado; o trilho é só o
 * Canvas (sem a Cartolina, o Kanban e os Flashcards); o Salvar mantém o canvas e volta para a página. Os casos de
 * `review-editor.canvas.spec.ts`, portados.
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

describe('O canvas, escrevendo o nome e a linha (ReviewReader, PLANO-TELA-UNICA-EM-TUDO.md, R3)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;
  let store: ReviewStore;
  let study: StudyStore;
  let asked: { options: ConfirmOptions; answer: (yes: boolean) => void }[];
  let salvas: SavedEvent[];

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
    salvas = [];
    reader.saved.subscribe((e) => salvas.push(e));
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

  const ID = canvasNoteId('Mapa0viagem0Portugal01');
  function canvas(): Review {
    store.add(note(ID, 'Mapa da viagem', { text: '', category: 'Viagem', tags: ['Roteiro'], canvas: 'Mapa0viagem0Portugal01', updatedAt: '2026-11-20T10:00:00.000Z' } as Partial<Review>));
    return store.get(ID)!;
  }

  it('o Detalhes escreve o nome e a linha: só o Canvas no trilho, sem o texto, com o quadro e o "Editar o quadro"', async () => {
    const r = canvas();
    expect(reader.escrever(r, undefined, false, true)).withContext('o canvas se escreve aqui').toBeTrue();
    await settle();
    expect(q('.foot.escrevendo')).not.toBeNull();
    // o trilho: o Canvas (as setas e o celular não levam ao que o canvas não tem)
    const trilho = Array.from(dialog().querySelectorAll<HTMLElement>('.trilho-escrita .etq-trilho')).map((b) => b.dataset['trilho']);
    expect(trilho).not.toContain('cartolina');
    expect(trilho).not.toContain('kanban');
    expect(trilho).not.toContain('flashcard');
    expect(etq('anotacao').textContent).toContain('Canvas');
    expect(Array.from(dialog().querySelectorAll<HTMLElement>('.partes-escrita .parte-btn')).map((b) => b.dataset['trilho'])).toEqual(['anotacao']);
    // a fita do nome e a linha, sem o texto
    expect(q('.capa-fita[contenteditable]')!.textContent).toBe('Mapa da viagem');
    expect(q('app-linha-da-nota')).not.toBeNull();
    expect(q('app-rich-editor')).toBeNull();
    expect(q('.editar-quadro')).not.toBeNull();
  });

  it('salvar mantém o canvas, com o nome e o grupo novos, e volta para a página (a leitura fecha)', async () => {
    const r = canvas();
    reader.escrever(r, undefined, false, true);
    await settle();
    fita().textContent = 'Mapa de Lisboa';
    fita().dispatchEvent(new Event('input', { bubbles: true }));
    (reader as unknown as { nota: { noteCategory: { set(v: string): void } } }).nota.noteCategory.set('Portugal');
    await settle();
    q<HTMLButtonElement>('.pe-salvar')!.click();
    for (let i = 0; i < 10; i++) await settle();
    const salvo = store.get(ID)!;
    expect(salvo.updatedAt).not.toBe('2026-11-20T10:00:00.000Z');
    expect(salvo.canvas).toBe('Mapa0viagem0Portugal01');
    expect(salvo.game.name).toBe('Mapa de Lisboa');
    expect(salvo.category).toBe('Portugal');
    expect(dialog().open).withContext('voltou para a página do canvas').toBeFalse();
  });

  it('Cancelar sem mudar nada volta para a página; aberto de outro lugar, a leitura fica', async () => {
    const r = canvas();
    reader.escrever(r, undefined, false, true);
    await settle();
    q<HTMLButtonElement>('.pe-cancelar')!.click();
    await settle();
    expect(asked).toEqual([]);
    expect(dialog().open).toBeFalse();
    expect(store.get(ID)).toBe(r);
    // o Editar de fora da página (o menu da ficha): salvar e cancelar voltam à leitura dele
    reader.escrever(r);
    await settle();
    q<HTMLButtonElement>('.pe-cancelar')!.click();
    await settle();
    expect(dialog().open).toBeTrue();
    expect(q('.foot.escrevendo')).toBeNull();
  });

  it('o "Editar o quadro" com o nome mudado pergunta antes de sair', async () => {
    const r = canvas();
    reader.escrever(r, undefined, false, true);
    await settle();
    fita().textContent = 'Outro';
    fita().dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    // (o quadro não chega no teste: a porta fica também com o aviso)
    q<HTMLButtonElement>('.editar-quadro')!.click();
    await settle();
    expect(asked.length).toBe(1);
    asked[0].answer(false);
    await settle();
    expect(dialog().open).withContext('Continuar: segue escrevendo').toBeTrue();
    expect(q('.foot.escrevendo')).not.toBeNull();
  });
});
