import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { Mural } from '../core/mural';
import { Review, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { Settings } from '../core/settings';
import { SHARED_AUTO, SharedStore } from '../core/shared-store';
import { Confirm, ConfirmOptions } from './confirm';
import { ReviewReader } from './review-reader';

/**
 * Quem vê e o Feed na escrita da leitura (PLANO-TELA-UNICA-EM-TUDO.md, R3b): os casos de `review-editor.audience` refeitos
 * na tela única. Só Público e Privado; pregar a pública publica (o mural e o Feed), e o outro caminho mora na setinha
 * colada ao Salvar (que no pé da leitura abre o menu do Mais); a compartilhada mostra como está e leva ao Compartilhar.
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

function note(extra: Partial<Review> = {}): Review {
  return sanitizeReview({
    id: 'nquem001',
    kind: 'anotacoes',
    game: { name: 'Ideias de viagem', coverUrl: null, source: 'manual' },
    scores: { final: 0 },
    status: 'finalizado',
    difficulty: 'nenhuma',
    verdict: null,
    stock: 'amarelo',
    text: 'Lisboa, Porto e Coimbra.',
    completedAt: '2026-10-01',
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    ...extra,
  })!;
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const NUVEM = { api: 'https://api.teste', googleClientId: 'x.apps.googleusercontent.com' };

describe('Quem vê e o Feed na escrita da leitura (ReviewReader, PLANO-TELA-UNICA-EM-TUDO.md, R3b)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;
  let store: ReviewStore;
  let asked: ConfirmOptions[];
  let nuvem: ReturnType<typeof signal<unknown>>;

  beforeEach(() => {
    localStorage.clear();
    nuvem = signal<unknown>(NUVEM);
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SPEECH, useValue: null },
        provideRouter([]),
        { provide: LocalData, useClass: MemoryData },
        { provide: SHARED_AUTO, useValue: false },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: nuvem } },
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}), refresh: async () => undefined } },
      ],
    });
    asked = [];
    spyOn(TestBed.inject(Confirm), 'ask').and.callFake(async (options: ConfirmOptions) => {
      asked.push(options);
      return false;
    });
    // a pergunta de anotação sem grupo ou tag tem o seu teste
    const s = TestBed.inject(Settings);
    s.askNoCategory.set(false);
    s.askNoTag.set(false);
    fixture = TestBed.createComponent(ReviewReader);
    reader = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    fixture.detectChanges();
    store = TestBed.inject(ReviewStore);
  });

  afterEach(() => {
    el.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    el.remove();
    localStorage.clear();
  });

  const dialog = () => el.querySelector<HTMLDialogElement>('dialog.reader')!;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => dialog().querySelector<T>(s);
  const etqQuem = () => q<HTMLButtonElement>('app-linha-da-nota .etq[data-parte="quem"]');
  const parte = () => q<HTMLElement>('app-linha-da-nota .parte-solta');
  const seta = () => q<HTMLButtonElement>('app-feed-menu .seta');
  const salvar = () => q<HTMLButtonElement>('.foot.escrevendo .pe-salvar')!;
  const escrevendo = () => !!q('.foot.escrevendo');

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null)));
    await wait(30);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  /** A parte Quem vê aberta pela etiqueta (se ela existe). */
  async function abreQuem(): Promise<HTMLElement | null> {
    if (!parte()?.querySelector('.quem-ve')) {
      if (!etqQuem()) return null;
      etqQuem()!.click();
      await settle();
    }
    return parte()?.querySelector<HTMLElement>('.quem-ve') ?? null;
  }
  const opcoes = async () => Array.from((await abreQuem())!.querySelectorAll<HTMLLabelElement>('label.quem')).map((l) => l.textContent!.trim());
  const dica = async () => (await abreQuem())!.querySelector('.quem-dica')!.textContent!.replace(/\s+/g, ' ').trim();
  async function escolhe(label: string): Promise<void> {
    const op = Array.from((await abreQuem())!.querySelectorAll<HTMLLabelElement>('label.quem')).find((l) => l.textContent!.includes(label))!;
    op.querySelector('input')!.click();
    await settle();
  }

  /** A setinha chega num pedaço à parte (@defer on idle): espera por ela. */
  async function chegou(): Promise<HTMLButtonElement | null> {
    for (let i = 0; i < 60 && !seta(); i++) await settle();
    return seta();
  }
  /** Abre o menu da setinha e devolve o item do outro jeito. */
  async function abreMenu(): Promise<HTMLButtonElement> {
    (await chegou())!.click();
    await settle();
    return q('app-feed-menu .menu-contexto')!.querySelector<HTMLButtonElement>('[role="menuitem"]')!;
  }
  /** Espera a escrita terminar (o salvar é assíncrono). */
  async function saiu(): Promise<void> {
    for (let i = 0; i < 20 && escrevendo(); i++) await settle();
  }

  async function cria(title: string): Promise<void> {
    reader.criar({ title });
    await settle();
    for (let i = 0; i < 40 && !q('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
  }
  async function edita(r: Review): Promise<void> {
    store.add(r);
    reader.open(store.get(r.id)!);
    await settle();
    [...dialog().querySelectorAll<HTMLButtonElement>('.foot .btn-ink')].find((b) => b.textContent?.includes('Editar'))!.click();
    await settle();
    for (let i = 0; i < 40 && !q('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
  }

  it('aberta de fora das Anotações (o "Escrever uma nota nova" do Calendário, nas Utilidades), continua uma anotação', async () => {
    TestBed.inject(Mural).kind.set('jogos');
    await cria('Ideias de viagem');
    // a anotação (a resenha teria o Visível), com o mural aberto nas Análises
    expect(await opcoes()).toEqual(['Público', 'Privado']);
    expect(TestBed.inject(Mural).kind()).toBe('jogos');
  });

  it('tem só Público e Privado, sem Visível', async () => {
    await cria('Ideias de viagem');
    const bloco = (await abreQuem())!;
    expect(await opcoes()).toEqual(['Público', 'Privado']);
    expect(bloco.querySelector('legend')!.textContent!.trim()).toBe('Quem vê?');
    expect(bloco.textContent).not.toContain('Visível');
    expect(parte()!.getAttribute('aria-label')).toBe('Quem vê');
  });

  it('a privada não tem setinha; a pública tem, colada ao Pregar', async () => {
    await cria('Ideias de viagem');
    // a anotação nasce privada
    await settle();
    expect(seta()).toBeNull();
    expect(q('.foot.escrevendo .pregar')!.classList).not.toContain('dividido');
    expect(salvar().textContent).toContain('Pregar só pra mim');
    await escolhe('Público');
    expect(await chegou()).not.toBeNull();
    expect(seta()!.getAttribute('aria-haspopup')).toBe('menu');
    expect(seta()!.getAttribute('aria-expanded')).toBe('false');
    expect(q('.foot.escrevendo .pregar')!.classList).toContain('dividido');
    expect(salvar().textContent).toContain('Pregar no mural');
    expect(await dica()).toContain('no Feed de quem segue você');
    // a etiqueta diz como ela fica
    expect(etqQuem()!.textContent).toContain('Pública');
  });

  it('pregar no mural publica: vai para o Feed', async () => {
    await cria('Ideias de viagem');
    await escolhe('Público');
    salvar().click();
    await saiu();
    const salva = store.notes().find((r) => r.game.name === 'Ideias de viagem')!;
    expect(salva.private).toBeUndefined();
    expect(salva.quiet).toBeUndefined();
    expect(dialog().open).withContext('a nova pregada fecha a leitura').toBeFalse();
  });

  it('o Esc fecha só o menu da setinha (o foco volta a ela), não a escrita', async () => {
    await cria('Ideias de viagem');
    await escolhe('Público');
    const item = await abreMenu();
    expect(seta()!.getAttribute('aria-expanded')).toBe('true');
    expect(item.textContent).toContain('Pregar sem publicar no Feed');
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    item.dispatchEvent(esc);
    await settle();
    expect(esc.defaultPrevented).toBeTrue();
    expect(q('app-feed-menu .menu-contexto')!.matches(':popover-open')).toBeFalse();
    expect(document.activeElement).toBe(seta());
    expect(escrevendo()).withContext('a escrita fica').toBeTrue();
    expect(dialog().open).toBeTrue();
  });

  it('a que está fora do Feed continua fora ao salvar; a setinha a publica no Feed', async () => {
    await edita(note({ quiet: true }));
    expect(await opcoes()).toEqual(['Público', 'Privado']);
    expect((await abreQuem())!.querySelector<HTMLInputElement>('input')!.checked).toBeTrue();
    expect(await dica()).toContain('fora do Feed');
    expect(salvar().textContent).toContain('Salvar');
    const item = await abreMenu();
    expect(item.textContent).toContain('Salvar e publicar no Feed');
    item.click();
    await saiu();
    const salva = store.get('nquem001')!;
    expect(salva.quiet).toBeUndefined();
    // para quem segue, é nova a partir de hoje
    expect(salva.publishedAt).toBeDefined();
  });

  it('salvar a que está fora do Feed não a publica', async () => {
    await edita(note({ quiet: true }));
    salvar().click();
    await saiu();
    expect(escrevendo()).toBeFalse();
    expect(store.get('nquem001')!.quiet).toBeTrue();
  });

  it('a que já foi para o Feed não tem setinha', async () => {
    await edita(note());
    await settle();
    expect(seta()).toBeNull();
    expect(q('.foot.escrevendo .pregar')!.classList).not.toContain('dividido');
    expect(await dica()).toContain('já foi para o Feed');
  });

  it('a privada que passa a pública ganha a setinha para salvar sem o Feed', async () => {
    await edita(note({ private: true }));
    await settle();
    expect(seta()).toBeNull();
    await escolhe('Público');
    const item = await abreMenu();
    expect(item.textContent).toContain('Salvar sem publicar no Feed');
    item.click();
    await saiu();
    const salva = store.get('nquem001')!;
    expect(salva.private).toBeUndefined();
    expect(salva.quiet).toBeTrue();
  });

  it('sem a nuvem, não há quem vê nem setinha', async () => {
    nuvem.set(null);
    await cria('Ideias de viagem');
    expect(etqQuem()).toBeNull();
    expect(await abreQuem()).toBeNull();
    await settle();
    expect(seta()).toBeNull();
  });

  describe('na anotação compartilhada', () => {
    const compartilhada = async () => (await abreQuem())!.closest<HTMLElement>('.quem-ve:has(.quem-mudar)');
    const mudar = () => parte()!.querySelector<HTMLButtonElement>('.quem-mudar')!;
    async function editaCompartilhada(papel: 'gestor' | 'editor', extra: Partial<Review> = {}): Promise<Review> {
      const shared = TestBed.inject(SharedStore);
      const role = shared.role.bind(shared);
      spyOn(shared, 'role').and.callFake((id: string) => (id === 'nquem001' ? papel : role(id)));
      const n = note({ quiet: true, ...extra });
      await edita(n);
      return store.get('nquem001')!;
    }

    it('a etiqueta Quem vê diz com quem ela está, e a dica, a frase inteira (core/access.ts)', async () => {
      const shared = TestBed.inject(SharedStore);
      const get = shared.get.bind(shared);
      const entry = {
        id: 'nquem001',
        papel: 'editor',
        dono: { codigo: 'AAAA-1111', nome: 'Ana', foto: null },
        membros: [{ codigo: 'BBBB-2222', nome: 'Bia', foto: null, papel: 'leitor', desde: '' }],
        grupo: null,
        view: note({ quiet: true }),
      };
      spyOn(shared, 'get').and.callFake((id: string) => (id === 'nquem001' ? (entry as never) : get(id)));
      await editaCompartilhada('editor');
      expect(etqQuem()!.textContent!.replace(/\s+/g, ' ')).toContain('De Ana · você edita · público');
      expect((await compartilhada())!.querySelector('.quem-dica')!.textContent).toContain('É de Ana. Você pode editar. Também está: Bia. Qualquer pessoa pode ler.');
    });

    it('"Quem vê?" mostra como ela está e leva ao Compartilhar, em vez das opções', async () => {
      await editaCompartilhada('gestor');
      const bloco = (await compartilhada())!;
      expect(bloco).not.toBeNull();
      expect(parte()!.querySelector('label.quem')).withContext('sem as opções').toBeNull();
      expect(parte()!.getAttribute('aria-label')).toBe('Quem vê');
      expect(bloco.querySelector('.quem-tag.escolhida')!.textContent!.trim()).toBe('Público');
      expect(mudar().textContent!.trim()).toBe('Mudar em Compartilhar');
      expect(mudar().getAttribute('aria-haspopup')).toBe('dialog');
      mudar().click();
      let folha: HTMLDialogElement | null = null;
      for (let i = 0; i < 60 && !folha; i++) {
        await settle();
        folha = el.querySelector<HTMLDialogElement>('app-share-sheet dialog[open]');
      }
      expect(folha).withContext('o Compartilhar abriu').not.toBeNull();
    });

    it('quem só edita vê como ela está e que só o dono e os gestores mudam', async () => {
      await editaCompartilhada('editor', { private: true, quiet: undefined });
      const bloco = (await compartilhada())!;
      expect(bloco.querySelector('.quem-tag.escolhida')!.textContent!.trim()).toBe('Privado');
      expect(mudar().textContent!.trim()).toBe('Ver em Compartilhar');
      expect(bloco.querySelector('.quem-dica')!.textContent).toContain('Só o dono e os gestores mudam isso.');
    });

    it('mudou em Compartilhar: a escrita acompanha, e o Cancelar sai sem perguntar nem desfazer', async () => {
      const n = await editaCompartilhada('gestor');
      const { quiet: _q, ...rest } = n;
      store.update({ ...rest, private: true, updatedAt: '2026-10-02T10:00:00.000Z' } as Review);
      await settle();
      expect((await compartilhada())!.querySelector('.quem-tag.escolhida')!.textContent!.trim()).toBe('Privado');
      q<HTMLButtonElement>('.foot.escrevendo .pe-cancelar')!.click();
      await settle();
      expect(asked).withContext('não é coisa por salvar').toEqual([]);
      expect(escrevendo()).toBeFalse();
      expect(store.get('nquem001')!.private).toBeTrue();
    });

    it('salvar a compartilhada depois do Compartilhar guarda o quem vê de agora', async () => {
      const n = await editaCompartilhada('gestor', { private: true, quiet: undefined });
      const { private: _p, ...rest } = n;
      store.update({ ...rest, quiet: true, updatedAt: '2026-10-02T10:00:00.000Z' } as Review);
      await settle();
      salvar().click();
      await saiu();
      const salva = store.get('nquem001')!;
      expect(salva.private).toBeUndefined();
      expect(salva.quiet).toBeTrue();
    });
  });
});
