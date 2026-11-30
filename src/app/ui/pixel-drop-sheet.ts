import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, input, output, signal, viewChild } from '@angular/core';
import { PIXEL_MAX, PixelArt, readPixelArt } from '../core/pixel-art';
import { NO_SCALE, PixelScale, Rgba, imageDrawing, pixelSized, scaleFor, scaledSize } from '../core/pixel-import';
import { inkLut, rowsRaster } from '../core/aseprite/pixel-doc';
import { rasterCanvas } from '../core/pixel-files';
import { STUDIO_SIDE } from '../core/pixel-tools';
import { plural } from '../core/text';
import { BackdropClose } from './backdrop-close';
import { ICON, IconModule } from './icons';
import { Pin } from './pin';
import { PixelThumb } from './pixel-thumb';

/** Uma imagem de um lote que pergunta: como ela vem (ou se fica de fora). */
export interface DroppedImage {
  key: string;
  title: string;
  /** A imagem lida (a grande que não parece ampliada pode vir já encolhida: os passos à mão contam nela). */
  img: Rgba;
  /** O tamanho dela, como veio. */
  w: number;
  h: number;
  /** O passo que o site adivinhou (null: não parece ampliada). */
  guess: PixelScale | null;
  /** Reduzir faz sentido (`offersReduce`): sem isso, a folha só oferece a original e o descartar. */
  reduce: boolean;
}

/** Como uma imagem vem: reduzida (com os pixels por ponto) ou original (cada pixel um ponto). */
type Choice = { as: 'reduzida'; k: number } | { as: 'original' };

/** A caixa das prévias dos cartões, e o lado da menor delas (uma de 7 × 7 ao lado de uma de 256 sumiria). */
const PREVIEW_BOX = 56;
const PREVIEW_MIN = 18;

/** O maior passo que se escolhe à mão (mais que isso, nenhuma pixel art). */
const STEP_MAX = 64;

let uid = 0;

/**
 * A galeria de importação (PLANO-GALERIA-IMPORTACAO.md): um lote de imagens soltas na galeria de pixel arts em que
 * alguma se pode reduzir (a pixel art ampliada, ou a maior que 256). À esquerda, todas as do lote em grade (a peça da
 * grade do "Escolher a pixel art", ui/_grade-obras.scss), cada uma como vai ficar e a escolha dela embaixo; com a mão em
 * cima, a etiqueta padrão (ui/_etiqueta-acoes.scss) descarta ou traz de volta. À direita, a selecionada em tamanho
 * grande e as escolhas dela, em cartões (ui/_trazer-cartao.scss): "Importar original" (cada pixel um ponto),
 * "Importar reduzida" (só onde faz sentido: cada quadradinho da ampliada volta a ser um ponto, com os pixels por
 * ponto ajustáveis) e "Descartar". Já vem escolhida a reduzida quando o site achou a ampliação; senão, a original. No
 * celular, a grande vem em cima, as imagens numa faixa que rola de lado, e as escolhas embaixo.
 */
