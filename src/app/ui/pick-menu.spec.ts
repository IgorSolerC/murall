import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { pick, pickButton, pickLabels } from '../testing/pick';
import { PickMenu, PickOption } from './pick-menu';

@Component({
  imports: [PickMenu],
  template: `<app-pick-menu label="Ordenar" say="Ordenar por" [options]="options" [value]="value()" (picked)="value.set($event); picks.push($event)" />`,
})
class Host {
  readonly options: PickOption[] = [
    { value: 'data', label: 'Data' },
    { value: 'nome', label: 'Nome' },
    { value: 'nota:final', label: 'Média', group: 'Nota' },
  ];
  readonly value = signal('data');
  readonly picks: string[] = [];
}

describe('PickMenu (escolher um valor na barra)', () => {
  let fixture: ComponentFixture<Host>;
  let el: HTMLElement;
  const settle = () => fixture.whenStable();

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    fixture = TestBed.createComponent(Host);
    el = fixture.nativeElement;
    // no alto da janela, para o menu ter onde abrir embaixo (na suíte, outras specs deixam coisas na página)
    el.style.cssText = 'position: fixed; top: 8px; left: 8px;';
    document.body.appendChild(el);
    await settle();
  });

  afterEach(() => el.remove());

  it('é o campo impresso da barra, sem o <select> nativo: o nome, o valor de agora e a setinha', () => {
    const button = pickButton(el, 'Ordenar por')!;
    expect(el.querySelector('select')).toBeNull();
    expect(button.classList).toContain('tinta');
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    expect(button.getAttribute('aria-label')).toBe('Ordenar por: Data');
    expect(button.querySelector('.campo-pre')!.textContent).toBe('Ordenar');
    expect(button.querySelector('.campo-val')!.textContent).toBe('Data');
  });

  it('abre o menu de feltro do site, com o tique na de agora e as notas numa leva só delas', async () => {
    const button = pickButton(el, 'Ordenar por')!;
    button.click();
    await settle();
    const menu = document.getElementById(button.getAttribute('aria-controls')!)!;
    expect(menu.matches(':popover-open')).toBeTrue();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(menu.querySelector('.legenda')!.textContent!.trim()).toBe('Ordenar por');
    expect(menu.querySelectorAll('.leva').length).toBe(2);
    const chosen = menu.querySelector('[data-k="data"]')!;
    expect(chosen.querySelector('.marcada')).not.toBeNull();
    expect(menu.querySelector('[data-k="nome"] .marcada')).toBeNull();
    // aberto embaixo do campo
    expect(menu.getBoundingClientRect().top).toBeGreaterThanOrEqual(button.getBoundingClientRect().bottom);
  });

  it('a opção tocada vale e o menu fecha; a de agora de novo não avisa nada', async () => {
    expect(await pickLabels(el, 'Ordenar por', settle)).toEqual(['Data', 'Nome', 'Nota: Média']);
    await pick(el, 'Ordenar por', 'nota:final', settle);
    expect(fixture.componentInstance.picks).toEqual(['nota:final']);
    expect(pickButton(el, 'Ordenar por')!.getAttribute('aria-label')).toBe('Ordenar por: Média');
    expect(pickButton(el, 'Ordenar por')!.getAttribute('aria-expanded')).toBe('false');
    await pick(el, 'Ordenar por', 'nota:final', settle);
    expect(fixture.componentInstance.picks).toEqual(['nota:final']);
  });

  it('pelo teclado, a seta para baixo abre com o foco na opção de agora', async () => {
    fixture.componentInstance.value.set('nome');
    await settle();
    const button = pickButton(el, 'Ordenar por')!;
    button.focus();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await settle();
    await new Promise((r) => requestAnimationFrame(r));
    expect(document.activeElement?.getAttribute('data-k')).toBe('nome');
  });
});
