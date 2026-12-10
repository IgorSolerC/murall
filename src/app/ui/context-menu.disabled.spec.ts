import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ContextMenu, MenuItem } from './context-menu';
import { ICON } from './icons';

describe('o menu do botão direito: a opção que não vale e as setas dos lados', () => {
  it('a opção apagada não escolhe nada e as setas pulam por ela; a seta do lado avisa a barra de menus', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(ContextMenu);
    const host = fixture.nativeElement as HTMLElement;
    document.body.appendChild(host);
    const chosen: string[] = [];
    const sides: number[] = [];
    fixture.componentInstance.sideways.subscribe((d) => sides.push(d));
    const item = (id: string, disabled = false): MenuItem => ({ id, label: id, icon: ICON.editar, disabled, run: () => chosen.push(id) });
    fixture.componentRef.setInput('caption', 'Editar');
    fixture.componentRef.setInput('sections', [[item('desfazer', true), item('copiar'), item('colar', true), item('limpar')]]);
    fixture.componentInstance.show({ key: 'editar', x: 10, y: 10, back: null, by: 'teclado' });
    await fixture.whenStable();
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('.escolha')];
    expect(buttons[0].disabled).toBeTrue();
    expect(buttons[0].getAttribute('aria-disabled')).toBe('true');
    // aberto pelo teclado, o foco vai para a primeira que vale
    expect(document.activeElement).toBe(buttons[1]);
    buttons[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(buttons[3]);
    buttons[0].click();
    expect(chosen).toEqual([]);
    buttons[3].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    buttons[3].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(sides).toEqual([1, -1]);
    fixture.destroy();
    host.remove();
  });

  it('com todas as opções apagadas, o teclado foca o painel (Esc fecha) e apertar fora não rouba o foco de volta', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(ContextMenu);
    const host = fixture.nativeElement as HTMLElement;
    const trigger = document.createElement('button');
    const other = document.createElement('button');
    document.body.append(host, trigger, other);
    try {
      fixture.componentRef.setInput('caption', 'Editar');
      fixture.componentRef.setInput('sections', [[{ id: 'desfazer', label: 'Desfazer', icon: ICON.editar, disabled: true, run: () => undefined }]]);
      fixture.componentInstance.show({ key: 'editar', x: -40, y: -40, back: trigger, by: 'teclado' });
      await fixture.whenStable();
      const panel = host.querySelector<HTMLElement>('.menu-contexto')!;
      expect(document.activeElement).toBe(panel);
      // ponto fora da tela fica encostado na margem, nunca cortado fora da viewport
      expect(parseInt(panel.style.left, 10)).toBeGreaterThanOrEqual(8);
      expect(parseInt(panel.style.top, 10)).toBeGreaterThanOrEqual(8);
      panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(panel.matches(':popover-open')).toBeFalse();
      expect(document.activeElement).toBe(trigger);
      // apertar fora fecha sem puxar o foco de volta para o gatilho
      fixture.componentInstance.show({ key: 'editar', x: 20, y: 20, back: trigger, by: 'mouse' });
      await fixture.whenStable();
      expect(document.activeElement).toBe(panel);
      other.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      expect(panel.matches(':popover-open')).toBeFalse();
      expect(document.activeElement).not.toBe(trigger);
    } finally {
      fixture.destroy();
      host.remove();
      trigger.remove();
      other.remove();
    }
  });
});
