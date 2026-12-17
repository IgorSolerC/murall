import { provideLocationMocks } from '@angular/common/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { todayISO } from '../core/dates';
import { Entry, monthOfDay, shiftMonth } from '../core/spending';
import { periodLabel } from '../core/spending-period';
import { SPENDING_KEY, SpendingStore } from '../core/spending-store';
import { SpendingPage } from './spending-page';
import { expectVazioPadrao } from '../testing/vazio.spec';

const PRESET_KEY = 'meu-mural:gastos-periodo:v1';
const norm = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();

describe('Gastos: a página e a Visão geral', () => {
  const now = monthOfDay(todayISO());
  const at = '2026-01-01T10:00:00.000Z';
  const entry = (id: string, month: string, over: Partial<Entry> = {}): Entry => ({ id, title: id, amount: 10000, flow: 'saida', category: 'mercado', pay: 'pix', date: `${month}-01`, createdAt: at, at, ...over });
  let h: RouterTestingHarness;
  const el = () => h.routeNativeElement!;
  const title = () => norm(el().querySelector('.periodo-nome')!.textContent);
  const label = (from: string, to = now) => {
    const l = periodLabel({ from, to });
    return l[0].toLocaleUpperCase('pt-BR') + l.slice(1);
  };
  const tab = (name: string) => [...el().querySelectorAll<HTMLButtonElement>('.divisoria')].find((b) => norm(b.textContent) === name)!;
  const open = async (url: string) => {
    await h.navigateByUrl(url);
    h.detectChanges();
  };
  const act = async (fn: () => void) => {
    fn();
    await h.fixture.whenStable();
    h.detectChanges();
  };

  beforeEach(async () => {
    for (const k of [SPENDING_KEY, PRESET_KEY]) localStorage.removeItem(k);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideLocationMocks(), provideRouter([{ path: 'gastos', component: SpendingPage }])] });
    const store = TestBed.inject(SpendingStore);
    for (const k of [0, 3, 8, 14]) store.save(entry(`gasto${k}`, shiftMonth(now, -k)));
    h = await RouterTestingHarness.create();
  });
  afterEach(() => {
    for (const k of [SPENDING_KEY, PRESET_KEY]) localStorage.removeItem(k);
  });

  it('sem lançamento nenhum: o como escrever é o cartão do mural vazio, ao lado da linha de anotar', async () => {
    const store = TestBed.inject(SpendingStore);
    for (const k of [0, 3, 8, 14]) store.remove(`gasto${k}`);
    await open('/gastos');
    const vazio = expectVazioPadrao(el());
    expect(norm(vazio.querySelector('h2')!.textContent)).toBe('Escreva como se fala');
    expect(vazio.querySelectorAll('.vazio-texto li').length).toBe(7);
    expect(getComputedStyle(vazio.querySelector('.vazio-texto li b')!).fontFamily).toContain('Barlow');
  });

  it('duas abas: Mês e Visão geral, que abre nos últimos seis meses e fica como estava ao voltar', async () => {
    await open('/gastos');
    expect([...el().querySelectorAll('.divisoria')].map((b) => norm(b.textContent))).toEqual(['Mês', 'Visão geral']);
    await act(() => tab('Visão geral').click());
    expect(title()).toBe(label(shiftMonth(now, -5)));
    expect(el().querySelector('app-spending-grid')).not.toBeNull();
    const url = TestBed.inject(Router).url;
    expect(url).toContain('vista=geral');
    await open(`${url}&de=${shiftMonth(now, -4)}&ate=${shiftMonth(now, -2)}`);
    await act(() => tab('Mês').click());
    expect(el().querySelector('app-spending-tape')).not.toBeNull();
    await act(() => tab('Visão geral').click());
    expect(title()).toBe(label(shiftMonth(now, -4), shiftMonth(now, -2)));
  });

  it('o nome abre o planner; um pronto fica lembrado, e o intervalo escolhido mora no endereço', async () => {
    await open('/gastos?vista=geral');
    await act(() => el().querySelector<HTMLButtonElement>('.periodo-botao')!.click());
    const pressed = () => norm(el().querySelector('.pronto[aria-pressed="true"]')?.textContent);
    expect(pressed()).toBe('6 meses');
    await act(() => [...el().querySelectorAll<HTMLButtonElement>('.pronto')].find((b) => norm(b.textContent) === 'Tudo')!.click());
    expect(title()).toBe(label(shiftMonth(now, -14)));
    expect(localStorage.getItem(PRESET_KEY)).toBe('tudo');
    for (const m of [shiftMonth(now, -3), now]) await act(() => el().querySelector<HTMLButtonElement>(`[data-mes="${m}"]`)!.click());
    expect(title()).toBe(label(shiftMonth(now, -3)));
    expect(TestBed.inject(Router).url).toContain(`de=${shiftMonth(now, -3)}&ate=${now}`);
    expect(pressed()).toBe('');
    // o planner e a cartela dos filtros: um de cada vez
    await act(() => [...el().querySelectorAll<HTMLButtonElement>('.tinta')].find((b) => norm(b.textContent).startsWith('Filtrar'))!.click());
    expect(el().querySelector('app-spending-planner')).toBeNull();
    expect(el().querySelector('app-facet-filters')).not.toBeNull();
  });

  it('o que se anota na Visão geral entra no mês de hoje, mesmo depois de abrir outro mês', async () => {
    const store = TestBed.inject(SpendingStore);
    await open(`/gastos?mes=${shiftMonth(now, -3)}`);
    expect(store.month()).toBe(shiftMonth(now, -3));
    await act(() => tab('Visão geral').click());
    expect(store.month()).toBe(now);
    await act(() => tab('Mês').click());
    expect(store.month()).toBe(shiftMonth(now, -3));
  });

  it('as setas levam o intervalo um mês, com o mesmo tamanho, sem passar do primeiro; Até hoje o traz de volta', async () => {
    await open(`/gastos?vista=geral&de=${shiftMonth(now, -13)}&ate=${shiftMonth(now, -12)}`);
    const prev = () => el().querySelector<HTMLButtonElement>('[aria-label="Mês anterior"]')!;
    await act(() => prev().click());
    expect(title()).toBe(label(shiftMonth(now, -14), shiftMonth(now, -13)));
    expect(prev().disabled).toBeTrue();
    await act(() => el().querySelector<HTMLButtonElement>('.hoje')!.click());
    expect(title()).toBe(label(shiftMonth(now, -1)));
    expect(el().querySelector('.hoje')!.getAttribute('aria-current')).toBe('date');
    expect(el().querySelector('.hoje')!.getAttribute('aria-disabled')).toBe('true');
  });

  it('os endereços de antes continuam abrindo, e os meses de antes do primeiro não aparecem', async () => {
    await open('/gastos?vista=3');
    expect(title()).toBe(label(shiftMonth(now, -2)));
    await open(`/gastos?vista=3&mes=${shiftMonth(now, -8)}`);
    expect(title()).toBe(label(shiftMonth(now, -10), shiftMonth(now, -8)));
    await open('/gastos?vista=geral&de=2001-01&ate=2001-05');
    expect(title()).toBe(label(shiftMonth(now, -14), shiftMonth(now, -14)));
    await open(`/gastos?vista=geral&de=xx&ate=${now}`);
    expect(title()).toBe(label(shiftMonth(now, -5)));
  });

  it('o Guardado: uma tirinha no mês, que leva à peça inteira na Visão geral; sem investimento, nenhum dos dois', async () => {
    await open('/gastos');
    expect(el().querySelector('app-spending-saved-line')).toBeNull();
    TestBed.inject(SpendingStore).addAcerto(`${now}-01`, 735100);
    await open('/gastos?vista=geral');
    expect(el().querySelector('app-spending-saved')).not.toBeNull();
    expect(el().querySelector('app-spending-saved-line')).toBeNull();
    await act(() => tab('Mês').click());
    expect(el().querySelector('app-spending-saved')).toBeNull();
    await act(() => el().querySelector<HTMLButtonElement>('app-spending-saved-line .tira')!.click());
    expect(el().querySelector('app-spending-saved')).not.toBeNull();
    await act(() => el().querySelector<HTMLButtonElement>('app-spending-saved .ajustar')!.click());
    expect(el().querySelector('app-spending-config app-spending-acertos')).not.toBeNull();
  });

  it('um livro só com acertos começa no primeiro deles', async () => {
    const store = TestBed.inject(SpendingStore);
    for (const e of store.entries()) store.remove(e.id);
    store.addAcerto(`${shiftMonth(now, -3)}-01`, 735100);
    await open('/gastos?vista=geral');
    expect(title()).toBe(label(shiftMonth(now, -3)));
    expect(el().querySelector('app-spending-saved app-spending-curve figure')).not.toBeNull();
  });

  it('tocar numa coluna abre o mês; com mais de doze, o mês a mês fica denso', async () => {
    await open(`/gastos?vista=geral&de=${shiftMonth(now, -14)}&ate=${now}`);
    expect(el().querySelector('app-spending-columns .pe')!.classList).toContain('denso');
    expect(el().querySelectorAll('app-spending-columns .coluna').length).toBe(15);
    await act(() => el().querySelectorAll<HTMLButtonElement>('app-spending-columns .coluna')[6].click());
    expect(title().toLowerCase()).toContain(periodLabel({ from: shiftMonth(now, -8), to: shiftMonth(now, -8) }));
    expect(el().querySelector('app-spending-tape')).not.toBeNull();
  });
});
