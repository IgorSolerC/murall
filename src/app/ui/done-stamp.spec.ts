import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DoneStamp, doneSaid } from './done-stamp';

/** A fita da anotação finalizada (PLANO-SELO-FINALIZADA.md): a 5a na ficha, a 5b na compacta. */
describe('DoneStamp: a fita da finalizada', () => {
  let fixture: ComponentFixture<DoneStamp>;
  let el: HTMLElement;

  async function show(inputs: Record<string, unknown> = {}): Promise<void> {
    TestBed.configureTestingModule({ imports: [DoneStamp], providers: [provideZonelessChangeDetection()] });
    fixture = TestBed.createComponent(DoneStamp);
    fixture.componentRef.setInput('at', '2026-12-05T15:00:00.000Z');
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
    document.body.append(el);
  }

  afterEach(() => {
    el?.remove();
    fixture?.destroy();
  });

  it('na ficha: o visto e FINALIZADA numa fita verde deitada na diagonal, recortada pela caixa da quina', async () => {
    await show();
    expect(el.getAttribute('role')).toBe('img');
    expect(el.getAttribute('aria-label')).toBe('Finalizada em 5 de dezembro de 2026');
    const fita = el.querySelector<HTMLElement>('.fita')!;
    expect(fita.querySelector('.visto')).not.toBeNull();
    expect(fita.querySelector('.nome')!.textContent!.trim()).toBe('Finalizada');
    expect(getComputedStyle(fita).backgroundColor).toBe('rgb(50, 121, 59)');
    expect(getComputedStyle(fita).rotate).toBe('-45deg');
    expect(getComputedStyle(el).overflow).toBe('hidden');
    // a quina segue o canto arredondado da cartolina (a fita não sai quadrada da ficha)
    expect(getComputedStyle(el).borderBottomRightRadius).toBe('14px');
    // o nome inteiro cabe dentro da quina (no laboratório, a primeira fita cortava o "FI")
    const caixa = el.getBoundingClientRect();
    const nome = fita.querySelector('.nome')!.getBoundingClientRect();
    expect(nome.left).toBeGreaterThanOrEqual(caixa.left);
    expect(nome.top).toBeGreaterThanOrEqual(caixa.top);
    expect(nome.right).toBeLessThanOrEqual(caixa.right);
    expect(nome.bottom).toBeLessThanOrEqual(caixa.bottom);
  });

  // o dono, 07/dez: a ponta de cima da fita saía cortada reta antes da beira do papel ("fica quadrada do nada"),
  // porque a caixa da quina era mais baixa que o ponto em que a beira de fora da fita encontra o lado da ficha
  for (const size of ['card', 'compact']) {
    it(`a caixa da quina cabe a fita até a beira do papel (${size})`, async () => {
      await show({ size });
      const caixa = el.getBoundingClientRect();
      const fita = el.querySelector<HTMLElement>('.fita')!;
      const r = fita.getBoundingClientRect();
      // o meio da fita, contado da quina de baixo (para a esquerda e para cima)
      const u = caixa.right - (r.left + r.width / 2);
      const v = caixa.bottom - (r.top + r.height / 2);
      // onde a beira de fora da fita (deitada a 45°) encontra o lado direito da ficha, e o de baixo
      const encontro = u + v + fita.offsetHeight / Math.SQRT2;
      expect(encontro).toBeLessThanOrEqual(caixa.height);
      expect(encontro).toBeLessThanOrEqual(caixa.width);
    });
  }

  it('na compacta: a fita fina, só com o visto, em pé', async () => {
    await show({ size: 'compact' });
    expect(el.querySelector('.nome')).toBeNull();
    const visto = el.querySelector<SVGElement>('.visto')!;
    expect(getComputedStyle(visto).rotate).toBe('45deg');
    expect(el.getBoundingClientRect().width).toBeLessThan(60);
  });

  it('na cartolina escura, a fita clara com a letra escura', async () => {
    await show({ dark: true });
    expect(el.classList).toContain('clara');
    const fita = el.querySelector<HTMLElement>('.fita')!;
    expect(getComputedStyle(fita).backgroundColor).toBe('rgb(157, 225, 161)');
    expect(getComputedStyle(fita).color).toBe('rgb(16, 36, 26)');
  });

  it('acabou de ser finalizada: a fita entra pela quina', async () => {
    await show({ hit: true });
    expect(el.classList).toContain('batendo');
    expect(getComputedStyle(el.querySelector('.fita')!).animationName).toContain('entra');
  });

  it('doneSaid: para todos, só para você ou nada', () => {
    expect(doneSaid({ doneAt: '2026-12-05T15:00:00.000Z' }, 'finalizada')).toBe('finalizada em 5 de dezembro de 2026');
    expect(doneSaid({ doneMine: '2026-12-05T15:00:00.000Z' }, 'finalizada')).toBe('finalizada para você em 5 de dezembro de 2026');
    expect(doneSaid({}, 'finalizada')).toBe('');
  });
});
