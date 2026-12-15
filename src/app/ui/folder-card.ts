import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { NgTemplateOutlet } from '@angular/common';
import { LABEL_MAX } from '../core/note-labels';
import type { NoteFolder } from '../core/folders';
import { folderDecorSvg, folderStickersSvg } from '../core/folder-art';
import { FOLDER_STICKERS, MAX_FOLDER_STICKERS } from '../core/folder-looks';
import { type NoteSkeleton, noteSkeleton } from '../core/note-skeleton';
import { plural } from '../core/text';
import type { FolderInfo } from '../core/wall-view';
import { type Review, type Stock, isDarkStock } from '../core/review';
import { pinningFor } from '../core/wall-physics';
import { NearScreen } from './near-screen';
import { PixelThumb } from './pixel-thumb';
import { PixelPiece, pixelArtOf } from '../core/pixel-gallery';
import type { PixelArt } from '../core/pixel-art';
import { MuralSrc } from './stored-image';
import { ICON, IconModule } from './icons';

/**
 * O que a pasta mostra: o `FolderInfo` das Anotações e da Wishlist, e também as obras da galeria de pixel arts
 * espiando (a miniatura do desenho).
 */
export type FolderCardInfo = Omit<FolderInfo, 'peek'> & { peek: readonly (FolderInfo['peek'][number] | PixelPiece)[] };

/** Quantos avisos de nome repetido já nasceram (o id de cada um). */
let hints = 0;
/** Quantas pastas já nasceram (os ids dos gradientes de cada uma, únicos na página). */
let cards = 0;

/**
 * Uma pasta das anotações na parede (PLANO-PASTAS.md, 4.2): uma pasta manilha em pé, lisa, com até três das
 * anotações de dentro espiando pela boca, em leque (a cor da cartolina com pílulas no lugar do texto, ou a foto da
 * capa: PLANO-PASTAS-CLEAN.md), o nome a marcador e o número na frente. Com o mouse em cima, a frente abre e as
 * miniaturas sobem uma depois da outra. Tocar abre a pasta. É a mesma pasta, do mesmo tamanho, em todas as
 * vistas; quem usa decide onde ela fica e o que abrir (a parede do seu Murall e a de quem você visita usam
 * a mesma).
 */
