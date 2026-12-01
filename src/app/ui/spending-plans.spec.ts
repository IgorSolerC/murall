import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Entry, installmentsAhead, openPlans } from '../core/spending';
import { PartPick, SpendingFilter } from '../core/spending-filter';
import { SpendingPlans } from './spending-plans';

const at = '2026-10-01T10:00:00.000Z';
const BASE: Entry = { id: 'x', title: 'Violão', amount: 10000, flow: 'saida', category: 'outros', pay: 'parcelado', installments: 10, date: '2026-04-15', createdAt: at, at };
const norm = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();

function render(list: Entry[], filter: SpendingFilter = {}, picks: PartPick[] = []): HTMLElement {
  const f = TestBed.createComponent(SpendingPlans);
  f.componentRef.setInput('plans', openPlans(list, '2026-10'));
  f.componentRef.setInput('ahead', installmentsAhead(list, '2026-10').total);
  f.componentRef.setInput('month', '2026-10');
  f.componentRef.setInput('filter', filter);
  f.componentInstance.pick.subscribe((p) => picks.push(p));
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}
const rowOf = (el: HTMLElement, title: string) => [...el.querySelectorAll<HTMLElement>('.carne')].find((li) => li.getAttribute('aria-label')!.startsWith(title))!;
const cells = (li: HTMLElement) => ['.onde', '.falta', '.fim'].map((s) => norm(li.querySelector(s)!.textContent));
const sums = (el: HTMLElement) => [...el.querySelectorAll('.soma')].map((s) => norm(s.textContent));

describe('Gastos: as parcelas', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] }));

  it('quanto por mês e o total que ainda vem, lado a lado, sem frase; o total é a soma do que falta', () => {
    const el = render([BASE, { ...BASE, id: 'tv', title: 'TV', amount: 5000, installments: 12 }]);
    expect(sums(el)).toEqual(['R$ 150/mês', 'Total R$ 550,00']);
    expect(el.querySelector('p')).toBeNull();
    expect(cells(rowOf(el, 'Violão'))).toEqual(['7/10', 'R$ 300', 'jan/27']);
    expect(cells(rowOf(el, 'TV'))).toEqual(['7/12', 'R$ 250', 'mar/27']);
  });

  it('tocar numa compra filtra por ela (Ctrl ou Shift soma); a escolhida fica à mostra e marcada', () => {
    const many = Array.from({ length: 8 }, (_, i): Entry => ({ ...BASE, id: `p${i}`, title: `Compra ${i}`, installments: 10 + i }));
    const picks: PartPick[] = [];
    const el = render(many, { entry: ['p7'] }, picks);
    expect([...el.querySelectorAll('.carne')].map((c) => c.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false', 'false', 'false', 'true']);
    expect(norm(el.querySelector('.mais')!.textContent)).toBe('e mais 2');
    rowOf(el, 'Compra 7').click();
    rowOf(el, 'Compra 0').dispatchEvent(new MouseEvent('click', { shiftKey: true }));
    expect(picks).toEqual([
      { key: 'entry', values: ['p7'], add: false },
      { key: 'entry', values: ['p0'], add: true },
    ]);
    expect(el.querySelector('app-filtered-mark')).toBeNull();
    expect(render([], { category: ['x'] }).textContent).toContain('Nada com esses filtros.');
    expect(render(many, { category: ['x'] }).querySelector('app-filtered-mark')).not.toBeNull();
  });

  it('na última parcela, nada mais a pagar e nenhum total', () => {
    const el = render([{ ...BASE, installments: 7 }]);
    expect(cells(rowOf(el, 'Violão'))).toEqual(['7/7', '', 'última']);
    expect(sums(el)).toEqual(['R$ 100/mês']);
  });

  it('a que ainda vai começar não marca parcela neste mês nem entra no "/mês"', () => {
    const el = render([BASE, { ...BASE, id: 'mic', title: 'Mic', amount: 14308, installments: 2, date: '2026-12-01' }]);
    expect(sums(el)[0]).toBe('R$ 100/mês');
    const mic = rowOf(el, 'Mic');
    expect(mic.querySelectorAll('.canhoto.agora, .canhoto.pago').length).toBe(0);
    expect(cells(mic)).toEqual(['em dez', 'R$ 286', 'jan/27']);
  });
});
