import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { localPixelId } from '../../core/images';
import { srcValues } from '../../core/pixel-gallery';
import { AseProblem } from '../../core/aseprite/ase-file';
import { PixelFiles } from '../../core/pixel-files';
import { DEFAULT_PALETTE, PixelArt, PALETTES, clampSide, drawingInks, gridOf, hasInk, inkCount, paletteWord, parseColors } from '../../core/pixel-art';
import { PixelGallery } from '../../core/pixel-gallery-store';
import { findImportedPalette } from '../../core/pixel-palette-import';
import { StoredLayer } from '../../core/pixel-layers';
import { WidgetValues } from '../../core/widgets';
import { ICON, IconModule } from '../icons';
import { DraftTarget, PixelStudio, StudioResult } from './pixel-studio';
import { offerUndoDiscard } from './draft-ask';
import { PixelDraft, PixelDrafts, draftKey } from '../../core/pixel-drafts';
import { Toasts } from '../toast';
import { Confirm } from '../confirm';
import { askDraft, discardDraft, sameArt } from './draft-ask';
import { PixelThumb } from '../pixel-thumb';

/**
 * O desenho da pixel art na folha do widget (o campo `pixels`): uma linha só, como a escolha do ícone. A
 * miniatura do desenho (sem o xadrez, que é só do ateliê), a tela e as cores ("16 × 16 · 12 cores · Sweetie 16") e o botão de papel
 * que abre o ateliê (ui/pixel-studio/pixel-studio.ts) por cima de tudo. O desenho novo, ainda sem ponto
 * nenhum, já abre no ateliê. Sair do ateliê pergunta (PLANO-RASCUNHOS-PIXEL.md): o Salvar passa o desenho adiante
 * (`changed`), o Salvar como cópia também (`copied`, e quem usa faz a cópia), e o Descartar não passa nada.
 *
 * O rascunho (`draft`): o ateliê grava o desenho neste aparelho enquanto se desenha. O Salvar daqui ainda não é
 * salvar (a folha de quem usa é que guarda): o rascunho fica, e o ateliê seguinte nesta folha continua o mesmo; quem
 * usa o tira (`forgetDraft`) quando guardou de verdade, ou quando a pessoa descartou a folha.
 */
