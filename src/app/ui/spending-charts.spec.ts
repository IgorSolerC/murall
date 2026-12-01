import { Type, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Entry } from '../core/spending';
import { categoryLines, periodMonths, periodSpends } from '../core/spending-period';
import { SpendingColumns } from './spending-columns';
import { SpendingGrid } from './spending-grid';
import { SpendingTop } from './spending-top';

let seq = 0;
function entry(over: Partial<Entry>): Entry {
  seq++;
  const at = `2026-10-01T10:00:00.${String(seq).padStart(3, '0')}Z`;
  return { id: `c${seq}`, title: 'Coisa', amount: 1000, flow: 'saida', category: 'outros', pay: 'avista', date: '2026-10-05', createdAt: at, at, ...over };
}

const entries = [
  entry({ title: 'Aluguel', amount: 150000, category: 'aluguel', date: '2026-08-10', monthly: true, pay: 'pix' }),
  entry({ title: 'Violão', amount: 10000, category: 'luxo', date: '2026-09-03', installments: 3, pay: 'parcelado' }),
  entry({ title: 'Ifood', amount: 4000, category: 'comida', date: '2026-10-02' }),
  entry({ title: 'Mercado', amount: 30000, category: 'mercado', date: '2026-09-12', pay: 'pix' }),
  entry({ title: 'Salário', amount: 500000, flow: 'entrada', category: 'renda', date: '2026-08-05', monthly: true, pay: undefined }),
];

/** O texto com os espaços de sempre (o R$ leva um espaço que não quebra). */
const norm = (t: string | null) => (t ?? '').replace(/\s+/g, ' ').trim();

function render<T>(type: Type<T>, inputs: Record<string, unknown>): ComponentFixture<T> {
  const fixture = TestBed.createComponent(type);
  for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  return fixture;
}

describe('Gastos: os gráficos e a vista de vários meses', () => {
  beforeEach(() => {
    localStorage.removeItem('meu-mural:gastos:v1');
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  });

  it('as colunas: uma por mês, a do mês aberto marcada, e tocar abre o mês', () => {
    const months = periodMonths(entries, '2026-10', 3);
    const f = render(SpendingColumns, { months, month: '2026-10' });
    const cols = [...(f.nativeElement as HTMLElement).querySelectorAll('.coluna')] as HTMLButtonElement[];
    expect(cols.length).toBe(3);
    expect(cols[2].classList).toContain('aberta');
    expect(norm(cols[0].getAttribute('aria-label'))).toContain('agosto de 2026: saiu R$ 1.500,00');
    const gone: string[] = [];
    f.componentInstance.go.subscribe((m) => gone.push(m));
    cols[1].click();
    expect(gone).toEqual(['2026-09']);
  });

  it('as colunas pequenas (vista de um mês): sem a média e sem o saldo embaixo; com uma categoria, a parte dela', () => {
    const months = periodMonths(entries, '2026-10', 3);
    const big = render(SpendingColumns, { months, month: '2026-10' }).nativeElement as HTMLElement;
    expect(norm(big.querySelector('.legenda')!.textContent)).toBe('fixos e parcelasuma vezentroumédia');
    expect(big.querySelectorAll('.media').length).toBe(1);
    expect(big.querySelectorAll('.pe small').length).toBe(3);
    const small = render(SpendingColumns, { months, month: '2026-10', compact: true, focus: 'mercado' }).nativeElement as HTMLElement;
    expect(norm(small.querySelector('.legenda')!.textContent)).toBe('Mercadoo restoentrou');
    expect(small.querySelectorAll('.media, .pe small').length).toBe(0);
    expect(small.querySelectorAll('.coluna').length).toBe(3);
    // o valor em cima é o da categoria (o mercado só teve em setembro)
    expect([...small.querySelectorAll('.valor')].map((v) => norm(v.textContent))).toEqual(['R$ 300']);
  });

  it('trocar de mês com o mouse numa coluna que deixa de existir: a dica só some', () => {
    const f = render(SpendingColumns, { months: periodMonths(entries, '2026-10', 3), month: '2026-10', compact: true });
    const el = f.nativeElement as HTMLElement;
    el.querySelectorAll('.coluna')[2].dispatchEvent(new PointerEvent('pointerenter'));
    f.detectChanges();
    expect(el.querySelector('.dica')).not.toBeNull();
    f.componentRef.setInput('months', periodMonths(entries, '2026-09', 2));
    f.detectChanges();
    expect(el.querySelector('.dica')).toBeNull();
  });

  it('a tabela: uma linha por categoria e o total de cada mês; tocar escolhe a categoria', () => {
    const months = periodMonths(entries, '2026-10', 3);
    const f = render(SpendingGrid, { months, lines: categoryLines(months), month: '2026-10' });
    const root = f.nativeElement as HTMLElement;
    const rows = [...root.querySelectorAll('tbody tr')];
    expect(rows.length).toBe(4);
    expect(rows[0].textContent).toContain('Aluguel');
    expect([...root.querySelectorAll('tfoot td')].slice(0, 3).map((td) => norm(td.textContent))).toEqual(['1.500', '1.900', '1.640']);
    const picked: (string | null)[] = [];
    f.componentInstance.pick.subscribe((p) => picked.push(p));
    (rows[1].querySelector('button') as HTMLButtonElement).click();
    expect(picked).toEqual(['mercado']);
  });

  it('os maiores gastos: o fixo somado nos meses, e tocar abre o último mês dele', () => {
    const months = periodMonths(entries, '2026-10', 3);
    const f = render(SpendingTop, { spends: periodSpends(months, entries) });
    const lines = [...(f.nativeElement as HTMLElement).querySelectorAll('.linha')] as HTMLButtonElement[];
    expect(lines[0].textContent).toContain('Aluguel');
    expect(norm(lines[0].textContent)).toContain('R$ 4.500,00');
    const gone: string[] = [];
    f.componentInstance.go.subscribe((m) => gone.push(m));
    lines[0].click();
    expect(gone).toEqual(['2026-10']);
  });
});
