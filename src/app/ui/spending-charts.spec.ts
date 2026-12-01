import { Type, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Entry, INVESTMENT, REDEMPTION } from '../core/spending';
import { PartPick } from '../core/spending-filter';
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

/** A legenda do mês a mês, linha por linha: "Saídas: fixos e parcelas · uma vez". */
const legend = (el: HTMLElement) =>
  [...el.querySelectorAll('.legenda .grupo')].map((g) => `${norm(g.querySelector('.grupo-nome')!.textContent)}: ${[...g.querySelectorAll('.itens > span')].map((i) => norm(i.textContent)).join(' · ')}`);

/** A ficha da dica: "outubro de 2026: Entrou R$ 5.000,00 · Saiu R$ 200,00 · Saldo +R$ 4.800,00". */
const tip = (el: HTMLElement) => {
  const d = el.querySelector('.dica')!;
  const cells = [...d.querySelectorAll('.dica-conta > span:not(.fio)')].map((c) => norm(c.textContent));
  const pairs = cells.flatMap((c, i) => (i % 2 ? [] : [`${c} ${cells[i + 1]}`]));
  return `${norm(d.querySelector('.dica-mes')!.textContent)}: ${pairs.join(' · ')}`;
};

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
    expect(norm(cols[0].getAttribute('aria-label'))).toContain('agosto de 2026: entrou R$ 5.000,00, saiu R$ 1.500,00, saldo R$ 3.500,00');
    const gone: string[] = [];
    f.componentInstance.go.subscribe((m) => gone.push(m));
    cols[1].click();
    expect(gone).toEqual(['2026-09']);
  });

  it('as colunas pequenas (vista de um mês): sem a média; o saldo de cada mês embaixo nas duas', () => {
    const months = periodMonths(entries, '2026-10', 3);
    const big = render(SpendingColumns, { months, month: '2026-10', average: 168000 }).nativeElement as HTMLElement;
    expect(legend(big)).toEqual(['Saídas: fixos e parcelas · uma vez · média', 'Entradas: entrou']);
    expect(big.querySelectorAll('.media').length).toBe(1);
    expect([...big.querySelectorAll('.pe .valor')].map((v) => norm(v.textContent))).toEqual(['+3.500', '+3.100', '+3.360']);
    const small = render(SpendingColumns, { months, month: '2026-10', compact: true }).nativeElement as HTMLElement;
    expect(legend(small)).toEqual(['Saídas: fixos e parcelas · uma vez', 'Entradas: entrou']);
    expect(small.querySelectorAll('.media').length).toBe(0);
    expect(small.querySelectorAll('.pe .valor').length).toBe(3);
  });

  it('com o filtro, as colunas são só o que passou; sem entradas, sem a faixa; só com entradas, são o que entrou', () => {
    const spent = render(SpendingColumns, { months: periodMonths(entries.filter((e) => e.category === 'mercado'), '2026-10', 3), month: '2026-10', compact: true }).nativeElement as HTMLElement;
    expect([...spent.querySelectorAll('.pe .valor')].map((v) => norm(v.textContent))).toEqual(['—', '−300', '—']);
    expect(spent.querySelectorAll('.papel .faixa').length).toBe(0);
    expect(spent.querySelectorAll('.barra').length).toBe(1);
    expect(legend(spent)).toEqual(['Saídas: uma vez']);
    const came = render(SpendingColumns, { months: periodMonths(entries.filter((e) => e.flow === 'entrada'), '2026-10', 3), month: '2026-10', compact: true }).nativeElement as HTMLElement;
    expect([...came.querySelectorAll('.valor')].map((v) => norm(v.textContent))).toEqual(['+5.000', '+5.000', '+5.000']);
    expect(legend(came)).toEqual(['Entradas: entrou']);
    expect(came.querySelectorAll('.barra.entrada').length).toBe(3);
  });

  it('quem manda na escala é o que saiu: uma entrada muito maior some no alto, sem achatar as colunas', () => {
    const list = [entry({ amount: 500000, date: '2026-09-02' }), entry({ amount: 400000, date: '2026-10-02' }), entry({ flow: 'entrada', amount: 5000000, category: 'renda', pay: undefined, date: '2026-09-05' }), entry({ flow: 'entrada', amount: 450000, category: 'renda', pay: undefined, date: '2026-10-05' })];
    const el = render(SpendingColumns, { months: periodMonths(list, '2026-10', 2), month: '2026-10', compact: true }).nativeElement as HTMLElement;
    const heights = (s: string) => [...el.querySelectorAll<HTMLElement>(s)].map((x) => Math.round(parseFloat(x.style.height)));
    // a maior saída ainda ocupa quase três quartos do papel (94 / 1,3)
    expect(heights('.barra')).toEqual([72, 58]);
    expect([...el.querySelectorAll('.papel .faixa')].map((x) => x.classList.contains('alem'))).toEqual([true, false]);
    expect(heights('.papel .faixa')).toEqual([100, 65]);
    // a ordem de grandeza comum: a escala acompanha as entradas, nada passa do alto
    const common = render(SpendingColumns, { months: periodMonths(entries, '2026-10', 3), month: '2026-10' }).nativeElement as HTMLElement;
    expect(common.querySelectorAll('.alem').length).toBe(3);
  });

  it('o investido é o pé da coluna, em listras verdes; o resgate continua a faixa do que entrou, em listras vermelhas', () => {
    const list = [
      entry({ title: 'Aluguel', amount: 100000, category: 'aluguel', date: '2026-10-10', monthly: true, pay: 'pix' }),
      entry({ title: 'Tesouro', amount: 50000, category: INVESTMENT, date: '2026-10-11' }),
      entry({ title: 'Ifood', amount: 50000, category: 'comida', date: '2026-10-02' }),
      entry({ title: 'Salário', amount: 150000, flow: 'entrada', category: 'renda', date: '2026-10-05', pay: undefined }),
      entry({ title: 'CDB', amount: 50000, flow: 'entrada', category: REDEMPTION, date: '2026-10-20', pay: undefined }),
    ];
    const f = render(SpendingColumns, { months: periodMonths(list, '2026-10', 1), month: '2026-10' });
    const el = f.nativeElement as HTMLElement;
    expect(legend(el)).toEqual(['Saídas: investido · fixos e parcelas · uma vez', 'Entradas: entrou · resgate']);
    const pct = (s: string, prop: 'height' | 'bottom' = 'height') => Math.round(parseFloat(el.querySelector<HTMLElement>(s)!.style[prop]));
    // a coluna: 50 investidos + 100 fixos + 50 de uma vez, de baixo para cima
    const bar = el.querySelector('.barra')!;
    expect([...bar.children].map((c) => c.className)).toEqual(['base', 'parte-investida']);
    expect([pct('.parte-investida'), pct('.base')]).toEqual([25, 50]);
    // o que entrou de verdade (150) e o resgate (50) em cima; a escala vai até os 200 que saíram
    expect(pct('.faixa:not(.faixa-resgate)')).toBe(71);
    expect([pct('.faixa-resgate', 'bottom'), pct('.faixa-resgate')]).toEqual([71, 24]);
    expect([pct('.chegou:not(.risco-resgate)', 'bottom'), pct('.risco-resgate', 'bottom')]).toEqual([71, 94]);
    expect(norm(el.querySelector('.coluna')!.getAttribute('aria-label'))).toBe(
      'outubro de 2026: entrou R$ 1.500,00, saiu R$ 1.500,00, saldo R$ 0,00; investiu R$ 500,00; resgate R$ 500,00. Abrir o mês',
    );
    el.querySelector('.coluna')!.dispatchEvent(new PointerEvent('pointerenter'));
    f.detectChanges();
    expect(tip(el)).toBe('outubro de 2026: Entrou R$ 1.500,00 · Saiu R$ 1.500,00 · Saldo R$ 0,00 · Investido R$ 500,00 · Resgate R$ 500,00');
    // as duas listras sobem para a direita: verde no investido (sai, mas é bom), vermelha no resgate (entra, mas é ruim)
    const look = (s: string) => getComputedStyle(el.querySelector(s)!).backgroundImage;
    expect(look('.parte-investida')).toContain('repeating-linear-gradient(-45deg, rgb(124, 197, 150)');
    expect(look('.faixa-resgate')).toContain('repeating-linear-gradient(-45deg, rgba(200, 90, 82, 0.45)');
  });

  it('embaixo da coluna, um número só: o saldo do mês, com o sinal e a cor; o mouse ou o toque mostram a conta', () => {
    const list = [
      entry({ title: 'Aluguel', amount: 100000, category: 'aluguel', date: '2026-09-10' }),
      entry({ title: 'Ifood', amount: 20000, category: 'comida', date: '2026-10-02' }),
      entry({ title: 'Tesouro', amount: 900000, category: INVESTMENT, date: '2026-10-11' }),
      entry({ title: 'CDB', amount: 50000, category: INVESTMENT, date: '2026-11-11' }),
      entry({ title: 'Salário', amount: 500000, flow: 'entrada', category: 'renda', date: '2026-09-05', monthly: true, pay: undefined }),
    ];
    const f = render(SpendingColumns, { months: periodMonths(list, '2026-11', 3), month: '2026-11' });
    const el = f.nativeElement as HTMLElement;
    const values = [...el.querySelectorAll<HTMLElement>('.pe .mes .valor')];
    // à parte (o padrão): investir não é gastar, e um mês de muito investimento não parece de muito gasto
    expect(values.map((v) => norm(v.textContent))).toEqual(['+4.000', '+4.800', '+5.000']);
    expect(values.every((v) => v.classList.contains('positivo'))).toBeTrue();
    expect(el.querySelectorAll('.pe .mes > *').length).toBe(6);
    // os números numa linha só
    expect(new Set(values.map((x) => Math.round(x.getBoundingClientRect().top))).size).toBe(1);
    // o mouse no número mostra a dica da coluna: a conta do mês, e o investido à parte depois do saldo
    const mes = el.querySelectorAll('.pe .mes')[1];
    mes.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    f.detectChanges();
    expect(tip(el)).toBe('outubro de 2026: Entrou R$ 5.000,00 · Saiu R$ 200,00 · Saldo +R$ 4.800,00 · Investido R$ 9.000,00');
    expect(el.querySelector('.dica .fio:not(.conta)')).not.toBeNull();
    expect(el.querySelector('.dica .num.saldo')!.classList).toContain('positivo');
    expect(el.querySelectorAll('.coluna')[1].classList).toContain('apontada');
    mes.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    f.detectChanges();
    expect(el.querySelector('.dica')).toBeNull();
    // no dedo, tocar mostra e tocar de novo esconde
    const touch = () => {
      mes.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
      mes.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      f.detectChanges();
    };
    touch();
    expect(el.querySelector('.dica')).not.toBeNull();
    touch();
    expect(el.querySelector('.dica')).toBeNull();
    // o clique do mouse não fecha a dica que o mouse abriu
    mes.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    mes.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
    mes.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    f.detectChanges();
    expect(el.querySelector('.dica')).not.toBeNull();
    mes.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    // tocar fora também esconde
    touch();
    document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    f.detectChanges();
    expect(el.querySelector('.dica')).toBeNull();
    // a coluna continua do tamanho do que saiu, com o investido no pé
    expect(el.querySelectorAll('.parte-investida').length).toBe(2);
  });

  it('com os totais 100% reais, o saldo embaixo é o de verdade, e a dica põe o resgate e o investido dentro do que entrou e saiu', () => {
    const list = [
      entry({ title: 'Ifood', amount: 20000, category: 'comida', date: '2026-10-02' }),
      entry({ title: 'Tesouro', amount: 900000, category: INVESTMENT, date: '2026-10-11' }),
      entry({ title: 'Resgate', amount: 100000, flow: 'entrada', category: REDEMPTION, date: '2026-10-12', pay: undefined }),
      entry({ title: 'Salário', amount: 500000, flow: 'entrada', category: 'renda', date: '2026-09-05', monthly: true, pay: undefined }),
    ];
    const months = periodMonths(list, '2026-10', 2);
    const real = render(SpendingColumns, { months, month: '2026-10', apart: false });
    const el = real.nativeElement as HTMLElement;
    // 6.000 entraram (com o resgate) e 9.200 saíram (com o investido)
    expect([...el.querySelectorAll('.pe .mes .valor')].map((v) => norm(v.textContent))).toEqual(['+5.000', '−3.200']);
    expect(el.querySelectorAll('.pe .mes .valor')[1].classList).toContain('negativo');
    el.querySelectorAll('.pe .mes')[1].dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    real.detectChanges();
    expect(tip(el)).toBe('outubro de 2026: Entrou R$ 6.000,00 · resgate R$ 1.000,00 · Saiu R$ 9.200,00 · investido R$ 9.000,00 · Saldo −R$ 3.200,00');
    expect(el.querySelectorAll('.dica .dentro').length).toBe(4);
    expect(el.querySelector('.dica .fio:not(.conta)')).toBeNull();
    // à parte: o saldo sem os dois (5.000 − 200)
    const apart = render(SpendingColumns, { months, month: '2026-10' }).nativeElement as HTMLElement;
    expect([...apart.querySelectorAll('.pe .mes .valor')].map((v) => norm(v.textContent))).toEqual(['+5.000', '+4.800']);
  });

  it('só o risco mais alto fica na frente da coluna, tracejado; com resgate, o verde passa por trás, cheio', () => {
    const list = [
      entry({ title: 'Ifood', amount: 200000, category: 'comida', date: '2026-09-02' }),
      entry({ title: 'Salário', amount: 150000, flow: 'entrada', category: 'renda', date: '2026-09-05', pay: undefined }),
      entry({ title: 'CDB', amount: 50000, flow: 'entrada', category: REDEMPTION, date: '2026-09-20', pay: undefined }),
      entry({ title: 'Ifood', amount: 200000, category: 'comida', date: '2026-10-02' }),
      entry({ title: 'Salário', amount: 150000, flow: 'entrada', category: 'renda', date: '2026-10-05', pay: undefined }),
    ];
    const el = render(SpendingColumns, { months: periodMonths(list, '2026-10', 2), month: '2026-10' }).nativeElement as HTMLElement;
    const [sep, out] = [...el.querySelectorAll<HTMLElement>('.coluna')];
    const line = (col: HTMLElement, s: string) => getComputedStyle(col.querySelector(s)!);
    const front = (col: HTMLElement, s: string) => Number(line(col, s).zIndex) > Number(getComputedStyle(col.querySelector('.barra')!).zIndex);
    // setembro, com resgate: o vermelho na frente e tracejado; o verde atrás e cheio
    expect(sep.querySelector('.chegou:not(.risco-resgate)')!.classList).toContain('atras');
    expect([line(sep, '.risco-resgate').borderTopStyle, front(sep, '.risco-resgate')]).toEqual(['dashed', true]);
    expect([line(sep, '.chegou.atras').borderTopStyle, front(sep, '.chegou.atras')]).toEqual(['solid', false]);
    // outubro, sem resgate: o verde é o mais alto, na frente e tracejado
    expect(out.querySelector('.atras, .risco-resgate')).toBeNull();
    expect([line(out, '.chegou').borderTopStyle, front(out, '.chegou')]).toEqual(['dashed', true]);
  });

  it('só com resgate, a faixa é toda vermelha; só com entradas na tela, o resgate é o alto da coluna', () => {
    const list = [
      entry({ title: 'Ifood', amount: 100000, category: 'comida', date: '2026-10-02' }),
      entry({ title: 'CDB', amount: 50000, flow: 'entrada', category: REDEMPTION, date: '2026-10-20', pay: undefined }),
      entry({ title: 'Salário', amount: 150000, flow: 'entrada', category: 'renda', date: '2026-09-05', pay: undefined }),
    ];
    const only = render(SpendingColumns, { months: periodMonths(list, '2026-10', 1), month: '2026-10' }).nativeElement as HTMLElement;
    expect(only.querySelectorAll('.faixa').length).toBe(1);
    expect(only.querySelectorAll('.faixa-resgate, .risco-resgate').length).toBe(2);
    expect(only.querySelector('.chegou:not(.risco-resgate)')).toBeNull();
    // nada entrou de verdade: a linha das entradas só tem o resgate
    expect(legend(only)).toEqual(['Saídas: uma vez', 'Entradas: resgate']);
    const came = render(SpendingColumns, { months: periodMonths(list.filter((e) => e.flow === 'entrada'), '2026-10', 2), month: '2026-10' }).nativeElement as HTMLElement;
    expect(legend(came)).toEqual(['Entradas: entrou · resgate']);
    expect(came.querySelector('.amostra.resgate')!.classList).toContain('cheia');
    const parts = [...came.querySelectorAll<HTMLElement>('.barra')].map((b) => b.querySelector<HTMLElement>('.parte-resgate')?.style.height ?? null);
    expect(parts).toEqual([null, '100%']);
    // o resgate é o alto da coluna, não o pé
    const mixed = render(SpendingColumns, {
      months: periodMonths([...list.filter((e) => e.flow === 'entrada'), entry({ title: 'Renda', amount: 150000, flow: 'entrada', category: 'renda', date: '2026-10-05', pay: undefined })], '2026-10', 1),
      month: '2026-10',
    }).nativeElement as HTMLElement;
    const top = mixed.querySelector('.barra')!.getBoundingClientRect().top;
    expect(Math.round(mixed.querySelector('.parte-resgate')!.getBoundingClientRect().top)).toBe(Math.round(top));
    expect(came.querySelectorAll('.faixa, .parte-investida').length).toBe(0);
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
    const f = render(SpendingGrid, { months, lines: categoryLines(months), month: '2026-10', active: 3, filter: { category: ['aluguel'] } });
    const root = f.nativeElement as HTMLElement;
    const rows = [...root.querySelectorAll('tbody tr')];
    expect(rows.length).toBe(4);
    expect(rows[0].textContent).toContain('Aluguel');
    expect([...root.querySelectorAll('tfoot td')].slice(0, 3).map((td) => norm(td.textContent))).toEqual(['1.500', '1.900', '1.640']);
    const picked: PartPick[] = [];
    f.componentInstance.pick.subscribe((p) => picked.push(p));
    (rows[1].querySelector('button') as HTMLButtonElement).click();
    expect(picked).toEqual([{ key: 'category', values: ['mercado'], add: false }]);
    // a linha inteira se toca, uma vez só (o botão do nome não conta de novo)
    rows[2].querySelector('td')!.dispatchEvent(new MouseEvent('click', { shiftKey: true, bubbles: true }));
    expect(picked.length).toBe(2);
    expect(picked[1].add).toBeTrue();
    expect(rows[0].classList).toContain('escolhida');
    // a categoria escolhida nela não a torna uma parte; um filtro de outro grupo, sim
    expect(root.querySelector('app-filtered-mark')).toBeNull();
    f.componentRef.setInput('filter', { need: ['luxo'] });
    f.detectChanges();
    expect(root.querySelector('app-filtered-mark')).not.toBeNull();
  });

  it('os maiores gastos: o fixo somado nos meses, e tocar filtra por ele', () => {
    const months = periodMonths(entries, '2026-10', 3);
    const f = render(SpendingTop, { spends: periodSpends(months, entries) });
    const lines = [...(f.nativeElement as HTMLElement).querySelectorAll('.linha')] as HTMLButtonElement[];
    expect(lines[0].textContent).toContain('Aluguel');
    // o título diz a moeda; a linha, só o número
    expect(norm(f.nativeElement.querySelector('.titulo').textContent)).toContain('em R$');
    expect(norm(lines[0].querySelector('.valor')!.textContent)).toBe('4.500,00');
    expect(lines[0].getAttribute('aria-label')).toContain('R$');
    expect([...lines[0].querySelectorAll('.direita .texto')].map((t) => t.textContent)).toEqual(['3 meses']);
    const violao = lines.find((l) => l.textContent!.includes('Violão'))!;
    expect([...violao.querySelectorAll('.direita .texto')].map((t) => t.textContent)).toEqual(['2 de 3 parcelas']);
    const picked: PartPick[] = [];
    f.componentInstance.pick.subscribe((p) => picked.push(p));
    lines[0].click();
    lines[0].dispatchEvent(new MouseEvent('click', { ctrlKey: true }));
    expect(picked.map((p) => [p.key, p.values, p.add])).toEqual([
      ['entry', [entries[0].id], false],
      ['entry', [entries[0].id], true],
    ]);
    f.componentRef.setInput('filter', { entry: [entries[0].id] });
    f.detectChanges();
    expect(lines[0].getAttribute('aria-pressed')).toBe('true');
    expect((f.nativeElement as HTMLElement).querySelector('app-filtered-mark')).toBeNull();
  });
});
