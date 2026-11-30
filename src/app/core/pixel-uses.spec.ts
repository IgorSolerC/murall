import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Toasts } from '../ui/toast';
import { PixelUsesOffer } from '../ui/pixel-uses-offer';
import { artDoc } from './aseprite/pixel-doc';
import { newFreeBoard, sanitizeNode } from './free-board';
import { FreeBoardStore } from './free-board-store';
import { FreeBoardSync } from './free-board-sync';
import { PixelFiles } from './pixel-files';
import { PixelGallery } from './pixel-gallery-store';
import { PixelUpgrade } from './pixel-upgrade';
import { PixelUses, artKey } from './pixel-uses';
import { readPixelArt } from './pixel-art';
import { sanitizeReview } from './review';
import { ReviewStore } from './review-store';
import { SharedEntry, SharedStore } from './shared-store';
import { ViewTransitions } from './view-transitions';

/** "Atualizar nelas": a obra salva na galeria oferece trocar o desenho nas anotações que mostram o de antes. */

describe('os usos de uma obra da galeria', () => {
  let store: ReviewStore;
  let files: PixelFiles;
  let gallery: PixelGallery;
  let boards: FreeBoardStore;
  let toasts: Toasts;

  const OLD = ['4x2', '1234/4321', 'pastel'];
  const NEW = ['4x2', '1111/2222', 'pastel'];
  const save = async (args: string[]) => (await files.save(artDoc(readPixelArt(args)))).src;
  const note = (id: string, text: string, extra: Record<string, unknown> = {}) =>
    sanitizeReview({ id, kind: 'anotacoes', game: { name: id, source: 'manual' }, text, completedAt: '2026-11-20', createdAt: '2026-11-20T10:00:00.000Z', updatedAt: '2026-11-20T10:00:00.000Z', ...extra })!;
  const until = async (ok: () => boolean) => {
    for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
    expect(ok()).toBeTrue();
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: ViewTransitions, useValue: { run: (f: () => void) => f() } }] });
    store = TestBed.inject(ReviewStore);
    files = TestBed.inject(PixelFiles);
    gallery = TestBed.inject(PixelGallery);
    boards = TestBed.inject(FreeBoardStore);
    toasts = TestBed.inject(Toasts);
  });
  afterEach(async () => {
    for (const b of boards.boards()) await boards.remove(b.id);
    localStorage.clear();
  });

  it('troca só o desenho: o jeito, a legenda, o tamanho e o card em volta ficam; o bloco de código e os outros também', async () => {
    const [a, b, other] = [await save(OLD), await save(NEW), await save(['2x2', '12/21', 'pastel'])];
    const text = ['antes', `> {{pixel: ${a} | lego | Meu gato | grande}}`, `{{pixel: ${other}}}`, '```', `{{pixel: ${a}}}`, '```', 'depois'].join('\n');
    store.reviews.set([note('nota1', text), note('nota2', 'nada')]);
    const list = (await TestBed.inject(PixelUses).find([a]))!;
    expect(list.count).toBe(1);
    const { done, undo } = await list.swap(b);
    expect(done).toBe(1);
    expect(store.get('nota1')!.text).toBe(text.replace(`> {{pixel: ${a}`, `> {{pixel: ${b}`));
    expect(store.get('nota1')!.updatedAt > '2026-11-20T10:00:00.000Z').toBeTrue();
    expect(store.get('nota2')!.updatedAt).toBe('2026-11-20T10:00:00.000Z');
    // quem escreveu mais na nota depois não perde o que escreveu ao desfazer
    store.reviews.update((l) => l.map((r) => (r.id === 'nota1' ? { ...r, text: r.text + '\nmais' } : r)));
    await undo();
    expect(store.get('nota1')!.text).toBe(text + '\nmais');
  });

  it('acha também o desenho escrito por extenso e o guardado noutro arquivo, quando são iguais ponto a ponto', async () => {
    const a = await save(OLD);
    const b = await save(NEW);
    // o mesmo desenho, com as cores noutros números, num arquivo à parte
    const twin = await save(['4x2', '1234/4321', 'pastel', '1=#000000']);
    store.reviews.set([note('porextenso', '{{pixel: 4x2 | 1234/4321 | pastel | lego | Gato}}\r\nfim'), note('outro', '{{pixel: 4x2 | 1234/4322 | pastel}}'), note('arquivo', `{{pixel: ${twin}}}`)]);
    const uses = TestBed.inject(PixelUses);
    const list = (await uses.find([a]))!;
    const { done, undo } = await list.swap(b);
    expect(store.get('porextenso')!.text).toBe(`{{pixel: ${b} | lego | Gato}}\r\nfim`);
    expect(store.get('outro')!.text).toContain('1234/4322');
    expect(done).toBe(list.count);
    await undo();
    expect(store.get('porextenso')!.text).toContain('1234/4321');
    // e a galeria não chama de novo o que já tem
    const found = ['4x2', '1234/4321', 'pastel'];
    const p = gallery.create({ art: [a], title: 'Gato' })!;
    expect((await uses.known([found, ['4x2', '1111/1111', 'pastel']], [p])).has(artKey(found))).toBeTrue();
    expect((await uses.known([['4x2', '1111/1111', 'pastel']], [p])).size).toBe(0);
  });

  it('a compartilhada de quem só lê e o canvas de quem só lê ficam de fora', async () => {
    const a = await save(OLD);
    const b = await save(NEW);
    const text = `{{pixel: ${a}}}`;
    const entry = (id: string, papel: string) => [id, { id, papel, grupo: null, membros: [], view: note(id, text) } as unknown as SharedEntry] as const;
    store.reviews.set([note('minha', text)]);
    store.setShared([note('leio', text), note('edito', text)]);
    TestBed.inject(SharedStore).entries.set(new Map([entry('leio', 'leitor'), entry('edito', 'editor')]));
    const withPixel = (nome: string) => {
      const q = newFreeBoard(nome, 'Trabalho', '2026-11-20T10:00:00.000Z')!;
      return { ...q, n: [sanitizeNode({ i: 'aaaaaaaa', t: 'w', x: 0, y: 0, w: 200, h: 200, src: text })!] };
    };
    const mine = await boards.save(withPixel('Meu'));
    const theirs = await boards.save(withPixel('Dela'));
    TestBed.inject(FreeBoardSync).shared.set(new Map([[theirs.id, { papel: 'leitor', dono: { codigo: 'ABCD-1234', nome: 'Ana' }, grupo: null }]]));
    const saved: string[] = [];
    const sink = TestBed.inject(SharedStore);
    spyOn(sink, 'save').and.callFake((r) => void saved.push(`${r.id} ${r.text}`));
    const list = (await TestBed.inject(PixelUses).find([a]))!;
    expect(list.count).toBe(3);
    const { undo } = await list.swap(b);
    expect(saved).toEqual([`edito {{pixel: ${b}}}`]);
    expect(store.get('minha')!.text).toBe(`{{pixel: ${b}}}`);
    expect(store.get('leio')!.text).toBe(text);
    const src = (id: string) => boards.get(id)!.n.map((n) => n['src' as never] as unknown);
    expect(src(mine.id)).toEqual([`{{pixel: ${b}}}`]);
    expect(src(theirs.id)).toEqual([text]);
    await undo();
    expect(src(mine.id)).toEqual([text]);
    expect(store.get('minha')!.text).toBe(text);
  });

  it('o aviso: só muda no Atualizar nelas, o Desfazer volta e oferece de novo, e o da galeria continua', async () => {
    const a = await save(OLD);
    const b = await save(NEW);
    store.reviews.set([note('nota1', `{{pixel: ${a}}}`), note('nota2', `{{pixel: ${a} | lego}}`)]);
    const before = gallery.create({ art: [a], title: 'Gato' })!;
    const undo = gallery.update(before.id, { art: [b] })!;
    await TestBed.inject(PixelUsesOffer).saved('“Gato” mudou na galeria', before, undo);
    const offer = toasts.current()!;
    expect(offer.text).toBe('“Gato” mudou na galeria. Está em 2 anotações.');
    expect([offer.action!.label, offer.also!.label]).toEqual(['Atualizar nelas', 'Desfazer']);
    expect(store.get('nota1')!.text).toContain(a);
    offer.action!.run();
    await until(() => toasts.current()!.text === '2 anotações atualizadas');
    expect(store.get('nota2')!.text).toBe(`{{pixel: ${b} | lego}}`);
    toasts.current()!.action!.run();
    await until(() => toasts.current()!.text === offer.text);
    expect(store.get('nota2')!.text).toBe(`{{pixel: ${a} | lego}}`);
    toasts.current()!.also!.run();
    expect(gallery.get(before.id)!.art).toEqual([a]);
  });

  it('não oferece quando nada usa, quando só o nome mudou, quando outra obra igual continua e quando o aviso já saiu', async () => {
    const a = await save(OLD);
    const b = await save(NEW);
    const offer = TestBed.inject(PixelUsesOffer);
    const p = gallery.create({ art: [a], title: 'Gato' })!;
    let undo = gallery.update(p.id, { art: [b] })!;
    await offer.saved('mudou', p, undo);
    expect(toasts.current()!.also).toBeUndefined();
    undo();
    store.reviews.set([note('nota1', `{{pixel: ${a}}}`)]);
    undo = gallery.update(p.id, { title: 'Gata', art: [a, 'lego'] })!;
    await offer.saved('mudou', p, undo);
    expect(toasts.current()!.also).toBeUndefined();
    undo();
    // o aviso dispensado enquanto procurava não volta sozinho
    undo = gallery.update(p.id, { art: [b] })!;
    const searching = offer.saved('mudou', p, undo);
    toasts.dismiss();
    await searching;
    expect(toasts.current()).toBeNull();
    undo();
    // a cópia muda; as anotações mostram a obra de antes
    const copy = gallery.create({ art: [a], title: 'Gato (cópia)' })!;
    undo = gallery.update(copy.id, { art: [b] })!;
    await offer.saved('mudou', copy, undo);
    expect(toasts.current()!.also).toBeUndefined();
    // uma anotação só: o botão no singular
    gallery.remove([p.id]);
    await offer.saved('mudou', copy, undo);
    expect(toasts.current()!.action!.label).toBe('Atualizar nela');
  });

  it('o texto com fim de linha do Windows também vira arquivo ao abrir para editar', async () => {
    const out = await TestBed.inject(PixelUpgrade).text('um\r\n{{pixel: 2x2 | 12/21 | pastel}}\r\ndois');
    expect(out).toMatch(/^um\r\n\{\{pixel: murall:\/\/pixel\/[\w-]{22}\}\}\r\ndois$/);
  });
});
