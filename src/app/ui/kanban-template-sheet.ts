import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, output, viewChild } from '@angular/core';
import { ICON, IconModule } from './icons';
import { DEFAULT_NEW_PAPER } from '../core/paper';
import { sampleNote } from '../core/card-look';
import { updateColumn } from '../core/kanban';
import { KanbanStore } from '../core/kanban-store';
import { pinningFor } from '../core/wall-physics';
import { BackdropClose } from './backdrop-close';
import { KitLook, LookKit } from './kit-look';
import { KanbanReviewCard } from './kanban-note';
import { Toasts } from './toast';
import { SaveKey } from './save-key';

/**
 * Montar o card padrão de uma coluna do Kanban (a folha "Card padrão", aberta dos ajustes da coluna):
 * o mesmo estojo do editor (a cor, o papel, a estampa, o rabisco, o estrago, as manchas e as
 * decorações) e, ao lado, a ficha do quadro vestida com ele, num pedaço do feltro da coluna.
 * Nada muda nas anotações até "Usar este card"; aí todas as da coluna vestem o card novo, com Desfazer.
 * A janela é a da mão limpa (ui/_janela-limpa.scss); o estojo, desenhado na tinta do papel dela.
 */
@Component({
  selector: 'app-kanban-template-sheet',
  imports: [SaveKey, BackdropClose, LookKit, KanbanReviewCard, IconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="sheet modelo" aria-labelledby="kt-titulo" (close)="closed.emit()" (backdropClose)="close()">
      @if (column(); as col) {
        <!-- o fio do título na cor do card, que muda na hora, como a ficha ao lado -->
        <div class="janela" [style.--fio]="'var(--stock-' + stock() + ')'">
          <header class="topo">
            <div class="titulos">
              <h2 class="titulo" id="kt-titulo">Card padrão</h2>
              <p class="sub">Coluna {{ col.name }} · {{ count() === 1 ? '1 anotação veste' : count() + ' anotações vestem' }}</p>
            </div>
            <button type="button" class="fecha" aria-label="Fechar sem mudar" (click)="close()">
              <lucide-icon [img]="CloseIcon" [size]="18" aria-hidden="true" />
            </button>
          </header>

          <div class="corpo">
            <!-- a prévia: a ficha do quadro num pedaço do feltro da coluna -->
            <div class="previa" aria-hidden="true">
              <div class="feltro" [attr.data-cor]="col.color">
                <app-review-card [review]="sample()" [compact]="true" [preview]="true" />
              </div>
            </div>
            @defer (on immediate) {
              <app-look-kit class="estojo" [kit]="kit" [id]="sampleId()" [pinColor]="pinColor()" />
            } @placeholder {
              <p class="carregando-estojo">Abrindo o estojo…</p>
            }
          </div>

          <footer class="pe">
            <p class="pe-dica">Cada anotação ganha o próprio traço: o mesmo rabisco ou mancha cai num lugar diferente em cada uma.</p>
            <button type="button" class="botao discreto" (click)="close()">Cancelar</button>
            <button type="button" class="botao principal" appSaveKey (click)="save()">Usar este card</button>
          </footer>
        </div>
      }
    </dialog>
  `,
  styleUrl: './kanban-template-sheet.scss',
})
export class KanbanTemplateSheet {
  readonly boardId = input.required<string>();
  readonly columnId = input.required<string>();
  readonly closed = output<void>();

  protected readonly CloseIcon = ICON.fechar;
  private readonly kanban = inject(KanbanStore);
  private readonly toasts = inject(Toasts);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly column = computed(() => this.kanban.get(this.boardId())?.columns.find((c) => c.id === this.columnId()) ?? null);
  /** Quantas anotações a coluna tem de verdade (a apagada, ou levada para outro grupo, não veste nem conta). */
  protected readonly count = computed(() => {
    const b = this.kanban.get(this.boardId());
    return b ? this.kanban.live(b).filter((c) => c.column === this.columnId()).length : 0;
  });

  // o estojo, como no editor: começa no card guardado, ou na cor da etiqueta da coluna
  protected readonly kit = new KitLook();
  protected readonly stock = this.kit.stock;
  protected readonly look = this.kit.look;

  /** A ficha da prévia: o nome da primeira anotação da coluna, ou um de exemplo. */
  protected readonly sampleId = computed(() => `modelo${this.columnId()}`.slice(0, 40));
  protected readonly sample = computed(() => sampleNote(this.sampleId(), this.sampleName(), this.look()));
  protected readonly pinColor = computed(() => pinningFor(this.sampleId(), this.stock()).pinColor);
  private readonly sampleName = computed(() => {
    const b = this.kanban.get(this.boardId());
    const first = b && this.kanban.live(b).find((c) => c.column === this.columnId());
    return (first && this.kanban.notesById().get(first.note)?.game.name) || 'Anotação de exemplo';
  });

  constructor() {
    afterNextRender(() => {
      const col = this.column();
      if (col) this.kit.load(col.look ?? { stock: col.color, paper: DEFAULT_NEW_PAPER });
      const el = this.dialog().nativeElement;
      el.showModal();
      el.querySelector<HTMLElement>('.fecha')?.focus();
    });
  }

  close(): void {
    const el = this.dialog().nativeElement;
    if (el.open) el.close();
  }

  /** Guarda o card e liga o card padrão da coluna: as anotações dela vestem na hora, com Desfazer. */
  protected save(): void {
    const col = this.column();
    const before = this.kanban.get(this.boardId());
    if (!col || !before) return;
    this.kanban.update(before.id, (b, at) => updateColumn(b, col.id, { look: this.look(), dresses: true }, at));
    const n = this.count();
    this.toasts.show(n ? `${n === 1 ? 'A anotação' : `As ${n} anotações`} de ${col.name} ${n === 1 ? 'vestiu' : 'vestiram'} o card padrão` : `O card padrão de ${col.name} está pronto`, {
      label: 'Desfazer',
      run: () => this.kanban.restore(before),
    });
    this.close();
  }
}
