import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { PixelFiles } from '../core/pixel-files';
import { PixelPiece, pieceTitle, pixelArtOf } from '../core/pixel-gallery';
import { downloadBlob, fileName, pngName, rasterToPng } from '../core/pixel-png';
import { plural } from '../core/text';
import { BackdropClose } from './backdrop-close';
import { ICON, IconModule } from './icons';
import { Pin } from './pin';
import { PixelThumb } from './pixel-thumb';
import { Toasts } from './toast';

/** Os formatos em que uma pixel art se baixa. */
type Format = 'png' | 'original' | 'aseprite' | 'pxmurall';

let uid = 0;
/** O último formato escolhido nesta visita (a folha abre nele). */
let lastFormat: Format = 'png';

/**
 * Baixar a pixel art (PLANO-ASEPRITE.md, A12): uma folha só para uma obra ou para as marcadas, com os formatos em
 * cartões (os do "Trazer a imagem", ui/_trazer-cartao.scss). Um formato novo (JPEG, GIF, sprite sheet) é mais um cartão.
 */
@Component({
  selector: 'app-pixel-download-sheet',
  imports: [BackdropClose, IconModule, Pin, PixelThumb],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="sheet ficha-lugar massa baixar" [attr.aria-labelledby]="id + '-t'" (close)="closed.emit()" (backdropClose)="close()">
      <form class="ficha cartolina" [style.--stock]="'var(--stock-branco)'" data-cor="branco" (submit)="$event.preventDefault(); download()">
        <app-pin class="pin" />
        <header class="head">
          <div class="titulos">
            <h2 [id]="id + '-t'">{{ one() ? 'Baixar a pixel art' : 'Baixar ' + pieces().length + ' pixel arts' }}</h2>
            <p class="sub"><lucide-icon [img]="ImageIcon" [size]="14" aria-hidden="true" />{{ subtitle() }}</p>
          </div>
          <button type="button" class="icon-btn fecha" aria-label="Fechar" (click)="close()">
            <lucide-icon [img]="CloseIcon" [size]="22" aria-hidden="true" />
          </button>
        </header>

        <div class="body">
          <div class="trazer-escolhas" role="radiogroup" aria-label="Formato do arquivo">
            @for (f of formats(); track f.id) {
              <label class="trazer-cartao" [class.on]="format() === f.id">
                <input type="radio" [name]="id" [checked]="format() === f.id" (change)="format.set(f.id)" />
                <span [class]="'trazer-previa vem-' + f.id" aria-hidden="true">
                  @if (first(); as p) {
                    <app-pixel-thumb [art]="artOf(p)" />
                  }
                </span>
                <span class="trazer-texto">
                  <span class="trazer-titulo">{{ f.title }}</span>
                  <span class="trazer-desc">{{ f.text }}</span>
                </span>
              </label>
            }
          </div>
        </div>

        <footer class="foot">
          <div class="fim">
            <button type="button" class="btn-quiet" (click)="close()">Cancelar</button>
            <button type="submit" class="btn-ink aplicar" [disabled]="busy()">
              <lucide-icon [img]="DownIcon" [size]="17" aria-hidden="true" />
              {{ busy() ? 'Montando…' : one() ? 'Baixar' : 'Baixar as ' + pieces().length }}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  `,
  styleUrls: ['./organize-sheet.scss', './bulk-edit-sheet.scss'],
  styles: `
    @use 'trazer-cartao' as trazer;
    @include trazer.cartoes($xadrez: false);

    .baixar .ficha {
      width: min(560px, calc(100vw - 24px));
    }
    /* no tamanho original, um pixel por ponto: o desenho é pequeno de propósito */
    .vem-original {
      padding: 20px;
      box-sizing: border-box;
    }
  `,
})
export class PixelDownloadSheet {
  readonly pieces = input.required<readonly PixelPiece[]>();
  readonly closed = output<void>();

  private readonly files = inject(PixelFiles);
  private readonly toasts = inject(Toasts);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly id = `pixel-baixar-${++uid}`;
  protected readonly ImageIcon = ICON.pixelArt;
  protected readonly CloseIcon = ICON.fechar;
  protected readonly DownIcon = ICON.baixar;
  protected readonly artOf = pixelArtOf;
  protected readonly format = signal<Format>(lastFormat);
  protected readonly busy = signal(false);
  protected readonly one = computed(() => this.pieces().length === 1);
  protected readonly first = computed(() => this.pieces()[0] ?? null);

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.dialog().nativeElement.querySelector<HTMLElement>('input:checked')?.focus();
    });
  }

  protected readonly subtitle = computed(() => {
    const p = this.first();
    if (!p) return '';
    if (!this.one()) return `Um arquivo de cada uma das ${this.pieces().length}`;
    const a = pixelArtOf(p);
    const frames = p.size?.[2] ?? 1;
    return `${pieceTitle(p)} · ${a.w} × ${a.h}${frames > 1 ? ` · ${plural(frames, 'frame', 'frames')}` : ''}`;
  });

  protected readonly formats = computed<{ id: Format; title: string; text: string }[]>(() => {
    const p = this.first();
    const a = p && pixelArtOf(p);
    const anim = this.pieces().some((x) => (x.size?.[2] ?? 1) > 1);
    const still = anim ? ' Só o primeiro frame da animação.' : '';
    return [
      { id: 'png', title: 'PNG grande', text: 'Para mostrar: cada ponto um quadrado nítido.' + still },
      { id: 'original', title: this.one() && a ? `PNG no tamanho original (${a.w} × ${a.h})` : 'PNG no tamanho original', text: 'Um pixel por ponto.' + still },
      { id: 'aseprite', title: 'Aseprite (.aseprite)', text: `Abre no Aseprite, com as camadas, a paleta${anim ? ', a animação' : ''} e tudo o que é dele.` },
      { id: 'pxmurall', title: 'Murall (.pxmurall)', text: 'O arquivo inteiro, também com o que só o Murall tem: os grupos de cores, as referências e o jeito.' },
    ];
  });

  protected async download(): Promise<void> {
    if (this.busy()) return;
    const format = this.format();
    lastFormat = format;
    this.busy.set(true);
    const taken = new Set<string>();
    let lost = 0;
    for (const p of this.pieces()) {
      const made = await this.make(p, format, taken).catch(() => null);
      if (!made) {
        lost++;
        continue;
      }
      taken.add(made.name);
      downloadBlob(made.blob, made.name);
    }
    this.busy.set(false);
    if (lost) this.toasts.show(this.one() ? 'Não consegui montar o arquivo: a pixel art ainda não chegou a este aparelho, ou não abre.' : `${plural(lost, 'não pôde ser baixada', 'não puderam ser baixadas')}: ainda não chegaram a este aparelho, ou não abrem.`);
    if (lost < this.pieces().length) this.close();
  }

  private async make(p: PixelPiece, format: Format, taken: ReadonlySet<string>): Promise<{ blob: Blob; name: string } | null> {
    if (format === 'aseprite' || format === 'pxmurall') {
      const blob = format === 'aseprite' ? await this.files.aseprite(p.art, p.layers) : await this.files.pxmurall(p.art, p.title, p.layers);
      return blob && { blob, name: fileName(p.title, format, taken) };
    }
    const r = await this.files.raster(p.art);
    const blob = r && (await rasterToPng(r, format === 'original'));
    return r && blob && { blob, name: pngName(p, taken, format === 'original' ? r : undefined) };
  }

  protected close(): void {
    const el = this.dialog().nativeElement;
    if (el.open) el.close();
    else this.closed.emit();
  }
}
