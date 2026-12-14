import { Directive, output } from '@angular/core';

/**
 * O clique no fundo de um `<dialog>` (fora do cartão), para fechar a folha: `(backdropClose)="close()"`.
 * Só vale o clique que começou no fundo: selecionar um texto e soltar fora do cartão não fecha.
 */
@Directive({
  selector: '[backdropClose]',
  host: { '(pointerdown)': 'down($event)', '(click)': 'click($event)' },
})
export class BackdropClose {
  readonly backdropClose = output<void>();
  private downOnBackdrop = false;

  // sem devolver nada: um handler que devolve false ganha preventDefault do Angular, e o campo clicado não recebe o foco
  protected down(e: PointerEvent): void {
    this.downOnBackdrop = e.button === 0 && e.target === e.currentTarget;
  }

  protected click(e: MouseEvent): void {
    const ok = this.downOnBackdrop;
    this.downOnBackdrop = false;
    if (ok && e.target === e.currentTarget) this.backdropClose.emit();
  }
}

/**
 * O Esc de um `<dialog>` (o `cancel` dele), para a folha perguntar antes de fechar: `(ownCancel)="onCancel($event)"`.
 * Nunca `(cancel)` direto: o seletor de arquivo fechado sem escolher nada também manda um `cancel`, e o dele sobe até a
 * folha, que saía como se fosse o Esc (o ateliê fechava e levava o desenho junto, 14/dez/2026). Só vale o da própria
 * folha; `scripts/cancelar-arquivo.test.mjs` confere que toda folha usa este.
 */
@Directive({
  selector: '[ownCancel]',
  host: { '(cancel)': 'cancelled($event)' },
})
export class OwnCancel {
  readonly ownCancel = output<Event>();

  protected cancelled(e: Event): void {
    if (e.target === e.currentTarget) this.ownCancel.emit(e);
  }
}
