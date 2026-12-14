import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, input, output, viewChild } from '@angular/core';
import { FolderTree, NO_FOLDERS } from '../core/folders';
import { BackdropClose } from './backdrop-close';
import { FolderPicker } from './folder-picker';
import { ICON, IconModule } from './icons';

/**
 * Mover para outra pasta sem arrastar (PLANO-PASTAS.md, 4.7 e 4.8): o "Mover para pasta…" do menu de uma
 * anotação e o "Mover para…" do menu de uma pasta. A janela da mão limpa com a árvore do grupo (a mesma
 * escolha do editor); tocar numa pasta escolhe e a folha fecha, e o escrito que não existe cria a pasta ali. Ela só
 * escolhe: quem abre move e cria.
 */
@Component({
  selector: 'app-folder-move-sheet',
  imports: [BackdropClose, FolderPicker, IconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="sheet mover-pasta" aria-labelledby="mp-titulo" [attr.aria-describedby]="sub() ? 'mp-sub' : null" (close)="closed.emit()" (backdropClose)="close()">
      <div class="janela" [style.--fio]="'var(--stock-' + stock() + ')'">
        <header class="topo">
          <div>
            <h2 class="titulo" id="mp-titulo">{{ title() }}</h2>
            @if (sub(); as s) {
              <p class="sub" id="mp-sub"><lucide-icon [img]="FolderIcon" [size]="15" aria-hidden="true" />{{ s }}</p>
            }
          </div>
          <button type="button" class="fecha" aria-label="Fechar" (click)="close()">
            <lucide-icon [img]="CloseIcon" [size]="18" aria-hidden="true" />
          </button>
        </header>
        <div class="corpo parte-limpa">
          <app-folder-picker
            [value]="start()"
            (valueChange)="choose($event)"
            [tree]="tree()"
            [group]="group()"
            [groupName]="groupName()"
            [counts]="counts()"
            [blocked]="blocked()"
            [rootLabel]="rootLabel()"
            [label]="title()"
            [units]="units()"
            (create)="create.emit($event)"
          />
        </div>
      </div>
    </dialog>
  `,
  styleUrl: './folder-move-sheet.scss',
})
export class FolderMoveSheet {
  /** "Mover Revolução Francesa" / "Mover a pasta Funcional". */
  readonly title = input.required<string>();
  /** A linha de baixo: onde está agora. */
  readonly sub = input('');
  readonly tree = input<FolderTree>(NO_FOLDERS);
  readonly group = input('');
  readonly groupName = input('Sem grupo');
  readonly counts = input<ReadonlyMap<string, number>>(new Map());
  /** Onde está agora (a escolha começa nela). */
  readonly start = input<string | null>(null);
  /** O que não se pode escolher (a pasta que se move e as de dentro). */
  readonly blocked = input<ReadonlySet<string>>(new Set());
  readonly rootLabel = input('Sem pasta');
  /** O que as contas contam (as anotações; na Wishlist, os recortes). */
  readonly units = input<readonly [string, string]>(['anotação', 'anotações']);
  /** A cor do papel (a da anotação; a pasta, manilha). */
  readonly stock = input('branco');
  /** Escolheu (o id; null: a raiz do grupo). */
  readonly chosen = output<string | null>();
  readonly create = output<{ parent: string | null; name: string }>();
  readonly closed = output<void>();

  protected readonly CloseIcon = ICON.fechar;
  protected readonly FolderIcon = ICON.pastaDeNotas;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly picker = viewChild(FolderPicker);

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.picker()?.focus();
    });
  }

  protected choose(id: string | null): void {
    this.chosen.emit(id);
    this.close();
  }

  close(): void {
    const el = this.dialog().nativeElement;
    if (el.open) el.close();
  }
}
