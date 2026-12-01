import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CATEGORY_NAME_MAX, ME, PERSON_NAME_MAX, mergeSpending, sanitizeSpending, spendingToSync } from './spending';
import { SPENDING_KEY, SpendingStore } from './spending-store';

/** O livro dos Gastos neste navegador (core/spending-store.ts): apagar, e criar categoria e pessoa pelo nome. */
describe('SpendingStore', () => {
  let store: SpendingStore;

  beforeEach(() => {
    localStorage.removeItem(SPENDING_KEY);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    store = TestBed.inject(SpendingStore);
  });

  afterEach(() => localStorage.removeItem(SPENDING_KEY));

  it('apagar marca depois da última mudança, mesmo vinda de um relógio adiantado: não volta na junção', () => {
    const future = new Date(Date.now() + 5 * 60_000).toISOString();
    const e = { ...store.blank(), title: 'Uber', amount: 2300 };
    store.save(e);
    // a versão de um aparelho com o relógio 5 minutos adiantado
    const ahead = { ...store.get(e.id)!, title: 'Uber mudado', at: future };
    store.merge({ ...store.state(), entries: [ahead] });
    const remote = store.state();
    store.remove(e.id);
    expect(store.state().removed[e.id] > future).toBeTrue();
    store.merge(remote);
    expect(store.get(e.id)).toBeUndefined();
  });

  it('apagar uma categoria ou uma pessoa também marca depois da última mudança dela', () => {
    const future = new Date(Date.now() + 5 * 60_000).toISOString();
    const c = store.addCategory('Sushi', 'saida');
    const p = store.addPerson('Bruna');
    const remote = mergeSpending(store.state(), {
      ...store.state(),
      categories: [{ ...c, name: 'Sushi bom', at: future }],
      people: [{ ...p, name: 'Bru', at: future }],
    });
    store.merge(remote);
    store.removeCategory(c.id);
    store.removePerson(p.id);
    store.merge(remote);
    expect(store.category(c.id)).toBeUndefined();
    expect(store.person(p.id)).toBeUndefined();
  });

  it('o Investimento e o Resgate não se apagam, como os Outros', () => {
    for (const id of ['investimento', 'resgate', 'outros']) {
      store.removeCategory(id);
      expect(store.category(id)).withContext(id).toBeDefined();
    }
  });

  it('a categoria nova tem o nome que será guardado, e o mesmo nome comprido acha a mesma', () => {
    const long = 'Assinaturas de streaming e jogos online';
    const c = store.addCategory(long, 'saida');
    expect(c.name.length).toBeLessThanOrEqual(CATEGORY_NAME_MAX);
    expect(store.category(c.id)?.name).toBe(c.name);
    expect(store.addCategory(long, 'saida').id).toBe(c.id);
    expect(store.categories().filter((x) => x.name === c.name).length).toBe(1);
    // sem nome: os "Outros" da direção, sem criar nada
    const n = store.categories().length;
    expect(store.addCategory('   ', 'saida').id).toBe('outros');
    expect(store.addCategory('', 'entrada').id).toBe('outras-entradas');
    expect(store.categories().length).toBe(n);
  });

  it('a pessoa nova tem o nome que será guardado; sem nome, você', () => {
    const long = 'Maria Eduarda dos Santos Oliveira';
    const p = store.addPerson(`  ${long}  `);
    expect(p.name.length).toBeLessThanOrEqual(PERSON_NAME_MAX);
    expect(store.person(p.id)?.name).toBe(p.name);
    expect(store.addPerson(long).id).toBe(p.id);
    expect(store.addPerson('  ').id).toBe(ME);
  });
});