@Component({
  selector: 'app-folder-card',
  imports: [NearScreen, NgTemplateOutlet, PixelThumb, MuralSrc, IconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-pasta]': 'folder().id',
    // a cor e o enfeite da pasta customizada (PLANO-PASTAS-CUSTOMIZADAS.md, 3; o desenho em ui/_pasta-enfeites.scss)
    '[attr.data-cor]': 'folder().look?.color ?? null',
    '[attr.data-enfeite]': 'folder().look?.decor ?? null',
    // os adesivos, com qualquer enfeite (seção 9): quantos, para o nome dar lugar a eles
    '[attr.data-adesivos]': 'stickerCount() || null',
  },
  template: `
    @if (naming()) {
      <!-- dando nome: o campo na própria pasta, já escrito e selecionado (PLANO-PASTAS.md, 4.6) -->
      <div class="pasta nomeando">
        <ng-container [ngTemplateOutlet]="papel" />
        <span class="frente">
          <ng-container [ngTemplateOutlet]="enfeite" />
          <input
            #campo
            class="nome-campo"
            type="text"
            [value]="folder().name"
            [attr.maxlength]="max"
            aria-label="Nome da pasta"
            [attr.aria-describedby]="clash() ? hintId : null"
            enterkeyhint="done"
            autocomplete="off"
            (input)="draft.emit(campo.value)"
            (keydown.enter)="$event.preventDefault(); finish(campo.value)"
            (keydown.escape)="$event.preventDefault(); finish(null)"
            (blur)="finish(campo.value)"
          />
          @if (clash(); as other) {
            <span class="qtd aviso" [id]="hintId">Já existe {{ other }} aqui · Enter junta as duas</span>
          } @else {
            <ng-container [ngTemplateOutlet]="conta" />
          }
          <!-- dando nome, os adesivos vão dentro da frente: ela cresce para cima com o aviso, e eles junto -->
          <ng-container [ngTemplateOutlet]="adesivos" />
        </span>
      </div>
    } @else {
      <button type="button" class="pasta" [attr.aria-label]="spoken()" (click)="opened.emit(folder().id)">
        <ng-container [ngTemplateOutlet]="papel" />
        <span class="frente">
          <ng-container [ngTemplateOutlet]="enfeite" />
          <span class="nome">{{ folder().name }}</span>
          <ng-container [ngTemplateOutlet]="conta" />
        </span>
        <ng-container [ngTemplateOutlet]="adesivos" />
      </button>
    }

    <!-- a conta; na pasta que conta as pendentes (PLANO-PASTAS-PENDENTES.md, D3), a pílula no lugar dela -->
    <ng-template #conta>
      @if (tally(); as t) {
        <span class="qtd">
          <span class="pendentes" [class.feito]="!t.open">
            <lucide-icon [img]="t.open ? OpenIcon : DoneIcon" [size]="12" aria-hidden="true" />
            <span class="texto">{{ t.open ? plural(t.open, 'pendente', 'pendentes') : 'Tudo feito' }}</span>
          </span>
        </span>
      } @else {
        <span class="qtd">{{ countLine() }}</span>
      }
    </ng-template>

    <!-- o enfeite da pasta customizada, na frente (abre com ela); o que é desenho vem de core/folder-art.ts -->
    <ng-template #enfeite>
      @if (folder().look?.decor) {
        <span class="enfeite" aria-hidden="true" [innerHTML]="decorArt()"></span>
      }
    </ng-template>

    <!-- os adesivos colados (sempre dentro da frente): uma camada por cima dela, do mesmo tamanho e abrindo junto -->
    <ng-template #adesivos>
      @if (stickerCount()) {
        <span class="adesivos" aria-hidden="true">
          <span class="adesivos-desenho" [innerHTML]="stickerArt()"></span>
          <!-- o que o enfeite passa por cima deles (a fita do canto, a ponta dobrada: ui/_pasta-enfeites.scss) -->
          <span class="por-cima"></span>
        </span>
      }
    </ng-template>

    <!-- o fundo da pasta com a aba, e as anotações de dentro espiando pela boca -->
    <ng-template #papel>
      <span class="fundo" aria-hidden="true"><svg class="ombro" viewBox="0 0 24 15"><path d="M0 0H3C12 0 12 13 22 13H24V15H0Z" /></svg></span>
      <!-- cada uma de papel liso (DESIGN.md, "Silhouettes, not textures"): a cor da cartolina com as pílulas no lugar
           do texto, ou a foto da capa (a que não carrega volta à cartolina), ou o desenho da pixel art; só perto da tela -->
      <span class="boca" [class.boca-artes]="arts()" aria-hidden="true" [style.--vistas]="info().peek.length" appPerto #perto="perto">
        @for (r of perto.near() ? info().peek : []; track r.id; let j = $index) {
          @let px = asPixel(r);
          @let url = px ? null : coverOf(r);
          @let stock = px || url ? null : stockOf(r);
          <span
            class="espia"
            [class.espia-pixel]="!!px"
            [class.espia-capa]="!!url"
            [class.espia-escura]="!!stock && dark(stock)"
            [style.--cor]="stock ? 'var(--stock-' + stock + ')' : null"
            [style.--j]="j"
          >
            @if (px) {
              <!-- a pixel art: a miniatura nítida, sem fundo -->
              <app-pixel-thumb [art]="px" />
            } @else if (url) {
              <img [muralSrc]="url" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" (error)="lost(url)" />
            } @else {
              <!-- o texto, sugerido: o título e as primeiras linhas, na largura das de verdade (sem texto, só o título) -->
              @let sk = skeletonOf(r);
              <i [style.width.%]="sk.title"></i>
              @for (w of sk.lines; track $index) {
                <i [style.width.%]="w"></i>
              }
            }
          </span>
        }
      </span>
    </ng-template>
  `,
  styleUrl: './folder-card.scss',
})
export class FolderCard {
  readonly folder = input.required<NoteFolder>();
  readonly info = input<FolderCardInfo>({ notes: 0, folders: 0, peek: [] });
  /** O que mora na pasta, no singular e no plural: as notas, ou os recortes da Wishlist. */
  readonly units = input<readonly [string, string]>(['nota', 'notas']);
  /** Tocou: abrir a pasta (o id). */
  readonly opened = output<string>();
  /** Dando nome à pasta (a nova, ou Renomear no menu): o campo na própria pasta. */
  readonly naming = input(false);
  /** O nome de uma irmã com o mesmo nome do que está escrito (o Enter junta as duas), ou null. */
  readonly clash = input<string | null>(null);
  /** O que está escrito no campo, a cada letra (para quem usa ver se repete uma irmã). */
  readonly draft = output<string>();
  /** Acabou de dar nome: o nome (Enter, ou o foco saiu), ou null (Esc: fica como estava). */
  readonly named = output<string | null>();

