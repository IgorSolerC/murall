import { Directive, ElementRef, inject, output } from '@angular/core';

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
 *
 * O Chrome só deixa a página segurar o Esc (e o voltar do Android) uma vez por ação da pessoa: com dois ou três Esc
 * seguidos, sem outro toque no meio, o `cancel` vem sem poder ser recusado e a folha fecha à força, levando o que não foi
 * salvo. Aí ela volta no mesmo instante, com o foco onde estava, e o Esc chega a quem usa como qualquer outro: quem
 * recusa (pergunta, fecha só um menu) fica aberta, e quem não recusa fecha.
 */
@Directive({
  selector: '[ownCancel]',
  host: { '(cancel)': 'cancelled($event)' },
})
export class OwnCancel {
  readonly ownCancel = output<Event>();

  private readonly folha = inject<ElementRef<HTMLDialogElement>>(ElementRef).nativeElement;
  /** O navegador vai fechar à força: onde estava o foco. */
  private aForca: { foco: Element | null } | null = null;

  constructor() {
    // na captura, antes do (close) de quem usa, que daria a folha por fechada
    this.folha.addEventListener('close', (e) => this.fechou(e), { capture: true });
  }

  protected cancelled(e: Event): void {
    if (e.target !== e.currentTarget) return;
    if (e.cancelable) this.ownCancel.emit(e);
    else this.aForca = { foco: document.activeElement };
  }

  private fechou(e: Event): void {
    const aForca = this.aForca;
    if (!aForca || e.target !== this.folha) return;
    this.aForca = null;
    if (this.folha.open || !this.folha.isConnected) return;
    e.stopImmediatePropagation();
    this.folha.showModal();
    if (aForca.foco instanceof HTMLElement) aForca.foco.focus({ preventScroll: true });
    const esc = new Event('cancel', { cancelable: true });
    this.ownCancel.emit(esc);
    // ninguém recusou: fecha como fecharia (o close de agora chega a quem usa)
    if (!esc.defaultPrevented && this.folha.open) this.folha.close();
  }
}
