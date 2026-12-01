import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { brl } from '../core/spending';
import { BreakdownPart, Dimension, DimensionId } from '../core/spending-breakdown';
import { PartPick } from '../core/spending-filter';
import { SpendingBreakdown } from './spending-breakdown';

const KEY = 'meu-mural:gastos-divisao:v1';

function dim(id: DimensionId, name: string, parts: [string, string, number, Partial<BreakdownPart>?][]): Dimension {
  const total = parts.reduce((t, p) => t + p[2], 0) || 1;
  return {
    id,
    name,
    parts: parts.map(([pid, pname, amount, over]) => ({ id: pid, name: pname, amount, share: amount / total, values: [pid], ...over })),
  };
}

const CATEGORY = dim('category', 'Categoria', [
  ['luxo', 'Item', 60000, { color: 'lilas' }],
  ['comida', 'Comida', 30000, { color: 'laranja', budget: 20000 }],
  ['outros', 'Outros', 4000, { color: 'cinza' }],
  ['conta', 'Conta', 3000, { color: 'azul' }],
  ['mercado', 'Mercado', 3000, { color: 'verde', budget: 60000 }],
]);
const NEED = dim('need', 'Precisava?', [
  ['luxo', 'Luxo', 25000],
  ['sem', 'Sem resposta', 75000],
]);
const PERSON = dim('person', 'Pessoas', [
  ['eu', 'Eu', 90000],
  ['bruna', 'Bruna', 10000],
]);

function render(inputs: Record<string, unknown> = {}): ComponentFixture<SpendingBreakdown> {
  const fixture = TestBed.createComponent(SpendingBreakdown);
  fixture.componentRef.setInput('dimensions', [CATEGORY, NEED, PERSON]);
  for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  return fixture;
}

