import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SpendingStore } from '../core/spending-store';
import { SpendingConfig } from './spending-config';
import { Toasts } from './toast';

const norm = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();

describe('Gastos: as configurações (a engrenagem)', () => {
  let fixture: ComponentFixture<SpendingConfig>;
  let store: SpendingStore;
  const el = () => fixture.nativeElement as HTMLElement;
  const input = () => el().querySelector<HTMLInputElement>('input[type="date"]')!;
  const type = (v: string) => {
    input().value = v;
    input().dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  async function open(start?: string): Promise<void> {
    fixture = TestBed.createComponent(SpendingConfig);
    if (start) fixture.componentRef.setInput('start', start);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  beforeEach(() => {
    localStorage.removeItem('meu-mural:gastos:v1');
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    store = TestBed.inject(SpendingStore);
  });
  afterEach(() => {
    fixture.destroy();
    localStorage.removeItem('meu-mural:gastos:v1');
  });

  it('abre na parte pedida, e o índice troca de parte (as setas também)', async () => {
    await open('categorias');
    expect(el().querySelector('h3')!.textContent).toBe('Categorias');
    expect(el().querySelector('app-spending-categories')).not.toBeNull();
    const tabs = [...el().querySelectorAll<HTMLElement>('.parte')];
    expect(tabs.map((t) => norm(t.querySelector('.parte-nome')!.textContent))).toEqual(['Geral', 'Categorias', 'Pessoas', 'Guardado']);
    tabs[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    expect(el().querySelector('app-spending-people-list')).not.toBeNull();
    tabs[0].click();
    fixture.detectChanges();
    expect(input()).not.toBeNull();
  });

  it('investimentos nos totais: à parte é o padrão; escolher 100% reais grava e vale na hora', async () => {
    await open();
    const radios = [...el().querySelectorAll<HTMLInputElement>('input[name="gcfg-real"]')];
    expect(radios.map((r) => norm(r.closest('label')!.textContent))).toEqual(['À parte', '100% reais']);
    expect(radios.map((r) => r.checked)).toEqual([true, false]);
    radios[1].click();
    fixture.detectChanges();
    expect(store.real()).toBeTrue();
    expect(norm(radios[1].closest('fieldset')!.querySelector('.linha-desc')!.textContent)).toContain('o dinheiro que passou pela conta');
    radios[0].click();
    fixture.detectChanges();
    expect(store.real()).toBeFalse();
  });

  it('o ícone da categoria: o recomendado já vem marcado na cartela; escolhe outro, e volta ao recomendado', async () => {
    await open('categorias');
    const icon = () => [...el().querySelectorAll<HTMLButtonElement>('app-spending-categories .icone')].find((b) => b.getAttribute('aria-label')!.startsWith('Ícone de Comida'))!;
    const pick = async (selector: string) => {
      icon().click();
      fixture.detectChanges();
      await fixture.whenStable();
      const sheet = el().querySelector('dialog.cartela-de-icones')!;
      expect(norm(sheet.querySelector('h2')!.textContent)).toBe('Ícone de Comida');
      sheet.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
      await fixture.whenStable();
    };
    expect(icon().getAttribute('aria-label')).toBe('Ícone de Comida: Comida');
    icon().click();
    fixture.detectChanges();
    await fixture.whenStable();
    const chart = el().querySelector('dialog.cartela-de-icones')!;
    expect(chart.querySelector('.op[aria-checked="true"]')!.getAttribute('aria-label')).toBe('Comida');
    // no recomendado não há para onde voltar, e tocar nele não guarda nada
    expect(chart.querySelector('.sem')).toBeNull();
    chart.querySelector<HTMLButtonElement>('.op[aria-checked="true"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(store.category('comida')!.icon).toBeUndefined();
    await pick('.op[aria-label="Pizza"]');
    expect(store.category('comida')!.icon).toBe('pizza');
    expect(icon().getAttribute('aria-label')).toBe('Ícone de Comida: Pizza');
    // escolher o mesmo não mexe na data da mudança (nada a sincronizar)
    const at = store.category('comida')!.at;
    await pick('.op[aria-label="Pizza"]');
    expect(store.category('comida')!.at).toBe(at);
    await pick('.sem');
    expect(store.category('comida')!.icon).toBeUndefined();
    expect(icon().getAttribute('aria-label')).toBe('Ícone de Comida: Comida');
  });

  it('a categoria que a pessoa cria já nasce com o ícone recomendado para o nome', async () => {
    await open('categorias');
    const form = el().querySelector('app-spending-categories form')!;
    form.querySelector<HTMLInputElement>('input')!.value = 'Veterinário';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    const labels = [...el().querySelectorAll('app-spending-categories .icone')].map((b) => b.getAttribute('aria-label'));
    expect(labels).toContain('Ícone de Veterinário: Cachorro');
  });

  it('Guardado: acertar grava, apagar tira com o Desfazer, e o que falta é dito', async () => {
    await open('guardado');
    const form = el().querySelector<HTMLFormElement>('app-spending-acertos form')!;
    // sem taxa ainda, o campo em foco é o dela
    expect(el().querySelector('.taxa input')!.hasAttribute('autofocus')).toBeTrue();
    const value = form.querySelector<HTMLInputElement>('input[type="text"]')!;
    const day = form.querySelector<HTMLInputElement>('input[type="date"]')!;
    expect(value.hasAttribute('autofocus')).toBeFalse();
    const send = (v: string, d: string) => {
      value.value = v;
      day.value = d;
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();
    };
    const lines = () => [...el().querySelectorAll('.acerto-linha')].map((l) => norm([...l.querySelectorAll('span')].map((s) => s.textContent).join(' ')));
    send('', '2026-02-10');
    expect(norm(el().querySelector('.erro')!.textContent)).toContain('Falta o valor');
    send('10', '2999-01-01');
    expect(norm(el().querySelector('.erro')!.textContent)).toContain('já passou');
    expect(store.acertos()).toEqual([]);
    send('52.300', '2026-02-10');
    expect(el().querySelector('.erro')).toBeNull();
    expect(value.value).toBe('');
    send('52300,50', '2026-03-10');
    // zero vale: quem tirou tudo
    send('0', '2026-01-10');
    expect(lines()).toEqual(['10/03/2026 R$ 52.300,50', '10/02/2026 R$ 52.300,00', '10/01/2026 R$ 0,00']);
    el().querySelector<HTMLButtonElement>('.acerto-linha .apagar')!.click();
    fixture.detectChanges();
    expect(lines().length).toBe(2);
    const toast = TestBed.inject(Toasts).current()!;
    expect(toast.text).toBe('O acerto de 10/03/2026 foi apagado');
    toast.action!.run();
    fixture.detectChanges();
    expect(lines()[0]).toBe('10/03/2026 R$ 52.300,50');
  });

  it('Guardado: a taxa fica salva, diz a do ano e o que entra na próxima virada, e cada época tem a sua', async () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 11, 5, 12));
    try {
      store.addAcerto('2026-12-02', 1000000);
      await open('guardado');
      const rate = el().querySelector<HTMLInputElement>('.taxa input')!;
      const put = (v: string) => {
        rate.value = v;
        rate.dispatchEvent(new Event('change'));
        fixture.detectChanges();
      };
      const sum = () => norm([...el().querySelectorAll('.rende-conta > span')].map((s) => s.textContent).join(' '));
      const list = () => [...el().querySelectorAll('[aria-labelledby="gac-rende"] .acerto-linha')].map((l) => norm([...l.querySelectorAll('span')].map((s) => s.textContent).join(' ')));
      expect(sum()).toBe('');
      put('1,05%');
      expect(rate.value).toBe('1,05');
      expect(sum()).toBe('≈ 13,4% ao ano em 1º de janeiro, + R$ 105');
      put('muito');
      expect(rate.value).toBe('1,05');
      expect(list()).toEqual([]);
      jasmine.clock().mockDate(new Date(2027, 1, 5, 12));
      put('0,8');
      expect(list()).toEqual(['Desde março de 2027 0,8%', 'No começo 1,05%']);
      el().querySelector<HTMLButtonElement>('[aria-labelledby="gac-rende"] .apagar')!.click();
      fixture.detectChanges();
      expect(list()).toEqual([]);
      const toast = TestBed.inject(Toasts).current()!;
      expect(toast.text).toBe('A taxa desde março de 2027 foi apagada');
      toast.action!.run();
      fixture.detectChanges();
      expect(list().length).toBe(2);
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('a data de início vale na hora, diz o que esconde, e o Tirar volta atrás', async () => {
    await open();
    expect(el().querySelector('.inicio .link')).toBeNull();
    type('2026-02-14');
    expect(store.startDay()).toBe('2026-02-14');
    expect(norm(el().querySelector('.linha-desc')!.textContent)).toBe('Os meses antes de fevereiro de 2026 não aparecem. Nada é apagado.');
    (el().querySelector('.inicio .link') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(store.startDay()).toBeNull();
    expect(input().value).toBe('');
  });

  it('um dia que ainda vem (ou um ano pela metade) não vale, e o campo volta ao que estava; vazio, tira', async () => {
    await open();
    type('2020-03-01');
    for (const bad of ['2999-01-01', '0202-03-01']) {
      type(bad);
      expect(store.startDay()).toBe('2020-03-01');
      // enquanto se digita o campo não muda debaixo do cursor; ao sair dele, mostra o que vale
      expect(input().value).toBe(bad);
      input().dispatchEvent(new FocusEvent('blur'));
      expect(input().value).toBe('2020-03-01');
    }
    type('');
    expect(store.startDay()).toBeNull();
  });
});
