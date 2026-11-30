import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, input, output, viewChild } from '@angular/core';
import { MAX_SOURCE_BYTES } from '../core/images';
import { PIXEL_GALLERY_MAX } from '../core/pixel-gallery';
import { plural } from '../core/text';
import type { LeftFile, LeftReason } from '../core/import-queue';
import { BackdropClose } from './backdrop-close';
import { ICON, IconModule } from './icons';
import { Pin } from './pin';

/** O nome e a explicação de cada motivo, na ordem em que a folha mostra (o que a pessoa pode resolver primeiro). */
const REASONS: readonly { why: LeftReason; title: string; text: string }[] = [
  { why: 'cheia', title: 'Não couberam: a galeria encheu', text: `A galeria guarda até ${PIXEL_GALLERY_MAX} pixel arts. Apague algumas para trazer estas.` },
  { why: 'nao-abriu', title: 'Não abriram', text: 'O navegador não conseguiu ler o arquivo, ou não deixou guardá-lo: ele pode estar quebrado, ou num formato que o navegador não lê.' },
  { why: 'grande', title: 'Grandes demais', text: `O arquivo passa de ${MAX_SOURCE_BYTES / 1024 / 1024} MB.` },
  { why: 'transparente', title: 'Todas transparentes', text: 'Não têm nenhum ponto para virar pixel art.' },
  { why: 'nao-imagem', title: 'Não são imagens', text: 'A galeria traz PNG, GIF, JPG, WebP, .aseprite e .pxmurall.' },
  { why: 'parou', title: 'Não vieram: você parou', text: 'Ficaram na fila quando você tocou em Parar. Traga de novo para continuar.' },
  { why: 'cancelou', title: 'Não vieram: você cancelou', text: 'Ficaram na fila quando você cancelou a pergunta das grandes. Traga de novo para continuar.' },
  { why: 'saiu', title: 'Não vieram: você saiu da galeria', text: 'Ficaram na fila quando a galeria fechou. Traga de novo para continuar.' },
];

let uid = 0;

/**
 * O que ficou de fora de uma leva de imagens (PLANO-FILA-IMAGENS.md, rodada 3): o "Ver quais" do aviso do fim abre
 * esta folha, com cada arquivo pelo nome, juntos pelo motivo, e o que fazer. Nada fica de fora calado. A ficha de
 * fichário das folhas da galeria (a do "Trazer das anotações").
 */
@Component({
  selector: 'app-pixel-left-sheet',
  imports: [BackdropClose, IconModule, Pin],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="sheet ficha-lugar massa de-fora" [attr.aria-labelledby]="id + '-t'" (close)="closed.emit()" (backdropClose)="close()">
      <div class="ficha cartolina" [style.--stock]="'var(--stock-branco)'" data-cor="branco">
        <app-pin class="pin" />
        <header class="head">
          <div class="titulos">
            <h2 [id]="id + '-t'">O que ficou de fora</h2>
            <p class="sub"><lucide-icon [img]="ImageIcon" [size]="14" aria-hidden="true" />{{ subtitle() }}</p>
          </div>
          <button type="button" class="icon-btn fecha" aria-label="Fechar" (click)="close()">
            <lucide-icon [img]="CloseIcon" [size]="22" aria-hidden="true" />
          </button>
        </header>

        <div class="body">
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

        <footer class="foot">
          <div class="fim">
            <button type="button" class="btn-ink aplicar" (click)="close()">Entendi</button>
          </div>
        </footer>
      </div>
    </dialog>
  `,
  styleUrls: ['./organize-sheet.scss', './bulk-edit-sheet.scss'],
  styles: `
    .de-fora .ficha {
      width: min(600px, calc(100vw - 24px));
    }
    .motivo + .motivo {
      margin-top: 18px;
      padding-top: 16px;
      border-top: 1.5px dashed rgb(21 21 21 / 0.2);
    }
    h3 {
      display: flex;
      align-items: baseline;
      gap: 8px;
      margin: 0 0 2px;
      font-family: var(--f-label);
      font-weight: 800;
      font-size: 1.02rem;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    .quantas {
      font-family: var(--f-marker);
      font-weight: 400;
      font-size: 1.3rem;
      letter-spacing: 0;
      color: var(--red-deep);
      font-variant-numeric: tabular-nums;
    }
    .arquivos {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      gap: 2px 18px;
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
      font-size: 0.9rem;
    }
    .arquivos li {
      min-width: 0;
      overflow-wrap: anywhere;
    }
  `,
})
export class PixelLeftSheet {
  readonly left = input.required<readonly LeftFile[]>();
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly id = `pixel-de-fora-${++uid}`;
  protected readonly ImageIcon = ICON.imagem;
  protected readonly CloseIcon = ICON.fechar;

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected readonly subtitle = computed(() => `${plural(this.left().length, 'arquivo', 'arquivos')} desta vez`);

  /** Os arquivos juntos pelo motivo, na ordem de `REASONS`; cada um pelo nome, na ordem em que entrou. */
  protected readonly groups = computed(() =>
    REASONS.map((r) => ({ ...r, files: this.left().filter((l) => l.why === r.why).map((l) => l.name || 'Sem nome') })).filter((g) => g.files.length),
  );

  protected close(): void {
    const el = this.dialog().nativeElement;
    if (el.open) el.close();
    else this.closed.emit();
  }
}
