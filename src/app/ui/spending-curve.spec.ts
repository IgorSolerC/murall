import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CurvePoint, SpendingCurve } from './spending-curve';

const norm = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();
const pts = (...values: number[]): CurvePoint[] => values.map((value, i) => ({ value, label: `dia ${i + 1}`, tip: `vale ${value}` }));

describe('Gastos: a curva', () => {
  let f: ComponentFixture<SpendingCurve>;
  const el = () => f.nativeElement as HTMLElement;
  const plot = () => el().querySelector<HTMLElement>('.plot')!;
  function render(inputs: Record<string, unknown>): void {
    f = TestBed.createComponent(SpendingCurve);
    for (const [k, v] of Object.entries({ label: 'A curva', ends: ['1 nov', '30 nov'], ...inputs })) f.componentRef.setInput(k, v);
    f.detectChanges();
  }
  function move(at: number): void {
    const box = plot().getBoundingClientRect();
    plot().dispatchEvent(new PointerEvent('pointermove', { clientX: box.left + box.width * at }));
    f.detectChanges();
  }
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] }));

  it('com um ponto só, ou toda em zero, não aparece', () => {
    render({ points: pts(100) });
    expect(el().querySelector('figure')).toBeNull();
    render({ points: pts(0, 0, 0) });
    expect(el().querySelector('figure')).toBeNull();
  });

  it('o nome para o leitor de tela e as pontas do eixo; a linha vermelha só abaixo do zero', () => {
    render({ points: pts(10, 20) });
    expect(el().querySelector('figure')!.getAttribute('aria-label')).toBe('A curva');
    expect([...el().querySelectorAll('.eixo span')].map((s) => s.textContent)).toEqual(['1 nov', '30 nov']);
    expect(el().querySelector('.linha.baixo')).toBeNull();
    render({ points: pts(10, -20) });
    expect(el().querySelector('.linha.baixo')).not.toBeNull();
  });

  it('o eixo é o das posições pedidas: a linha para antes do fim, com o traço de hoje onde ela para', () => {
    render({ points: pts(10, 20, 30), slots: 5, today: 2 });
    expect(el().querySelector('.linha')!.getAttribute('points')!.split(' ').map((p) => p.split(',')[0])).toEqual(['0.0', '75.0', '150.0']);
    expect(el().querySelector<HTMLElement>('.hoje')!.style.left).toBe('50%');
    expect(el().querySelector('.hoje')!.classList).not.toContain('sem-nome');
    // perto do fim, o nome de hoje cairia em cima do da ponta
    render({ points: pts(10, 20, 30, 40, 50, 60, 70, 80, 90), slots: 10, today: 8 });
    expect(el().querySelector('.hoje')!.classList).toContain('sem-nome');
    render({ points: pts(10, 20) });
    expect(el().querySelector('.hoje')).toBeNull();
  });

  it('a dica é a do ponto debaixo do mouse, e fora da linha a do último; o ponto que sumiu a leva junto', () => {
    render({ points: pts(10, 20, 30), slots: 5 });
    move(0.25);
    expect(norm(el().querySelector('.dica')!.textContent)).toBe('dia 2 vale 20');
    move(1);
    expect(norm(el().querySelector('.dica')!.textContent)).toBe('dia 3 vale 30');
    f.componentRef.setInput('points', pts(10, 20));
    f.detectChanges();
    expect(el().querySelector('.dica')).toBeNull();
  });

  it('com a área, as listras até o pé; a escala e os nomes embaixo dos pontos, sem os das pontas', () => {
    render({ points: pts(0, 50, 100), filled: true, scale: [{ value: 50, label: '50' }], axis: [{ i: 0, label: 'out' }, { i: 1, label: 'nov' }, { i: 2, label: 'dez' }] });
    expect(el().querySelector<HTMLElement>('.area-investida')!.style.clipPath).toContain('100% 100%');
    expect(norm(el().querySelector('.escala')!.textContent)).toBe('50');
    expect([...el().querySelectorAll('.eixo span')].map((s) => `${s.textContent} ${s.className}`.trim())).toEqual(['out beira', 'nov', 'dez ponta']);
    render({ points: pts(0, 50) });
    expect(el().querySelector('.area-investida')).toBeNull();
    expect(el().querySelector('.escala')).toBeNull();
  });

  it('a nota fica escrita no ponto dela', () => {
    render({ points: pts(0, -50, 0), notes: [{ i: 1, text: 'o mais baixo' }] });
    const note = el().querySelector<HTMLElement>('.baixo-nota')!;
    expect(norm(note.textContent)).toBe('o mais baixo');
    expect(note.style.left).toBe('50%');
  });
});
