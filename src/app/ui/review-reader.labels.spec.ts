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
import { CheckedAnswer, CheckedOptions, Confirm } from './confirm';
import { NotaRascunho } from './nota-rascunho';
import { ReviewReader } from './review-reader';

/**
 * A anotação sem grupo ou sem tag, e a cor do grupo novo, na escrita da leitura (PLANO-TELA-UNICA-EM-TUDO.md, R3b): os
 * casos de `review-editor.labels` refeitos na tela única. O Salvar pergunta antes ("Tem certeza que deseja salvá-la
 * sem?"), com o "Nunca mais me perguntar isso"; Voltar abre a parte do que faltou.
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

function note(id: string, extra: Partial<Review> = {}): Review {
  return {
    ...sanitizeReview({
      kind: 'anotacoes',
      game: { name: `Nota ${id}`, coverUrl: null, source: 'manual' },
      scores: { final: 0 },
      status: 'finalizado',
      difficulty: 'nenhuma',
      verdict: null,
      text: 'Uma linha.',
      completedAt: '2026-10-01',
      createdAt: '2026-10-01T10:00:00.000Z',
      updatedAt: '2026-10-01T10:00:00.000Z',
      ...extra,
    })!,
    id,
  };
}

describe('A anotação sem grupo ou tag na escrita da leitura (ReviewReader, PLANO-TELA-UNICA-EM-TUDO.md, R3b)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;
  let store: ReviewStore;
  let settings: Settings;
  let asked: { options: CheckedOptions; answer: (a: CheckedAnswer) => void }[];
  /** Responde sozinho a cada pergunta (null: espera a mão do teste). */
  let auto: CheckedAnswer | null;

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
    auto = null;
    spyOn(TestBed.inject(Confirm), 'askChecked').and.callFake(
      (options: CheckedOptions) =>
        new Promise<CheckedAnswer>((answer) => {
          asked.push({ options, answer });
          if (auto) answer(auto);
        }),
    );
    settings = TestBed.inject(Settings);
    store = TestBed.inject(ReviewStore);
    fixture = TestBed.createComponent(ReviewReader);
    reader = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    fixture.detectChanges();
  });

  afterEach(() => {
    el.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    el.remove();
    localStorage.clear();
  });

  const dialog = () => el.querySelector<HTMLDialogElement>('dialog.reader')!;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => dialog().querySelector<T>(s);
  const chip = (id: string) => q<HTMLButtonElement>(`app-linha-da-nota .etq[data-parte="${id}"]`)!;
  const parte = () => q<HTMLElement>('app-linha-da-nota .parte-solta');
  const nota = () => (reader as unknown as { nota: NotaRascunho }).nota;
  const saved = () => store.notes().some((n) => n.game.name === 'Lista do mercado');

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
    for (let i = 0; i < 40 && !q('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
  }
  async function cria(title = 'Lista do mercado'): Promise<void> {
    reader.criar({ title });
    await ateOTexto();
  }
  async function edita(id: string): Promise<void> {
    reader.open(store.get(id)!);
    await settle();
    [...dialog().querySelectorAll<HTMLButtonElement>('.foot .btn-ink')].find((b) => b.textContent?.includes('Editar'))!.click();
    await ateOTexto();
  }
  async function salva(): Promise<void> {
    q<HTMLButtonElement>('.foot.escrevendo .pe-salvar')!.click();
    await settle();
  }
  async function answer(a: CheckedAnswer): Promise<void> {
    asked.at(-1)!.answer(a);
    for (let i = 0; i < 6; i++) await settle();
  }

  describe('a nova', () => {
    it('sem as duas: pergunta pelas duas; Voltar não salva', async () => {
      await cria();
      await salva();
      expect(asked.length).toBe(1);
      expect(asked[0].options.title).toBe('Sem grupo e sem tag');
      expect(asked[0].options.text).toBe('Essa anotação não tem grupo nem tag. Tem certeza que deseja salvá-la sem?');
      expect(asked[0].options.check).toBe('Nunca mais me perguntar isso');
      expect(asked[0].options.confirm).toBe('Pregar assim');
      await answer({ ok: false, checked: false });
      expect(saved()).toBeFalse();
      expect(dialog().open).toBeTrue();
      expect(q('.foot.escrevendo')).withContext('continua escrevendo').not.toBeNull();
      expect(settings.askNoCategory()).toBeTrue();
    });

    it('confirmando, salva sem as duas', async () => {
      await cria();
      await salva();
      await answer({ ok: true, checked: false });
      expect(saved()).toBeTrue();
      expect(settings.askNoTag()).toBeTrue();
    });

    it('só sem tag: pergunta só pela tag; com as duas, não pergunta', async () => {
      await cria();
      nota().noteCategory.set('Casa');
      await salva();
      expect(asked[0].options.title).toBe('Sem tag');
      expect(asked[0].options.text).toBe('Essa anotação não tem tag. Tem certeza que deseja salvá-la sem?');
      await answer({ ok: false, checked: false });
      nota().noteTags.set(['mercado']);
      await salva();
      for (let i = 0; i < 6; i++) await settle();
      expect(asked.length).toBe(1);
      expect(saved()).toBeTrue();
    });

    it('"Nunca mais me perguntar isso" desliga a pergunta do que faltou, e só dela', async () => {
      await cria();
      nota().noteTags.set(['mercado']);
      await salva();
      expect(asked[0].options.title).toBe('Sem grupo');
      await answer({ ok: true, checked: true });
      expect(saved()).toBeTrue();
      expect(settings.askNoCategory()).toBeFalse();
      expect(settings.askNoTag()).toBeTrue();
      expect(JSON.parse(localStorage.getItem('mural-de-jogos:config:v1')!)).toEqual(jasmine.objectContaining({ askNoCategory: false, askNoTag: true }));
    });

    it('Voltar abre a parte do que faltou: o grupo, ou as tags', async () => {
      await cria();
      await salva();
      await answer({ ok: false, checked: false });
      expect(parte()?.querySelector('app-group-picker')).not.toBeNull();
      expect(chip('grupo').getAttribute('aria-expanded')).toBe('true');
      expect(document.activeElement).toBe(parte()!.querySelector('app-group-picker input'));
      nota().noteCategory.set('Casa');
      await salva();
      await answer({ ok: false, checked: false });
      expect(parte()?.querySelector('app-tag-picker')).not.toBeNull();
    });

    it('na tela, a categoria se chama grupo: a etiqueta, a parte e o que o leitor de tela lê; um nome novo com Enter cria', async () => {
      await cria();
      // (a vazia convida: "Pôr num grupo")
      expect(chip('grupo').textContent!.trim()).toMatch(/grupo/i);
      expect(chip('grupo').getAttribute('aria-label')).toMatch(/^Grupo: /);
      chip('grupo').click();
      await settle();
      const part = parte()!;
      expect(part.getAttribute('aria-label')).toBe('Grupo');
      const field = part.querySelector<HTMLInputElement>('app-group-picker input')!;
      expect(field.placeholder).toBe('Buscar ou criar grupo');
      const said = [part.textContent, chip('grupo').getAttribute('aria-label'), ...Array.from(part.querySelectorAll('[aria-label], [placeholder]')).flatMap((n) => [n.getAttribute('aria-label') ?? '', n.getAttribute('placeholder') ?? ''])].join(' ');
      expect(said).not.toMatch(/categori/i);
      field.value = 'Viagens';
      field.dispatchEvent(new Event('input'));
      await settle();
      expect(part.querySelector('.criar')!.textContent).toContain('Criar “Viagens”');
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await settle();
      expect(parte()).withContext('a parte fecha').toBeNull();
      expect(chip('grupo').textContent).toContain('Viagens');
    });

    it('desligada a pergunta, salva direto', async () => {
      settings.askNoCategory.set(false);
      settings.askNoTag.set(false);
      await cria();
      await salva();
      for (let i = 0; i < 6; i++) await settle();
      expect(asked.length).toBe(0);
      expect(saved()).toBeTrue();
    });
  });

  describe('a que já existia', () => {
    beforeEach(() => {
      auto = { ok: true, checked: false };
      store.add(note('nvazia01'));
      store.add(note('ncheia01', { category: 'Casa', tags: ['mercado'] }));
    });
    const titles = () => asked.map((a) => a.options.title);
    const salvaTudo = async () => {
      await salva();
      for (let i = 0; i < 6; i++) await settle();
    };

    it('a que já estava sem as duas salva sem perguntar', async () => {
      await edita('nvazia01');
      await salvaTudo();
      expect(asked.length).toBe(0);
    });

    it('a que tinha grupo e perdeu: pergunta só pelo grupo', async () => {
      await edita('ncheia01');
      nota().noteCategory.set(null);
      await salvaTudo();
      expect(titles()).toEqual(['Sem grupo']);
      expect(asked[0].options.confirm).toBe('Salvar assim');
      expect(store.get('ncheia01')!.category).toBeUndefined();
    });

    it('a que tinha tag e perdeu: pergunta só pela tag', async () => {
      await edita('ncheia01');
      nota().noteTags.set([]);
      await salvaTudo();
      expect(titles()).toEqual(['Sem tag']);
    });

    it('a que estava sem grupo e perdeu a tag: pergunta só pela tag', async () => {
      store.update({ ...store.get('ncheia01')!, category: undefined });
      await edita('ncheia01');
      nota().noteTags.set([]);
      await salvaTudo();
      expect(titles()).toEqual(['Sem tag']);
    });
  });

  describe('a cor do grupo novo', () => {
    beforeEach(async () => {
      store.add(note('ncasa001', { category: 'Casa' }));
      await cria('Nova');
    });
    const pick = async (category: string | null) => {
      nota().noteCategory.set(category);
      await settle();
    };

    it('o grupo novo ganha uma cor sorteada, que a etiqueta já mostra', async () => {
      spyOn(Math, 'random').and.returnValue(0.5);
      await pick('Viagens');
      expect(settings.categoryLook('viagens')).toEqual({ color: 'azul' });
      expect(chip('grupo').querySelector('.cor')).withContext('o pontinho da cor').not.toBeNull();
    });

    it('o grupo que já tem anotação fica como está', async () => {
      await pick('casa');
      expect(settings.categoryLook('Casa')).toEqual({});
    });

    it('o que já tem cor fica com ela; com só o ícone, ganha a cor e mantém o ícone', async () => {
      settings.setCategoryLook('Metas', { color: 'roxo' });
      settings.setCategoryLook('Leituras', { icon: 'livro' });
      await pick('Metas');
      expect(settings.categoryLook('Metas')).toEqual({ color: 'roxo' });
      await pick('Leituras');
      expect(settings.categoryLook('Leituras').icon).toBe('livro');
      expect(settings.categoryLook('Leituras').color).toBeDefined();
    });

    it('tirada a cor, ela não volta sozinha', async () => {
      await pick('Viagens');
      settings.setCategoryLook('Viagens', {});
      await pick(null);
      await pick('Viagens');
      expect(settings.categoryLook('Viagens')).toEqual({});
    });
  });

  it('a anotação sem estampa não leva o espaço da estampa nem as sementes das camadas que não tem', async () => {
    await cria('Estampa que saiu');
    const n = nota();
    n.noteCategory.set('Casa');
    n.noteTags.set(['ideia']);
    // escolheu uma estampa, mexeu no espaço e tirou a estampa (as sementes ficam no rascunho)
    n.pattern.set(null);
    n.patternLook.set({ spacing: 7, size: 3, jitter: 2 });
    n.patternSeed.set(123);
    n.scribbleSeed.set(456);
    n.damageSeed.set(789);
    await salva();
    for (let i = 0; i < 6; i++) await settle();
    const salva_ = store.notes().find((x) => x.game.name === 'Estampa que saiu')!;
    expect(salva_).toBeDefined();
    for (const k of ['patternSpacing', 'patternSize', 'patternJitter', 'patternInk', 'patternSeed', 'scribbleSeed', 'damageSeed']) {
      expect(k in salva_).withContext(k).toBeFalse();
    }
  });
});
