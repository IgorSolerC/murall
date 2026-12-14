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

@Component({
  imports: [OwnCancel],
  template: `<dialog (ownCancel)="onCancel($event)" (close)="closed = closed + 1"><input /><input /></dialog>`,
})
class SheetThatAsks {
  cancelled = 0;
  closed = 0;
  holds = true;
  onCancel(e: Event): void {
    this.cancelled++;
    if (this.holds) e.preventDefault();
  }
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

  // O Chrome só deixa segurar o Esc uma vez por ação da pessoa: depois, o `cancel` vem sem poder ser recusado e ele fecha
  // a folha (14/dez/2026: a anotação escrita sumia com uns Esc seguidos, e a pergunta de descartar sobrava sozinha).
  async function aForca(dialog: HTMLDialogElement): Promise<void> {
    dialog.dispatchEvent(new Event('cancel'));
    dialog.close();
    await new Promise((r) => setTimeout(r, 30));
  }

  it('o que o navegador não deixa recusar reabre a folha, com o foco onde estava, e pergunta do mesmo jeito', async () => {
    TestBed.configureTestingModule({ imports: [SheetThatAsks], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(SheetThatAsks);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal();
    dialog.querySelectorAll('input')[1].focus();
    await aForca(dialog);
    expect(fixture.componentInstance.cancelled).withContext('quem ouve recebe o Esc').toBe(1);
    expect(dialog.open).withContext('continua aberta').toBeTrue();
    expect(fixture.componentInstance.closed).withContext('e ninguém a deu por fechada').toBe(0);
    expect(document.activeElement).toBe(dialog.querySelectorAll('input')[1]);
    // quem não recusa fecha como fecharia, uma vez só
    fixture.componentInstance.holds = false;
    await aForca(dialog);
    expect(dialog.open).toBeFalse();
    expect(fixture.componentInstance.closed).toBe(1);
    // e fechar pelo site não passa por aqui
    dialog.showModal();
    dialog.close();
    await new Promise((r) => setTimeout(r, 30));
    expect(fixture.componentInstance.cancelled).toBe(2);
    expect(fixture.componentInstance.closed).toBe(2);
    fixture.nativeElement.remove();
  });
});
