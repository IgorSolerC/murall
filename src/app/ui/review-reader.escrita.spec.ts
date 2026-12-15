import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import type { EditorView } from 'prosemirror-view';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { NoteFolders } from '../core/note-folders';
import { Review, TEXT_MAX, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { Settings } from '../core/settings';
import { SHARED_AUTO, SharedEntry, SharedStore } from '../core/shared-store';
import { CheckedAnswer, CheckedOptions, Confirm, ConfirmOptions } from './confirm';
import { NotaRascunho } from './nota-rascunho';
import { ReviewReader } from './review-reader';
import { RichEditor } from './rich-editor';
import { Toasts } from './toast';

/**
 * A escrita da leitura, no geral (PLANO-TELA-UNICA-EM-TUDO.md, R3b): os casos de `review-editor` (o X que pergunta, o
 * limite do texto), `.save-key` (o Ctrl+S), `.remove` (o Apagar do Mais), `.defaults` (como a nova nasce, o link que cria
 * a anotação sem sair da escrita, a data que ainda vem) e `.scroll` (o painel do link sem cobrir o cursor) refeitos na
 * tela única.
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

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function note(id: string, name: string, extra: Partial<Review> = {}): Review {
  return sanitizeReview({
    id,
    kind: 'anotacoes',
    game: { name, coverUrl: null, source: 'manual' },
    scores: { final: 0 },
    status: 'finalizado',
    difficulty: 'nenhuma',
    verdict: null,
    stock: 'verde',
    text: 'Arroz',
    completedAt: '2026-10-01',
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    ...extra,
  })!;
}

describe('A escrita da leitura, no geral (ReviewReader, PLANO-TELA-UNICA-EM-TUDO.md, R3b)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;
  let store: ReviewStore;
  let settings: Settings;
  let asked: { options: ConfirmOptions; answer: (yes: boolean) => void }[];
  let checked: { options: CheckedOptions; answer: (a: CheckedAnswer) => void }[];
  let salvas: string[];

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SPEECH, useValue: null },
        provideRouter([]),
        { provide: LocalData, useClass: MemoryData },
        { provide: SHARED_AUTO, useValue: false },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: signal({ api: 'https://api.teste', googleClientId: 'x' }) } },
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}), refresh: async () => undefined } },
      ],
    });
    asked = [];
    checked = [];
    const confirm = TestBed.inject(Confirm);
    spyOn(confirm, 'ask').and.callFake((options: ConfirmOptions) => new Promise<boolean>((answer) => asked.push({ options, answer })));
    spyOn(confirm, 'askChecked').and.callFake((options: CheckedOptions) => new Promise<CheckedAnswer>((answer) => checked.push({ options, answer })));
    settings = TestBed.inject(Settings);
    settings.askNoCategory.set(false);
    settings.askNoTag.set(false);
    settings.setCategoryPrefs('Roadmap site', { audience: 'visivel' });
    settings.setCategoryPrefs('Viagens!', { audience: 'publicar' });
    store = TestBed.inject(ReviewStore);
    fixture = TestBed.createComponent(ReviewReader);
    reader = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    fixture.detectChanges();
    salvas = [];
    reader.saved.subscribe((e) => salvas.push(e.id));
  });

  afterEach(() => {
    el.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    el.remove();
    localStorage.clear();
  });

  const dialog = () => el.querySelector<HTMLDialogElement>('dialog.reader')!;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => dialog().querySelector<T>(s);
  const fita = () => q<HTMLElement>('.capa-fita')!;
  const nota = () => (reader as unknown as { nota: NotaRascunho }).nota;
  const rascunho = (t: string) => (reader as unknown as { rascunho: { set(v: string): void } }).rascunho.set(t);
  const escrevendo = () => !!q('.foot.escrevendo');
  const titled = (name: string) => store.notes().find((n) => n.game.name === name)!;

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null)));
    await wait(30);
    fixture.detectChanges();
    await fixture.whenStable();
  }
  async function ateOTexto(): Promise<void> {
    await settle();
    for (let i = 0; i < 60 && !q('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
  }
  async function cria(o: Parameters<ReviewReader['criar']>[0] = {}): Promise<void> {
    reader.criar(o);
    await ateOTexto();
  }
  async function edita(id: string): Promise<void> {
    reader.open(store.get(id)!);
    await settle();
    [...dialog().querySelectorAll<HTMLButtonElement>('.foot .btn-ink')].find((b) => b.textContent?.includes('Editar'))!.click();
    await ateOTexto();
  }
  async function nome(n: string): Promise<void> {
    fita().textContent = n;
    fita().dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  }
  async function salva(): Promise<void> {
    q<HTMLButtonElement>('.foot.escrevendo .pe-salvar')!.click();
    for (let i = 0; i < 10; i++) await settle();
  }
  const cancela = async () => {
    q<HTMLButtonElement>('.foot.escrevendo .pe-cancelar')!.click();
    await settle();
  };
  const quem = async () => {
    const etq = q<HTMLButtonElement>('app-linha-da-nota .etq[data-parte="quem"]')!;
    if (etq.getAttribute('aria-expanded') !== 'true') {
      etq.click();
      await settle();
    }
    const bloco = q<HTMLElement>('app-linha-da-nota .parte-solta .quem-ve')!;
    return {
      escolhida: Array.from(bloco.querySelectorAll<HTMLLabelElement>('label.quem')).find((l) => l.querySelector('input')!.checked)!.textContent!.trim(),
      dica: bloco.querySelector('.quem-dica')!.textContent!.replace(/\s+/g, ' ').trim(),
      escolhe: async (label: string) => {
        Array.from(bloco.querySelectorAll<HTMLLabelElement>('label.quem')).find((l) => l.textContent!.includes(label))!.querySelector('input')!.click();
        await settle();
      },
    };
  };
  const view = () => (fixture.debugElement.query(By.css('app-visual-editor')).componentInstance as { view: EditorView }).view;

  describe('o que mudou e não foi salvo (review-editor.spec)', () => {
    beforeEach(async () => {
      store.add(note('nmudou01', 'Mercado', { category: 'Casa', tags: ['x'] }));
      await edita('nmudou01');
      rascunho('Um texto que ainda não foi salvo.');
      await settle();
    });

    it('o Cancelar pergunta no cartão; um segundo com a pergunta aberta não faz outra; Descartar sai da escrita', async () => {
      await cancela();
      expect(asked.length).toBe(1);
      expect(asked[0].options.confirm).toBe('Descartar');
      expect(asked[0].options.cancel).toBe('Continuar');
      await cancela();
      dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
      await settle();
      expect(asked.length).withContext('nenhuma pergunta a mais').toBe(1);
      expect(escrevendo()).toBeTrue();
      asked[0].answer(true);
      for (let i = 0; i < 4; i++) await settle();
      expect(escrevendo()).toBeFalse();
      expect(store.get('nmudou01')!.text).toBe('Arroz');
    });

    it('"Continuar" deixa a escrita aberta, e o próximo Cancelar pergunta de novo', async () => {
      await cancela();
      asked[0].answer(false);
      for (let i = 0; i < 4; i++) await settle();
      expect(escrevendo()).toBeTrue();
      await cancela();
      expect(asked.length).toBe(2);
    });

    it('a folha fechada por fora (o Chrome num segundo Esc) abre de novo, escrevendo, com a pergunta', async () => {
      // o Chrome, num Esc repetido sem toque: um cancel que não se recusa, e o close à força
      dialog().dispatchEvent(new Event('cancel', { cancelable: false }));
      dialog().close();
      for (let i = 0; i < 4; i++) await settle();
      expect(dialog().open).withContext('a leitura volta').toBeTrue();
      expect(escrevendo()).withContext('com o que se escrevia').toBeTrue();
      expect(asked.length).toBe(1);
    });

    it('o texto acima do limite (vindo de um atalho) não salva e diz quanto tirar; no limite, salva', async () => {
      const avisos: string[] = [];
      spyOn(TestBed.inject(Toasts), 'show').and.callFake((t: string) => void avisos.push(t));
      rascunho('x'.repeat(TEXT_MAX + 10));
      await salva();
      expect(escrevendo()).toBeTrue();
      expect(avisos.at(-1)).toContain('Tire 10 para salvar');
      expect(store.get('nmudou01')!.text).toBe('Arroz');
      rascunho('x'.repeat(TEXT_MAX));
      await salva();
      expect(escrevendo()).toBeFalse();
      expect(store.get('nmudou01')!.text.length).toBe(TEXT_MAX);
    });
  });

  describe('o Ctrl+S (review-editor.save-key)', () => {
    const ctrlS = (alvo: Element) => {
      const e = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true });
      alvo.dispatchEvent(e);
      return e;
    };

    it('com o cursor na folha do Visual, salva o que acabou de ser escrito e volta a ler', async () => {
      store.add(note('n-mercado', 'Mercado', { category: 'Casa', tags: ['x'] }));
      await edita('n-mercado');
      const v = view();
      v.focus();
      v.dispatch(v.state.tr.insertText(' e feijão', v.state.doc.content.size - 1));
      await settle();
      expect(ctrlS(v.dom).defaultPrevented).toBeTrue();
      for (let i = 0; i < 8; i++) await settle();
      expect(escrevendo()).toBeFalse();
      expect(store.get('n-mercado')!.text).toBe('Arroz e feijão');
    });

    it('sem o nome, não salva e leva à fita, como o botão', async () => {
      await cria({ category: 'Casa' });
      view().focus();
      ctrlS(view().dom);
      for (let i = 0; i < 6; i++) await settle();
      expect(dialog().open).toBeTrue();
      expect(store.notes().length).toBe(0);
      expect(document.activeElement).toBe(fita());
    });

    it('o botão diz o atalho na dica e para o leitor de tela', async () => {
      await cria({ title: 'Uma anotação' });
      const b = q<HTMLButtonElement>('.foot.escrevendo .pe-salvar')!;
      expect(b.getAttribute('aria-keyshortcuts')).toBe('Control+S Meta+S');
      expect(b.title).toMatch(/^Pregar (no mural|só pra mim) \((Ctrl\+S|⌘S)\)$/);
    });
  });

  describe('o Apagar da escrita (review-editor.remove)', () => {
    const mais = async () => {
      q<HTMLButtonElement>('.foot.escrevendo app-more-menu button')!.click();
      await settle();
      return [...dialog().querySelectorAll<HTMLElement>('.foot.escrevendo app-more-menu [role="menuitem"]')];
    };

    it('a anotação no mural: "Apagar anotação" no Mais, em vermelho, por último', async () => {
      store.add(note('nmercado', 'Mercado'));
      await edita('nmercado');
      const itens = await mais();
      const apagar = itens.at(-1)!;
      expect(apagar.textContent!.replace(/\s+/g, ' ').trim()).toBe('Apagar anotação');
      expect(apagar.querySelector('lucide-icon')).not.toBeNull();
      const [r, g, bl] = getComputedStyle(apagar).color.match(/\d+/g)!.map(Number);
      expect(r).toBeGreaterThan(g + 60);
      expect(r).toBeGreaterThan(bl + 60);
    });

    it('a nova (ainda fora do mural) não tem o que apagar', async () => {
      await cria({ title: 'Ainda não pregada' });
      expect(q('.foot.escrevendo app-more-menu')).toBeNull();
    });

    it('a compartilhada de outra pessoa: "Sair da anotação"; a do dono com gente nela: "Apagar para todos"', async () => {
      store.add(note('ncomp001', 'Da Ana'));
      store.add(note('ncomp002', 'Minha'));
      const shared = TestBed.inject(SharedStore);
      const entries: Record<string, SharedEntry> = {
        ncomp001: { id: 'ncomp001', papel: 'editor', dono: { codigo: 'AAAA-1111', nome: 'Ana' }, membros: [{ codigo: 'BBBB-2222', nome: 'Bia', papel: 'editor' }], grupo: null, view: store.get('ncomp001') } as unknown as SharedEntry,
        ncomp002: { id: 'ncomp002', papel: 'dono', dono: { codigo: 'EEEE-0000', nome: 'Eu' }, membros: [{ codigo: 'BBBB-2222', nome: 'Bia', papel: 'editor' }, { codigo: 'CCCC-3333', nome: 'Cris', papel: 'leitor' }], grupo: null, view: store.get('ncomp002') } as unknown as SharedEntry,
      };
      const get = shared.get.bind(shared);
      spyOn(shared, 'get').and.callFake((id: string) => entries[id] ?? get(id));
      spyOn(shared, 'role').and.callFake((id: string) => entries[id]?.papel ?? null);
      await edita('ncomp001');
      expect((await mais()).at(-1)!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Sair da anotação');
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await cancela();
      await edita('ncomp002');
      expect((await mais()).at(-1)!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Apagar para todos');
    });
    // (tocar pede para apagar a quem usa, que pergunta; a leitura fecha só quando a ficha sai, sem perguntar pelo que
    // não foi salvo: review-reader.escrita-lado, "Apagar, escrevendo, pede como na leitura")
  });

  describe('como a nova nasce (review-editor.defaults)', () => {
    it('sem grupo, nasce como o mural: privada', async () => {
      await cria();
      expect((await quem()).escolhida).toBe('Privado');
    });

    it('num grupo como "Roadmap site", nasce Disponível: pública, fora do Feed', async () => {
      await cria({ category: 'Roadmap site' });
      const q1 = await quem();
      expect(q1.escolhida).toBe('Público');
      expect(q1.dica).toContain('fora do Feed');
      await nome('Próximos passos');
      await salva();
      const s = titled('Próximos passos');
      expect(s.private).toBeUndefined();
      expect(s.quiet).toBeTrue();
    });

    it('"Viagens!" nasce publicada: vai para o Feed', async () => {
      await cria({ category: 'Viagens!' });
      const q1 = await quem();
      expect(q1.escolhida).toBe('Público');
      expect(q1.dica).toContain('no Feed de quem segue você');
      await nome('Lisboa');
      await salva();
      const s = titled('Lisboa');
      expect(s.private).toBeUndefined();
      expect(s.quiet).toBeUndefined();
    });

    it('escolher o grupo muda como ela nasce, até a pessoa escolher à mão', async () => {
      await cria();
      nota().noteCategory.set('viagens!');
      await settle();
      expect((await quem()).escolhida).toBe('Público');
      nota().noteCategory.set('Receitas');
      await settle();
      expect((await quem()).escolhida).toBe('Privado');
      await (await quem()).escolhe('Público');
      nota().noteCategory.set('Roadmap site');
      await settle();
      nota().noteCategory.set('Receitas');
      await settle();
      expect((await quem()).escolhida).toBe('Público');
    });

    it('o mural inteiro pode nascer publicado; editar uma anotação não muda nada', async () => {
      settings.setNotesConfig({ audience: 'publicar' });
      await cria();
      expect((await quem()).escolhida).toBe('Público');
      await cancela();
      store.add(note('nantiga1', 'Antiga', { category: 'Viagens!', private: true }));
      await edita('nantiga1');
      expect((await quem()).escolhida).toBe('Privado');
    });

    it('a criada por um link dentro de outra fica no mesmo grupo dela, nasce como o grupo manda, e sair sem mexer não pergunta', async () => {
      store.add(note('nmae0001', 'Roteiro', { category: 'Viagens!', stock: 'lilas' }));
      reader.open(store.get('nmae0001')!);
      await settle();
      await cria({ title: 'Hotel', category: 'Viagens!', from: store.get('nmae0001')!, link: true });
      expect(nota().noteCategory()).toBe('Viagens!');
      expect((await quem()).escolhida).toBe('Público');
      await cancela();
      expect(asked).withContext('nada mudou: não pergunta').toEqual([]);
    });

    it('o grupo pode dispensar a pergunta da tag, ou pedir mesmo com o mural sem ela', async () => {
      settings.askNoTag.set(true);
      settings.setCategoryPrefs('Viagens!', { askTag: false });
      settings.setCategoryPrefs('Trabalho', { askTag: true });
      await cria({ category: 'Viagens!' });
      await nome('Sem tag 1');
      await salva();
      expect(checked.length).toBe(0);
      expect(titled('Sem tag 1')).toBeDefined();

      settings.askNoTag.set(false);
      await cria({ category: 'Trabalho' });
      await nome('Sem tag 2');
      await salva();
      expect(checked.length).toBe(1);
      expect(checked[0].options.title).toBe('Sem tag');
      checked[0].answer({ ok: true, checked: true });
      for (let i = 0; i < 6; i++) await settle();
      expect(settings.notesConfig().categories['trabalho']).toEqual({ askTag: false });
      expect(settings.askNoTag()).toBeFalse();
    });

    it('a anotação é salva com o dia que ainda vem, e volta à escrita com ele', async () => {
      await cria({ category: 'Viagens!' });
      await nome('Lista de compras do aniversário');
      const n = nota();
      n.dateYear.set('2099');
      n.dateMonth.set('03');
      n.dateDay.set('15');
      await settle();
      expect(n.dateProblem()).toBe('');
      expect(n.dateReading()).toBe('15 de março de 2099.');
      await salva();
      const s = titled('Lista de compras do aniversário');
      expect(s.completedAt).toBe('2099-03-15');
      await edita(s.id);
      expect(nota().dateYear()).toBe('2099');
      nota().stepYear(1);
      expect(nota().dateYear()).toBe('2100');
    });
  });

  describe('o link para uma anotação que não existe, criado sem sair da escrita (review-editor.defaults)', () => {
    const rich = () => fixture.debugElement.query(By.css('.texto-no-lugar app-rich-editor')).componentInstance as RichEditor;

    it('nasce vazia, no grupo e na pasta desta, como o grupo manda (sem o Feed), e a escrita continua', async () => {
      const roma = TestBed.inject(NoteFolders).ensureTop('Viagens!', 'Roma');
      await cria({ category: 'Viagens!', folder: roma });
      const create = rich().createNote()!;
      expect(create).withContext('a folha sabe criar').toBeTruthy();
      await nome('Roteiro');
      expect(rich().ownTitles()).withContext('e não oferece criar o título desta').toContain('Roteiro');
      const shown: { text: string; action?: { label: string; run(): void } }[] = [];
      spyOn(TestBed.inject(Toasts), 'show').and.callFake((text: string, action?: { label: string; run(): void }) => void shown.push({ text, action }));
      const made = create('Hotel em Roma')!;
      expect(made).not.toBeNull();
      const n = titled('Hotel em Roma');
      expect(n.id).toBe(made.id);
      expect(n.text).toBe('');
      expect(n.category).toBe('Viagens!');
      expect(n.folder).toBe(roma!);
      expect(n.private).toBeUndefined();
      expect(n.quiet).toBeTrue();
      expect(escrevendo()).toBeTrue();
      expect(create('HOTEL EM RÔMA')!.id).toBe(made.id);
      expect(store.notes().filter((x) => x.game.name === 'Hotel em Roma').length).toBe(1);
      expect(shown.map((t) => t.text)).toEqual(['Anotação criada: “Hotel em Roma”']);
      expect(shown[0].action?.label).toBe('Desfazer');
      shown[0].action!.run();
      expect(store.get(made.id)).toBeUndefined();
    });

    it('o Desfazer do aviso não tira a anotação que já foi mexida', async () => {
      await cria({ category: 'Viagens!' });
      let undo: (() => void) | undefined;
      spyOn(TestBed.inject(Toasts), 'show').and.callFake((_t: string, action?: { label: string; run(): void }) => void (undo = action?.run));
      const made = rich().createNote()!('Museus')!;
      store.update({ ...store.get(made.id)!, text: 'Vaticano', updatedAt: '2026-11-02T10:00:00.000Z' });
      undo!();
      expect(store.get(made.id)?.text).toBe('Vaticano');
    });

    it('dentro de uma compartilhada, a nova é só sua: privada, mesmo com o grupo que publica', async () => {
      store.add(note('ncomp001', 'Viagem juntos', { category: 'Viagens!' }));
      const shared = TestBed.inject(SharedStore);
      const role = shared.role.bind(shared);
      spyOn(shared, 'role').and.callFake((id: string) => (id === 'ncomp001' ? 'editor' : role(id)));
      await edita('ncomp001');
      rich().createNote()!('Passagens');
      const n = titled('Passagens');
      expect(n.category).toBe('Viagens!');
      expect(n.private).toBeTrue();
      expect(n.quiet).toBeUndefined();
    });
  });

  it('o painel do link abre sem cobrir o cursor (review-editor.scroll)', async () => {
    const longo = Array.from({ length: 40 }, (_, i) => `Linha ${i + 1} do texto.`).join('\n\n');
    store.add(note('nlonga01', 'Longa', { category: 'Casa', tags: ['x'], text: longo }));
    await edita('nlonga01');
    const v = view();
    v.focus();
    // o cursor numa linha do meio
    const meio = Math.floor(v.state.doc.content.size / 2);
    const { TextSelection } = await import('prosemirror-state');
    v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(meio))).scrollIntoView());
    await settle();
    q<HTMLButtonElement>('.menu-botao[data-menu="inserir"]')!.click();
    await settle();
    [...dialog().querySelectorAll<HTMLElement>('.menu button, .menu [role="menuitem"]')].find((b) => /endereço/i.test(b.textContent ?? ''))!.click();
    for (let i = 0; i < 10; i++) await settle();
    const painel = q<HTMLElement>('.url-painel')!;
    expect(painel).withContext('o painel abriu').not.toBeNull();
    const p = painel.getBoundingClientRect();
    const c = v.coordsAtPos(v.state.selection.from);
    expect(c.bottom <= p.top + 1 || c.top >= p.bottom - 1).withContext(`linha ${c.top}–${c.bottom}, painel ${p.top}–${p.bottom}`).toBeTrue();
  });
});