const norm = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();
const all = (f: ComponentFixture<unknown>, sel: string) => [...(f.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(sel)];
const lines = (f: ComponentFixture<unknown>) => all(f, '.linha').map((l) => [...l.querySelectorAll('.nome, .quanto, .parte')].map((c) => norm(c.textContent)).join(' '));
const press = (f: ComponentFixture<unknown>, el: HTMLElement) => {
  el.click();
  f.detectChanges();
};

describe('Gastos: a peça Para onde foi', () => {
  beforeEach(() => {
    localStorage.removeItem(KEY);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  });
  afterEach(() => localStorage.removeItem(KEY));

  it('todas as réguas à mostra, com os pedaços do tamanho da parte; a primeira divisão aberta', () => {
    const f = render();
    expect(all(f, '.divisao-nome').map((n) => norm(n.textContent))).toEqual(['Categoria', 'Precisava?', 'Pessoas']);
    expect(all(f, '.divisao-nome').map((d) => d.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
    expect(all(f, '.regua').map((r) => [...r.children].map((p) => Number((p as HTMLElement).style.flexGrow)))).toEqual([
      [0.6, 0.3, 0.04, 0.03, 0.03],
      [0.25, 0.75],
      [0.9, 0.1],
    ]);
  });

  it('cada linha só com o nome, o valor e a parte: nenhuma frase', () => {
    const f = render();
    press(f, all(f, '.divisao-nome')[1]);
    expect(lines(f)).toEqual([`Luxo ${norm(brl(25000))} 25%`, `Sem resposta ${norm(brl(75000))} 75%`]);
    expect(all(f, 'p').length).toBe(0);
  });

  it('a divisão escolhida fica lembrada; num mês sem ela, vale a primeira, e a lembrança fica', () => {
    const f = render();
    press(f, all(f, '.divisao-nome')[2]);
    expect(localStorage.getItem(KEY)).toBe('person');
    expect(lines(render())[0]).toContain('Eu');
    expect(lines(render({ dimensions: [CATEGORY, NEED] }))[0]).toContain('Item');
    expect(localStorage.getItem(KEY)).toBe('person');
  });

  it('tocar numa linha escolhe o pedaço no grupo da divisão; com Ctrl, ⌘ ou Shift, soma', () => {
    const f = render({ filter: { category: ['comida'] } });
    const picks: PartPick[] = [];
    f.componentInstance.pick.subscribe((p) => picks.push(p));
    const row = (name: string) => all(f, 'button.linha').find((b) => b.getAttribute('aria-label')!.startsWith(name))!;
    expect(row('Comida').getAttribute('aria-pressed')).toBe('true');
    row('Item').click();
    for (const key of ['ctrlKey', 'metaKey', 'shiftKey']) row('Item').dispatchEvent(new MouseEvent('click', { [key]: true, bubbles: true }));
    expect(picks.map((p) => [p.key, p.values, p.add])).toEqual([
      ['category', ['luxo'], false],
      ['category', ['luxo'], true],
      ['category', ['luxo'], true],
      ['category', ['luxo'], true],
    ]);
  });

  it('tocar num pedaço da régua abre a divisão dele e o escolhe; no vão da régua, só abre', () => {
    const f = render();
    const picks: PartPick[] = [];
    f.componentInstance.pick.subscribe((p) => picks.push(p));
    press(f, all(f, '.regua')[2].querySelectorAll<HTMLElement>('.pedaco')[1]);
    expect(picks).toEqual([{ key: 'person', values: ['bruna'], add: false }]);
    expect(lines(f)[0]).toContain('Eu');
    press(f, all(f, '.regua')[1]);
    expect(picks.length).toBe(1);
    expect(lines(f)[0]).toContain('Luxo');
  });

  it('a etiqueta "Relativo ao filtrado" só quando a divisão aberta é uma parte; inteira, o funil marca as que mudaram', () => {
    const f = render({ filter: { category: ['comida'] } });
    const funnels = () => all(f, '.divisao').map((d) => !!d.querySelector('.funil.ligado'));
    // a Categoria ignora o filtro dela: inteira, com a Comida acesa
    expect(all(f, 'app-filtered-mark').length).toBe(0);
    expect(funnels()).toEqual([false, true, true]);
    press(f, all(f, '.divisao-nome')[1]);
    expect(norm(all(f, 'app-filtered-mark')[0].textContent)).toBe('Relativo ao filtrado');
    expect(funnels()).toEqual([false, false, false]);
    let cleared = 0;
    f.componentInstance.clear.subscribe(() => cleared++);
    press(f, all(f, 'app-filtered-mark button')[0]);
    expect(cleared).toBe(1);
    f.componentRef.setInput('filter', {});
    f.detectChanges();
    expect(all(f, 'app-filtered-mark').length).toBe(0);
  });

  it('o escolhido (ou o que está debaixo do mouse) fica aceso na régua, e os outros recuam', () => {
    const f = render({ filter: { category: ['comida'] } });
    const back = () => all(f, '.divisao:first-child .pedaco').map((p) => p.classList.contains('recuado'));
    expect(back()).toEqual([true, false, true, true, true]);
    all(f, '.linhas > li')[0].dispatchEvent(new PointerEvent('pointerenter'));
    f.detectChanges();
    expect(back()).toEqual([false, true, true, true, true]);
    all(f, '.linhas')[0].dispatchEvent(new PointerEvent('pointerleave'));
    f.detectChanges();
    expect(back()).toEqual([true, false, true, true, true]);
    // o pedaço saiu debaixo do mouse parado: a régua inteira acesa
    all(f, '.linhas > li')[0].dispatchEvent(new PointerEvent('pointerenter'));
    f.componentRef.setInput('filter', {});
    f.componentRef.setInput('dimensions', [dim('category', 'Categoria', [['conta', 'Conta', 1000]]), NEED]);
    f.detectChanges();
    expect(back()).toEqual([false]);
    // as outras divisões não recuam
    expect(all(f, '.divisao:not(:first-child) .recuado').length).toBe(0);
    // dois escolhidos: os dois acesos
    f.componentRef.setInput('dimensions', [CATEGORY, NEED]);
    f.componentRef.setInput('filter', { category: ['comida', 'luxo'] });
    f.detectChanges();
    all(f, '.linhas')[0].dispatchEvent(new PointerEvent('pointerleave'));
    f.detectChanges();
    expect(back()).toEqual([false, false, true, true, true]);
  });

  it('o limite: o fio e de quanto ele é; passou, o valor e o fio ficam vermelhos, e o leitor de tela diz', () => {
    const f = render();
    const comida = all(f, '.linha')[1];
    expect(norm(comida.querySelector('.limite')!.textContent)).toBe('de R$ 200');
    expect(comida.querySelector('.quanto')!.classList).toContain('passou');
    expect((comida.querySelector('.foi') as HTMLElement).style.width).toBe('100%');
    expect(comida.getAttribute('aria-label')).toContain('estourou');
    expect(all(f, '.linha')[0].querySelector('.trilho')).toBeNull();
  });

  it('os pequenos se juntam em Menores, que abre e recolhe (a categoria Outros não se confunde com ele)', () => {
    const f = render();
    expect(lines(f).at(-1)).toBe(`Menores 3 ${norm(brl(10000))} 10%`);
    press(f, all(f, '.menores')[0]);
    expect(all(f, '.linha').length).toBe(5);
    expect(all(f, '.menores').length).toBe(0);
    // o botão apertado saiu da tela: o foco fica no que desfaz
    expect(document.activeElement).toBe(all(f, '.recolher')[0]);
    press(f, all(f, '.recolher')[0]);
    expect(all(f, '.linha').length).toBe(3);
    expect(document.activeElement).toBe(all(f, '.menores')[0]);
  });

  it('Ajustar só nas divisões que se ajustam, dizendo o quê', () => {
    const f = render();
    const asked: string[] = [];
    f.componentInstance.manage.subscribe((w) => asked.push(w));
    const button = () => all(f, '.cabeca button').find((b) => norm(b.textContent) === 'Ajustar');
    button()!.click();
    press(f, all(f, '.divisao-nome')[1]);
    expect(button()).toBeUndefined();
    press(f, all(f, '.divisao-nome')[2]);
    button()!.click();
    expect(asked).toEqual(['category', 'person']);
  });

  it('na vista de vários meses, sem o Sem os fixos', () => {
    expect(all(render({ fixable: false }), '.cabeca button').map((b) => norm(b.textContent))).toEqual(['Ajustar']);
  });

  it('nada saiu ainda: a peça diz, e o Ajustar continua à mão', () => {
    const f = render({ dimensions: [dim('category', 'Categoria', [])] });
    expect(norm(all(f, '.vazio')[0].textContent)).toBe('Nada saiu ainda.');
    expect(all(f, '.cabeca button').length).toBe(2);
    f.componentRef.setInput('filter', { need: ['luxo'] });
    f.detectChanges();
    expect(norm(all(f, '.vazio')[0].textContent)).toBe('Nada com esses filtros.');
  });
});