@Component({
  selector: 'app-pixel-drop-sheet',
  imports: [BackdropClose, IconModule, Pin, PixelThumb],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="sheet ficha-lugar massa soltar" [attr.aria-labelledby]="id + '-t'" (close)="closed.emit()" (backdropClose)="close()">
      <div class="ficha cartolina" [style.--stock]="'var(--stock-branco)'" data-cor="branco">
        <app-pin class="pin" />
        <header class="head">
          <div class="titulos">
            <h2 [id]="id + '-t'">{{ heading() }}</h2>
            <p class="sub">
              <lucide-icon [img]="ImageIcon" [size]="14" aria-hidden="true" />{{ subtitle() }}
            </p>
          </div>
          <button type="button" class="icon-btn fecha" aria-label="Fechar" (click)="close()">
            <lucide-icon [img]="CloseIcon" [size]="22" aria-hidden="true" />
          </button>
        </header>

        <div class="body galeria">
          <!-- as imagens do lote: tocar seleciona (a grande e as escolhas ao lado); as setas andam, o Delete descarta -->
          <ul #grade class="grade-px soltas" aria-label="As imagens do lote" (keydown)="onGridKey($event)">
            @for (it of items(); track it.key) {
              @let on = it.key === selected()?.key;
              @let out = discarded().has(it.key);
              <li class="solta" [class.fora]="out">
                <button type="button" class="obra" [class.on]="on" [attr.aria-current]="on ? 'true' : null" [attr.tabindex]="on ? 0 : -1" [attr.data-key]="it.key" (click)="select(it)">
                  <span class="desenho" aria-hidden="true"><app-pixel-thumb [art]="shownArt(it)" /></span>
                  <span class="nome">{{ it.title || 'Sem título' }}</span>
                  <span class="como-vem">{{ tagOf(it) }}</span>
                </button>
                <div class="acoes">
                  <button type="button" class="botao" [class.traz]="out" [attr.tabindex]="on ? 0 : -1" [attr.aria-label]="(out ? 'Trazer de volta ' : 'Descartar ') + (it.title || 'Sem título')" [title]="out ? 'Trazer de volta' : 'Descartar'" (click)="discard(it, !out)">
                    <lucide-icon [img]="out ? BackIcon : DiscardIcon" [size]="16" aria-hidden="true" />
                  </button>
                </div>
              </li>
            }
          </ul>

          @if (selected(); as it) {
            @let c = choiceOf(it);
            @let out = discarded().has(it.key);
            @let pv = previews().get(it.key)!;
            <div class="ao-lado">
              <!-- a selecionada em tamanho grande, como vai ficar (a descartada, apagada, com a fita) -->
              <div class="grande" [class.fora]="out" aria-hidden="true">
                <app-pixel-thumb [art]="shownArt(it)" />
                @if (out) {
                  <span class="fita">Fica de fora</span>
                }
              </div>
              <div class="detalhe">
                <h3 class="grande-nome" [id]="id + '-sel'">{{ it.title || 'Sem título' }}</h3>
                <p class="grande-tam">{{ it.w }} × {{ it.h }} pixels, como veio</p>
                <div class="trazer-escolhas" role="radiogroup" [attr.aria-labelledby]="id + '-sel'">
                  <label class="trazer-cartao" [class.on]="!out && c.as === 'original'">
                    <input type="radio" [name]="id + '-como'" [checked]="!out && c.as === 'original'" (change)="choose(it, { as: 'original' })" />
                    <span class="trazer-previa" aria-hidden="true"><app-pixel-thumb [art]="pv.original" [style.width.px]="pv.ow" [style.height.px]="pv.oh" /></span>
                    <span class="trazer-texto">
                      <span class="trazer-titulo">Importar original</span>
                      <span class="trazer-desc">{{ originalText(it) }}</span>
                    </span>
                  </label>
                  @if (it.reduce) {
                    <!-- a reduzida: o cartão com o passo embaixo, fora do rótulo do botão de rádio (um botão dentro de
                         um rótulo não vale, e o leitor de tela juntaria tudo no nome da resposta) -->
                    <div class="trazer-cartao com-passo" [class.on]="!out && c.as === 'reduzida'">
                      <label class="cartao-escolha">
                        <input type="radio" [name]="id + '-como'" [checked]="!out && c.as === 'reduzida'" (change)="choose(it, { as: 'reduzida', k: stepOf(it) })" />
                        <span class="trazer-previa" aria-hidden="true"><app-pixel-thumb [art]="pv.reduzida!" [style.width.px]="pv.rw" [style.height.px]="pv.rh" /></span>
                        <span class="trazer-texto">
                          <span class="trazer-titulo">Importar reduzida@if (it.guess) {<span class="achou"> · o site achou</span>}</span>
                          <span class="trazer-desc">{{ reducedText(it) }}</span>
                        </span>
                      </label>
                      <div class="passo" role="group" [attr.aria-label]="'Pixels por ponto de ' + (it.title || 'Sem título')">
                        <span class="passo-nome" aria-hidden="true">Pixels por ponto</span>
                        <span class="passo-ctl">
                          <button type="button" class="passo-btn" [disabled]="stepOf(it) <= 2" [attr.aria-label]="'Menos pixels por ponto (agora ' + stepLabel(it) + ')'" (click)="step(it, -1)">
                            <lucide-icon [img]="LessIcon" [size]="16" aria-hidden="true" />
                          </button>
                          <span class="passo-n" aria-live="polite">{{ stepLabel(it) }}</span>
                          <button type="button" class="passo-btn" [disabled]="stepOf(it) >= stepMax(it)" [attr.aria-label]="'Mais pixels por ponto (agora ' + stepLabel(it) + ')'" (click)="step(it, 1)">
                            <lucide-icon [img]="MoreIcon" [size]="16" aria-hidden="true" />
                          </button>
                        </span>
                      </div>
                    </div>
                  }
                  <label class="trazer-cartao descartar" [class.on]="out">
                    <input type="radio" [name]="id + '-como'" [checked]="out" (change)="discard(it, true)" />
                    <span class="trazer-previa" aria-hidden="true"><lucide-icon [img]="DiscardIcon" [size]="24" /></span>
                    <span class="trazer-texto">
                      <span class="trazer-titulo">Descartar</span>
                      <span class="trazer-desc">Não vem para a galeria.</span>
                    </span>
                  </label>
                </div>
              </div>
            </div>
          }
        </div>

        <footer class="foot">
          @if (after()) {
            <!-- uma leva grande pergunta por lote: daqui em diante, as que se podem reduzir vão como o site achar -->
            <label class="sem-perguntar">
              <input type="checkbox" [checked]="noMore()" (change)="noMore.set($any($event.target).checked)" />
              <span>Nas próximas, sem perguntar: elas vão como o site achar</span>
            </label>
          }
          <p class="conta" aria-live="polite">{{ keptLine() }}</p>
          <div class="fim">
            <!-- com mais imagens na fila, fechar a pergunta para a fila toda (o que já chegou fica): o botão diz -->
            <button type="button" class="btn-quiet" (click)="close()">{{ after() ? 'Parar aqui' : 'Cancelar' }}</button>
            <!-- nenhuma ficou: sem fila depois, nada a importar (o Cancelar faz o mesmo); com fila, segue para o próximo lote -->
            <button type="button" class="aplicar" [class.btn-ink]="kept() > 0 || after() > 0" [class.btn-quiet]="!kept() && !after()" [disabled]="!kept() && !after()" (click)="bring()">
              {{ bringLabel() }}
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  `,
  styleUrls: ['./organize-sheet.scss', './bulk-edit-sheet.scss', './pixel-drop-sheet.scss'],
})
export class PixelDropSheet {
  /** Todas as imagens do lote (as pequenas também: qualquer uma pode ficar de fora). */
  readonly items = input.required<readonly DroppedImage[]>();
  /** Para onde vão ("Bichos", "a galeria"). */
  readonly where = input('a galeria');
  /**
   * Quantas imagens ainda esperam na fila depois destas (PLANO-FILA-IMAGENS.md: uma leva grande pergunta por lote).
   * Com alguma, a folha diz e oferece "Nas próximas, sem perguntar".
   */
  readonly after = input(0);
  /** "Nas próximas, sem perguntar", marcado (sai junto do Importar: as dos próximos lotes vão com o palpite). */
  readonly skipAsking = output<boolean>();
  protected readonly noMore = signal(false);
  /** O passo de cada uma que vem (a original: um pixel por ponto); a descartada não vem no mapa. */
  readonly brought = output<ReadonlyMap<string, PixelScale>>();
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly grade = viewChild<ElementRef<HTMLElement>>('grade');
  protected readonly id = `pixel-soltar-${++uid}`;
  protected readonly ImageIcon = ICON.imagem;
  protected readonly CloseIcon = ICON.fechar;
  protected readonly LessIcon = ICON.tirar;
  protected readonly MoreIcon = ICON.adicionar;
  protected readonly DiscardIcon = ICON.apagar;
  protected readonly BackIcon = ICON.desfazer;

  /** As escolhas que a pessoa mudou (as outras: a reduzida quando o site achou a ampliação; senão, a original). */
  protected readonly choices = signal<ReadonlyMap<string, Choice>>(new Map());
  /** As descartadas (à parte da escolha: trazer de volta volta ao que ela era). */
  protected readonly discarded = signal<ReadonlySet<string>>(new Set());

  /** A selecionada que a pessoa tocou; antes disso, a primeira que se pode reduzir (a que tem o que decidir). */
  private readonly picked = signal<string | null>(null);
  protected readonly selected = computed<DroppedImage | null>(() => {
    const list = this.items();
    return list.find((it) => it.key === this.picked()) ?? list.find((it) => it.reduce) ?? list[0] ?? null;
  });

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected choiceOf(it: DroppedImage): Choice {
    const c = this.choices().get(it.key);
    if (c) return c;
    return it.reduce && it.guess ? { as: 'reduzida', k: Math.max(it.guess.kx, it.guess.ky) } : { as: 'original' };
  }

  /** As que vêm (as não descartadas). */
  protected readonly kept = computed(() => this.items().filter((it) => !this.discarded().has(it.key)).length);

  protected readonly heading = computed(() => `Importar ${plural(this.items().length, 'imagem', 'imagens')}`);

  protected readonly subtitle = computed(() => {
    const rest = this.after() ? ` · ${plural(this.after(), 'outra espera', 'outras esperam')} na fila` : '';
    return `para ${this.where()}${rest}`;
  });

  /** "2 ficam de fora", ou como vêm todas (no pé, e no nome da grade para o leitor de tela). */
  protected readonly keptLine = computed(() => {
    const out = this.items().length - this.kept();
    return out ? `${plural(out, 'fica', 'ficam')} de fora` : 'Todas vêm para a galeria';
  });

  protected readonly bringLabel = computed(() => {
    const n = this.kept();
    if (n) return `Importar ${plural(n, 'pixel art', 'pixel arts')}`;
    return this.after() ? 'Seguir sem estas' : 'Nenhuma para importar';
  });

  protected select(it: DroppedImage): void {
    this.picked.set(it.key);
  }

  /** O passo de agora na reduzida (o escolhido, o adivinhado, ou o que deixa a obra com até 64 pontos). */
  protected stepOf(it: DroppedImage): number {
    const c = this.choiceOf(it);
    if (c.as === 'reduzida') return c.k;
    return it.guess ? Math.max(it.guess.kx, it.guess.ky) : Math.min(this.stepMax(it), Math.max(2, Math.ceil(Math.max(it.img.w, it.img.h) / 64)));
  }

  protected stepMax(it: DroppedImage): number {
    // (o palpite maior que o teto do passo continua alcançável)
    const guess = it.guess ? Math.max(it.guess.kx, it.guess.ky) : 0;
    return Math.max(2, Math.min(Math.max(STEP_MAX, guess), it.img.w, it.img.h));
  }

  /** O passo da reduzida: o adivinhado, enquanto é o mesmo (os pontos que não são quadrados também). */
  private scaleOf(it: DroppedImage, k: number): PixelScale {
    return it.guess && Math.max(it.guess.kx, it.guess.ky) === k ? it.guess : scaleFor(it.img, k, it.guess);
  }

  protected stepLabel(it: DroppedImage): string {
    const s = this.scaleOf(it, this.stepOf(it));
    return s.kx === s.ky ? `${s.kx} × ${s.kx}` : `${s.kx} × ${s.ky}`;
  }

  /** O − e o + do passo: mudam o passo e escolhem a reduzida (a descartada volta). */
  protected step(it: DroppedImage, by: number): void {
    const k = Math.max(2, Math.min(this.stepMax(it), this.stepOf(it) + by));
    this.choose(it, { as: 'reduzida', k });
  }

  protected choose(it: DroppedImage, c: Choice): void {
    this.choices.update((m) => new Map(m).set(it.key, c));
    this.discard(it, false);
  }

  protected discard(it: DroppedImage, out: boolean): void {
    if (this.discarded().has(it.key) === out) return;
    this.discarded.update((s) => {
      const next = new Set(s);
      if (out) next.add(it.key);
      else next.delete(it.key);
      return next;
    });
  }

  /**
   * As setas andam pela grade (para cima e para baixo, uma fileira; na faixa do celular, só para os lados), o Home e o
   * End vão às pontas, e o Delete (ou o Backspace) descarta a selecionada ou a traz de volta.
   */
  protected onGridKey(e: KeyboardEvent): void {
    const list = this.items();
    // a imagem do botão com o foco (a etiqueta de outra, tocada com o mouse, também), ou a selecionada
    const cell = (e.target as HTMLElement).closest<HTMLElement>('.solta');
    const now = list.find((it) => it.key === cell?.querySelector<HTMLElement>('.obra')?.dataset['key']) ?? this.selected();
    if (!now || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      this.discard(now, !this.discarded().has(now.key));
      return;
    }
    // as fileiras pelos itens da lista (o botão mede a altura dentro do item dele, sempre 0)
    const cells = [...(this.grade()?.nativeElement.querySelectorAll<HTMLElement>('.solta') ?? [])];
    const tiles = cells.map((c) => c.querySelector<HTMLElement>('.obra'));
    const cols = Math.max(1, cells.filter((c) => c.offsetTop === cells[0]?.offsetTop).length);
    const at = list.indexOf(now);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, ArrowUp: at - cols, ArrowDown: at + cols, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (to < 0 || to >= list.length) return;
    this.picked.set(list[to].key);
    const tile = tiles[to];
    tile?.focus();
    tile?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /** "Vira 32 × 32 pontos" (e o teto, quando ele encolhe). */
  private sizeText(w: number, h: number): string {
    const cap = Math.max(w, h) > STUDIO_SIDE;
    const k = STUDIO_SIDE / Math.max(w, h);
    return cap ? `vira ${Math.max(1, Math.round(w * k))} × ${Math.max(1, Math.round(h * k))} pontos (encolhida até ${STUDIO_SIDE})` : `vira ${w} × ${h} pontos`;
  }

  protected reducedText(it: DroppedImage): string {
    const size = scaledSize(it.img.w, it.img.h, this.scaleOf(it, this.stepOf(it)));
    return it.guess ? `Cada quadradinho volta a ser um ponto: ${this.sizeText(size.w, size.h)}.` : `Vários pixels viram um ponto: ${this.sizeText(size.w, size.h)}.`;
  }

  protected originalText(it: DroppedImage): string {
    return `Cada pixel vira um ponto: ${this.sizeText(it.w, it.h)}.`;
  }

  /** Como ela vai ficar, na escolha de agora (a descartada: como ficaria). */
  protected shownArt(it: DroppedImage): PixelArt {
    const pv = this.previews().get(it.key)!;
    return this.choiceOf(it).as === 'reduzida' && pv.reduzida ? pv.reduzida : pv.original;
  }

  /** A escolha embaixo da miniatura: "Reduzida · 7 × 7", "Original · 84 × 84" ou "Fica de fora". */
  protected tagOf(it: DroppedImage): string {
    if (this.discarded().has(it.key)) return 'Fica de fora';
    const art = this.shownArt(it);
    return `${this.choiceOf(it).as === 'reduzida' && it.reduce ? 'Reduzida' : 'Original'} · ${art.w} × ${art.h}`;
  }

  /**
   * As prévias de cada escolha (a da reduzida muda com o passo): cada uma feita uma vez por imagem e passo, para o
   * − e o + de uma não refazerem as das outras.
   */
  private readonly made = new Map<string, PixelArt>();
  private previewOf(it: DroppedImage, s: PixelScale | null): PixelArt {
    const key = s ? `${it.key}|${s.kx},${s.ky},${s.ox},${s.oy}` : `${it.key}|original`;
    let art = this.made.get(key);
    if (!art) this.made.set(key, (art = artOf(s ? pixelSized(it.img, s) : pixelSized(it.img))));
    return art;
  }
  /**
   * As prévias de uma imagem na mesma medida (os mesmos pixels de tela por ponto, a maior enchendo a caixa): a de
   * 7 × 7 sai pequena e a de 84 × 84 grande, e a diferença das escolhas se vê. A menor nunca fica abaixo de
   * `PREVIEW_MIN`.
   */
  protected readonly previews = computed(() => {
    const out = new Map<string, { original: PixelArt; reduzida: PixelArt | null; ow: number; oh: number; rw: number; rh: number }>();
    for (const it of this.items()) {
      const original = this.previewOf(it, null);
      const reduzida = it.reduce ? this.previewOf(it, this.scaleOf(it, this.stepOf(it))) : null;
      const k = PREVIEW_BOX / Math.max(original.w, original.h, reduzida?.w ?? 0, reduzida?.h ?? 0);
      const side = (a: PixelArt, n: number) => Math.max(n * k, (PREVIEW_MIN * n) / Math.max(a.w, a.h));
      out.set(it.key, {
        original,
        reduzida,
        ow: side(original, original.w),
        oh: side(original, original.h),
        rw: reduzida ? side(reduzida, reduzida.w) : 0,
        rh: reduzida ? side(reduzida, reduzida.h) : 0,
      });
    }
    return out;
  });

  protected bring(): void {
    const out = new Map<string, PixelScale>();
    for (const it of this.items()) {
      if (this.discarded().has(it.key)) continue;
      const c = this.choiceOf(it);
      out.set(it.key, c.as === 'reduzida' && it.reduce ? this.scaleOf(it, c.k) : NO_SCALE);
    }
    if (this.after()) this.skipAsking.emit(this.noMore());
    this.brought.emit(out);
    this.close();
  }

  protected close(): void {
    const el = this.dialog().nativeElement;
    if (el.open) el.close();
    else this.closed.emit();
  }
}

/** A obra de uma imagem pronta, lida para a miniatura (toda transparente: um ponto vazio). */
function artOf(img: Rgba): PixelArt {
  const d = imageDrawing(img) ?? { w: 1, h: 1, rows: ['0'], palette: 'propria' as const, colors: {} };
  const art: PixelArt = { ...readPixelArt([]), ...d };
  // a grande, ou com muitas cores, é mostrada como imagem
  if (d.w * d.h <= PIXEL_MAX * PIXEL_MAX && Object.keys(d.colors).length <= 256) return art;
  return { ...art, rows: [], image: rasterCanvas(rowsRaster(d.rows, d.w, d.h, inkLut(d.palette, d.colors))).toDataURL('image/png') };
}
