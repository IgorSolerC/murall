import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, input, output, viewChild } from '@angular/core';
import { plural } from '../core/text';
import type { LeftFile, LeftReason } from '../core/import-queue';
import { BackdropClose } from './backdrop-close';
import { ICON, IconModule } from './icons';

/** O nome e a explicação de um motivo. A folha mostra na ordem da lista (o que a pessoa pode resolver primeiro). */
export interface LeftWhy {
  why: LeftReason;
  title: string;
  text: string;
}

let uid = 0;

/**
 * O que ficou de fora de uma leva de arquivos do computador (as imagens da galeria, PLANO-FILA-IMAGENS.md, rodada 3; os
 * textos do mural de anotações, PLANO-SOLTAR-NOTAS.md): o "Ver quais" do aviso do fim abre esta folha, com cada arquivo
 * pelo nome, juntos pelo motivo, e o que fazer. Nada fica de fora calado. A janela da
 * mão limpa (ui/_janela-limpa.scss); quem usa diz os motivos (`reasons`) e o ícone do que se trazia.
 */
@Component({
  selector: 'app-left-sheet',
  imports: [BackdropClose, IconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="sheet de-fora" [attr.aria-labelledby]="id + '-t'" (close)="closed.emit()" (backdropClose)="close()">
      <div class="janela">
        <header class="topo">
          <div>
            <h2 class="titulo" [id]="id + '-t'">O que ficou de fora</h2>
            <p class="sub"><lucide-icon [img]="icon()" [size]="15" aria-hidden="true" />{{ subtitle() }}</p>
          </div>
          <button type="button" class="fecha" aria-label="Fechar" (click)="close()">
            <lucide-icon [img]="CloseIcon" [size]="18" aria-hidden="true" />
          </button>
        </header>

        <div class="corpo">
          @for (g of groups(); track g.why) {
            <section class="motivo" [attr.aria-labelledby]="id + '-' + g.why">
              <h3 [id]="id + '-' + g.why">{{ g.title }} <span class="quantas">{{ g.files.length }}</span></h3>
              <p class="vale">{{ g.text }}</p>
              <ul class="arquivos" role="list">
                @for (f of g.files; track $index) {
                  <li>{{ f }}</li>
                }
              </ul>
            </section>
          }
        </div>

        <footer class="pe">
          <button type="button" class="botao principal" data-entendi (click)="close()">Entendi</button>
        </footer>
      </div>
    </dialog>
  `,
  styleUrl: './left-sheet.scss',
})
export class LeftSheet {
  readonly left = input.required<readonly LeftFile[]>();
  readonly reasons = input.required<readonly LeftWhy[]>();
  readonly icon = input(ICON.imagem);
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly id = `de-fora-${++uid}`;
  protected readonly CloseIcon = ICON.fechar;

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected readonly subtitle = computed(() => `${plural(this.left().length, 'arquivo', 'arquivos')} desta vez`);

  /** Os arquivos juntos pelo motivo, na ordem de `reasons`; cada um pelo nome, na ordem em que entrou. */
  protected readonly groups = computed(() =>
    this.reasons().map((r) => ({ ...r, files: this.left().filter((l) => l.why === r.why).map((l) => l.name || 'Sem nome') })).filter((g) => g.files.length),
  );

  protected close(): void {
    const el = this.dialog().nativeElement;
    if (el.open) el.close();
    else this.closed.emit();
  }
}
