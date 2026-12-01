import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Entry, INVESTMENT, REDEMPTION } from '../core/spending';
import { SPENDING_KEY, SpendingStore } from '../core/spending-store';
import { SpendingCurve } from './spending-curve';
import { SpendingForecast } from './spending-forecast';
import { SpendingSaved } from './spending-saved';
import { SpendingSavedLine } from './spending-saved-line';

const norm = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();
const at = '2026-10-01T10:00:00.000Z';
const entry = (id: string, over: Partial<Entry>): Entry => ({ id, title: id, amount: 100000, flow: 'saida', category: INVESTMENT, date: '2026-10-05', createdAt: at, at, ...over });

describe('Gastos: a peça Guardado', () => {
  let f: ComponentFixture<SpendingSaved>;
  let store: SpendingStore;
  const el = () => f.nativeElement as HTMLElement;
  const text = (sel: string) => norm(el().querySelector(sel)?.textContent);
  const curve = () => f.debugElement.query(By.directive(SpendingCurve)).componentInstance as SpendingCurve;
  const rows = (i: number) => curve().points()[i].rows!.map((r) => norm(`${r.name} ${r.value}`));
  const bars = () =>
    (f.debugElement.query(By.directive(SpendingForecast)).componentInstance as SpendingForecast)
      .bars()
      .map((b) => norm(`${b.label} ${Math.round(b.value / 100)}`));
  const totals = () => [...el().querySelectorAll('.contas.pe:not(.legenda) > span')].map((t) => norm(t.textContent));
  const type = (sel: string, v: string) => {
    const i = el().querySelector<HTMLInputElement>(sel)!;
    i.value = v;
    i.dispatchEvent(new Event('change'));
    f.detectChanges();
    return i.value;
  };
  function render(from = '2026-07', to = '2026-12'): void {
    f = TestBed.createComponent(SpendingSaved);
    f.componentRef.setInput('range', { from, to });
    f.componentRef.setInput('today', '2026-12');
    f.detectChanges();
  }

  beforeEach(() => {
    localStorage.removeItem(SPENDING_KEY);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    store = TestBed.inject(SpendingStore);
    store.save(entry('tesouro', { monthly: true }));
    store.save(entry('resgate', { flow: 'entrada', category: REDEMPTION, amount: 50000, date: '2026-11-20' }));
  });
  afterEach(() => {
    f.destroy();
    localStorage.removeItem(SPENDING_KEY);
  });

  it('o número de hoje; sem taxa, o convite para pô-la, e a previsão não fala de rendimento', () => {
    render();
    expect(text('.numero')).toBe('≈ R$ 2.500');
    let asked = 0;
    f.componentInstance.adjust.subscribe(() => asked++);
    el().querySelector<HTMLButtonElement>('.tinta-link')!.click();
    el().querySelector<HTMLButtonElement>('.ajustar')!.click();
    expect(asked).toBe(2);
    // a lacuna começa no que o livro já investe todo mês
    expect(el().querySelector<HTMLInputElement>('.lacuna input')!.value).toBe('1.000');
    expect(bars()).toEqual(['Hoje 2500', '6 meses 8500', '1 ano 14500', '2 anos 26500', '5 anos 62500', '10 anos 122500']);
    expect(norm(el().querySelector('.legenda')!.textContent)).toBe('posto');
    // um botão só, além do convite: nada de horizontes nem de campos de taxa
    expect(el().querySelectorAll('button').length).toBe(2);
    expect(el().querySelectorAll('input').length).toBe(1);
  });

  it('com a taxa salva: quanto rende, quanto entra na virada, o que rendeu nos meses e na previsão', () => {
    store.setRate(100);
    render();
    // out 1.000; nov 1.010 + 1.000 − 500; dez 1.525,10 + 1.000
    expect(text('.numero')).toBe('≈ R$ 2.525');
    expect(text('.alto')).toBe('Rende 1% ao mêsEm 1º de jan + R$ 25');
    expect(totals()).toEqual(['Investiu R$ 3.000', 'Resgate R$ 500', 'Rendeu ≈ R$ 25']);
    expect(norm(el().querySelector('.legenda')!.textContent)).toBe('postorendeu');
    expect(rows(1)).toEqual(['Guardado ≈ R$ 1.510', 'Investiu R$ 1.000,00', 'Resgate R$ 500,00', 'Rendeu ≈ R$ 10']);
  });

  it('a lacuna: o digitado, com centavos, zero, o que não dá para ler, e vazio volta ao do livro', () => {
    render();
    expect(type('.lacuna input', 'R$ 2.000')).toBe('2.000');
    expect(bars()[4]).toBe('5 anos 122500');
    expect(type('.lacuna input', '10,50')).toBe('10,50');
    expect(type('.lacuna input', '0')).toBe('0');
    expect(store.guardado()!.aporte).toBe(0);
    expect(bars()[5]).toBe('10 anos 2500');
    expect(type('.lacuna input', 'abc')).toBe('0');
    expect(type('.lacuna input', '')).toBe('1.000');
  });

  it('a curva é a dos meses do filtro, saindo de como o de antes fechou; os acertos marcados e a escala', () => {
    store.addAcerto('2026-11-25', 400000);
    render();
    expect(text('.nome')).toBe('Out a dez de 2026');
    expect(curve().points().map((p) => p.value)).toEqual([100000, 400000, 500000]);
    expect(curve().marks()).toEqual([1]);
    expect(curve().scale().map((s) => s.label)).toEqual(['2 mil', '4 mil']);
    expect(curve().axis().map((a) => a.label)).toEqual(['out', 'nov', 'dez']);
    expect(totals()).toEqual(['Investiu R$ 3.000', 'Resgate R$ 500', 'Acertos + R$ 2.500']);
    f.destroy();
    render('2026-11', '2026-11');
    expect(text('.nome')).toBe('Novembro de 2026');
    expect(curve().points().map((p) => p.value)).toEqual([100000, 400000]);
    expect(curve().marks()).toEqual([1]);
    f.destroy();
    // o primeiro mês de todos, sozinho, sai do zero
    render('2026-10', '2026-10');
    expect(curve().points().map((p) => p.value)).toEqual([0, 100000]);
  });

  it('meses sem nada guardado (antes de tudo, ou que ainda vêm): só a previsão', () => {
    render('2026-01', '2026-03');
    expect(el().querySelector('app-spending-curve')).toBeNull();
    f.destroy();
    render('2027-01', '2027-03');
    expect(el().querySelector('app-spending-curve')).toBeNull();
    expect(bars()[0]).toBe('Hoje 2500');
    f.destroy();
    // resgatou tudo: nem os meses zerados desenham meia peça vazia
    store.addAcerto('2026-11-30', 0);
    store.addAcerto('2026-12-31', 0);
    render('2026-12', '2026-12');
    expect(el().querySelectorAll('.parte').length).toBe(1);
  });

  it('tocar num mês o abre (menos no zero de antes de tudo); no dedo, o primeiro toque só mostra a dica', () => {
    render();
    const gone: string[] = [];
    f.componentInstance.go.subscribe((m) => gone.push(m));
    const press = (x: number, pointerType: string) => {
      const plot = el().querySelector<HTMLElement>('.plot')!;
      const box = plot.getBoundingClientRect();
      const clientX = box.left + box.width * x;
      plot.dispatchEvent(new PointerEvent('pointerdown', { clientX, pointerType, bubbles: true }));
      if (pointerType === 'touch') plot.dispatchEvent(new PointerEvent('pointerleave', { pointerType }));
      plot.click();
      f.detectChanges();
    };
    press(0, 'mouse');
    press(1, 'mouse');
    expect(gone).toEqual(['2026-10', '2026-12']);
    press(0.5, 'touch');
    expect(gone.length).toBe(2);
    expect(text('.dica-nome')).toBe('novembro de 2026');
    press(0.5, 'touch');
    expect(gone.length).toBe(3);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    f.detectChanges();
    expect(el().querySelector('.dica')).toBeNull();
    f.destroy();
    render('2026-10', '2026-10');
    f.componentInstance.go.subscribe((m) => gone.push(m));
    press(0, 'mouse');
    expect(gone.length).toBe(3);
  });

  it('a coluna da previsão mostra a conta: no mouse ao passar, no dedo ao tocar', () => {
    store.setRate(100);
    render();
    const col = el().querySelectorAll<HTMLElement>('app-spending-forecast .coluna');
    col[2].dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    f.detectChanges();
    expect(text('app-spending-forecast .dica-nome')).toBe('dezembro de 2027');
    expect(text('app-spending-forecast .dica-conta')).toMatch(/^Previsto≈ R\$ 15\.\d{3}Posto ?R\$ 14\.525Rendeu ?R\$ /);
    col[2].parentElement!.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    f.detectChanges();
    expect(el().querySelector('app-spending-forecast .dica')).toBeNull();
    const tap = () => {
      col[5].dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
      col[5].click();
      f.detectChanges();
    };
    tap();
    expect(text('app-spending-forecast .dica-nome')).toBe('dezembro de 2036');
    tap();
    expect(el().querySelector('app-spending-forecast .dica')).toBeNull();
    expect(norm(col[0].querySelector('.sr-only')!.textContent)).toBe('Hoje: cerca de R$ 2.525');
  });

  it('a tirinha do mês: quanto há e quanto rende, e nada mais; tocar pede a peça inteira', () => {
    render();
    const line = TestBed.createComponent(SpendingSavedLine);
    line.componentRef.setInput('today', '2026-12');
    line.detectChanges();
    const t = () => [...line.nativeElement.querySelectorAll('.tira > span')].map((s: Element) => norm(s.textContent));
    expect(t()).toEqual(['Guardado ≈ R$ 2.500']);
    store.setRate(100);
    line.detectChanges();
    expect(t()).toEqual(['Guardado ≈ R$ 2.525', 'Rende ≈ R$ 25/mês']);
    let more = 0;
    line.componentInstance.more.subscribe(() => more++);
    line.nativeElement.querySelector('button').click();
    expect(more).toBe(1);
    line.destroy();
  });
});
