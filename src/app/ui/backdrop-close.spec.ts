import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BackdropClose, OwnCancel } from './backdrop-close';

@Component({
  imports: [BackdropClose],
  template: `<dialog (backdropClose)="closed = closed + 1"><p>o cartão</p></dialog>`,
})
class Host {
  closed = 0;
}

describe('o clique no fundo da folha', () => {
  it('fecha só quando o clique começa e termina no fundo', () => {
    TestBed.configureTestingModule({ imports: [Host], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    const card = dialog.querySelector('p')!;
    const press = (down: Element, up: Element) => {
      down.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      up.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    };
    press(dialog, dialog);
    expect(fixture.componentInstance.closed).toBe(1);
    // selecionou um texto no cartão e soltou fora: não fecha
    press(card, dialog);
    expect(fixture.componentInstance.closed).toBe(1);
    // e o clique dentro do cartão também não
    press(card, card);
    expect(fixture.componentInstance.closed).toBe(1);
    // botão direito no fundo não arma o fechamento
    dialog.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 2 }));
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fixture.componentInstance.closed).toBe(1);
    // um clique solto depois de um fechamento anterior não reusa o pointerdown antigo
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fixture.componentInstance.closed).toBe(1);
  });
});

@Component({
  imports: [OwnCancel],
  template: `<dialog (ownCancel)="cancelled = cancelled + 1; $event.preventDefault()"><input type="file" /></dialog>`,
})
class SheetWithFile {
  cancelled = 0;
}

describe('o Esc da folha', () => {
  it('é só o da folha: fechar o seletor de arquivo sem escolher nada não conta', () => {
    TestBed.configureTestingModule({ imports: [SheetWithFile], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(SheetWithFile);
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    // o `cancel` do seletor de arquivo sobe, ao contrário do da folha
    dialog.querySelector('input')!.dispatchEvent(new Event('cancel', { bubbles: true }));
    expect(fixture.componentInstance.cancelled).toBe(0);
    const esc = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(esc);
    expect(fixture.componentInstance.cancelled).toBe(1);
    expect(esc.defaultPrevented).withContext('quem ouve ainda segura a folha aberta').toBeTrue();
  });
});
