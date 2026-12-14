import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, inject, viewChild } from '@angular/core';
import { NewerBuild } from '../core/newer-build';
import { napWall } from '../core/wall-settle';
import { OwnCancel } from './backdrop-close';
import { ICON, IconModule } from './icons';
import { Pin } from './pin';

/**
 * A aba desatualizada que não pode mais seguir (PLANO-ABA-VELHA.md, D4): o Murall mudou de formato, e esta aba,
 * da versão de antes, não sabe gravar o novo sem estragar. A fichinha da pergunta (ui/confirm.ts), na cor neutra e
 * com uma resposta só: não fecha com Esc nem com o clique fora, porque não há o que fazer nesta aba além de
 * recarregar. Uma build mais nova no mesmo formato não chega aqui: a aba segue (ver core/newer-build.ts).
 */
@Component({
  selector: 'app-outdated',
  imports: [IconModule, OwnCancel, Pin],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialog
      class="sheet confirma"
      role="alertdialog"
      aria-labelledby="desatualizada-titulo"
      aria-describedby="desatualizada-texto"
      (ownCancel)="$event.preventDefault()"
      (close)="reopen()"
    >
      @if (newer.blocked() !== null) {
        <div class="ficha cartolina" data-cor="azul">
          <app-pin class="pin" color="#f4f4f0" />
          <header class="head">
            <h2 id="desatualizada-titulo">O Murall foi atualizado</h2>
          </header>
          <div class="body">
            <p id="desatualizada-texto">
              Esta aba ficou na versão de antes, e esta atualização não deixa ela continuar salvando. O que já estava
              salvo continua guardado: recarregue para seguir na versão nova.
            </p>
          </div>
          <footer class="foot">
            <div class="actions">
              <button type="button" class="btn-ink" data-recarregar (click)="newer.reload()">
                <lucide-icon [img]="ReloadIcon" [size]="18" aria-hidden="true" />
                Recarregar
              </button>
            </div>
          </footer>
        </div>
      }
    </dialog>
  `,
  styleUrl: './confirm.scss',
})
export class OutdatedSheet {
  protected readonly newer = inject(NewerBuild);
  protected readonly ReloadIcon = ICON.atualizar;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterRenderEffect(() => {
      if (this.newer.blocked() === null) return;
      this.open();
    });
  }

  /** Por cima de tudo, e o foco no Recarregar (a única resposta). */
  private open(): void {
    const el = this.dialog().nativeElement;
    if (el.open) return;
    napWall();
    el.showModal();
    el.querySelector<HTMLElement>('[data-recarregar]')?.focus();
  }

  /**
   * O navegador pode fechar a folha sem perguntar (um segundo Esc seguido não deixa cancelar): travada, ela volta.
   */
  protected reopen(): void {
    if (this.newer.blocked() !== null) this.open();
  }
}
