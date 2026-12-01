import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DayBalance } from '../core/spending';
import { PartPick } from '../core/spending-filter';
import { SpendingSummary } from './spending-summary';

const norm = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();
const days = (...balances: number[]): DayBalance[] => balances.map((balance, i) => ({ day: `2026-11-${String(i + 1).padStart(2, '0')}`, balance }));

function render(inputs: Record<string, unknown> = {}): HTMLElement {
  const f = TestBed.createComponent(SpendingSummary);
  const all = { name: 'Saldo do mês', totals: { income: 314800, spent: 463573, balance: -148773 }, month: '2026-11', ...inputs };
  for (const [k, v] of Object.entries(all)) f.componentRef.setInput(k, v);
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

@Component({
  imports: [SpendingSummary],
  template: `<app-spending-summary name="Saldo do período" month="2026-11" [totals]="{ income: 0, spent: 0, balance: 0 }"><i class="dentro">colunas</i></app-spending-summary>`,
})
class Host {}

describe('Gastos: a peça do saldo', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] }));

  it('o saldo, quanto entrou e saiu, e nenhuma frase', () => {
    const el = render();
    expect(norm(el.querySelector('h2')!.textContent)).toContain('Saldo do mês');
    expect(norm(el.querySelector('.numero')!.textContent)).toBe('−R$ 1.487,73');
    expect(el.querySelector('.numero')!.classList).toContain('negativo');
    expect([...el.querySelectorAll('.contas > *')].map((s) => norm(s.textContent))).toEqual(['Entrou R$ 3.148,00', 'Saiu R$ 4.635,73']);
    expect(el.querySelectorAll('p').length).toBe(1);
  });

  it('o terceiro número é de quem usa', () => {
    const el = render({ extra: { name: 'Dá', value: 'R$ 45/dia' } });
    expect(norm(el.querySelector('.contas > span:last-child')!.textContent)).toBe('Dá R$ 45/dia');
  });

  it('filtrado, só com saídas: o número é o que saiu (sem o vermelho do saldo), e a parte do mês inteiro', () => {
    const el = render({ filter: { category: ['comida'] }, totals: { income: 0, spent: 55372, balance: -55372 }, whole: { income: 314800, spent: 463573 }, days: days(0, -10000, -55372) });
    expect(norm(el.querySelector('.saldo')!.textContent).replace(/ ?R\$/, ' R$')).toBe('Saiu R$ 553,72');
    expect(el.querySelector('.numero')!.classList).not.toContain('negativo');
    expect(norm(el.querySelector('.contas')!.textContent)).toBe('12% de R$ 4.635,73');
    expect(norm(el.querySelector('app-filtered-mark')!.textContent)).toBe('Relativo ao filtrado');
    // a linha sobe: quanto já saiu
    expect(el.querySelector('.baixo-nota')).toBeNull();
    expect(el.querySelector('figure')!.getAttribute('aria-label')).toContain('O que saiu dia a dia');
  });

  it('filtrado, só com entradas: o que entrou; com as duas, o saldo delas', () => {
    const came = render({ filter: { flow: ['entrada'] }, totals: { income: 314800, spent: 0, balance: 314800 }, whole: { income: 314800, spent: 463573 } });
    expect(norm(came.querySelector('.saldo-nome')!.textContent)).toBe('Entrou');
    expect(norm(came.querySelector('.contas')!.textContent)).toBe('100% de R$ 3.148,00');
    const both = render({ filter: { kind: ['fixo'] } });
    expect(norm(both.querySelector('.saldo-nome')!.textContent)).toBe('Saldo do mês');
    expect(both.querySelector('app-filtered-mark')).not.toBeNull();
    expect(render().querySelector('app-filtered-mark')).toBeNull();
  });

  it('o Entrou e o Saiu também filtram', () => {
    const f = TestBed.createComponent(SpendingSummary);
    for (const [k, v] of Object.entries({ name: 'Saldo', totals: { income: 10, spent: 5, balance: 5 }, month: '2026-11' })) f.componentRef.setInput(k, v);
    f.detectChanges();
    const picks: PartPick[] = [];
    f.componentInstance.pick.subscribe((p) => picks.push(p));
    const buttons = (f.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.total');
    buttons[1].click();
    buttons[0].dispatchEvent(new MouseEvent('click', { ctrlKey: true }));
    expect(picks).toEqual([
      { key: 'flow', values: ['saida'], add: false },
      { key: 'flow', values: ['entrada'], add: true },
    ]);
  });

  it('o ponto mais baixo só é escrito quando não é o último dia (que já é o saldo)', () => {
    expect(render({ days: days(0, -100, -5000) }).querySelector('.baixo-nota')).toBeNull();
    expect(norm(render({ days: days(0, -5000, -100) }).querySelector('.baixo-nota')!.textContent)).toBe('−R$ 50 dia 2');
  });

  it('a dica vale também no primeiro dia', () => {
    const f = TestBed.createComponent(SpendingSummary);
    for (const [k, v] of Object.entries({ name: 'Saldo', totals: { income: 0, spent: 0, balance: 0 }, month: '2026-11', days: days(700, 500, 100) })) f.componentRef.setInput(k, v);
    f.detectChanges();
    const plot = (f.nativeElement as HTMLElement).querySelector<HTMLElement>('.plot')!;
    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: plot.getBoundingClientRect().left }));
    f.detectChanges();
    expect(norm((f.nativeElement as HTMLElement).querySelector('.dica')!.textContent)).toBe('01 nov R$ 7,00');
  });

  it('sem os dias (vários meses), sem a linha; e o que vem dentro aparece', () => {
    expect(render().querySelector('.grafico')).toBeNull();
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    expect(norm((f.nativeElement as HTMLElement).querySelector('app-spending-summary .dentro')!.textContent)).toBe('colunas');
  });
});
