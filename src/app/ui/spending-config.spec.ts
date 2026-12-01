import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SpendingStore } from '../core/spending-store';
import { SpendingConfig } from './spending-config';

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
    expect(tabs.map((t) => norm(t.querySelector('.parte-nome')!.textContent))).toEqual(['Geral', 'Categorias', 'Pessoas']);
    tabs[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    expect(el().querySelector('app-spending-people-list')).not.toBeNull();
    tabs[0].click();
    fixture.detectChanges();
    expect(input()).not.toBeNull();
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
