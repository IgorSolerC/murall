import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { PixelFiles } from '../core/pixel-files';
import { PixelArt, inkOf, inkPaths } from '../core/pixel-art';

/**
 * O desenho de uma pixel art em miniatura, sem jeito nenhum: os quadradinhos nítidos, um caminho por cor, do
 * tamanho que couber no lugar (inteiro, no meio). O transparente fica transparente: quem usa põe o xadrez atrás
 * (`ui/pixel-studio/_xadrez.scss`). Na folha do widget (ui/pixel-studio/pixel-field.ts), na Grade da galeria e
 * nas listas das folhas da galeria. O desenho que mora num arquivo (`src`) chega dele; o grande vem como imagem.
 */
@Component({
  selector: 'app-pixel-thumb',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let a = drawn();
    @if (a.image) {
      <img [src]="a.image" alt="" draggable="false" />
    } @else {
    <svg [attr.viewBox]="'0 0 ' + a.w + ' ' + a.h" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" aria-hidden="true">
      @for (p of paths(); track p.ink) {
        <path [attr.d]="p.d" [attr.fill]="inks()[p.ink]" />
      }
    </svg>
    }
  `,
  styles: `
    /* o tamanho vem do lugar, nunca do desenho: sem o contain, a obra em pé (173 × 256) esticava o quadrado de grade
       que a recebe (a trilha auto media a altura do SVG pela largura) e invadia as vizinhas */
    :host {
      display: block;
      width: 100%;
      height: 100%;
      contain: size;
    }
    img {
      object-fit: contain;
      image-rendering: pixelated;
    }
    svg,
    img {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
})
export class PixelThumb {
  readonly art = input.required<Pick<PixelArt, 'w' | 'h' | 'rows' | 'palette' | 'colors' | 'src' | 'image'>>();
  private readonly files = inject(PixelFiles);
  /** O desenho, com os pontos do arquivo quando ele mora num (enquanto não chega, o lugar vazio do tamanho dele). */
  protected readonly drawn = computed(() => {
    const a = this.art();
    const v = a.src ? this.files.view(a.src) : null;
    return v ? v.art : a;
  });
  protected readonly inks = computed(() => inkOf(this.drawn().palette, this.drawn().colors));
  protected readonly paths = computed(() => inkPaths(this.drawn().rows, 'pixel'));
}
