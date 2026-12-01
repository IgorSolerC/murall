import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Entry, refundsByExpense, rowsIn } from '../core/spending';
import { SpendingStore } from '../core/spending-store';
import { SpendingTape } from './spending-tape';

/** O que cada linha da fita diz, e onde (ui/spending-tape.ts e ui/spending-line.ts). */

const MONTH = '2026-11';
let seq = 0;
function entry(over: Partial<Entry> & { id: string }): Entry {
  const at = `2026-11-01T10:00:00.${String(++seq).padStart(3, '0')}Z`;
  return { title: over.id, amount: 1000, flow: 'saida', category: 'comida', pay: 'avista', date: '2026-11-10', createdAt: at, at, ...over };
}

describe('Gastos: as linhas da fita', () => {
  let fixture: ComponentFixture<SpendingTape>;
  let host: HTMLElement;
  let store: SpendingStore;
  const line = (id: string) => host.querySelector<HTMLElement>(`.botao[data-lancamento="${id}"]`)!;
  const texts = (id: string, side: string) => [...line(id).querySelectorAll(`.pe${side} .texto`)].map((t) => t.textContent!.trim());
  const left = (id: string) => texts(id, ':not(.direita)');
  const right = (id: string) => texts(id, '.direita');
  const value = (id: string) => line(id).querySelector('.valor')!.textContent;

  function draw(list: Entry[], inputs: Record<string, unknown> = {}): void {
    for (const e of list) store.save(e);
    fixture = TestBed.createComponent(SpendingTape);
    const all = { month: MONTH, rows: rowsIn(store.entries(), MONTH), ...inputs };
    for (const [k, v] of Object.entries(all)) fixture.componentRef.setInput(k, v);
    host = fixture.nativeElement;
    document.body.appendChild(host);
    fixture.detectChanges();
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    store = TestBed.inject(SpendingStore);
  });
  afterEach(() => {
    host.remove();
    localStorage.clear();
  });

  it('o Voltou de um fixo e de uma parcela aparece só no mês que voltou', () => {
    const list = [
      entry({ id: 'netflix', monthly: true, date: '2026-08-05' }),
      entry({ id: 'violao', pay: 'parcelado', installments: 10, date: '2026-08-10' }),
      entry({ id: 'volta-n', flow: 'entrada', category: 'reembolso', pay: undefined, amount: 300, refundOf: 'netflix', refundMonth: '2026-11' }),
      entry({ id: 'volta-v', flow: 'entrada', category: 'reembolso', pay: undefined, amount: 400, refundOf: 'violao', refundMonth: '2026-10' }),
    ];
    draw(list, { refunds: refundsByExpense(list) });
    expect(right('netflix')).toEqual(['Voltou 3,00', 'Todo mês']);
    expect(right('violao')).toEqual(['4ª de 10']);
  });

  it('à esquerda do pé, o que ele é; à direita, só o valor e o pagamento', () => {
    const bruna = store.addPerson('Bruna').id;
    const tata = store.addPerson('Tata').id;
    draw(
      [
        entry({ id: 'cafe', need: 'luxo', people: ['eu', bruna, tata] }),
        entry({ id: 'aluguel', category: 'aluguel', monthly: true, pay: 'pix', need: 'indispensavel' }),
        entry({ id: 'violao', category: 'luxo', pay: 'parcelado', installments: 10, date: '2026-06-10', need: 'conforto' }),
        entry({ id: 'panelas', category: 'presente', amount: 140000, people: [bruna] }),
        entry({ id: 'sumiu', category: 'naoexiste' }),
        entry({ id: 'renda', flow: 'entrada', category: 'renda', pay: undefined, amount: 314800 }),
      ],
      { refunds: new Map([['panelas', 70000]]) },
    );
    expect(left('cafe')).toEqual(['Comida', 'Bruna, Tata', 'Luxo']);
    expect(right('cafe')).toEqual([]);
    expect(line('cafe').querySelector('.direita')).toBeNull();
    // o indispensável é o normal: não se diz; o Pix e o Todo mês são do pagamento
    expect(left('aluguel')).toEqual(['Aluguel']);
    expect(right('aluguel')).toEqual(['Todo mês', 'Pix']);
    expect(left('violao')).toEqual(['Item', 'Conforto']);
    expect(right('violao')).toEqual(['6ª de 10']);
    expect(left('panelas')).toEqual(['Presente', 'só Bruna']);
    expect(right('panelas')).toEqual(['Voltou 700,00']);
    expect(left('sumiu')).toEqual(['Sem categoria']);
    expect(value('panelas')).toBe('1.400,00');
    expect(value('renda')).toBe('+3.148,00');
    // os desenhos: as pessoas, o voltando e o loop; a parcela e o Pix, só a palavra
    const drawn = (id: string, side: string) => [...line(id).querySelectorAll(`.pe${side} .item`)].map((i) => !!i.querySelector('lucide-icon'));
    expect(drawn('cafe', ':not(.direita)')).toEqual([false, true, false]);
    expect(drawn('panelas', '.direita')).toEqual([true]);
    expect(drawn('aluguel', '.direita')).toEqual([true, false]);
    expect(drawn('violao', '.direita')).toEqual([false]);
  });

  it('o leitor de tela ouve a linha inteira de uma vez, com o R$ que o olho lê no título', () => {
    const bruna = store.addPerson('Bruna').id;
    draw([entry({ id: 'cafe', title: 'Café', need: 'luxo', people: ['eu', bruna] })]);
    const label = line('cafe').getAttribute('aria-label')!.replace(/\s+/g, ' ');
    expect(label).toBe('10 de nov, Café, saiu R$ 10,00, Comida, À vista, Luxo, com Eu, Bruna');
    expect(line('cafe').querySelector('app-spending-line')!.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('.titulo')!.textContent).toContain('em R$');
  });

  it('com pessoas nos filtros, o valor é a parte delas e o total vem embaixo dele', () => {
    const bruna = store.addPerson('Bruna').id;
    draw([entry({ id: 'cafe', amount: 9000, people: ['eu', bruna, store.addPerson('Tata').id] })], { persons: [bruna], filtered: true, total: 1 });
    expect(value('cafe')).toBe('30,00');
    expect(right('cafe')).toEqual(['1/3 de 90,00']);
  });

  it('o dia aparece uma vez, com as linhas dele; nos maiores, cada linha com a data', () => {
    draw([
      entry({ id: 'a', date: '2026-11-10', amount: 100 }),
      entry({ id: 'b', date: '2026-11-10', amount: 300 }),
      entry({ id: 'c', date: '2026-11-08', amount: 200 }),
      entry({ id: 'fatura', date: '2026-12-02', amount: 50, shift: -1 }),
    ]);
    const days = () => [...host.querySelectorAll<HTMLElement>('.dia')].map((d) => [d.querySelector('.data')!.textContent!.trim(), Number(d.style.gridRowEnd.replace('span ', ''))]);
    expect(days()).toEqual([
      ['2dez', 1],
      ['10ter', 2],
      ['8dom', 1],
    ]);
    expect(host.querySelector('.data .outro-mes')!.textContent).toBe('dez');
    host.querySelectorAll<HTMLButtonElement>('.ordem button')[1].click();
    fixture.detectChanges();
    expect(days().map((d) => d[0])).toEqual(['10ter', '8dom', '10ter', '2dez']);
    expect([...host.querySelectorAll('.botao')].map((b) => b.getAttribute('data-lancamento'))).toEqual(['b', 'c', 'a', 'fatura']);
  });

  it('trocar a ordem com uma linha aberta não perde o que foi escrito nela', () => {
    draw([entry({ id: 'a', amount: 100, date: '2026-11-12' }), entry({ id: 'b', amount: 300 })]);
    line('a').click();
    fixture.detectChanges();
    const form = host.querySelector('app-spending-editor')!;
    host.querySelectorAll<HTMLButtonElement>('.ordem button')[1].click();
    fixture.detectChanges();
    expect(host.querySelector('app-spending-editor')).toBe(form);
  });

  it('o quadro é da cor da categoria, de quinas de leve redondas, com o desenho claro na cartolina escura', () => {
    draw([entry({ id: 'cafe' }), entry({ id: 'uber', category: 'transporte' })]);
    const tile = (id: string) => line(id).querySelector<HTMLElement>('.quadro')!;
    expect(tile('cafe').style.getPropertyValue('--cor')).toBe('var(--stock-laranja)');
    expect(getComputedStyle(tile('cafe')).borderRadius).toBe('5px');
    expect(getComputedStyle(tile('cafe')).borderWidth).toBe('0px');
    expect(tile('cafe').classList).not.toContain('escuro');
    expect(tile('uber').classList).toContain('escuro');
  });

  it('nada do pé é cortado na linha estreita, e dois pagamentos compridos ficam um embaixo do outro', () => {
    const bruna = store.addPerson('Bruna').id;
    draw([entry({ id: 'placa', title: 'Placa de vídeo', category: 'luxo', pay: 'parcelado', installments: 12, people: ['eu', bruna], need: 'luxo', amount: 28900 })], { refunds: new Map([['placa@2026-11', 12000]]) });
    for (const width of [916, 358, 288]) {
      host.style.width = `${width}px`;
      const box = line('placa').getBoundingClientRect();
      for (const item of line('placa').querySelectorAll<HTMLElement>('.texto')) {
        expect(item.scrollWidth).withContext(`${width}: ${item.textContent}`).toBeLessThanOrEqual(item.clientWidth + 1);
        expect(item.getBoundingClientRect().right).withContext(`${width}: ${item.textContent}`).toBeLessThanOrEqual(box.right + 0.5);
      }
      const [back, part] = [...line('placa').querySelectorAll('.direita .item')].map((i) => i.getBoundingClientRect());
      if (width < 400) expect(part.top).toBeGreaterThanOrEqual(back.bottom - 1);
      else expect(Math.abs(part.top - back.top)).toBeLessThan(3);
    }
  });
});
