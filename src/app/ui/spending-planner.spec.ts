import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MonthRange } from '../core/spending-period';
import { SpendingPlanner } from './spending-planner';

describe('Gastos: o planner da Visão geral', () => {
  let f: ComponentFixture<SpendingPlanner>;
  let ranges: MonthRange[];
  let done: number;
  const el = () => f.nativeElement as HTMLElement;
  const cell = (m: string) => el().querySelector<HTMLButtonElement>(`[data-mes="${m}"]`)!;
  const painted = () => [...el().querySelectorAll<HTMLElement>('.dentro')].map((b) => b.dataset['mes']);
  const at = (m: string) => {
    const b = cell(m).getBoundingClientRect();
    return { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, bubbles: true };
  };
  const down = (m: string) => {
    cell(m).dispatchEvent(new PointerEvent('pointerdown', at(m)));
    f.detectChanges();
  };
  const over = (m: string) => {
    cell(m).dispatchEvent(new PointerEvent('pointermove', at(m)));
    f.detectChanges();
  };
  const up = () => {
    document.dispatchEvent(new PointerEvent('pointerup'));
    f.detectChanges();
  };
  const tap = (m: string) => {
    down(m);
    up();
  };
  const key = (m: string, k: string) => {
    cell(m).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    f.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    f = TestBed.createComponent(SpendingPlanner);
    f.componentRef.setInput('range', { from: '2026-11', to: '2026-12' });
    f.componentRef.setInput('first', '2025-08');
    f.componentRef.setInput('now', '2026-12');
    ranges = [];
    done = 0;
    f.componentInstance.chooseRange.subscribe((r) => ranges.push(r));
    f.componentInstance.done.subscribe(() => done++);
    f.detectChanges();
    el().scrollIntoView();
  });

  it('mostra todos os anos, do primeiro lançamento ao fim do ano que vem, com o intervalo pintado', () => {
    expect([...el().querySelectorAll('.ano-nome')].map((y) => y.textContent)).toEqual(['2025', '2026', '2027']);
    expect(painted()).toEqual(['2026-11', '2026-12']);
    expect([cell('2025-07').disabled, cell('2025-08').disabled, cell('2027-12').disabled]).toEqual([true, false, false]);
    expect(cell('2026-12').classList).toContain('agora');
    expect(el().querySelector('.conta')!.textContent).toBe('2 meses');
  });

  it('arrastar de um mês a outro escolhe o intervalo, para a frente ou para trás', () => {
    down('2026-03');
    over('2026-06');
    expect(painted()).toEqual(['2026-03', '2026-04', '2026-05', '2026-06']);
    expect(ranges).toEqual([]);
    up();
    expect(ranges).toEqual([{ from: '2026-03', to: '2026-06' }]);
    down('2026-03');
    over('2025-11');
    up();
    expect(ranges[1]).toEqual({ from: '2025-11', to: '2026-03' });
  });

  it('tocar no primeiro e no último, com o intervalo aparecendo antes; o mesmo duas vezes é só ele', () => {
    tap('2026-02');
    expect(ranges).toEqual([]);
    expect(el().querySelector('.conta')!.textContent).toBe('Agora, o último mês');
    over('2026-04');
    expect(painted()).toEqual(['2026-02', '2026-03', '2026-04']);
    tap('2026-04');
    expect(ranges).toEqual([{ from: '2026-02', to: '2026-04' }]);
    tap('2026-05');
    tap('2026-05');
    expect(ranges[1]).toEqual({ from: '2026-05', to: '2026-05' });
  });

  it('Esc desiste do começo e, sem começo, fecha; o dedo que vira rolagem não marca nada', () => {
    tap('2026-02');
    key('2026-02', 'Escape');
    expect(painted()).toEqual(['2026-11', '2026-12']);
    expect(done).toBe(0);
    key('2026-02', 'Escape');
    expect(done).toBe(1);
    down('2026-02');
    document.dispatchEvent(new PointerEvent('pointercancel'));
    f.detectChanges();
    expect(painted()).toEqual(['2026-11', '2026-12']);
    expect(ranges).toEqual([]);
  });

  it('pelo teclado: as setas andam (sem chegar na página), e Enter marca as duas pontas', async () => {
    let leaked = 0;
    const listen = () => leaked++;
    document.addEventListener('keydown', listen);
    key('2026-12', 'ArrowUp');
    await f.whenStable();
    expect(document.activeElement).toBe(cell('2025-12'));
    cell('2025-12').click();
    key('2025-12', 'ArrowRight');
    await f.whenStable();
    cell('2026-01').click();
    expect(ranges).toEqual([{ from: '2025-12', to: '2026-01' }]);
    key('2026-01', 'Home');
    await f.whenStable();
    expect(document.activeElement).toBe(cell('2025-08'));
    document.removeEventListener('keydown', listen);
    expect(leaked).toBe(0);
  });
});
