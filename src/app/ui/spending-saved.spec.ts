import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Entry, INVESTMENT, REDEMPTION } from '../core/spending';
import { SPENDING_KEY, SpendingStore } from '../core/spending-store';
import { SpendingCurve } from './spending-curve';
import { SpendingSaved } from './spending-saved';

const KEY = 'meu-mural:gastos-horizonte:v1';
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
  const pressed = () => [...el().querySelectorAll('[aria-pressed="true"]')].map((b) => norm(b.textContent));
  const type = (sel: string, v: string) => {
    const i = el().querySelector<HTMLInputElement>(sel)!;
    i.value = v;
    i.dispatchEvent(new Event('change'));
    f.detectChanges();
    return i.value;
  };
  function render(month = '2026-12'): void {
    f = TestBed.createComponent(SpendingSaved);
    f.componentRef.setInput('month', month);
    f.componentRef.setInput('today', '2026-12');
    f.detectChanges();
  }

  beforeEach(() => {
    localStorage.removeItem(SPENDING_KEY);
    localStorage.removeItem(KEY);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    store = TestBed.inject(SpendingStore);
    store.save(entry('tesouro', { monthly: true }));
    store.save(entry('resgate', { flow: 'entrada', category: REDEMPTION, amount: 50000, date: '2026-11-20' }));
  });
  afterEach(() => {
    f.destroy();
    localStorage.removeItem(SPENDING_KEY);
    localStorage.removeItem(KEY);
  });

  it('o número de hoje com o ≈; sem taxa, nada rende e a previsão não fala de rendimento', () => {
    render();
    expect(text('.saldo-nome')).toBe('Guardado');
    expect(text('.numero')).toBe('≈ R$ 2.500');
    expect(el().querySelector('.conta .contas')).toBeNull();
    // o aporte começa no que o livro já investe todo mês: 2.500 + 60 × 1.000
    expect(el().querySelector<HTMLInputElement>('.aporte input')!.value).toBe('1000,00');
    expect(text('.fim')).toBe('Em 5 anos ≈ R$ 62.500');
  });

  it('a taxa vale na hora, no passado e na previsão, e diz quanto é ao ano; o que não dá para ler não vale', () => {
    render();
    expect(type('.taxa input', '1%')).toBe('1');
    expect(store.taxas().map((t) => t.taxa)).toEqual([100]);
    // out 1.000; nov 1.010 + 1.000 − 500; dez 1.525,10 + 1.000
    expect(text('.numero')).toBe('≈ R$ 2.525');
    expect(text('.conta .contas')).toBe('Rende ≈ R$ 25/mês');
    expect(text('.ano')).toBe('≈ 12,7% ao ano');
    expect(text('.fim')).toContain('Aportado R$ 62.525');
    expect(type('.taxa input', 'muito')).toBe('1');
    expect(type('.taxa input', '')).toBe('');
    expect(store.taxas().map((t) => t.taxa)).toEqual([0]);
  });

  it('o aporte: o digitado, zero, e vazio volta ao do livro', () => {
    render();
    expect(type('.aporte input', 'R$ 2.000')).toBe('2000,00');
    expect(text('.fim')).toBe('Em 5 anos ≈ R$ 122.500');
    expect(type('.aporte input', '0')).toBe('0');
    expect(store.guardado()!.aporte).toBe(0);
    expect(text('.fim')).toBe('Em 5 anos ≈ R$ 2.500');
    expect(type('.aporte input', 'abc')).toBe('0');
    expect(store.guardado()!.aporte).toBe(0);
    expect(type('.aporte input', '')).toBe('1000,00');
  });

  it('o horizonte muda a previsão e fica neste aparelho', () => {
    render();
    expect(pressed()).toEqual(['5 anos']);
    el().querySelector<HTMLButtonElement>('.horizontes button')!.click();
    f.detectChanges();
    expect(pressed()).toEqual(['6 meses']);
    expect(text('.fim')).toBe('Em 6 meses ≈ R$ 8.500');
    expect(curve().points().length).toBe(3 + 6);
    expect(localStorage.getItem(KEY)).toBe('6');
    f.destroy();
    render();
    expect(pressed()).toEqual(['6 meses']);
  });

  it('um mês que ainda vem mostra o previsto para ele; um que passou, o de hoje', () => {
    render('2027-02');
    expect(text('.saldo-nome')).toBe('Guardado previsto · fev/27');
    expect(text('.numero')).toBe('≈ R$ 4.500');
    f.destroy();
    render('2026-10');
    expect(text('.saldo-nome')).toBe('Guardado');
    expect(text('.numero')).toBe('≈ R$ 2.500');
  });

  it('a curva: até hoje e a previsão, os acertos marcados, a data de início, e a dica é a conta do mês', () => {
    store.addAcerto('2026-11-25', 400000);
    render();
    expect(curve().ahead()).toBe(2);
    expect(curve().marks()).toEqual([1]);
    expect(
      curve()
        .points()
        .slice(0, 3)
        .map((p) => p.value),
    ).toEqual([100000, 400000, 500000]);
    expect(rows(1)).toEqual(['Guardado ≈ R$ 4.000', 'Investiu R$ 1.000,00', 'Resgate R$ 500,00', 'Acerto, dia 25 R$ 4.000,00']);
    expect(rows(3)).toEqual(['Previsto ≈ R$ 6.000', 'Aportado R$ 6.000', 'Rendeu R$ 0']);
    store.setStart('2026-11-01');
    f.detectChanges();
    expect(curve().points()[0].value).toBe(400000);
    expect(curve().marks()).toEqual([0]);
  });

  it('tocar num mês que passou o abre; na previsão, nada; no dedo, o primeiro toque só mostra a dica', () => {
    render();
    const gone: string[] = [];
    f.componentInstance.go.subscribe((m) => gone.push(m));
    const plot = el().querySelector<HTMLElement>('.plot')!;
    const press = (x: number, pointerType: string) => {
      const box = plot.getBoundingClientRect();
      const clientX = box.left + box.width * x;
      plot.dispatchEvent(new PointerEvent('pointerdown', { clientX, pointerType, bubbles: true }));
      if (pointerType === 'touch') plot.dispatchEvent(new PointerEvent('pointerleave', { pointerType }));
      plot.click();
      f.detectChanges();
    };
    press(0, 'mouse');
    expect(gone).toEqual(['2026-10']);
    press(1, 'mouse');
    expect(gone.length).toBe(1);
    press(0, 'touch');
    expect(gone.length).toBe(1);
    expect(text('.dica-nome')).toBe('outubro de 2026');
    press(0, 'touch');
    expect(gone).toEqual(['2026-10', '2026-10']);
    // tocar fora fecha a dica
    document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    f.detectChanges();
    expect(el().querySelector('.dica')).toBeNull();
  });

  it('Acertar pede a engrenagem, e um acerto muda o número na hora', () => {
    render();
    let asked = 0;
    f.componentInstance.adjust.subscribe(() => asked++);
    el().querySelector<HTMLButtonElement>('.acertar')!.click();
    expect(asked).toBe(1);
    const a = store.addAcerto('2026-12-31', 5230000);
    f.detectChanges();
    expect(text('.numero')).toBe('≈ R$ 52.300');
    store.removeAcerto(a.id);
    f.detectChanges();
    expect(text('.numero')).toBe('≈ R$ 2.500');
  });

  it('com o primeiro investimento ainda por vir, a curva sai do zero de hoje', () => {
    store.remove('tesouro');
    store.remove('resgate');
    store.save(entry('futuro', { date: '2027-03-01' }));
    render();
    expect(text('.numero')).toBe('≈ R$ 0');
    expect(curve().ahead()).toBe(0);
  });
});
