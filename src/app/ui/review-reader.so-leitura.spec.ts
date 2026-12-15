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
import { SHARED_AUTO, SharedStore } from '../core/shared-store';
import type { SavedEvent } from './saved-event';
import { StudyStore } from '../core/study-store';
import { KanbanBoard, boardIdFor } from '../core/kanban';
import { KanbanStore } from '../core/kanban-store';
import { Confirm, ConfirmOptions } from './confirm';
import { ReviewReader } from './review-reader';

/**
 * A compartilhada que só se lê, na leitura que escreve (PLANO-TELA-UNICA-EM-TUDO.md, R2 e D9): o Editar dela escreve só o
 * seu lado (o Kanban e o flashcard, que são de cada um); o nome, as etiquetas e o texto ficam como lidos, com o cadeado e a
 * frase, e o Salvar não toca na anotação de quem escreve nela. Os casos de `readOnly` do editor de sempre, portados.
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

describe('A compartilhada que só se lê, escrevendo só o seu lado (ReviewReader, PLANO-TELA-UNICA-EM-TUDO.md, R2)', () => {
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

  /** Quem está aqui só lê a anotação `id` (uma compartilhada em que é leitor). */
  function soLe(id: string): void {
    const shared = TestBed.inject(SharedStore);
    const get = shared.get.bind(shared);
    const view = store.get(id)!;
    const entry = { id, papel: 'leitor', dono: { codigo: 'BRUNA001', nome: 'Bruna' }, membros: [], grupo: null, conflito: null, pessoal: {}, view, base: view, local: null };
    spyOn(shared, 'get').and.callFake((x: string) => (x === id ? (entry as never) : get(x)));
    spyOn(shared, 'role').and.callFake((x: string) => (x === id ? 'leitor' : null));
  }
  async function abre(r: Review): Promise<void> {
    reader.open(r);
    await settle();
  }

  it('o Editar dela escreve só o seu lado: o nome, as etiquetas e o texto como lidos, com o cadeado e a frase; o trilho sem a Cartolina', async () => {
    store.add(note('nsol', 'Sol', { category: 'Estudos' }));
    soLe('nsol');
    await abre(store.get('nsol')!);
    const editar = Array.from(dialog().querySelectorAll<HTMLButtonElement>('.foot .btn-ink')).find((b) => b.textContent!.includes('Editar'))!;
    expect(editar).withContext('o Editar está no pé').toBeDefined();
    expect(editar.title).toBe('Editar o seu Kanban e flashcard');
    expect(q('.so-leitura')).toBeNull();
    editar.click();
    await settle();
    expect(q('.foot.escrevendo')).withContext('escrevendo').not.toBeNull();
    // o nome e o texto ficam como lidos
    expect(q('.capa-fita[contenteditable]')).toBeNull();
    expect(q('.capa-fita')!.textContent).toBe('Sol');
    expect(q('app-rich-editor')).toBeNull();
    expect(q('.text')!.textContent).toContain('Farinha, água e sal.');
    // o cadeado e a frase
    expect(q('.so-do-lado')!.textContent).toContain('Só quem escreve nela muda isso');
    expect(q('.so-do-lado lucide-icon')).not.toBeNull();
    // o trilho: o texto, o Kanban e os Flashcards (a cartolina é da anotação)
    expect(Array.from(dialog().querySelectorAll<HTMLElement>('.trilho-escrita .etq-trilho')).map((b) => b.dataset['trilho'])).not.toContain('cartolina');
    expect(etq('kanban')).not.toBeNull();
    expect(etq('flashcard')).not.toBeNull();
    // sem a setinha do Feed (a anotação não muda), e o Mais sem o Finalizar
    expect(q('app-feed-menu')).toBeNull();
  });

  it('o flashcard muda ao salvar e a anotação não, nem a escrita de quem escreve nela ao mesmo tempo', async () => {
    store.add(note('nsol', 'Sol', { category: 'Estudos' }));
    const deck = study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    study.addCard('nsol', [deck], { title: '日' }, true);
    soLe('nsol');
    expect(reader.escrever(store.get('nsol')!, 'flashcard')).toBeTrue();
    await settle();
    const lado = await folhaDaCarta();
    // o verso não leva a uma parte que não tem
    expect(lado.querySelector('.linha-so .acao')).toBeNull();
    const sub = lado.querySelector<HTMLInputElement>('#fc-subtitulo')!;
    sub.value = 'nichi';
    sub.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    // enquanto isso, quem escreve nela muda o texto (chega pela nuvem)
    const dela: Review = { ...store.get('nsol')!, text: 'O texto da Bruna.', updatedAt: '2026-12-14T12:00:00.000Z' };
    store.update(dela, store.get('nsol')!);
    await settle();
    q<HTMLButtonElement>('.pe-salvar')!.click();
    for (let i = 0; i < 8; i++) await settle();
    expect(study.cardOf().get('nsol')!.front.subtitle).toBe('nichi');
    expect(store.get('nsol')).withContext('a anotação é a da Bruna, intocada').toBe(dela);
    expect(q('.text')!.textContent).withContext('a leitura mostra o texto dela').toContain('O texto da Bruna.');
    expect(asked).withContext('não pergunta nada').toEqual([]);
    expect(q('.foot.escrevendo')).withContext('saiu da escrita').toBeNull();
    expect(salvas.length).toBe(1);
    expect(salvas[0].onlyPlace).toBeTrue();
  });

  it('o Kanban é seu: a importância muda ao salvar, e a anotação não', async () => {
    const at = '2026-10-01T10:00:00.000Z';
    const trab = boardIdFor('trabalho');
    store.add(note('nabre', 'Relatório', { category: 'Trabalho', tags: ['x'] }));
    const kanban = TestBed.inject(KanbanStore);
    const quadro: KanbanBoard = {
      id: trab,
      category: 'trabalho',
      at,
      columns: [
        { id: 'afazer', name: 'A fazer', icon: 'circulo', color: 'cinza', finishes: false },
        { id: 'feito', name: 'Feito', icon: 'check', color: 'verde', finishes: true },
      ],
      cards: [{ note: 'nabre', column: 'afazer', importance: null, at }],
    };
    kanban.state.set({ boards: [quadro], removed: {}, legacy: [] });
    soLe('nabre');
    const antes = store.get('nabre')!;
    expect(reader.escrever(antes, 'kanban')).toBeTrue();
    await settle();
    for (let i = 0; i < 80 && !folha()?.querySelector('app-kanban-props .imp'); i++) {
      await wait(50);
      fixture.detectChanges();
    }
    await settle();
    expect(etq('kanban').getAttribute('aria-pressed')).toBe('true');
    Array.from(folha()!.querySelectorAll<HTMLButtonElement>('app-kanban-props .imp')).find((b) => b.textContent!.trim() === 'Importante')!.click();
    await settle();
    q<HTMLButtonElement>('.pe-salvar')!.click();
    for (let i = 0; i < 8; i++) await settle();
    expect(kanban.get(trab)!.cards.find((c) => c.note === 'nabre')!.importance).toBe('importante');
    expect(store.get('nabre')).toBe(antes);
    expect(salvas.length).toBe(1);
    expect(salvas[0].onlyPlace).toBeTrue();
  });

  it('sem grupo, a folha dos Flashcards leva a Grupo e tags na leitura, e não à aba Anotação que não tem', async () => {
    store.add(note('nlua', 'Lua', { category: undefined }));
    soLe('nlua');
    expect(reader.escrever(store.get('nlua')!, 'flashcard')).toBeTrue();
    await settle();
    const lado = await folhaDaCarta();
    expect(lado.querySelector('.sem-grupo')!.textContent).toContain('em Grupo e tags, na leitura da anotação');
    expect(lado.querySelector('.sem-grupo')!.textContent).not.toContain('aba Anotação');
  });

  it('Cancelar sem mudar nada sai sem perguntar, e nada se grava', async () => {
    store.add(note('nsol', 'Sol', { category: 'Estudos' }));
    soLe('nsol');
    const antes = store.get('nsol')!;
    // (pedida a Cartolina, que é da anotação, a folha não abre: o trilho não a tem)
    expect(reader.escrever(antes, 'cartolina')).toBeTrue();
    await settle();
    expect(q('.foot.escrevendo')).not.toBeNull();
    expect(folha()?.hidden ?? true).withContext('a folha não aparece').toBeTrue();
    expect(etq('anotacao').getAttribute('aria-pressed')).toBe('true');
    await settle();
    q<HTMLButtonElement>('.pe-cancelar')!.click();
    await settle();
    expect(asked).toEqual([]);
    expect(q('.foot.escrevendo')).toBeNull();
    expect(store.get('nsol')).toBe(antes);
    expect(salvas).toEqual([]);
  });
});