  protected readonly max = LABEL_MAX;
  protected readonly OpenIcon = ICON.emAndamento;
  protected readonly DoneIcon = ICON.concluido;
  protected readonly plural = plural;
  protected readonly hintId = `pasta-aviso-${++hints}`;
  private readonly sanitizer = inject(DomSanitizer);
  private readonly uid = `p${++cards}`;
  /** O desenho do enfeite (as estrelas, a costura da meia-lua): texto montado só com o catálogo. */
  protected readonly decorArt = computed<SafeHtml>(() => {
    const f = this.folder();
    return this.sanitizer.bypassSecurityTrustHtml(folderDecorSvg(f.look, `${f.id}-${this.uid}`));
  });
  /** Quantos adesivos a pasta desenha (os do catálogo, até três), para o lugar das estrelas e do nome. */
  protected readonly stickerCount = computed(() => this.folder().look?.stickers?.filter((s) => FOLDER_STICKERS.some((x) => x.id === s)).slice(0, MAX_FOLDER_STICKERS).length ?? 0);
  /** Os adesivos colados, tortos pelo id da pasta: texto montado só com o catálogo. */
  protected readonly stickerArt = computed<SafeHtml>(() => {
    const f = this.folder();
    return this.sanitizer.bypassSecurityTrustHtml(folderStickersSvg(f.look, f.id));
  });
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('campo');
  /** O nome já foi dado (o Enter e o foco que sai logo depois não dão duas vezes). */
  private done = false;

  constructor() {
    // o campo aparece com o nome selecionado: digitar troca
    afterRenderEffect(() => {
      const el = this.field()?.nativeElement;
      if (!el || el === document.activeElement) return;
      this.done = false;
      el.focus({ preventScroll: true });
      el.select();
      el.scrollIntoView({ block: 'nearest' });
    });
  }

  /** A cor da cartolina da anotação, a mesma do mural; o que não é anotação (o desejo, com a capa que falhou) fica no papel branco. */
  protected stockOf(r: FolderCardInfo['peek'][number]): Stock | null {
    return 'scores' in r ? pinningFor(r.id, (r as Review).stock).stock : null;
  }
  protected readonly dark = isDarkStock;
  /** As pílulas do texto dela (ou da descrição do desejo). */
  protected skeletonOf(r: FolderCardInfo['peek'][number]): NoteSkeleton {
    return noteSkeleton(r, 'game' in r ? r.game.name : '', 'scores' in r ? (r as Review).text : 'note' in r ? r.note : undefined);
  }

  /** A obra da galeria de pixel arts, para a miniatura do desenho. */
  protected asPixel(r: FolderCardInfo['peek'][number]): PixelArt | null {
    return 'art' in r ? pixelArtOf(r) : null;
  }

  /** A pasta é da galeria de pixel arts: as miniaturas são os desenhos. */
  protected readonly arts = computed(() => this.info().peek.some((r) => 'art' in r));

  /** A capa (da anotação ou do desejo) que ainda não falhou ao carregar. */
  protected coverOf(r: FolderCardInfo['peek'][number]): string | null {
    const url = 'game' in r ? r.game.coverUrl : null;
    return url && !this.broken().has(url) ? url : null;
  }

  /** As capas que não carregaram: a miniatura volta à cartolina. */
  protected readonly broken = signal<ReadonlySet<string>>(new Set());
  protected lost(url: string): void {
    this.broken.update((s) => new Set(s).add(url));
  }

  protected finish(value: string | null): void {
    if (this.done) return;
    this.done = true;
    this.named.emit(value);
  }

  /** "4 notas · 2 pastas", "1 nota", "Vazia". */
  protected readonly countLine = computed(() => {
    const { notes, folders } = this.info();
    const parts = [notes ? plural(notes, ...this.units()) : '', folders ? plural(folders, 'pasta', 'pastas') : ''].filter(Boolean);
    return parts.length ? parts.join(' · ') : 'Vazia';
  });
  /**
   * A pasta que conta as pendentes (PLANO-PASTAS-PENDENTES.md): quantas de dentro estão pendentes e quantas são ao
   * todo (com as finalizadas escondidas). Null: não conta, ou não tem nenhuma anotação (fica a conta de sempre).
   */
  protected readonly tally = computed(() => {
    if (!this.folder().look?.pending) return null;
    const { open = 0, finished = 0 } = this.info();
    return open + finished ? { open, all: open + finished } : null;
  });
  /** O que o leitor de tela ouve: "Pasta Programação, 4 notas e 2 pastas"; contando, "Pasta Provas, 8 notas, 3 pendentes". */
  protected readonly spoken = computed(() => {
    const { notes, folders } = this.info();
    const t = this.tally();
    const [one, many] = this.units();
    const counted = !t ? '' : t.open ? `${plural(t.all, one, many)}, ${plural(t.open, 'pendente', 'pendentes')}` : t.all === 1 ? `1 ${one}, finalizada` : `${plural(t.all, one, many)}, todas finalizadas`;
    const parts = [t ? counted : notes ? plural(notes, one, many) : '', folders ? plural(folders, 'pasta', 'pastas') : ''].filter(Boolean);
    return `Pasta ${this.folder().name}, ${parts.length ? parts.join(' e ') : 'vazia'}`;
  });
}
