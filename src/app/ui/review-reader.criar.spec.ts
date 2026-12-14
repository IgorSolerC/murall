import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { Review, isCanvas, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { Settings } from '../core/settings';
import { SHARED_AUTO, SharedEntry, SharedStore } from '../core/shared-store';
import { KanbanStore } from '../core/kanban-store';
import { NoteFolders } from '../core/note-folders';
import { Confirm, ConfirmOptions } from './confirm';
import { ReviewReader } from './review-reader';
import type { SavedEvent } from './review-editor';

/**
 * Criar na mesma tela (PLANO-EDITAR-NA-LEITURA.md, R7 e D8): a anotação nova se escreve na leitura, desde o começo. A
 * fita vazia com o cursor nela (ou com o nome do link, e o cursor no texto); o grupo e a pasta de onde se criou; sem nome,
 * o Salvar volta à fita; o Salvar diz Pregar; Cancelar volta à de onde veio, ou fecha, e larga o que se pediu para ela.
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

describe('Criar na mesma tela (ReviewReader, PLANO-EDITAR-NA-LEITURA.md, R7)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;
  let store: ReviewStore;
  let asked: { options: ConfirmOptions; answer: (yes: boolean) => void }[];
  let salvas: SavedEvent[];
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
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}) } },
      ],
    });
    asked = [];
    spyOn(TestBed.inject(Confirm), 'ask').and.callFake((options: ConfirmOptions) => new Promise<boolean>((answer) => asked.push({ options, answer })));
    fixture = TestBed.createComponent(ReviewReader);
    reader = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    store = TestBed.inject(ReviewStore);
    salvas = [];
    largadas = 0;
    reader.saved.subscribe((e) => salvas.push(e));
    reader.novaLargada.subscribe(() => largadas++);
    // (o grupo novo não pergunta pela tag)
    const s = TestBed.inject(Settings);
    s.askNoCategory.set(false);
    s.askNoTag.set(false);
  });

  afterEach(() => {
    el.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    localStorage.clear();
  });

  const dialog = () => el.querySelector<HTMLDialogElement>('dialog.reader')!;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => dialog().querySelector<T>(s);
  const fita = () => q<HTMLElement>('.capa-fita')!;
  const rascunho = (t: string) => (reader as unknown as { rascunho: { set(v: string): void } }).rascunho.set(t);

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null)));
    await wait(30);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function cria(o: Parameters<ReviewReader['criar']>[0] = {}): Promise<void> {
    reader.criar(o);
    await settle();
    for (let i = 0; i < 40 && !q('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
  }

  async function nome(n: string): Promise<void> {
    fita().textContent = n;
    fita().dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  }

  async function salvar(): Promise<void> {
    q<HTMLButtonElement>('.pe-salvar')!.click();
    for (let i = 0; i < 12; i++) await settle();
  }

  it('a nova abre escrevendo, com a fita vazia e o cursor nela; o grupo e a pasta de onde se criou já vêm escolhidos', async () => {
    const folders = TestBed.inject(NoteFolders);
    const pasta = folders.create('Receitas', null, 'Pães')!.id;
    await cria({ category: 'Receitas', folder: pasta });
    expect(dialog().open).toBeTrue();
    expect(q('.texto-no-lugar')).withContext('escrevendo').not.toBeNull();
    expect(fita().textContent!.trim()).toBe('');
    expect(document.activeElement).withContext('o cursor na fita').toBe(fita());
    const linha = q('.linha-da-nota, app-linha-da-nota')!.textContent!;
    expect(linha).toContain('Receitas');
    expect(linha).toContain('Pães');
    expect(q('.foot.escrevendo app-more-menu')).withContext('a nova não tem o Mais (nada a finalizar nem apagar)').toBeNull();
    expect(q('.pe-salvar')!.textContent).toContain('Pregar só pra mim');
    expect(store.reviews().length).withContext('nada no mural antes do Pregar').toBe(0);
  });

  it('sem nome, o Pregar volta à fita e não grava; com o nome e o texto, a nova vai ao mural e a leitura fecha (o mural à mão)', async () => {
    await cria({ category: 'Receitas' });
    rascunho('Farinha, água e sal.');
    await salvar();
    expect(store.reviews().length).toBe(0);
    expect(document.activeElement).toBe(fita());
    await nome('Pão de casa');
    await salvar();
    const [nova] = store.notes();
    expect(nova).withContext('pregada').toBeDefined();
    expect(nova.game.name).toBe('Pão de casa');
    expect(nova.category).toBe('Receitas');
    expect(nova.text).toBe('Farinha, água e sal.');
    expect(nova.private).withContext('a anotação nasce privada, como no editor').toBeTrue();
    expect(salvas).toEqual([jasmine.objectContaining({ id: nova.id, isNew: true })]);
    // como o editor de sempre (o dono, 14/dez): salvou a nova, a leitura fecha e o mural fica à mão
    expect(dialog().open).withContext('a leitura fechou').toBeFalse();
    expect(largadas).toBe(0);
  });

  it('a nova de um link: pregar volta à anotação de onde veio, com a nova no mural', async () => {
    store.add(note('orig2', 'Pão', { category: 'Receitas' }));
    reader.open(store.get('orig2')!);
    await settle();
    await cria({ title: 'Fermento natural', category: 'Receitas', from: store.get('orig2')! });
    await salvar();
    expect(store.notes().some((n) => n.game.name === 'Fermento natural')).toBeTrue();
    expect(dialog().open).toBeTrue();
    expect(q('.texto-no-lugar')).toBeNull();
    expect(q('#leitura-titulo')!.textContent).withContext('de volta à de origem').toContain('Pão');
  });

  it('pública, com a nuvem: a setinha ao lado do Pregar prega sem publicar no Feed, como no editor de sempre', async () => {
    (TestBed.inject(Cloud).config as unknown as { set(v: unknown): void }).set({ api: 'https://api.teste', googleClientId: 'x' });
    await cria({ category: 'Receitas' });
    await nome('Pão de queijo');
    (reader as unknown as { nota: { pickVisibility(v: string): void } }).nota.pickVisibility('publica');
    await settle();
    for (let i = 0; i < 40 && !q('app-feed-menu .seta'); i++) await settle();
    const seta = q<HTMLButtonElement>('app-feed-menu .seta')!;
    expect(seta).withContext('a setinha').not.toBeNull();
    // colada ao Pregar, na mesma altura
    const pregar = q('.pe-salvar')!.getBoundingClientRect();
    const s = seta.getBoundingClientRect();
    expect(Math.abs(s.top - pregar.top)).toBeLessThan(1.5);
    expect(s.left - pregar.right).toBeLessThan(4);
    seta.click();
    await settle();
    // o menu do Mais (o feltro), não o bilhete de papel do editor de sempre (pedido do dono em 14/dez)
    expect(q('app-feed-menu .bilhete')).withContext('sem o bilhete').toBeNull();
    const menu = q('app-feed-menu .menu-contexto')!;
    expect(menu.matches(':popover-open')).withContext('o menu aberto').toBeTrue();
    expect(seta.getAttribute('aria-expanded')).toBe('true');
    expect(seta.getAttribute('aria-controls')).toBe(menu.id);
    const item = menu.querySelector<HTMLButtonElement>('[role="menuitem"]')!;
    expect(item.textContent).toContain('Pregar sem publicar no Feed');
    item.click();
    for (let i = 0; i < 12; i++) await settle();
    const [nova] = store.notes();
    expect(nova.private).toBeFalsy();
    expect(nova.quiet).withContext('fora do Feed').toBeTrue();
  });

  it('na leitura escura, o menu da setinha abre no feltro grafite, como o Mais', async () => {
    (TestBed.inject(Cloud).config as unknown as { set(v: unknown): void }).set({ api: 'https://api.teste', googleClientId: 'x' });
    TestBed.inject(Settings).readerDark.set(true);
    await cria({ category: 'Receitas' });
    await nome('Pão de queijo');
    (reader as unknown as { nota: { pickVisibility(v: string): void } }).nota.pickVisibility('publica');
    await settle();
    for (let i = 0; i < 40 && !q('app-feed-menu .seta'); i++) await settle();
    const escura = !!q('.leitura-escura');
    q<HTMLButtonElement>('app-feed-menu .seta')!.click();
    await settle();
    const menu = q('app-feed-menu .menu-contexto')!;
    expect(escura).withContext('a leitura escura').toBeTrue();
    expect(menu.classList.contains('escuro')).withContext('o feltro grafite').toBeTrue();
    // o Esc fecha só o menu, não a escrita
    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await settle();
    expect(menu.matches(':popover-open')).toBeFalse();
    expect(q('.foot.escrevendo')).not.toBeNull();
  });

  it('o link para uma que não existe: o nome já vem na fita, o grupo da de origem, e Cancelar volta a ela sem perguntar', async () => {
    store.add(note('orig', 'Pão', { category: 'Receitas' }));
    reader.open(store.get('orig')!);
    await settle();
    await cria({ title: 'Fermento natural', category: 'Receitas', from: store.get('orig')! });
    expect(fita().textContent!.trim()).toBe('Fermento natural');
    expect(q('.foot.escrevendo')).not.toBeNull();
    q<HTMLButtonElement>('.pe-cancelar')!.click();
    await settle();
    expect(asked.length).toBe(0);
    expect(q('#leitura-titulo')!.textContent).withContext('de volta à de origem').toContain('Pão');
    expect(store.reviews().length).toBe(1);
    expect(largadas).withContext('o que se pediu para a nova sai').toBe(1);
  });

  it('Cancelar a nova com o texto escrito pergunta; descartando, a leitura fecha e nada fica no mural', async () => {
    await cria({ category: 'Receitas' });
    rascunho('Um começo.');
    q<HTMLButtonElement>('.pe-cancelar')!.click();
    await settle();
    expect(asked.map((a) => a.options.confirm)).toEqual(['Descartar']);
    asked[0].answer(true);
    await settle();
    expect(dialog().open).toBeFalse();
    expect(store.reviews().length).toBe(0);
    expect(largadas).toBe(1);
  });

  it('escolhida pública, o Salvar diz "Pregar no mural"', async () => {
    await cria({ category: 'Receitas' });
    (reader as unknown as { nota: { pickVisibility(v: string): void } }).nota.pickVisibility('publica');
    await settle();
    expect(q('.pe-salvar')!.textContent).toContain('Pregar no mural');
  });

  // ===== O Editar de fora da leitura (R11) =====

  it('o Editar de fora (o menu da ficha, o quadro) abre a anotação já escrevendo, com a parte pedida ao lado', async () => {
    store.add(note('fora1', 'Pão', { category: 'Receitas' }));
    expect(reader.escrever(store.get('fora1')!, 'kanban')).toBeTrue();
    await settle();
    for (let i = 0; i < 60 && !q('aside.escrita-lado app-escrita-lado .parte:not([hidden])'); i++) {
      await wait(50);
      fixture.detectChanges();
    }
    await settle();
    expect(q('.texto-no-lugar')).withContext('escrevendo no lugar').not.toBeNull();
    expect(q('.trilho-escrita [data-trilho="kanban"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(fita().textContent!.trim()).toBe('Pão');
  });

  it('o canvas e a compartilhada que só se lê não se escrevem aqui: quem usa abre o editor de sempre', async () => {
    const canvas = { ...note('tela1', 'Mapa', { category: 'Viagem' }), canvas: { board: 'q1' } } as unknown as Review;
    expect(isCanvas(canvas)).toBeTrue();
    expect(reader.escrever(canvas)).toBeFalse();
    store.add(note('leit1', 'Roteiro', { category: 'Viagem' }));
    spyOn(TestBed.inject(SharedStore), 'get').and.callFake((id: string) => (id === 'leit1' ? ({ id, papel: 'leitor' } as unknown as SharedEntry) : undefined));
    expect(reader.escrever(store.get('leit1')!)).toBeFalse();
    expect(dialog().open).toBeFalse();
  });

  it('a etapa do Kanban trocada antes de pregar é a que vale, não a da coluna de onde a nova foi pedida; e "Deixar de ser tarefa" vale', async () => {
    const kanban = TestBed.inject(KanbanStore);
    const quadro = kanban.boardFor('Receitas');
    const [primeira, segunda] = quadro.columns;
    const rascunhoDoKanban = () => (reader as unknown as { nota: { kanban: { column: { set(v: string | null): void } } } }).nota.kanban;
    kanban.pending.set({ board: quadro.id, column: primeira.id });
    await cria({ category: 'Receitas' });
    await nome('Pão de casa');
    rascunhoDoKanban().column.set(segunda.id);
    await salvar();
    expect(salvas.length).toBe(1);
    expect(kanban.pending()?.column).withContext('o pedido que o mural cumpre').toBe(segunda.id);
    expect(kanban.cardOf(salvas[0].id)).withContext('ela cai no quadro uma vez só, pelo pedido').toBeNull();

    kanban.pending.set({ board: quadro.id, column: primeira.id });
    await cria({ category: 'Receitas' });
    await nome('Bolo');
    rascunhoDoKanban().column.set(null);
    await salvar();
    expect(salvas.length).toBe(2);
    expect(kanban.pending()).withContext('fora do quadro').toBeNull();
  });
});
