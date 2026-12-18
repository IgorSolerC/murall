import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideLocationMocks } from '@angular/common/testing';
import { provideRouter } from '@angular/router';
import { CloudAccount } from '../core/cloud-account';
import { LeftOut } from '../core/left-out';
import { Mural } from '../core/mural';
import { NoteBulk } from '../core/note-bulk';
import { NOTE_FILE_MAX } from '../core/note-files';
import { NoteImport } from '../core/note-import';
import { Review, TEXT_MAX, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { Settings } from '../core/settings';
import { noteFrom, sharedContent } from '../core/shared-notes';
import { SharedGroupsStore } from '../core/shared-groups-store';
import { ViewTransitions } from '../core/view-transitions';
import { WallView } from '../core/wall-view';
import { Confirm } from '../ui/confirm';
import { Toasts } from '../ui/toast';
import { WallPage } from './wall-page';
import { expectVazioPadrao } from '../testing/vazio.spec';

/** Soltar .txt e .md do computador no mural de anotações (PLANO-SOLTAR-NOTAS.md). */
describe('soltar textos do computador no mural de anotações', () => {
  let el: HTMLElement;
  const note = (id: string, name: string, category: string | null, folder?: string) =>
    sanitizeReview({ id, kind: 'anotacoes', game: { name, coverUrl: null, source: 'manual' }, category, ...(folder ? { folder } : {}), text: 'x', completedAt: '2026-11-20', createdAt: '2026-11-20T10:00:00.000Z', updatedAt: '2026-11-20T10:00:00.000Z' })!;
  const store = () => TestBed.inject(ReviewStore);
  const view = () => TestBed.inject(WallView);
  const toast = () => TestBed.inject(Toasts).current();
  const named = (name: string): Review | undefined => store().notes().find((n) => n.game.name === name);
  const tip = () => el.querySelector<HTMLElement>('.arrasto-dica')?.textContent ?? null;
  const txt = (name: string, text = 'oi', type = name.endsWith('.txt') ? 'text/plain' : '') => new File([text], name, { type });

  async function settle(n = 4): Promise<void> {
    for (let i = 0; i < n; i++) {
      await new Promise((r) => setTimeout(r, 16));
      TestBed.tick();
    }
  }
  async function until(ok: () => boolean): Promise<void> {
    for (let i = 0; i < 80 && !ok(); i++) await settle(1);
    expect(ok()).toBeTrue();
  }
  function drag(type: string, target: Element, files: File[]): DragEvent {
    const data = new DataTransfer();
    for (const f of files) data.items.add(f);
    const r = target.getBoundingClientRect();
    const e = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data, clientX: r.left + 10, clientY: r.top + 10 });
    target.dispatchEvent(e);
    return e;
  }
  async function mount({ notes, tab = 'c:estudos', kind = 'anotacoes' as 'anotacoes' | 'jogos' }: { notes?: Review[]; tab?: string; kind?: 'anotacoes' | 'jogos' } = {}): Promise<void> {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([]), provideLocationMocks(), { provide: ViewTransitions, useValue: { run: (c: () => void) => c() } }],
    });
    TestBed.inject(Mural).kind.set(kind);
    TestBed.inject(Settings).setNotesConfig({ folders: [{ id: 'phist000001', name: 'História', group: 'estudos', parent: null }] });
    store().reviews.set(notes ?? [note('nb000001', 'Revolução', 'Estudos'), note('nb000003', 'Guerra Fria', 'Estudos', 'phist000001'), note('nb000004', 'Daily', 'Trabalho'), note('nb000005', 'Solta', null)]);
    const fixture = TestBed.createComponent(WallPage);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    await fixture.whenStable();
    view().setNoteTab(tab);
    window.scrollTo(0, 0);
    await settle();
  }

  afterEach(() => {
    el?.remove();
    TestBed.inject(Toasts).dismiss();
    localStorage.clear();
  });

  it('a parede acende, a etiqueta diz o grupo, e soltar prega com o nome do arquivo, o texto e as tags; o Desfazer tira', async () => {
    await mount();
    const wall = el.querySelector('.wall')!;
    const files = [txt('Segunda guerra.md', '---\ntags: [prova]\n---\n# Segunda guerra\n\nComeçou em 1939'), txt('Ideias.txt', 'uma\r\nduas')];
    expect(drag('dragover', wall, files).defaultPrevented).toBeTrue();
    expect(wall.hasAttribute('data-alvo')).toBeTrue();
    expect(tip()).toBe('Pregar 2 textos em Estudos');
    drag('drop', wall, files);
    expect(tip()).toBeNull();
    await until(() => !!toast());
    const a = named('Segunda guerra')!;
    expect([a.text, a.tags, a.category, a.folder]).toEqual(['Começou em 1939', ['prova'], 'Estudos', undefined]);
    expect(named('Ideias')!.text).toBe('uma\nduas');
    expect(toast()!.text).toBe('2 anotações pregadas em Estudos.');
    // a primeira da lista é a mais nova
    expect(a.createdAt > named('Ideias')!.createdAt).toBeTrue();
    expect(a.stock).not.toBe(named('Ideias')!.stock);
    toast()!.action!.run();
    await until(() => !named('Segunda guerra') && !named('Ideias'));
  });

  it('numa pasta, ela guarda e a parede entra nela; na aba de outro grupo, vai para ele e a aba abre', async () => {
    await mount();
    const card = el.querySelector('app-folder-card[data-pasta="phist000001"]')!;
    drag('dragover', card, [txt('a.txt')]);
    expect(card.hasAttribute('data-alvo')).toBeTrue();
    expect(tip()).toBe('Pregar o texto em História');
    drag('drop', card, [txt('a.txt')]);
    await until(() => !!named('a'));
    expect([named('a')!.category, named('a')!.folder]).toEqual(['Estudos', 'phist000001']);
    expect(view().openFolder()).toBe('phist000001');
    await settle();
    const tab = el.querySelector('app-note-tabs .abas:not(.medida) .aba[data-aba="c:trabalho"]')!;
    drag('dragover', tab, [txt('b.md')]);
    expect(tip()).toBe('Pregar o texto em Trabalho');
    drag('drop', tab, [txt('b.md')]);
    await until(() => !!named('b'));
    expect([named('b')!.category, named('b')!.folder]).toEqual(['Trabalho', undefined]);
    expect(view().activeTab()).toBe('c:trabalho');
  });

  it('parar em cima de uma aba abre o grupo', async () => {
    await mount();
    drag('dragover', el.querySelector('app-note-tabs .aba[data-aba="c:trabalho"]')!, [txt('b.md')]);
    await new Promise((r) => setTimeout(r, 900));
    expect(view().activeTab()).toBe('c:trabalho');
  });

  it('no Tudo, sem grupo; no mural vazio, no cartaz, com o botão de trazer', async () => {
    await mount({ tab: '' });
    const wall = el.querySelector('.wall')!;
    drag('dragover', wall, [txt('a.txt')]);
    expect(tip()).toBe('Pregar o texto no mural, sem grupo');
    el.remove();
    TestBed.resetTestingModule();
    await mount({ notes: [], tab: '' });
    const card = el.querySelector('app-empty-state .vazio-cartao')!;
    expectVazioPadrao(el);
    expect(card.textContent).toContain('Trazer .txt ou .md');
    expect(card.querySelector('.principal')!.textContent).toContain('Pregar a primeira anotação');
    drag('dragover', card, [txt('a.txt')]);
    expect(tip()).toBe('Pregar o texto no mural');
    drag('drop', card, [txt('a.txt')]);
    await until(() => !!named('a'));
    expect(named('a')!.category ?? null).toBeNull();
  });

  it('o que não é texto: a etiqueta diz e nada entra; misturado, o aviso conta e o "Ver quais" mostra', async () => {
    await mount();
    const wall = el.querySelector('.wall')!;
    const png = new File(['x'], 'foto.png', { type: 'image/png' });
    const e = drag('dragover', wall, [png]);
    expect([e.defaultPrevented, e.dataTransfer!.dropEffect, tip(), wall.hasAttribute('data-alvo')]).toEqual([true, 'none', 'Aqui entram .txt e .md', false]);
    drag('drop', wall, [png]);
    await settle();
    expect(toast()!.text).toBe('Isso não é um texto: traga um .txt ou .md.');
    drag('drop', wall, [png, txt('a.txt'), new File([new Uint8Array([1, 0, 2])], 'bin.txt'), new File(['x'.repeat(NOTE_FILE_MAX + 1)], 'log.txt')]);
    await until(() => !!named('a') && toast()?.text.startsWith('“a”') === true);
    expect(toast()!.text).toBe('“a” pregada em Estudos (1 não é .txt nem .md, 1 não abriu e 1 é grande demais).');
    toast()!.also!.run();
    expect(TestBed.inject(LeftOut).opened()!.left.map((l) => [l.name, l.why])).toEqual([['foto.png', 'nao-texto'], ['bin.txt', 'nao-abriu'], ['log.txt', 'grande']]);
    // a folha mora na raiz do app (o aviso segue a pessoa para outras páginas)
    expect(TestBed.inject(LeftOut).opened()!.reasons.length).toBe(4);
  });

  it('o arquivo grande vira várias, na ordem', async () => {
    await mount();
    drag('drop', el.querySelector('.wall')!, [txt('Livro.txt', 'palavra '.repeat(TEXT_MAX / 8 + 5000))]);
    await until(() => !!toast());
    const parts = store().notes().filter((n) => n.game.name.startsWith('Livro ('));
    expect(parts.length).toBeGreaterThan(1);
    expect(toast()!.text).toBe(`1 arquivo virou ${parts.length} anotações em Estudos, porque passa de uma só.`);
    const order = view().visible().filter((n) => n.game.name.startsWith('Livro (')).map((n) => n.game.name);
    expect(order).toEqual(parts.map((_, i) => `Livro (${i + 1} de ${parts.length})`));
  });

  it('não vai para o Feed, e nasce como o grupo pede', async () => {
    await mount();
    TestBed.inject(Settings).setCategoryPrefs('Estudos', { audience: 'publicar' });
    TestBed.inject(Settings).setCategoryPrefs('Trabalho', { audience: 'privada' });
    drag('drop', el.querySelector('.wall')!, [txt('a.txt')]);
    await until(() => !!named('a'));
    expect([!!named('a')!.private, !!named('a')!.quiet]).toEqual([false, true]);
    drag('drop', el.querySelector('app-note-tabs .aba[data-aba="c:trabalho"]')!, [txt('b.txt')]);
    await until(() => !!named('b'));
    expect(!!named('b')!.private).toBeTrue();
  });

  it('duas levas seguidas: o aviso da segunda não conta a primeira', async () => {
    await mount();
    const bring = TestBed.inject(NoteImport);
    await bring.bring([txt('a.txt')], { category: 'Estudos', folder: null, where: 'em Estudos' });
    await bring.bring([txt('b.txt'), txt('c.txt')], { category: 'Trabalho', folder: null, where: 'em Trabalho' });
    expect(toast()!.text).toBe('2 anotações pregadas em Trabalho.');
  });

  it('o Desfazer deixa a que a pessoa já mudou', async () => {
    await mount();
    drag('drop', el.querySelector('.wall')!, [txt('a.txt'), txt('b.txt')]);
    await until(() => !!toast());
    const undo = toast()!.action!.run;
    store().update({ ...named('a')!, tags: ['arrumada'], updatedAt: new Date().toISOString() });
    undo();
    await until(() => !named('b'));
    expect(named('a')!.tags).toEqual(['arrumada']);
    await until(() => toast()?.text === '1 anotação ficou no mural: ela mudou depois de chegar.');
  });

  it('sem arrastar: o menu do nada e o da pasta abrem o seletor para o lugar certo', async () => {
    await mount();
    const input = el.querySelector<HTMLInputElement>('input[type=file]')!;
    const click = spyOn(input, 'click');
    const wall = el.querySelector<HTMLElement>('.wall')!;
    const pick = async (target: Element) => {
      const r = target.getBoundingClientRect();
      // o vão da parede no canto; a pasta, no meio dela
      const [x, y] = target === wall ? [r.right - 4, r.top + 20] : [r.left + r.width / 2, r.top + r.height / 2];
      target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 2, pointerType: 'mouse', clientX: x, clientY: y }));
      target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: x, clientY: y }));
      await settle(4);
      Array.from(document.querySelectorAll<HTMLButtonElement>('.menu-contexto:popover-open .escolha')).find((b) => b.textContent!.includes('Trazer textos'))!.click();
      await settle(2);
      const data = new DataTransfer();
      data.items.add(txt(`n${click.calls.count()}.txt`));
      input.files = data.files;
      input.dispatchEvent(new Event('change'));
    };
    await pick(wall);
    await until(() => !!named('n1'));
    expect(named('n1')!.folder).toBeUndefined();
    // (a página rola até a que chegou, e rolar fecha o menu)
    await settle(60);
    await pick(el.querySelector('app-folder-card[data-pasta="phist000001"] button')!);
    await until(() => !!named('n2'));
    expect(named('n2')!.folder).toBe('phist000001');
  });

  it('nas análises não se solta nada (e o navegador não abre o arquivo no lugar do site)', async () => {
    await mount({ kind: 'jogos', tab: '' });
    const e = drag('dragover', el, [txt('a.txt')]);
    expect([e.defaultPrevented, e.dataTransfer!.dropEffect, tip()]).toEqual([true, 'none', null]);
    expect(drag('drop', el, [txt('a.txt')]).defaultPrevented).toBeTrue();
    await settle();
    expect(named('a')).toBeUndefined();
  });

  it('a imagem da própria página arrastada não conta como arquivo, e o arrasto cancelado não prende o soltar', async () => {
    await mount();
    const wall = el.querySelector('.wall')!;
    wall.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true }));
    drag('dragover', wall, [txt('a.txt')]);
    expect(tip()).toBeNull();
    window.dispatchEvent(new PointerEvent('pointermove'));
    drag('dragover', wall, [txt('a.txt')]);
    expect(tip()).toBe('Pregar o texto em Estudos');
  });

  it('a pasta que saiu enquanto os arquivos eram lidos: as anotações ficam na raiz do grupo', async () => {
    await mount();
    await TestBed.inject(NoteImport).bring([txt('a.txt')], { category: 'Estudos', folder: 'pnaoexiste1', where: 'em X' });
    expect([named('a')!.category, named('a')!.folder]).toEqual(['Estudos', undefined]);
  });

  describe('num grupo compartilhado', () => {
    const me = { codigo: 'EU000001', nome: 'Eu' };
    const ana = { codigo: 'ANA00001', nome: 'Ana' };
    const group = (extra: object) => ({ id: 'g123456789', dono: ana, papel: 'editor', publico: false, membros: [{ ...me, papel: 'editor' }], ...extra });
    function share(extra: object = {}): jasmine.Spy {
      const groups = TestBed.inject(SharedGroupsStore);
      spyOn(groups, 'ofCategory').and.callFake((c) => (c === 'Estudos' ? (group(extra) as never) : undefined));
      TestBed.inject(CloudAccount).account.set(me as never);
      return spyOn(TestBed.inject(Confirm), 'ask').and.resolveTo(true);
    }

    it('pergunta uma vez para todas, com quem vai ver; voltar não traz nada', async () => {
      await mount();
      const ask = share();
      ask.and.resolveTo(false);
      drag('drop', el.querySelector('.wall')!, [txt('a.txt'), txt('b.txt')]);
      await until(() => ask.calls.count() === 1);
      expect(ask.calls.first().args[0].text).toBe('O grupo Estudos está compartilhado com Ana: Ana vai ver estas 2 anotações. Elas passam a ser do grupo, de Ana: se você sair dele, elas ficam lá.');
      await settle();
      expect(named('a')).toBeUndefined();
      ask.and.resolveTo(true);
      drag('drop', el.querySelector('.wall')!, [txt('a.txt')]);
      await until(() => !!named('a'));
      expect(ask.calls.count()).toBe(2);
    });

    it('no grupo público, a privada vira pública fora do Feed, com a pergunta dele', async () => {
      await mount();
      const ask = share({ publico: true });
      TestBed.inject(Settings).setCategoryPrefs('Estudos', { audience: 'privada' });
      drag('drop', el.querySelector('.wall')!, [txt('a.txt')]);
      await until(() => !!named('a'));
      expect(ask.calls.first().args[0].title).toBe('Pôr no grupo público Estudos?');
      expect([!!named('a')!.private, !!named('a')!.quiet]).toEqual([false, true]);
    });

    it('quem só lê não solta: a etiqueta diz, e nada entra', async () => {
      await mount();
      const ask = share({ papel: 'leitor' });
      const wall = el.querySelector('.wall')!;
      const e = drag('dragover', wall, [txt('a.txt')]);
      expect([tip(), e.dataTransfer!.dropEffect]).toEqual(['Em Estudos você só lê', 'none']);
      drag('drop', wall, [txt('a.txt')]);
      await until(() => !!toast());
      expect(toast()!.text).toContain('você só lê');
      expect(ask).not.toHaveBeenCalled();
      expect(named('a')).toBeUndefined();
    });

    it('a que foi e voltou da nuvem sem ninguém mexer ainda sai no Desfazer', async () => {
      await mount();
      share();
      drag('drop', el.querySelector('.wall')!, [txt('a.md', '---\ntags: [b, a]\n---\noi')]);
      await until(() => !!toast());
      const a = named('a')!;
      const back = noteFrom(JSON.parse(JSON.stringify(sharedContent(a, true))), a.id, true)!;
      store().reviews.update((l) => l.map((r) => (r.id === a.id ? { ...back, category: a.category, sharedBy: { codigo: 'ANA00001', nome: 'Ana' } } : r)));
      toast()!.action!.run();
      await until(() => !named('a'));
    });

    it('o Desfazer tira também as que já subiram, num pedido só para a nuvem', async () => {
      await mount();
      share();
      const bulk = TestBed.inject(NoteBulk);
      drag('drop', el.querySelector('.wall')!, [txt('a.txt'), txt('b.txt')]);
      await until(() => !!toast());
      const a = named('a')!;
      const b = named('b')!;
      const gone: string[][] = [];
      spyOn(bulk, 'plan').and.callFake((ids) => ({ own: [], forAll: [...ids], leave: [], held: [] }));
      spyOn(bulk, 'removeNow').and.callFake((p) => {
        gone.push([...p.forAll]);
        store().reviews.update((l) => l.filter((r) => !p.forAll.includes(r.id)));
        return { removed: 0, cloud: p.forAll.length, undo: () => undefined, sent: Promise.resolve({ returned: 0, why: null, waiting: false }) };
      });
      toast()!.action!.run();
      await until(() => gone.length === 1);
      expect(gone.map((g) => g.sort())).toEqual([[a.id, b.id].sort()]);
    });
  });
});