@Component({
  selector: 'app-pixel-field',
  imports: [IconModule, PixelStudio, PixelThumb],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="linha" [class.falta]="missing()">
      <span class="miniatura" [class.vazia]="!inked()" aria-hidden="true">
        @if (inked() && drawing(); as d) {
          <app-pixel-thumb [art]="d" />
        } @else {
          <lucide-icon [img]="EmptyIcon" [size]="22" />
        }
      </span>
      <div class="linha-texto">
        <p class="linha-nome">{{ inked() ? 'O desenho' : 'Nada desenhado ainda' }}</p>
        <p class="linha-desc">{{ summary() }}</p>
      </div>
      <button type="button" class="papel" data-campo="pixels" aria-haspopup="dialog" [attr.aria-describedby]="missing() ? ids() + '-falta' : null" (click)="startStudio()">
        <lucide-icon [img]="BrushIcon" [size]="16" aria-hidden="true" />
        {{ inked() ? 'Abrir o ateliê' : 'Desenhar' }}
      </button>
    </div>
    <div class="arquivo-linha">
      <button type="button" class="btn-quiet abrir-arquivo" [disabled]="reading()" (click)="arquivo.click()">
        <lucide-icon [img]="FileIcon" [size]="16" aria-hidden="true" />
        {{ reading() ? 'Abrindo…' : 'Abrir um .aseprite ou .pxmurall' }}
      </button>
      <input #arquivo type="file" accept=".aseprite,.ase,.pxmurall" hidden (change)="takeFile(arquivo)" />
    </div>
    @if (fileError()) {
      <p class="falta-texto" role="alert">{{ fileError() }}</p>
    }
    @if (missing()) {
      <p class="falta-texto" [id]="ids() + '-falta'">Abra o ateliê e pinte pelo menos um ponto.</p>
    }
    @defer (when open()) {
      @if (open()) {
        <app-pixel-studio [values]="values()" [layered]="layered()" [stack]="stack()" [copy]="copyable()" [draft]="target()" [resume]="resume()" (saved)="saved($event)" (copied)="copied.emit($event)" (discarded)="discarded($event)" (closed)="closed()" />
      }
    }
  `,
  styleUrl: './pixel-field.scss',
})
export class PixelField {
  /** Os valores da folha (os pontos, a grade, a paleta, as cores trocadas). */
  readonly values = input.required<WidgetValues>();
  /** Tentou pôr sem desenho: a linha fica na tinta de erro. */
  readonly missing = input(false);
  /** Abre o ateliê assim que aparece (o widget novo, sem desenho). */
  readonly autoOpen = input(false);
  readonly ids = input('px');
  /** Uma obra da galeria: o ateliê tem as camadas (PLANO-CAMADAS.md). */
  readonly layered = input(true);
  /** As camadas da obra (sem elas, uma só). */
  readonly stack = input<readonly StoredLayer[] | undefined>(undefined);
  /**
   * O "Salvar como cópia" na pergunta de sair do ateliê: null (o de sempre), quando já havia um desenho ao abrir o
   * ateliê; quem usa pode dizer (a ficha de uma obra nova não tem original).
   */
  readonly copy = input<boolean | null>(null);
  /** De onde o desenho vem e o nome, para o rascunho que o ateliê grava; sem ele, nenhum. */
  readonly draft = input<Pick<DraftTarget, 'origin' | 'title'> | null>(null);
  /** O ateliê saiu salvando: o desenho novo (os valores e, com `layered`, a pilha logo depois). */
  readonly changed = output<WidgetValues>();
  readonly stackChanged = output<StoredLayer[] | undefined>();
  /**
   * O ateliê saiu salvando como cópia: quem usa guarda a cópia, e o desenho daqui fica como era. A cópia tem o
   * rascunho dela (`draft`), que quem usa tira depois de guardá-la.
   */
  readonly copied = output<StudioResult>();

  protected readonly EmptyIcon = ICON.pixelArt;
  protected readonly BrushIcon = ICON.editar;
  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly drafts = inject(PixelDrafts);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);
  /** O rascunho desta folha, depois de um Salvar do ateliê: o id e o desenho de antes de tudo. */
  private readonly carried = signal<{ id: string; base: string } | null>(null);
  /** O desenho de quando o primeiro ateliê desta folha abriu. */
  private base: string | null = null;
  /** O ateliê abre continuando este rascunho (o Desfazer do Descartar). */
  protected readonly resume = signal<PixelDraft | null>(null);
  protected readonly target = computed<DraftTarget | null>(() => {
    const t = this.draft();
    const c = this.carried();
    return t ? { ...t, ...(c ? { draftId: c.id, base: c.base } : {}) } : null;
  });

  protected readonly w = computed(() => clampSide(this.values()['width']));
  protected readonly h = computed(() => clampSide(this.values()['height']));
  private readonly palette = computed(() => paletteWord(this.values()['palette'] ?? '') ?? DEFAULT_PALETTE);
  private readonly colors = computed(() => parseColors(this.values()['colors'] ?? '') ?? {});
  private readonly rows = computed(() => gridOf(this.src() ? '' : (this.values()['pixels'] ?? ''), this.w(), this.h()));
  protected readonly drawing = computed<Pick<PixelArt, 'w' | 'h' | 'rows' | 'palette' | 'colors' | 'src'>>(() => ({ ...(this.src() ? { src: this.src() } : {}), w: this.w(), h: this.h(), rows: this.rows(), palette: this.palette(), colors: this.colors() }));
  private readonly files = inject(PixelFiles);
  private readonly gallery = inject(PixelGallery);
  /** O arquivo em que o desenho mora (`murall://pixel/ID`), ou "". */
  private readonly src = computed(() => (localPixelId(this.values()['pixels'] ?? '') ? this.values()['pixels'] : ''));
  protected readonly inked = computed(() => !!this.src() || hasInk(this.rows()));
  protected readonly copyable = computed(() => this.copy() ?? this.inked());
  protected readonly summary = computed(() => {
    if (this.src()) {
      const v = this.files.view(this.src());
      if (!v) return v === null ? 'O arquivo ainda não chegou a este aparelho' : 'Abrindo…';
      const colors = v.art.image ? '' : ` · ${inkCount(v.art.palette, v.art.colors)} ${inkCount(v.art.palette, v.art.colors) === 1 ? 'cor' : 'cores'}`;
      return `${v.w} × ${v.h}${colors}${v.layers > 1 ? ` · ${v.layers} camadas` : ''}${v.frames > 1 ? ` · ${v.frames} frames` : ''}`;
    }
    const n = inkCount(this.palette(), this.colors());
    const imp = this.palette() === 'propria' ? findImportedPalette(drawingInks(this.palette(), this.colors()).slice(1), this.gallery.palettes()) : null;
    const label = imp?.label ?? PALETTES.find((p) => p.value === this.palette())?.label ?? '';
    const layers = (this.stack() ?? []).filter((l) => l.rows !== undefined).length;
    return `${this.w()} × ${this.h()} · ${n} ${n === 1 ? 'cor' : 'cores'} · ${label}${layers > 1 ? ` · ${layers} camadas` : ''}`;
  });

  protected readonly FileIcon = ICON.pasta;
  protected readonly reading = signal(false);
  protected readonly fileError = signal('');

  /** Um arquivo do computador vira o desenho daqui, com tudo o que ele tem; o de antes volta pelo Desfazer do aviso. */
  protected async takeFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.reading()) return;
    this.reading.set(true);
    this.fileError.set('');
    try {
      const art = await this.files.take(file);
      if (!art) throw new AseProblem('Esse arquivo não é do Aseprite nem do Murall.');
      const before = this.inked() ? { ...this.values() } : null;
      this.changed.emit({ ...srcValues(art.src), ...(art.look ? { look: art.look } : {}) });
      this.stackChanged.emit(undefined);
      const anim = art.frames > 1 ? ` Ele possui uma animação (${art.frames} frames): o editor mostra apenas o primeiro frame, e os outros ficam guardados.` : '';
      if (before || anim) this.toasts.show((before ? 'O desenho de antes saiu.' : 'O arquivo abriu.') + anim, before ? { label: 'Desfazer', run: () => this.changed.emit(before) } : undefined, 9000);
    } catch (e) {
      this.fileError.set(e instanceof Error && e.message ? e.message : 'O arquivo não abriu.');
    } finally {
      this.reading.set(false);
    }
  }

  constructor() {
    afterNextRender(() => {
      if (this.autoOpen() && !this.inked()) this.openStudio();
    });
  }

  /** Abre o ateliê por quem usa (o "Desenhar uma nova" da folha da galeria, na folha do widget). */
  openStudio(resume: PixelDraft | null = null): void {
    this.resume.set(resume);
    // o desenho de antes de tudo: o de agora, enquanto não há rascunho desta folha (a folha do widget pode ter trocado
    // de desenho pela galeria entre um ateliê e outro)
    if (!this.carried()) this.base = draftKey(this.values());
    this.open.set(true);
  }

  /**
   * O botão do ateliê: a mesma arte com um rascunho guardado (a mesma obra, o widget com o mesmo desenho) pergunta
   * antes se é para continuar o rascunho (D9). O rascunho desta folha (depois de um Salvar do ateliê) não pergunta:
   * o desenho dela já é o dele.
   */
  protected async startStudio(): Promise<void> {
    if (this.asking) return;
    const t = this.draft();
    const name = t?.title ? `“${t.title}”` : t?.origin.kind === 'obra' ? 'Esta pixel art' : 'Este desenho';
    this.asking = true;
    try {
      const d = t && !this.carried() ? await askDraft(this.confirm, this.drafts, this.toasts, sameArt(t, this.values()), name) : null;
      if (!this.open()) this.openStudio(d);
    } finally {
      this.asking = false;
    }
  }
  /** A pergunta "Continuar o rascunho?" está aberta: outro clique não faz outra. */
  private asking = false;

  /** O rascunho desta folha (o id), quando há um. */
  draftId(): string | null {
    return this.carried()?.id ?? null;
  }

  /**
   * A folha guardou o desenho (o rascunho sai), ou foi descartada (`undo`: sai com o aviso e o Desfazer, que o traz de
   * volta, porque ele pode ser um rascunho de antes, continuado aqui).
   */
  forgetDraft(undo = false): void {
    const id = this.draftId();
    this.carried.set(null);
    if (!id) return;
    const d = undo ? this.drafts.list().find((x) => x.id === id) : undefined;
    if (d) discardDraft(this.drafts, this.toasts, d);
    else void this.drafts.remove(id);
  }

  protected saved(r: StudioResult): void {
    if (r.draft) this.carried.set({ id: r.draft, base: this.carried()?.base ?? this.base ?? draftKey(this.values()) });
    this.changed.emit(r.values);
    if (this.layered()) this.stackChanged.emit(r.layers);
  }

  /** Descartou: o aviso com o Desfazer, que abre o ateliê de novo com o desenho descartado. */
  protected discarded(d: PixelDraft): void {
    offerUndoDiscard(this.toasts, this.drafts, d, (back) => {
      // com o ateliê aberto de novo, o descartado só volta para os rascunhos
      if (this.open()) return;
      this.openStudio(back);
    });
  }

  /** O ateliê fechou: o foco volta para o botão que o abre. */
  protected closed(): void {
    this.open.set(false);
    this.resume.set(null);
    queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>('[data-campo="pixels"]')?.focus());
  }
}