describe('Gastos: a data de início (as configurações do livro)', () => {
  const KEY = 'meu-mural:gastos:v1';
  let store: SpendingStore;

  beforeEach(() => {
    localStorage.removeItem(KEY);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    store = TestBed.inject(SpendingStore);
  });
  afterEach(() => localStorage.removeItem(KEY));

  it('o livro sem ela é igual ao de antes (a impressão da nuvem não muda)', () => {
    expect('settings' in store.state()).toBeFalse();
    expect(spendingToSync(store.state())).toBeNull();
    store.setStart(null);
    expect('settings' in store.state()).toBeFalse();
  });

  it('guardada e tirada, sempre mais nova que antes; sozinha já vai para a conta (é conteúdo de quem a pôs)', () => {
    store.setStart('2026-02-14');
    const first = store.state().settings!;
    expect(first.start).toBe('2026-02-14');
    expect(spendingToSync(store.state())).not.toBeNull();
    expect(sanitizeSpending(JSON.parse(JSON.stringify(store.state()))).settings).toEqual(first);
    store.setStart(null);
    expect(store.state().settings!.start).toBeUndefined();
    expect(store.state().settings!.at > first.at).toBeTrue();
  });

  it('o mês a partir do qual a página mostra nunca passa do de hoje', () => {
    expect(store.startMonth('2026-12-01')).toBeNull();
    store.setStart('2026-02-14');
    expect(store.startMonth('2026-12-01')).toBe('2026-02');
    expect(store.startMonth('2026-01-20')).toBe('2026-01');
  });

  it('entre aparelhos vale a mudada por último, dos dois lados igual; quem não tem recebe', () => {
    const base = sanitizeSpending(null);
    const a = { ...base, settings: { start: '2026-02-14', at: '2026-11-01T10:00:00.000Z' } };
    const b = { ...base, settings: { at: '2026-11-02T10:00:00.000Z' } };
    expect(mergeSpending(a, b).settings).toEqual(b.settings);
    expect(mergeSpending(b, a).settings).toEqual(b.settings);
    expect(mergeSpending(base, a).settings).toEqual(a.settings);
    expect(mergeSpending(a, base).settings).toEqual(a.settings);
    expect('settings' in mergeSpending(base, base)).toBeFalse();
  });

  it('o que não é uma data fica de fora', () => {
    for (const start of ['2026-02-31', '2026-02', 5, null]) expect(sanitizeSpending({ settings: { start, at: '2026-11-01T10:00:00.000Z' } }).settings).toEqual({ at: '2026-11-01T10:00:00.000Z' });
    for (const settings of [{ start: '2026-02-14' }, 'x', []]) expect('settings' in sanitizeSpending({ settings })).toBeFalse();
  });

  it('investimentos nos totais: à parte sem nada guardado; 100% reais vai para a conta e volta igual', () => {
    expect(store.real()).toBeFalse();
    store.setReal(false);
    expect('settings' in store.state()).toBeFalse();
    store.setReal(true);
    expect(store.real()).toBeTrue();
    expect(spendingToSync(store.state())).not.toBeNull();
    expect(sanitizeSpending(JSON.parse(JSON.stringify(store.state()))).settings!.real).toBeTrue();
    const first = store.state().settings!;
    store.setReal(false);
    expect('real' in store.state().settings!).toBeFalse();
    expect(store.state().settings!.at > first.at).toBeTrue();
    // só true vale: o resto fica de fora
    for (const real of [false, 'sim', 1]) expect('real' in sanitizeSpending({ settings: { real, at: '2026-11-01T10:00:00.000Z' } }).settings!).toBeFalse();
  });

  it('entre aparelhos, a opção vale pela hora dela: mudar a data de início no outro não a perde', () => {
    const base = sanitizeSpending(null);
    // o celular escolheu 100% reais às 10h; o computador, sem saber, mudou a data às 10h05
    const phone = { ...base, settings: { real: true as const, realAt: '2026-11-01T10:00:00.000Z', at: '2026-11-01T10:00:00.000Z' } };
    const laptop = { ...base, settings: { start: '2026-02-14', at: '2026-11-01T10:05:00.000Z' } };
    const expected = { start: '2026-02-14', real: true as const, realAt: '2026-11-01T10:00:00.000Z', at: '2026-11-01T10:05:00.000Z' };
    expect(mergeSpending(phone, laptop).settings).toEqual(expected);
    expect(mergeSpending(laptop, phone).settings).toEqual(expected);
    // voltar a à parte depois também chega: a mais nova das duas opções ganha
    const back = { ...base, settings: { start: '2026-02-14', realAt: '2026-11-01T10:10:00.000Z', at: '2026-11-01T10:10:00.000Z' } };
    expect(mergeSpending(back, mergeSpending(phone, laptop)).settings).toEqual(back.settings);
    expect(mergeSpending(mergeSpending(phone, laptop), back).settings).toEqual(back.settings);
  });

  it('trocar a data de início não perde a opção, nem a opção a data', () => {
    store.setReal(true);
    store.setStart('2026-02-14');
    expect(store.real()).toBeTrue();
    store.setReal(false);
    store.setReal(true);
    expect(store.startDay()).toBe('2026-02-14');
    store.setStart(null);
    expect(store.real()).toBeTrue();
  });

  it('o livro que soma: sem investir e resgatar à parte, com eles nos 100% reais', () => {
    store.save({ ...store.blank(), title: 'Tesouro', amount: 50000, category: 'investimento' });
    store.save({ ...store.blank(), title: 'Ifood', amount: 100 });
    expect(store.counting(store.entries()).map((e) => e.title)).toEqual(['Ifood']);
    expect(store.counting(store.entries(), ['investimento']).length).toBe(2);
    store.setReal(true);
    expect(store.counting(store.entries()).length).toBe(2);
  });

  it('mexer no livro não a perde', () => {
    store.setStart('2026-02-14');
    store.save({ ...store.blank(), title: 'Ifood', amount: 100 });
    store.addPerson('Bruna');
    expect(store.startDay()).toBe('2026-02-14');
  });
});
