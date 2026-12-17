import { Component, WritableSignal, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { Router, provideRouter } from '@angular/router';
import { Colleague, ColleagueStore } from '../core/colleague-store';
import { NoteFolder } from '../core/folders';
import { Mural } from '../core/mural';
import { Review, sanitizeReview } from '../core/review';
import { ViewTransitions } from '../core/view-transitions';
import { VisitView } from '../core/visit-view';
import { WallState } from '../core/wall-view';
import { WallToolbar } from '../ui/wall-toolbar';
import { WallAccess, WallBoard } from './wall-board';
import { expectVazioPadrao } from '../testing/vazio.spec';

/**
 * As pastas na parede e o caminho na barra (PLANO-PASTAS.md, rodada 2), montados como na visita: a mesma
 * régua e a mesma parede do seu Murall sobre a vista de quem você visita (a regra "Visita: as mesmas peças
 * do dono", no CLAUDE.md). Quem visita navega nas pastas igual ao dono.
 */

const ACCESS: WallAccess = { landingId: null, picking: false, picked: new Map(), masked: false, secret: new Set(), reactCode: null, checkable: true, looks: {} };

const note = (id: string, title: string, folder?: string): Review =>
  sanitizeReview({
    id,
    kind: 'anotacoes',
    game: { name: title, coverUrl: null, source: 'manual' },
    text: `Texto de ${title}`,
    category: 'Estudos',
    stock: 'azul',
    completedAt: '2026-10-01',
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    ...(folder ? { folder } : {}),
  })!;

const f = (id: string, name: string, parent: string | null = null): NoteFolder => ({ id, group: 'estudos', name, parent });

const MARINA = {
  id: 'Marina',
  name: 'Marina',
  fileName: '',
  loadedAt: '2026-10-01T00:00:00Z',
  // (dois grupos: com um só, o mural não tem abas)
  reviews: [note('nf000001', 'Recursão', 'pfunc000001'), note('nf000002', 'Bash', 'pscri000001'), note('nf000003', 'Solta'), { ...note('nf000004', 'Daily'), category: 'Trabalho' }],
  folders: [f('pprog000001', 'Programação'), f('pfunc000001', 'Funcional', 'pprog000001'), f('pscri000001', 'Scripts', 'pprog000001'), f('pvazi000001', 'Vazia')],
  exportedAt: null,
  skipped: 0,
  ownerName: null,
} as unknown as Colleague;

@Component({
  imports: [WallToolbar, WallBoard],
  providers: [VisitView, { provide: WallState, useExisting: VisitView }],
  template: `<app-wall-toolbar /><app-wall-board [access]="access" />`,
})
class VisitHost {
  readonly access = ACCESS;
}

describe('as pastas na parede de quem você visita', () => {
  let el: HTMLElement;
  let visit: VisitView;

  const settle = async () => {
    for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r));
  };
  const folderNames = () => Array.from(el.querySelectorAll('app-folder-card .nome')).map((n) => n.textContent!.trim());
  const crumbs = () => Array.from(el.querySelectorAll('app-folder-path .migalha')).map((n) => n.textContent!.trim());
  const folderButton = (name: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('app-folder-card button')).find((b) => b.querySelector('.nome')?.textContent?.trim() === name)!;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        // o endereço de mentira: o histórico da página dos testes fica como está
        provideLocationMocks(),
        { provide: ViewTransitions, useValue: { run: (change: () => void) => change() } },
        { provide: ColleagueStore, useValue: { selected: signal<Colleague | null>(MARINA) } },
      ],
    });
    TestBed.inject(Mural).kind.set('anotacoes');
    const fixture = TestBed.createComponent(VisitHost);
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    visit = fixture.debugElement.injector.get(VisitView);
    await fixture.whenStable();
    visit.setNoteTab('c:estudos');
    await settle();
  });

  afterEach(() => {
    el.remove();
    localStorage.clear();
  });

  it('a raiz do grupo: as pastas antes das fichas, com o número, e sem o caminho', () => {
    expect(folderNames()).toEqual(['Programação', 'Vazia']);
    expect(folderButton('Programação').getAttribute('aria-label')).toBe('Pasta Programação, 2 notas e 2 pastas');
    expect(folderButton('Vazia').textContent).toContain('Vazia');
    expect(el.querySelector('app-folder-path')).toBeNull();
  });

  it('tocar numa pasta entra: o caminho aparece, o foco vai para ele, e o endereço ganha a pasta', async () => {
    folderButton('Programação').click();
    await settle();
    expect(crumbs()).toEqual(['Estudos', 'Programação']);
    expect(el.querySelector('app-folder-path .aqui')!.getAttribute('aria-current')).toBe('location');
    expect(document.activeElement).toBe(el.querySelector('app-folder-path .aqui'));
    expect(folderNames()).toEqual(['Funcional', 'Scripts']);
    expect(el.querySelector('.sr-only[aria-live]')!.textContent).toContain('Pasta Programação, 2 pastas');
    expect(TestBed.inject(Router).url).toContain('pasta=pprog000001');

    folderButton('Funcional').click();
    await settle();
    expect(crumbs()).toEqual(['Estudos', 'Programação', 'Funcional']);
    expect(folderNames()).toEqual([]);
    expect(TestBed.inject(Router).url).toContain('pasta=pfunc000001');
  });

  it('o caminho sobe: o pedaço volta até ele, e o foco fica na pasta de onde se saiu', async () => {
    folderButton('Programação').click();
    await settle();
    folderButton('Funcional').click();
    await settle();
    // a seta sobe uma
    el.querySelector<HTMLButtonElement>('app-folder-path .subir')!.click();
    await settle();
    expect(crumbs()).toEqual(['Estudos', 'Programação']);
    expect(document.activeElement).toBe(folderButton('Funcional'));
    // o grupo volta à raiz
    el.querySelector<HTMLButtonElement>('app-folder-path .migalha')!.click();
    await settle();
    expect(el.querySelector('app-folder-path')).toBeNull();
    expect(document.activeElement).toBe(folderButton('Programação'));
  });

  it('a pasta customizada da pessoa: quem visita vê a cor, o enfeite e os adesivos dela e, dentro, a vista dela (PLANO-PASTAS-CUSTOMIZADAS.md)', async () => {
    const store = TestBed.inject(ColleagueStore) as unknown as { selected: ReturnType<typeof signal<Colleague | null>> };
    store.selected.set({
      ...MARINA,
      folders: [{ ...f('pprog000001', 'Programação'), look: { color: 'azul', decor: 'costura', stickers: ['dado', 'gatinho'], view: 'lista' } }, f('pfunc000001', 'Funcional', 'pprog000001'), f('pscri000001', 'Scripts', 'pprog000001'), f('pvazi000001', 'Vazia')],
    } as Colleague);
    await settle();
    // (outra pessoa aberta: a aba volta ao começo)
    visit.setNoteTab('c:estudos');
    await settle();
    const card = folderButton('Programação').closest('app-folder-card')!;
    expect(card.getAttribute('data-cor')).toBe('azul');
    expect(card.getAttribute('data-enfeite')).toBe('costura');
    expect(card.querySelector('.frente > .enfeite')).not.toBeNull();
    // os adesivos junto do enfeite (seção 9)
    expect(card.querySelectorAll('.adesivos svg.adesivo').length).toBe(2);
    expect(visit.density()).not.toBe('lista');
    folderButton('Programação').click();
    await settle();
    expect(visit.density()).toBe('lista');
    // a de dentro, sem vista: a do grupo
    folderButton('Funcional').click();
    await settle();
    expect(visit.density()).not.toBe('lista');
  });

  it('a pasta que conta as pendentes: quem visita vê quantas faltam direto nela e o Tudo feito, pelas anotações que vê (PLANO-PASTAS-PENDENTES.md)', async () => {
    const store = TestBed.inject(ColleagueStore) as unknown as { selected: ReturnType<typeof signal<Colleague | null>> };
    const done = (r: Review): Review => ({ ...r, doneAt: '2026-12-01T10:00:00.000Z' });
    const folders = [{ ...f('pprog000001', 'Programação'), look: { pending: true as const } }, f('pfunc000001', 'Funcional', 'pprog000001'), f('pscri000001', 'Scripts', 'pprog000001'), f('pvazi000001', 'Vazia')];
    const direta = note('nf000005', 'Direta', 'pprog000001');
    const show = async (reviews: Review[]) => {
      store.selected.set({ ...MARINA, folders, reviews } as Colleague);
      await settle();
      visit.setNoteTab('c:estudos');
      await settle();
    };
    const pill = () => folderButton('Programação').querySelector('.pendentes')?.textContent?.trim();
    // Recursão e Bash, abertas nas subpastas, não contam: só a Direta
    await show([...MARINA.reviews, direta]);
    expect(pill()).toBe('1 pendente');
    expect(folderButton('Programação').getAttribute('aria-label')).toBe('Pasta Programação, 1 nota, 1 pendente e 2 pastas');
    await show([...MARINA.reviews, done(direta)]);
    expect(pill()).toBe('Tudo feito');
    // a outra pasta não conta
    expect(folderButton('Vazia').querySelector('.pendentes')).toBeNull();
  });

  it('o grupo com tudo finalizado: o cartão verde no meio, com a fita da finalizada e, na visita, só o Mostrar finalizadas', async () => {
    const store = TestBed.inject(ColleagueStore) as unknown as { selected: WritableSignal<Colleague | null> };
    store.selected.set({ ...MARINA, reviews: MARINA.reviews.map((r) => (r.category === 'Trabalho' ? { ...r, doneAt: '2026-10-02' } : r)) });
    // (outra pessoa aberta volta à primeira aba: a escolha vem depois)
    await settle();
    visit.setNoteTab('c:trabalho');
    await settle();
    const card = el.querySelector<HTMLElement>('app-empty-state.tudo-feito')!;
    expect(card.querySelector('h2')!.textContent).toBe('Tudo finalizado');
    expect(card.dataset['tom']).toBe('feito');
    expect(card.querySelector('.vazio-cartao')!.getAttribute('data-cor')).toBe('verde');
    // a fita presa na quina de baixo do cartão, sem cobrir o botão
    const fita = card.querySelector<HTMLElement>('.carimbo-geral')!.getBoundingClientRect();
    const papel = card.querySelector<HTMLElement>('.vazio-cartao')!.getBoundingClientRect();
    expect(Math.abs(fita.right - papel.right)).toBeLessThan(12);
    const botoes = [...card.querySelectorAll<HTMLButtonElement>('.vazio-acoes button')];
    expect(botoes.map((b) => b.textContent!.trim())).toEqual(['Mostrar finalizadas']);
    expect(botoes[0]!.classList).toContain('principal');
    // (a fita é atravessada: a caixa dela sobe alto; o que conta é o botão ficar à esquerda da quina)
    expect(botoes[0]!.getBoundingClientRect().right).toBeLessThanOrEqual(fita.left + 8);
  });

  it('a pasta vazia diz que está vazia; na visita, sem o botão de escrever', async () => {
    folderButton('Vazia').click();
    await settle();
    expect(el.querySelector('.pasta-vazia h2')!.textContent).toContain('Vazia está vazia');
    expect(el.querySelector('.pasta-vazia .principal')).toBeNull();
    expectVazioPadrao(el.querySelector('.pasta-vazia')!, 'nada');
  });

  it('procurando dentro da pasta: a barra diz onde, e "Procurar em todo o grupo" volta à raiz', async () => {
    folderButton('Programação').click();
    await settle();
    visit.query.set('Bash');
    await settle();
    expect(folderNames()).toEqual([]);
    const found = el.querySelector('.achados')!;
    expect(found.textContent).toContain('em Programação e nas pastas de dentro');
    Array.from(found.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.includes('todo o grupo'))!.click();
    await settle();
    expect(visit.openFolder()).toBeNull();
    expect(visit.query()).toBe('Bash');
  });

  it('o Voltar do navegador sobe uma pasta', async () => {
    // (o roteador só ouve o Voltar depois da primeira navegação, que o app faz ao subir)
    TestBed.inject(Router).initialNavigation();
    await settle();
    folderButton('Programação').click();
    await settle();
    folderButton('Funcional').click();
    await settle();
    TestBed.inject(Location).back();
    for (let i = 0; i < 20 && visit.openFolder() !== 'pprog000001'; i++) await new Promise((r) => setTimeout(r, 20));
    expect(visit.openFolder()).toBe('pprog000001');
  });
});
