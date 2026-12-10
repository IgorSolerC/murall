import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GameLookup, LookupError } from '../core/game-lookup';
import { PickedGame } from '../core/review';
import { GameSearch } from './game-search';

const HADES: PickedGame = { name: 'Hades', coverUrl: null, source: 'wikipedia', sourceId: '9', year: '2020' };
const REFUSED = 'A chave da RAWG foi recusada. Confira em Ajustes.';

describe('GameSearch: o aviso da chave recusada', () => {
  let problem: string | null;
  let search: jasmine.Spy;
  let fixture: ComponentFixture<GameSearch>;

  const open = async () => {
    fixture = TestBed.createComponent(GameSearch);
    fixture.componentRef.setInput('kind', 'jogos');
    fixture.componentRef.setInput('initialQuery', 'hades');
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 10));
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const notes = (el: HTMLElement) => [...el.querySelectorAll('li.note')].map((n) => n.textContent!.trim());
  const spoken = (el: HTMLElement) => el.querySelector('[aria-live]')!.textContent!.trim();

  beforeEach(() => {
    problem = null;
    search = jasmine.createSpy('search').and.resolveTo([HADES]);
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: GameLookup, useValue: { search, sourceName: () => 'RAWG', keyProblem: () => problem } },
      ],
    });
  });

  afterEach(() => fixture.destroy());

  it('sem problema na chave, a lista não ganha nota nenhuma', async () => {
    const el = await open();
    expect(el.querySelectorAll('[role=option]').length).toBe(2);
    expect(notes(el)).toEqual([]);
    expect(spoken(el)).toBe('1 jogo encontrado.');
  });

  it('com a chave recusada, os resultados aparecem com o aviso, também para o leitor de tela', async () => {
    problem = REFUSED;
    const el = await open();
    expect(el.querySelector('[role=option] .name')!.textContent).toContain('Hades');
    expect(notes(el)).toEqual([`${REFUSED} Por enquanto, a busca é na Wikipedia.`]);
    expect(spoken(el)).toBe(`1 jogo encontrado. ${REFUSED} Por enquanto, a busca é na Wikipedia.`);
  });

  it('com a chave recusada e nada encontrado, diz os dois', async () => {
    problem = REFUSED;
    search.and.resolveTo([]);
    const el = await open();
    expect(notes(el).length).toBe(2);
    expect(notes(el)[1]).toContain(REFUSED);
  });

  it('a Wikipedia também fora: fica só o erro, que já diz o que aconteceu', async () => {
    problem = REFUSED;
    search.and.rejectWith(new LookupError('Não consegui falar com o catálogo.', 'offline'));
    const el = await open();
    expect(notes(el)).toEqual(['Não consegui falar com o catálogo. Você ainda pode seguir sem capa.']);
  });

  it('setas abrem a lista, navegam pelas opções e rolam o item ativo para a vista; com campo vazio não abre', async () => {
    const el = await open();
    const input = el.querySelector<HTMLInputElement>('input')!;
    // Escape fecha a lista
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(el.querySelector('[role=listbox]')).toBeNull();

    // ArrowUp reabre e marca a última opção
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    fixture.detectChanges();
    const opts = el.querySelectorAll('[role=option]');
    expect(opts.length).toBe(2);
    expect(opts[1].classList).toContain('active');
    expect(input.getAttribute('aria-activedescendant')).toBe(opts[1].id);

    // ArrowDown volta para a primeira opção
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    expect(opts[0].classList).toContain('active');

    // com campo vazio, ArrowDown não abre lista vazia
    fixture.componentInstance.reset();
    fixture.detectChanges();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    expect(el.querySelector('[role=listbox]')).toBeNull();
  });

  it('digitar rápido cancela a busca anterior e impede que resposta velha sobrescreva a nova', async () => {
    let resolveOld!: (v: PickedGame[]) => void;
    let oldSignal!: AbortSignal;
    search.and.callFake((q: string, sig: AbortSignal) => {
      if (q === 'hades') {
        oldSignal = sig;
        return new Promise<PickedGame[]>((r) => {
          resolveOld = r;
        });
      }
      return Promise.resolve([{ name: 'Hollow Knight', coverUrl: null, source: 'wikipedia', sourceId: '2', year: '2017' }]);
    });

    fixture = TestBed.createComponent(GameSearch);
    fixture.componentRef.setInput('kind', 'jogos');
    fixture.componentRef.setInput('initialQuery', 'hades');
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 15));

    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input')!;
    input.value = 'hollow';
    input.dispatchEvent(new Event('input'));
    expect(oldSignal.aborted).toBeTrue();

    // resposta velha chega depois de abortada
    resolveOld([HADES]);
    await new Promise((r) => setTimeout(r, 270));
    await fixture.whenStable();
    fixture.detectChanges();

    const names = [...(fixture.nativeElement as HTMLElement).querySelectorAll('[role=option] .name')].map((n) => n.textContent!.trim());
    expect(names[0]).toContain('Hollow Knight');
    expect(names.join(' ')).not.toContain('Hades');
  });
});
