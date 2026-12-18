import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import {
  Cell,
  InkPath,
  DEFAULT_PALETTE,
  INK_GROUPS_MAX,
  INK_GROUP_NAME_MAX,
  INK_MAX,
  InkGroup,
  PIXEL_MAX,
  PALETTES,
  PaletteName,
  blankGrid,
  clampSide,
  cleanGroupName,
  drawingInks,
  fitInGrid,
  flipH,
  flipV,
  floodFill,
  gridOf,
  hasInk,
  inkChar,
  inkCount,
  inkIndex,
  inkOf,
  inkPaths,
  keptColors,
  lineCells,
  normalHex,
  paintCells,
  paletteColors,
  paletteWord,
  parseColors,
  parseInkGroups,
  quantize,
  sanitizeInkGroups,
  shiftGrid,
  writeColors,
  writeGrid,
  writeInkGroups,
} from '../../core/pixel-art';
import { addGroup, groupOfInk, groupsByHue, inkOrder, looseInks, moveGroup, moveToGroup, probeRow, remapInkGroups, removeGroup, suggestGroupName } from '../../core/pixel-ink-groups';
import { dragPile, scopeOf } from '../drag-pile';
import { Anchor, anchorOffset, BRUSH_MAX, Dither, STUDIO_SIDE, Symmetry, ZOOMS, ZOOM_KEYS, checkerDots, convertRows, ditherKeeps, medianCut, moveInk, removeInk, removeInks, unusedInks, usedInks, sortInks, ellipseCells, fitZoom, mirrored, perfectCorner, rectCells, replaceInk, resizeCanvas, shapeBox, snapLine, stampCells, stepZoom, zoomLabel } from '../../core/pixel-tools';
import { GRID_DEFAULT, GRID_MAX, GridMove, PixelGrid, cleanGrid, clipBox, gridLabel, inBox, intoBox, moveGrid, sameGrid, zoneAt } from '../../core/pixel-grid';
import { ALL_HANDLES, Box, Handle, resizeBox } from '../../core/resize-box';
import { Float, Mask, scaleFloat, combineMask, composite, flipMask, flipRows, invertMask, lift, maskAny, maskBounds, maskOutline, outline, placedMask, rectMask, rotateMask, rotateRows, wandMask } from '../../core/pixel-selection';
import { WidgetValues } from '../../core/widgets';
import { ImageProblem, imageFileOf, localImageUrl } from '../../core/images';
import { ImageStore } from '../../core/image-store';
import { MuralSrc } from '../stored-image';
import { REF_REACH, DotsLayer, PIXEL_REFS_MAX, PixelRef, RefLayer, fitRef, mapRefs, refsCount, RowsCache, Layer, PIXEL_LAYERS_MAX, StoredLayer, acrossDots, cleanLayerName, dotsBelow, dotsCount, duplicateLayer, flattenLayers, insertAbove, mapDots, mergeDown, moveLayerTo, newLayerId, nextLayerName, readLayers, sameStack, setRows, singleLayer, writeLayers } from '../../core/pixel-layers';
import { OwnCancel } from '../backdrop-close';
import { Confirm } from '../confirm';
import { ContextMenu, MenuBy, MenuItem, MenuSections } from '../context-menu';
import { downloadBlob, fileName, pngName, rasterToPng } from '../../core/pixel-png';
import {
  ClipShot,
  PIXEL_CLIP_KEY,
  SharedClip,
  adaptSharedClip,
  canReadClipboard,
  clipboardImage,
  copyPixels,
  hasSharedClip,
  isClipShot,
  makeSharedClip,
  readSharedClip,
  saveSharedClip,
  sharedClipShot,
} from '../../core/pixel-clipboard';
import { PaletteSheet } from './palette-sheet';
import {
  PALETTE_ACCEPT,
  PaletteImportError,
  ParsedPalette,
  findImportedPalette,
  parsePaletteFile,
} from '../../core/pixel-palette-import';
import { PixelGallery } from '../../core/pixel-gallery-store';
import { ICON, IconModule } from '../icons';
import { PixelThumb } from '../pixel-thumb';
import { ColorMap } from './color-map';
import { PixelFiles, isPixelFile } from '../../core/pixel-files';
import { AREA_MAX, AseFile, parseAse } from '../../core/aseprite/ase-file';
import { composeFrame, drawSheet } from '../../core/aseprite/compose';
import { CanvasOp, DOC_INKS, PaintLayer, PixelDoc, PlainDoc, docRaster, fromPlain, hexOf, inkLut, paintLayers, plainDoc, plainOf, rowsRaster, settleLevel } from '../../core/aseprite/pixel-doc';
import { srcValues } from '../../core/pixel-gallery';
import { localPixelId } from '../../core/images';
import { Toasts } from '../toast';
import { LayersCanvas } from './layers-canvas';
import { DOCAS, DOCK_LABEL, DOCK_SPLIT, Doca, LAYER_VIEWS, LayerView, PREVIEW, Parte, STUDIO_VIEW_DEFAULT, SWATCH_SIZES, StudioView, clamp, dockAtPoint, dockLimits, mapDefault, mapLimits, patchStudioView, previewZoom, readStudioView, rememberGroup } from '../../core/pixel-studio-view';
import { Divisoria } from './divisoria';
import { DraftOrigin, PixelDraft, PixelDrafts, draftKey, draftWhen, newDraftId } from '../../core/pixel-drafts';

/** Onde o ateliê deixa de ser o do celular (a folha que sobe) e vira o do computador (as docas). */
const WIDE = '(min-width: 761px)';

/** Rola só a caixa (nunca a folha do celular nem o ateliê) até o item ficar à vista. */
function inView(box: HTMLElement | null | undefined, el: HTMLElement | null | undefined): void {
  if (!box || !el || box.scrollHeight <= box.clientHeight) return;
  const b = box.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (r.top < b.top) box.scrollTop -= b.top - r.top + 4;
  else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom + 4;
}

/** As ferramentas do ateliê (as que pintam e a mão). */
export type StudioTool = 'selecao' | 'varinha' | 'mover' | 'lapis' | 'borracha' | 'balde' | 'conta-gotas' | 'linha' | 'retangulo' | 'elipse' | 'mao';

/** As ferramentas que puxam uma forma (a reta, o retângulo, a elipse). */
const SHAPES: readonly StudioTool[] = ['linha', 'retangulo', 'elipse'];

/** As que o "Só na zona" prende à zona da grade em que começaram. */
const ZONED: readonly StudioTool[] = ['selecao', 'varinha', 'lapis', 'borracha', 'balde', ...SHAPES];

/** Quando as cores viram a folha que sobe (o celular): o mesmo corte do pixel-studio.scss. */
const SHEET_MEDIA = '(max-width: 760px)';

/** Um menu da barra de cima (Arquivo, Editar…): o nome e as opções, em levas. */
interface BarMenu {
  id: string;
  label: string;
  icon: typeof ICON.editar;
  sections: MenuSections;
}

/** Quantos passos o desfazer guarda. */
const UNDO_MAX = 120;

/** Um passo do desfazer: o desenho inteiro (a pilha das camadas e a escolhida, a tela, a paleta, as cores e os grupos delas). */
interface Snap {
  layers: Layer[];
  current: string;
  w: number;
  h: number;
  palette: PaletteName;
  colors: Record<number, string>;
  groups: InkGroup[];
  /** As mudanças da tela toda desde que o arquivo abriu (valem nos frames que o ateliê não mostra). */
  ops: CanvasOp[];
  /** A grade desta pixel art. */
  grade: PixelGrid;
  /** O "Só na zona" (uma opção das ferramentas: o desfazer não a muda). */
  zona: boolean;
}

/** O arrasto de agora: pintando, arrastando a vista ou aproximando com dois dedos. */
type Drag =
  | { kind: 'pinta'; ink: number; erase: boolean; last: Cell; before: string[]; path: Cell[] }
  | { kind: 'forma'; tool: StudioTool; ink: number; from: Cell; to: Cell; square: boolean; center: boolean; before: string[] }
  | { kind: 'sel'; from: Cell; to: Cell; mode: 'trocar' | 'somar' | 'tirar'; base: Mask | null }
  | { kind: 'mov'; from: Cell; x: number; y: number }
  | { kind: 'vista'; x: number; y: number; panX: number; panY: number }
  | { kind: 'pinca'; dist: number; mid: { x: number; y: number }; zoom: number; panX: number; panY: number }
  | { kind: 'escala'; handle: Handle; start: Box; x: number; y: number }
  | { kind: 'ref'; id: string; mode: Handle | 'mover'; start: Box; x: number; y: number; before: Snap };

/** O desenho que sai do ateliê (Salvar ou Salvar como cópia): os valores do widget e, numa obra da galeria, a pilha. */
export interface StudioResult {
  values: WidgetValues;
  layers: StoredLayer[] | undefined;
  /**
   * O rascunho deste desenho (core/pixel-drafts.ts), ou null: quem recebe o tira (`PixelDrafts.remove`) quando o
   * desenho ficou guardado de verdade. Até lá ele fica, e nada se perde se a gravação falhar.
   */
  draft: string | null;
}

/**
 * O rascunho que o ateliê grava enquanto se desenha (PLANO-RASCUNHOS-PIXEL.md, D7): de onde o desenho veio e o nome
 * que se mostra. `draftId` continua um rascunho que já é deste desenho (o da ficha, entre um ateliê e outro), com
 * `base`, o desenho de antes de tudo.
 */
export interface DraftTarget {
  origin: DraftOrigin;
  title: string;
  draftId?: string;
  base?: string;
}

/** Quanto esperar depois da última mudança para gravar o rascunho, e o máximo sem gravar desenhando sem parar. */
const DRAFT_QUIET_MS = 1000;
const DRAFT_MAX_MS = 5000;

/** As três respostas da folha "Trazer a imagem". */
type ImportChoice = 'paleta' | 'cores' | 'referencia';

/** A imagem que chegou, lida e convertida dos dois jeitos (as fileiras já na tela de agora). */
interface ImportAsk {
  file: Blob;
  name: string;
  /** O endereço da imagem para a prévia da referência (sai ao fechar a folha). */
  url: string;
  palRows: string[];
  /** Com as cores dela; null se a imagem é toda transparente. */
  ownRows: string[] | null;
  ownInks: (string | null)[] | null;
  ownColors: Record<number, string>;
  choice: ImportChoice;
}

let uid = 0;

/**
 * O ateliê da pixel art (PLANO-ATELIE.md, seção 3): a folha de tela inteira por cima da folha do widget,
 * com o Aseprite como base. A mesa é a base de corte grafite, com a folha do desenho no meio (o xadrez do
 * transparente, os fios de cada ponto quando cabem, a grade, de 8 em 8 ou do tamanho escolhido) e as réguas contando os pontos. Em
 * volta, as tiras de cartolina: a de cima com as opções da ferramenta de agora, a da esquerda com as
 * ferramentas e a da direita com a prévia e as cores. Embaixo, a barra de estado.
 *
 * Os pontos, a tela, a paleta e as cores moram aqui enquanto ele está aberto; cada mudança vai para a
 * folha na hora (`changed`, os valores do widget), e o desfazer guarda o desenho inteiro.
 *
 * O mouse: o botão esquerdo pinta com a cor da frente, o direito com a do fundo (o transparente, no
 * começo: apaga), o do meio arrasta a vista; a roda aproxima no ponto do mouse. O dedo: um pinta, dois
 * aproximam e arrastam. As teclas são as do Aseprite (ver `onKey`).
 */
@Component({
  selector: 'app-pixel-studio',
  imports: [ColorMap, ContextMenu, Divisoria, IconModule, LayersCanvas, MuralSrc, NgTemplateOutlet, OwnCancel, PaletteSheet, PixelThumb],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pixel-studio.html',
  styleUrls: ['./pixel-studio.scss', './camadas.scss', './grupos.scss', './docas.scss', './barras.scss', './escuro.scss'],
  host: { '(window:blur)': 'onBlur()' },
})
export class PixelStudio {
  /** Os valores da folha quando o ateliê abriu (os pontos, a grade, a paleta, as cores trocadas). */
  readonly values = input.required<WidgetValues>();
  /**
   * Uma obra da galeria (PLANO-CAMADAS.md): o ateliê tem o painel das camadas e manda a pilha (`stackChanged`). Sem
   * isso (o widget das anotações), uma camada só: o widget guarda só o desenho.
   */
  readonly layered = input(false);
  /** As camadas guardadas da obra quando o ateliê abriu (sem elas, uma camada com o desenho). */
  readonly stack = input<readonly StoredLayer[] | undefined>(undefined);
  /**
   * O desenho mudou, a cada mudança: os valores novos do widget (`pixels`, `width`, `height`, `palette`, `colors`), o
   * achatado. É só para acompanhar: o que fica é o que sai em `saved` (PLANO-RASCUNHOS-PIXEL.md, D1).
   */
  readonly changed = output<WidgetValues>();
  /** A pilha mudou, a cada mudança (só com `layered`): as camadas como a obra guarda, ou nada quando é a camada única de sempre. */
  readonly stackChanged = output<StoredLayer[] | undefined>();
  /** A pessoa saiu salvando: o desenho que fica (logo antes de `closed`). */
  readonly saved = output<StudioResult>();
  /** A pessoa saiu salvando como cópia: o desenho vai para uma obra nova, e o de quem abriu fica como era. */
  readonly copied = output<StudioResult>();
  /** Saiu descartando o que mudou: o desenho descartado, para o Desfazer do aviso (`offerUndoDiscard`). Só com `draft`. */
  readonly discarded = output<PixelDraft>();
  readonly closed = output<void>();
  /** Há um original para deixar como era: a pergunta de sair oferece o "Salvar como cópia". */
  readonly copy = input(false);
  /** O rascunho que o ateliê grava neste aparelho enquanto se desenha; sem ele, nenhum. */
  readonly draft = input<DraftTarget | null>(null);
  /** Continuar um rascunho guardado: o desenho dele por cima dos valores (que são o salvo, o de antes). */
  readonly resume = input<PixelDraft | null>(null);
  /** O nome da obra (o nome do PNG baixado pelo Arquivo); sem nome, "pixel-art". */
  readonly artName = input('');

  private readonly injector = inject(Injector);
  private readonly confirm = inject(Confirm);
  private readonly images = inject(ImageStore);
  private readonly drafts = inject(PixelDrafts);
  private readonly files = inject(PixelFiles);
  private readonly toasts = inject(Toasts);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly mesa = viewChild.required<ElementRef<HTMLElement>>('mesa');
  private readonly board = viewChild.required<ElementRef<SVGSVGElement>>('folha');
  private readonly colorMap = viewChild<ColorMap>('mapa');
  private readonly file = viewChild.required<ElementRef<HTMLInputElement>>('arquivo');
  private readonly paletteFile = viewChild.required<ElementRef<HTMLInputElement>>('arquivoPaleta');
  private readonly sizeSheet = viewChild<ElementRef<HTMLDialogElement>>('tamanho');
  private readonly gridSheet = viewChild<ElementRef<HTMLDialogElement>>('folhaGrade');
  private readonly keysSheet = viewChild<ElementRef<HTMLDialogElement>>('atalhos');
  private readonly barMenu = viewChild.required<ContextMenu>('menuBarra');
  private readonly colorsMenu = viewChild.required<ContextMenu>('menuCores');
  private readonly layerMenu = viewChild.required<ContextMenu>('menuCamada');
  private readonly placeMenu = viewChild.required<ContextMenu>('menuLugar');
  private readonly groupMenu = viewChild.required<ContextMenu>('menuGrupo');

  protected readonly ids = 'at-' + ++uid;
  protected readonly I = ICON;
  protected readonly inkChar = inkChar;
  protected readonly zoomLabel = zoomLabel;
  protected readonly TOOLS: readonly { value: StudioTool; label: string; key: string; icon: typeof ICON.editar }[] = [
    { value: 'selecao', label: 'Seleção', key: 'M', icon: ICON.semDesenho },
    { value: 'varinha', label: 'Varinha', key: 'W', icon: ICON.varinha },
    { value: 'mover', label: 'Mover', key: 'V', icon: ICON.mover },
    { value: 'lapis', label: 'Lápis', key: 'B', icon: ICON.editar },
    { value: 'borracha', label: 'Borracha', key: 'E', icon: ICON.borracha },
    { value: 'balde', label: 'Balde', key: 'G', icon: ICON.balde },
    { value: 'conta-gotas', label: 'Conta-gotas', key: 'I', icon: ICON.contaGotas },
    { value: 'linha', label: 'Linha', key: 'L', icon: ICON.reta },
    { value: 'retangulo', label: 'Retângulo', key: 'U', icon: ICON.desmarcado },
    { value: 'elipse', label: 'Elipse', key: 'Shift+U', icon: ICON.circulo },
    { value: 'mao', label: 'Mão', key: 'H', icon: ICON.aMao },
  ];
  protected readonly SYMMETRIES: readonly { value: Symmetry; label: string }[] = [
    { value: 'nenhuma', label: 'Nenhuma' },
    { value: 'lado', label: 'De lado' },
    { value: 'cima', label: 'De cima' },
    { value: 'ambas', label: 'As duas' },
  ];
  /** O pontilhado do lápis e da borracha: o desenho de cada tecla é o xadrez que ela pinta. */
  protected readonly DITHERS: readonly { value: Dither; label: string; title: string }[] = [
    { value: 'nenhum', label: 'Sem pontilhado', title: 'Sem pontilhado: pinta todos os pontos' },
    { value: 'par', label: 'Par', title: 'Pontilhado par: pinta um ponto sim, um não, começando no canto de cima' },
    { value: 'impar', label: 'Ímpar', title: 'Pontilhado ímpar: pinta os pontos que o par pula' },
  ];
  /** Os nove pontos do desenho de cada tecla do pontilhado. */
  protected readonly DITHER_CELLS = [0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => ({ x, y })));
  protected readonly SIZES = [8, 16, 24, 32, 48, 64];
  protected readonly ANCHORS: readonly Anchor[] = [0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => ({ x, y }) as Anchor));
  protected readonly SIDE_MAX = STUDIO_SIDE;
  protected readonly BRUSH_MAX = BRUSH_MAX;
  protected readonly INKS_MAX = DOC_INKS;
  protected readonly PALETTE_ACCEPT = PALETTE_ACCEPT;
  protected readonly GROUPS_MAX = INK_GROUPS_MAX;
  protected readonly GROUP_NAME_MAX = INK_GROUP_NAME_MAX;

  // ===== o desenho =====

  protected readonly w = signal(16);
  protected readonly h = signal(16);
  /** Os pontos da camada escolhida: onde toda ferramenta pinta (na pilha, `layers`, os dela ficam velhos até mudar de camada). */
  protected readonly rows = signal<string[]>(blankGrid(16, 16));
  /** A pilha, de baixo para cima (a escolhida com os pontos de quando foi escolhida: os de agora são `rows`). */
  protected readonly layers = signal<Layer[]>(singleLayer(blankGrid(16, 16)));
  /** A camada escolhida (o id). */
  protected readonly current = signal('c1');
  protected readonly palette = signal<PaletteName>(DEFAULT_PALETTE);
  protected readonly colors = signal<Record<number, string>>({});
  /** Os grupos das cores (PLANO-GRUPOS-CORES.md): só organizam o painel; nenhum muda o número de uma cor. */
  protected readonly groups = signal<InkGroup[]>([]);

  /** O arquivo de onde o desenho veio (salvar remenda ele) e as mudanças da tela toda desde que abriu. */
  private readonly base = signal<AseFile | null>(null);
  private readonly ops = signal<CanvasOp[]>([]);
  /** A grade desta pixel art (guardada no arquivo, onde o Aseprite a lê); mostrar ou não é da vista deste aparelho. */
  protected readonly grade = signal<PixelGrid>(GRID_DEFAULT);
  /** "Só na zona": o que começa numa zona da grade não sai dela (guardado na pixel art, como a grade). */
  protected readonly zona = signal(false);
  /** O arquivo ainda está abrindo. */
  protected readonly opening = signal(false);
  /** Quantos frames o arquivo guarda, e o aviso da animação (até o Entendi). */
  protected readonly frames = computed(() => this.base()?.frames.length ?? 1);
  protected readonly animNotice = signal(false);

  /** A pilha de agora, com os pontos da escolhida em dia. */
  protected readonly stackNow = computed<Layer[]>(() => {
    const id = this.current();
    const rows = this.rows();
    return this.layers().map((l) => (l.id === id && l.kind === 'pontos' ? { ...l, rows } : l));
  });
  /** O desenho achatado: as camadas de pontos à mostra (o que a prévia, o conta-gotas e a folha do widget veem). */
  protected readonly flat = computed(() => (this.layers().length === 1 && !this.layers()[0].hidden ? this.rows() : this.flatten(this.paint(), this.w(), this.h())));
  /** As camadas que se veem, com a opacidade e a mesclagem (as dos grupos em volta também). */
  protected readonly paint = computed<PaintLayer[]>(() => paintLayers(this.stackNow()));
  /** A cor de cada número, em RGBA. */
  protected readonly lut = computed(() => inkLut(this.palette(), this.colors()));
  /**
   * O desenho que o SVG não mostra (opacidade, mesclagem, alfa, camadas guardadas) ou em que ele pesaria (grande, muitas
   * cores): a folha, a prévia e as miniaturas vão num canvas.
   */
  protected readonly onCanvas = computed(() => this.w() * this.h() > BIG_AREA || this.count() > 256 || !plainDoc(this.stackNow(), drawingInks(this.palette(), this.colors())));
  /**
   * A camada de agora como ficaria com um toque onde o mouse está: só para a folha mostrar a cor exata antes do clique (por
   * baixo das camadas de cima, com a opacidade dela, e o que a borracha deixa à vista). Nunca é o desenho que se guarda.
   */
  private readonly ghost = computed<string[] | null>(() => {
    const t = this.active();
    if (this.busy() || t === 'conta-gotas' || this.cantPaint() || this.activeLayer().kind !== 'pontos') return null;
    const cells = this.aim().filter((c) => this.paintable(c));
    if (!cells.length) return null;
    const rows = paintCells(this.rows(), cells, t === 'borracha' ? 0 : this.fg());
    return sameRows(rows, this.rows()) ? null : rows;
  });
  /** A pilha que a folha desenha. */
  private readonly boardStack = computed<Layer[]>(() => {
    const rows = this.ghost();
    const id = this.current();
    return rows ? this.stackNow().map((l) => (l.id === id && l.kind === 'pontos' ? { ...l, rows } : l)) : this.stackNow();
  });
  /** A pilha no canvas, em pedaços: as referências ficam entre eles, no lugar delas. */
  protected readonly boardParts = computed<{ id: string; paint: PaintLayer[]; ref: PixelRef | null }[]>(() => {
    if (!this.onCanvas()) return [];
    const stack = this.boardStack();
    const by = new Map((stack === this.stackNow() ? this.paint() : paintLayers(stack)).map((p) => [p.layer.id, p]));
    const out: { id: string; paint: PaintLayer[]; ref: PixelRef | null }[] = [];
    let part: PaintLayer[] | null = null;
    for (const l of stack) {
      if (l.kind === 'ref') {
        if (l.hidden) continue;
        part = null;
        out.push({ id: l.id, paint: [], ref: l.ref });
      } else if (by.has(l.id)) {
        if (!part) out.push({ id: 'p' + out.length, paint: (part = []), ref: null });
        part.push(by.get(l.id)!);
      }
    }
    return out;
  });
  /** O achatado de antes, para refazer só as fileiras que mudaram (numa tela grande, achatar tudo a cada traço pesaria). */
  private flatWas: { layers: readonly (readonly string[])[]; w: number; out: string[] } | null = null;
  private flatten(paint: readonly PaintLayer[], w: number, h: number): string[] {
    const layers = paint.flatMap((p) => (p.layer.kind === 'pontos' ? [p.layer.rows] : []));
    const was = this.flatWas;
    const same = was && was.w === w && was.out.length === h && was.layers.length === layers.length ? was : null;
    const blank = '0'.repeat(w);
    const out: string[] = [];
    for (let y = 0; y < h; y++) {
      if (same && layers.every((r, i) => r[y] === same.layers[i][y])) {
        out.push(same.out[y]);
        continue;
      }
      let row = blank;
      for (const r of layers) {
        const top = r[y] ?? blank;
        if (top === blank) continue;
        if (row === blank) row = top;
        else {
          let line = '';
          for (let x = 0; x < w; x++) line += top[x] === '0' ? row[x] : top[x];
          row = line;
        }
      }
      out.push(row);
    }
    this.flatWas = { layers, w, out };
    return out;
  }
  protected readonly inks = computed(() => inkOf(this.palette(), this.colors()));
  /** Quantas cores o desenho tem (as pastilhas, fora o transparente). */
  protected readonly count = computed(() => inkCount(this.palette(), this.colors()));
  /** As cores soltas (fora de qualquer grupo), com o transparente primeiro: as primeiras pastilhas do painel. */
  protected readonly loose = computed(() => [0, ...looseInks(this.groups(), this.count())]);
  /** Os grupos recolhidos, pelo nome, enquanto o ateliê está aberto. */
  protected readonly folded = signal<ReadonlySet<string>>(new Set());
  /** O grupo com o nome aberto para escrever (o índice). */
  protected readonly groupNaming = signal<number | null>(null);
  /** O grupo do menu aberto (o índice). */
  protected readonly menuGroup = signal<number | null>(null);
  /** As cores marcadas (Ctrl ou Shift + clique) para ir juntas para um grupo. */
  protected readonly marked = signal<ReadonlySet<number>>(new Set());
  /** As marcadas na ordem da tela. */
  protected readonly markedList = computed(() => inkOrder(this.groups(), this.count()).filter((n) => this.marked().has(n)));
  /** De onde o Shift + clique conta o intervalo: a última pastilha tocada. */
  private markAnchor: number | null = null;
  /** O arrasto leva as marcadas (o maço), não só a pastilha pega. */
  protected readonly draggingMany = signal(false);
  /** Onde as cores arrastadas vão cair: o grupo (o índice) ou as soltas (-1). */
  protected readonly dropZone = signal<number | null>(null);
  /** Os caminhos de cada grade, guardados pela grade: pintar refaz só os da camada escolhida. */
  private readonly pathCache = new RowsCache((rows) => inkPaths(rows, 'pixel'));
  protected readonly paths = computed(() => (this.onCanvas() ? [] : this.pathCache.of(this.flat())));
  /** As camadas que a folha desenha, de baixo para cima: as de pontos à mostra, cada uma num svg. */
  protected readonly boardLayers = computed<{ id: string; paths: readonly InkPath[] | null; ref: PixelRef | null }[]>(() =>
    this.onCanvas() ? [] : this.boardStack().flatMap((l): { id: string; paths: readonly InkPath[] | null; ref: PixelRef | null }[] => (l.hidden ? [] : l.kind === 'pontos' ? [{ id: l.id, paths: this.pathCache.of(l.rows), ref: null }] : l.kind === 'ref' ? [{ id: l.id, paths: null, ref: l.ref }] : [])),
  );
  /** A referência escolhida no painel (o id): enquanto ela está escolhida, o papel a move e estica, e nada pinta. */
  protected readonly chosenRef = signal<string | null>(null);
  protected readonly refLayer = computed(() => {
    const id = this.chosenRef();
    const l = id ? this.stackNow().find((x) => x.id === id) : null;
    return l?.kind === 'ref' ? l : null;
  });
  /** A escolhida à mostra: só ela tem a moldura, as alças e o arrastar no papel (a escondida espera o olho). */
  protected readonly refShown = computed(() => {
    const r = this.refLayer();
    return r && !r.hidden ? r : null;
  });
  /** A escolhida no painel: a referência, ou a camada de pontos onde se pinta. */
  protected readonly chosenId = computed(() => this.refLayer()?.id ?? this.current());
  protected readonly refsTotal = computed(() => refsCount(this.stackNow()));
  protected readonly REFS_MAX = PIXEL_REFS_MAX;
  protected readonly round = Math.round;
  /** A escolhida, e se ela está escondida (pintar nela não pinta). */
  protected readonly activeLayer = computed(() => this.stackNow().find((l) => l.id === this.current()) ?? this.stackNow()[0]);
  /** O painel, de cima para baixo (como a pilha se vê), com a miniatura de cada uma. */
  protected readonly layerRows = computed(() => {
    const pal = this.palette();
    const colors = this.colors();
    const w = this.w();
    const h = this.h();
    const canvas = this.onCanvas();
    // só com o nome (Exibir), nenhuma miniatura é montada: na folha grande, cada uma seria uma tela
    const thumbs = this.thumbsOn();
    // (no canvas, cada miniatura é uma tela: com a folha enorme, só o nome)
    const tiny = canvas && w * h <= 1024 * 1024;
    return [...this.stackNow()].reverse().map((l) => ({
      layer: l,
      art: thumbs && l.kind === 'pontos' && !canvas ? this.thumbArt(l.rows, w, h, pal, colors) : null,
      paint: thumbs && tiny && l.kind === 'pontos' ? this.thumbPaint(l) : null,
      level: l.level ?? 0,
      kept: l.kind === 'guardada' ? l.what : null,
      note: thumbs ? '' : this.layerNote(l),
    }));
  });
  /** Sem a miniatura, o que ela dizia sem palavras vira uma nota miúda ("vazia", "escondida", "referência 50%"). */
  private layerNote(l: Layer): string {
    const out: string[] = [];
    if (l.kind === 'pontos' && this.blankRows(l.rows)) out.push('vazia');
    if (l.kind === 'ref') out.push(`referência ${Math.round(l.ref.opacity * 100)}%`);
    if (l.kind === 'guardada') out.push(l.what === 'grupo' ? 'grupo' : l.what === 'ladrilhos' ? 'ladrilhos' : 'referência');
    if (l.hidden) out.push('escondida');
    return out.join(' · ');
  }
  private blanks = new WeakMap<readonly string[], boolean>();
  private blankRows(rows: readonly string[]): boolean {
    let b = this.blanks.get(rows);
    if (b === undefined) this.blanks.set(rows, (b = rows.every((r) => /^0*$/.test(r))));
    return b;
  }
  private thumbArts = new WeakMap<readonly string[], { w: number; h: number; rows: string[]; palette: PaletteName; colors: Record<number, string> }>();
  private thumbPaints = new WeakMap<Layer, PaintLayer[]>();
  private thumbPaint(l: DotsLayer): PaintLayer[] {
    let p = this.thumbPaints.get(l);
    if (!p) this.thumbPaints.set(l, (p = [{ layer: l, opacity: 255, blend: 0 }]));
    return p;
  }
  private thumbArt(rows: string[], w: number, h: number, palette: PaletteName, colors: Record<number, string>) {
    const had = this.thumbArts.get(rows);
    if (had && had.w === w && had.h === h && had.palette === palette && had.colors === colors) return had;
    const art = { w, h, rows, palette, colors };
    this.thumbArts.set(rows, art);
    return art;
  }
  protected readonly dotsTotal = computed(() => dotsCount(this.stackNow()));
  protected readonly LAYERS_MAX = PIXEL_LAYERS_MAX;
  /** A camada sendo renomeada ali mesmo (o id). */
  protected readonly naming = signal<string | null>(null);
  /** A camada sendo arrastada para outro lugar do painel (o id). */
  protected readonly layerDrag = signal<string | null>(null);
  /** No celular, qual das duas a folha que sobe mostra. */
  protected readonly sheetTab = signal<'cores' | 'camadas'>('cores');
  /** A camada do menu aberto (o "…" ou o botão direito numa fileira). */
  protected readonly menuLayer = signal<string | null>(null);
  /** Como a pessoa deixou o ateliê arrumado (PLANO-ATELIE-LAYOUT.md): guardado neste aparelho, nunca no desenho. */
  protected readonly look = signal<StudioView>(readStudioView());
  protected setLook(patch: Partial<StudioView>): void {
    this.look.update((v) => ({ ...v, ...patch }));
    patchStudioView(patch);
  }
  /** A tela larga (o computador, a partir de 761px): a frente e o fundo moram na linha do Hex, e não na tira. */
  protected readonly wide = signal(typeof matchMedia === 'function' ? matchMedia(WIDE).matches : true);

  /** As cores e as camadas abertas no mesmo lado: o mapa deita, e a paleta fica com o espaço (o que mais se clica). */
  protected readonly mapCompact = computed(() => {
    const v = this.look();
    return this.layered() && v.camadasAbertas && v.lugar.cores === v.lugar.camadas && v.lugar.cores !== 'embaixo';
  });

  /** Os pedaços da vista que outras contas leem: puxar uma divisória (que muda a vista a cada passo) não as refaz. */
  private readonly thumbsOn = computed(() => this.look().camadas === 'miniaturas');
  private readonly swatchSize = computed(() => this.look().cores);
  private readonly layersOpen = computed(() => this.look().camadasAbertas);
  /** A vista inteira numa linha: muda quando uma doca troca de lado ou de tamanho (a mesa anda sem mudar de tamanho). */
  private readonly lookKey = computed(() => JSON.stringify(this.look()));
  /** Quantas fileiras a lista tem (pintar refaz as fileiras, não a conta: o efeito da rolagem não roda a cada traço). */
  private readonly layerCount = computed(() => this.layerRows().length);
  /** Guarda um pedaço da vista como está (ao soltar uma divisória: enquanto puxa, ela muda sem gravar). */
  protected saveLook(piece: keyof StudioView): void {
    patchStudioView({ [piece]: this.look()[piece] });
  }

  // ===== as docas: onde moram as cores e as camadas (PLANO-ATELIE-LAYOUT.md) =====

  protected readonly DOCK_SPLIT = DOCK_SPLIT;
  protected readonly mapLimits = mapLimits;
  /** As docas com alguma parte, cada uma com as dela (as cores antes das camadas). */
  protected readonly docks = computed(() => {
    const v = this.look();
    const parts: Parte[] = this.layered() ? ['cores', 'camadas'] : ['cores'];
    return DOCAS.map((doca) => ({ doca, partes: parts.filter((p) => v.lugar[p] === doca) })).filter((d) => d.partes.length);
  });
  /** A parte sendo levada pela pega, e para onde vai se soltar agora. */
  protected readonly moving = signal<{ parte: Parte; alvo: Doca | null } | null>(null);
  /** A parte do menu Lugar aberto. */
  protected readonly placing = signal<Parte>('cores');
  private grip: { parte: Parte; x: number; y: number; id: number; el: HTMLElement } | null = null;
  /** O clique que vem depois de soltar um arrasto não abre o menu. */
  private gripDragged = false;
  protected readonly DOCAS = DOCAS;

  protected partName(p: Parte): string {
    return p === 'cores' ? 'As cores' : 'As camadas';
  }

  protected dockName(d: Doca): string {
    return DOCK_LABEL[d];
  }

  /** O menor tamanho de uma doca: embaixo, as cores pedem altura para o mapa. */
  protected dockMin(d: Doca): number {
    return d === 'embaixo' && this.look().lugar.cores === 'embaixo' ? 200 : dockLimits(d).min;
  }

  /** O maior: o de sempre, e a de baixo nunca passa da metade da janela (a mesa fica sempre com a outra metade). */
  protected dockMax(d: Doca): number {
    const max = dockLimits(d).max;
    return d === 'embaixo' ? Math.max(this.dockMin(d), Math.min(max, Math.round(window.innerHeight * 0.5))) : max;
  }

  /** O tamanho de agora de uma doca, dentro dos limites. */
  protected dockPx(d: Doca): number {
    return Math.min(this.dockMax(d), Math.max(this.dockMin(d), this.look().tam[d]));
  }

  /** A doca de baixo só com as camadas recolhidas: só o cabeçalho, sem a borda de puxar (dos lados, a largura segue). */
  protected dockShut(d: { doca: Doca; partes: Parte[] }): boolean {
    return d.doca === 'embaixo' && d.partes.every((p) => p === 'camadas') && !this.look().camadasAbertas;
  }

  protected sizeDock(d: Doca, v: number): void {
    this.look.update((x) => ({ ...x, tam: { ...x.tam, [d]: Math.round(v) } }));
  }

  protected splitDock(d: Doca, v: number): void {
    this.look.update((x) => ({ ...x, divisao: { ...x.divisao, [d]: v } }));
  }

  /** O tamanho de agora do mapa da cor numa doca: o que a pessoa puxou ou o padrão do lugar. */
  protected mapPx(d: Doca): number {
    return this.look().mapa[d] ?? mapDefault(d, this.mapCompact());
  }

  /** Puxa a divisória entre a paleta e o mapa da cor: a altura do mapa nas docas dos lados, a largura na de baixo. */
  protected sizeMap(v: number): void {
    const d = this.look().lugar.cores;
    this.look.update((x) => ({ ...x, mapa: { ...x.mapa, [d]: Math.round(v) } }));
  }

  /**
   * Ao soltar, a medida guardada é a que coube (a paleta não cede a dela): voltar não tem um trecho morto. Medida depois
   * do desenho (pelo teclado, o soltar vem junto do passo), e só com a doca de pé (no celular, a folha não tem medida).
   */
  protected fitMap(): void {
    const d = this.look().lugar.cores;
    afterNextRender(
      () => {
        const el = this.dialog().nativeElement.querySelector<HTMLElement>(`.doca[data-doca="${d}"] .editor-cor`);
        const doca = el?.closest<HTMLElement>('.doca');
        if (el && doca && getComputedStyle(doca).display !== 'contents') {
          const real = Math.round(d === 'embaixo' ? el.offsetWidth : el.offsetHeight);
          const fit = Math.max(real, mapLimits(d).min);
          if (fit < this.mapPx(d)) this.look.update((x) => ({ ...x, mapa: { ...x.mapa, [d]: fit } }));
        }
        this.saveLook('mapa');
      },
      { injector: this.injector },
    );
  }

  protected resetMap(): void {
    const d = this.look().lugar.cores;
    this.setLook({ mapa: { ...this.look().mapa, [d]: null } });
    this.said.set('O tamanho de antes');
  }

  protected resetDock(d: Doca): void {
    this.setLook({ tam: { ...this.look().tam, [d]: STUDIO_VIEW_DEFAULT.tam[d] } });
    this.said.set('O tamanho de antes');
  }

  protected resetSplit(d: Doca): void {
    this.setLook({ divisao: { ...this.look().divisao, [d]: STUDIO_VIEW_DEFAULT.divisao[d] } });
    this.said.set('A divisão de antes');
  }

  /** Leva uma parte para uma doca. */
  protected placePart(p: Parte, d: Doca): void {
    const v = this.look();
    if (v.lugar[p] === d) return;
    this.setLook({ lugar: { ...v.lugar, [p]: d } });
    this.said.set(`${this.partName(p)} ${DOCK_LABEL[d]}`);
    // a lista das camadas mudou de forma: a escolhida continua à vista
    afterNextRender(() => this.keepLayerInView(), { injector: this.injector });
  }

  /** Recolhe ou abre a lista das camadas (Shift+L). */
  protected toggleLayersOpen(): void {
    const open = !this.look().camadasAbertas;
    const list = this.dialog().nativeElement.querySelector('.camadas-lista');
    const inside = !!list && list.contains(document.activeElement);
    this.setLook({ camadasAbertas: open });
    this.said.set(open ? 'Camadas abertas' : 'Camadas recolhidas');
    // o foco que estava na lista que some vai para a seta, que fica à vista
    if (inside) afterNextRender(() => this.dialog().nativeElement.querySelector<HTMLElement>('.camadas-seta')?.focus(), { injector: this.injector });
  }

  /** A pega: segurar e arrastar leva a parte para outra doca; um clique (ou Enter) abre o menu do lugar. */
  protected gripDown(e: PointerEvent, parte: Parte): void {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    const el = e.currentTarget as HTMLElement;
    this.grip = { parte, x: e.clientX, y: e.clientY, id: e.pointerId, el };
    this.gripDragged = false;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // sem a captura, a tecla deixa de ouvir o ponteiro quando ele sai dela: a janela ouve até soltar
      const move = (ev: PointerEvent) => this.gripMove(ev);
      const up = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        this.gripUp(ev);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    }
  }

  protected gripMove(e: PointerEvent): void {
    const g = this.grip;
    if (!g || e.pointerId !== g.id) return;
    if (!this.moving() && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6) return;
    this.moving.set({ parte: g.parte, alvo: this.dockUnder(e.clientX, e.clientY) });
  }

  protected gripUp(e: PointerEvent): void {
    const g = this.grip;
    if (!g || e.pointerId !== g.id) return;
    const m = this.moving();
    this.endGrip();
    if (!m) return;
    this.gripDragged = true;
    if (m.alvo) this.placePart(m.parte, m.alvo);
  }

  protected gripClick(e: MouseEvent, parte: Parte): void {
    if (this.gripDragged) {
      this.gripDragged = false;
      return;
    }
    const btn = e.currentTarget as HTMLElement;
    const r = btn.getBoundingClientRect();
    this.placing.set(parte);
    this.placeMenu().show({ key: 'lugar', x: r.left, y: r.bottom + 4, back: btn, by: e.detail === 0 ? 'teclado' : 'mouse' });
  }

  private endGrip(): void {
    const g = this.grip;
    this.grip = null;
    this.moving.set(null);
    if (!g) return;
    try {
      if (g.el.hasPointerCapture(g.id)) g.el.releasePointerCapture(g.id);
    } catch {
      /* já solto */
    }
  }

  /** A doca debaixo do ponteiro, na área entre as fitas de cima e a barra de estado. */
  private dockUnder(x: number, y: number): Doca | null {
    const root = this.dialog().nativeElement;
    const corpo = root.querySelector('.corpo')?.getBoundingClientRect();
    const top = root.querySelector('.topo')?.getBoundingClientRect().bottom ?? corpo?.top ?? 0;
    const bottom = root.querySelector('.estado')?.getBoundingClientRect().top ?? corpo?.bottom ?? 0;
    if (!corpo || bottom <= top) return null;
    return dockAtPoint((x - corpo.left) / corpo.width, (y - top) / (bottom - top));
  }

  /** O menu do lugar (a pega e o Exibir): a parte vai para a esquerda, a direita ou embaixo. */
  private placeItems(p: Parte): MenuItem[] {
    const icon = { esquerda: ICON.docaEsquerda, direita: ICON.docaDireita, embaixo: ICON.docaEmbaixo };
    return DOCAS.map((d) => ({
      id: `lugar-${p}-${d}`,
      label: `${this.partName(p)} ${DOCK_LABEL[d]}`,
      icon: icon[d],
      on: this.look().lugar[p] === d,
      run: () => this.placePart(p, d),
    }));
  }

  protected readonly placeSections = computed<MenuSections>(() => {
    const p = this.placing();
    return [
      this.placeItems(p),
      ...(p === 'camadas' ? [[this.layersOpenItem()]] : []),
    ];
  });

  /** Só o nome ou com miniatura: o "…" do cabeçalho das camadas e o Exibir. */
  protected setLayerView(v: LayerView): void {
    if (this.look().camadas === v) return;
    this.setLook({ camadas: v });
    this.said.set(LAYER_VIEWS.find((x) => x.value === v)!.label);
  }

  private layerViewItems(): MenuItem[] {
    return LAYER_VIEWS.map((v) => ({
      id: 'vista-' + v.value,
      label: v.label,
      hint: v.hint,
      icon: v.value === 'titulos' ? ICON.lista : ICON.listaComFotos,
      on: this.look().camadas === v.value,
      run: () => this.setLayerView(v.value),
    }));
  }

  private layersOpenItem(): MenuItem {
    return { id: 'camadas-abertas', label: 'Lista das camadas', hint: 'Recolhida, fica só o cabeçalho', icon: ICON.camadas, on: this.look().camadasAbertas, keys: 'Shift+L', run: () => this.toggleLayersOpen() };
  }
  /** A prévia do tamanho de verdade no alto do painel (Exibir › Prévia). */
  protected readonly previewOn = computed(() => this.look().previa);
  /** O ponteiro está na prévia (ou bem perto): por cima do desenho, ela esmaece e nunca atrapalha. */
  protected readonly previewShy = signal(false);
  /** O ponteiro está no que se puxa da prévia (puxando ou só em cima): ela fica à vista. */
  private readonly previewHand = signal(false);
  protected readonly PREVIEW = PREVIEW;
  private readonly previewTop = computed(() => (this.rulersOn() ? 28 : 8));
  /** O maior lado que cabe: a prévia inteira dentro da mesa, com a folga da régua e da borda dela. */
  protected readonly previewRoom = computed(() => {
    const { w, h } = this.view();
    const scale = Math.min((w - 10 - 12 - 30) / this.w(), (h - this.previewTop() - 12 - 18) / this.h());
    return clamp(Math.floor(scale * Math.max(this.w(), this.h())), PREVIEW.min, PREVIEW.max);
  });
  /** O lado maior do desenho na prévia, como está na tela. */
  protected readonly previewSide = computed(() => Math.round(this.previewScale() * Math.max(this.w(), this.h())));
  /** O passo das setas do teclado: o que dá para ver mudar (um inteiro nos desenhos pequenos). */
  protected readonly previewStep = computed(() => {
    const side = Math.max(this.w(), this.h());
    return side <= 64 ? Math.ceil(8 / side) * side : 8;
  });
  /** A prévia está por cima da folha (ou há alças do que está escolhido): o ponteiro é do desenho. */
  private readonly previewOver = computed(() => {
    if (this.handles().length) return true;
    const s = this.previewScale();
    const z = this.zoom();
    const right = this.view().w - 10;
    const left = right - this.w() * s - 12;
    const top = this.previewTop();
    const bottom = top + this.h() * s + 12;
    return this.boardLeft() < right && this.boardLeft() + this.w() * z > left && this.boardTop() < bottom && this.boardTop() + this.h() * z > top;
  });
  /** Longe do desenho, ela se puxa de qualquer lugar; por cima dele (ou com a mão), só do canto. */
  protected readonly previewFree = computed(() => !this.previewOver() && this.active() !== 'mao');
  /** O canto que se puxa só se mostra com o ponteiro perto, e nunca no meio de um traço. */
  protected readonly previewMark = computed(() => this.previewShy() && !this.busy());
  protected readonly previewDim = computed(() => !this.previewHand() && (this.handles().length > 0 || (this.previewShy() && this.previewOver())));

  /** Puxa a prévia: o tamanho segue a mão, e só fica guardado ao soltar. */
  protected sizePreview(v: number): void {
    this.look.update((x) => ({ ...x, previaTam: Math.round(v) }));
  }

  /** Ao soltar, a medida guardada é a que está na tela (a inteira): voltar não tem um trecho morto. No tamanho de
   *  sempre (um clique tremido), continua sem medida. */
  protected fitPreview(): void {
    const usual = previewZoom(Math.max(this.w(), this.h()), null, 0);
    this.setLook({ previaTam: this.previewScale() === usual ? null : this.previewSide() });
  }

  protected resetPreview(): void {
    this.setLook({ previaTam: null });
    this.said.set('O tamanho de antes');
  }

  /** O clique na prévia é dela, e não pinta embaixo; os outros botões (a mão, a cor do fundo) seguem para a mesa. */
  protected previewDown(e: PointerEvent): void {
    if (e.button === 0) e.stopPropagation();
  }

  protected previewLeave(): void {
    this.previewShy.set(false);
    this.previewHand.set(false);
  }

  /** O ponteiro na mesa: no que se puxa da prévia, a mira some; no resto, é do desenho. */
  protected overMesa(e: PointerEvent): void {
    this.previewNear(e);
    if (this.previewHand() && !this.drag) this.leave();
    else this.move(e);
  }

  private previewBox: { key: string; r: DOMRect } | null = null;
  private readonly preview = viewChild<ElementRef<HTMLElement>>('previa');
  protected readonly rulersOn = computed(() => this.look().reguas);
  protected readonly paletteLabel = computed(() => {
    if (this.palette() === 'propria') {
      const imp = findImportedPalette(drawingInks(this.palette(), this.colors()).slice(1), this.importedPalettes());
      if (imp) return imp.label;
    }
    return PALETTES.find((p) => p.value === this.palette())?.label ?? '';
  });

  // ===== as ferramentas =====

  protected readonly tool = signal<StudioTool>('lapis');
  /** A ferramenta de enquanto se segura uma tecla (Espaço: a mão; Alt: o conta-gotas). */
  protected readonly held = signal<StudioTool | null>(null);
  protected readonly active = computed(() => this.held() ?? this.tool());
  /** A cor da frente (o botão esquerdo) e a do fundo (o direito; o transparente no começo). */
  protected readonly fg = signal(1);
  protected readonly bg = signal(0);
  /** As opções da fita moram na vista deste aparelho (`look`): o ateliê abre como a pessoa deixou. */
  protected readonly brush = computed(() => this.look().pincel);
  protected readonly shape = computed(() => this.look().forma);
  /** O lápis de um ponto sem os cantos do L (o "pixel perfect" do Aseprite). */
  protected readonly perfect = computed(() => this.look().perfeito);
  /** O pontilhado (dithering) do lápis e da borracha: um ponto sim, um não, no xadrez par ou no ímpar. */
  protected readonly dither = computed(() => this.look().pontilhado);
  /** O balde só na mancha (contíguo) ou na cor inteira. */
  protected readonly contiguous = computed(() => this.look().mancha);
  protected readonly symmetry = computed(() => this.look().simetria);
  /** O retângulo e a elipse cheios (U e Shift+U de novo alternam, como no Aseprite). */
  protected readonly filled = computed(() => this.look().cheia);
  /** Os pontos escolhidos (a seleção); null, nenhum. */
  protected readonly sel = signal<Mask | null>(null);
  /** O pedaço solto (movido, colado, virado): os pontos de baixo ficam em `base` até ele assentar. */
  protected readonly float = signal<Float | null>(null);
  /** As formigas: a beirada da seleção (ou do pedaço, onde ele está). */
  protected readonly ants = computed(() => {
    const f = this.float();
    if (f) return maskOutline(f.mask, f.x, f.y);
    const s = this.sel();
    return s ? maskOutline(s) : '';
  });
  /** O tamanho da seleção, para a barra de estado. */
  protected readonly selSize = computed(() => {
    const f = this.float();
    if (f) return `${f.mask.w} × ${f.mask.h}`;
    const s = this.sel();
    const b = s && maskBounds(s);
    return b ? `${b.w} × ${b.h}` : null;
  });
  protected readonly hasSel = computed(() => !!this.float() || this.selActive());
  /** A seleção tem algum ponto (contado uma vez, não a cada ponto pintado). */
  private readonly selActive = computed(() => maskAny(this.sel()));
  /** O tamanho da forma sendo puxada, para a barra de estado ("8 × 4"). */
  protected readonly shapeSize = signal<string | null>(null);

  // ===== a vista =====

  /** Pixels da tela por ponto (1 é o 100%). */
  protected readonly zoom = signal(16);
  /** Quanto o meio da folha está fora do meio da mesa, em pixels da tela. */
  protected readonly panX = signal(0);
  protected readonly panY = signal(0);
  /** O tamanho da mesa (para caber, as réguas e onde a folha fica). */
  protected readonly view = signal({ w: 0, h: 0 });
  /** A grade à mostra (Ctrl+') e os fios de cada ponto (Ctrl+Shift+'). */
  protected readonly gridOn = computed(() => this.look().grade);
  protected readonly gridDots = computed(() => this.look().fios);
  /** Os fios só aparecem quando cada ponto tem tamanho para eles (senão a folha vira um borrão cinza). */
  /** O lado de uma casa do xadrez do transparente, na tela. */
  protected readonly checker = computed(() => checkerDots(this.zoom()) * this.zoom());
  protected readonly showDots = computed(() => this.gridDots() && this.zoom() >= 6);
  /** O canto de cima da folha, na mesa. */
  protected readonly boardLeft = computed(() => Math.round(this.view().w / 2 + this.panX() - (this.w() * this.zoom()) / 2));
  protected readonly boardTop = computed(() => Math.round(this.view().h / 2 + this.panY() - (this.h() * this.zoom()) / 2));

  protected readonly hover = signal<Cell | null>(null);
  /** O mouse está na mesa, fora da folha (o conta-gotas ali pega o transparente). */
  private readonly offSheet = signal(false);
  /** O ponto do teclado e se ele aparece (só depois de andar pelas setas). */
  protected readonly cursor = signal<Cell>({ x: 0, y: 0 });
  protected readonly keyboard = signal(false);
  protected readonly canUndo = signal(false);
  protected readonly canRedo = signal(false);
  /** O que o ateliê acabou de fazer, para quem lê a tela. */
  protected readonly said = signal('');
  /** O celular: as cores numa folha que sobe. */
  protected readonly colorsOpen = signal(false);
  protected readonly importing = signal(false);
  protected readonly importError = signal<string | null>(null);
  /** A folha dos atalhos (?) aberta. */
  protected readonly keysOpen = signal(false);
  /** Todos os atalhos, por assunto (os do Aseprite; a folha do ?). */
  protected readonly KEYS: readonly { title: string; items: readonly (readonly [string, string])[] }[] = [
    {
      title: 'Ferramentas',
      items: [
        ['M · W · V', 'Seleção, Varinha, Mover'],
        ['B · E · G · I', 'Lápis, Borracha, Balde, Conta-gotas'],
        ['L · U · Shift+U', 'Linha, Retângulo, Elipse (de novo: cheia)'],
        ['H', 'Mão'],
        ['Alt segurado', 'Conta-gotas enquanto segura'],
        ['Espaço segurado', 'Arrastar a vista'],
      ],
    },
    {
      title: 'Pintar',
      items: [
        ['Botão direito', 'Pinta com a cor do fundo'],
        ['Shift', 'Lápis: reta desde o último ponto · formas: quadrado e círculo'],
        ['Ctrl', 'Formas: do meio para fora'],
        ['- e +', 'Pincel menor e maior'],
        ['Shift+Z', 'Só na zona: o que começa numa zona da grade não sai dela'],
        ['Enter', 'Pinta no ponto do teclado (as setas andam)'],
      ],
    },
    {
      title: 'Cores',
      items: [
        ['X', 'Troca a frente com o fundo'],
        ['[ e ]  (9 e 0)', 'A cor anterior e a próxima'],
        ['A ou F4', 'O mapa da cor da frente (as setas mudam a cor)'],
      ],
    },
    {
      title: 'Seleção',
      items: [
        ['Ctrl+A · Ctrl+D', 'Selecionar tudo · tirar a seleção'],
        ['Ctrl+Shift+D · Ctrl+Shift+I', 'Trazer de volta · inverter'],
        ['Ctrl+C · Ctrl+X · Ctrl+V', 'Copiar (fora do ateliê, cola como imagem), recortar, colar o último copiado'],
        ['Delete', 'Apagar o que está escolhido'],
        ['Setas (Shift: 8)', 'Mover o pedaço · Enter assenta'],
        ['Puxar uma alça (Shift)', 'Esticar a seleção (na proporção)'],
        ['Shift ao puxar · Shift+Alt', 'Somar · tirar da seleção'],
      ],
    },
    {
      title: 'Imagem',
      items: [
        ['Shift+H · Shift+V', 'Virar de lado · de cabeça para baixo'],
        ['Shift+O', 'Contorno com a cor da frente'],
        ['C', 'Tamanho da tela'],
        ['Alt+setas', 'Empurrar o desenho (a camada escolhida) um ponto'],
      ],
    },
    {
      title: 'Camadas',
      items: [
        ['Shift+N', 'Camada nova, acima da escolhida'],
        ['Shift+L', 'Recolher e abrir a lista das camadas'],
        ['Ctrl+E', 'Juntar com a de baixo'],
        ['F2 · dois cliques', 'Renomear'],
        ['Arrastar a fileira · Alt+↑ e Alt+↓', 'Mudar de lugar na pilha'],
        ['Esc · Delete (com a referência)', 'Soltar a referência · apagá-la'],
      ],
    },
    {
      title: 'Vista',
      items: [
        ['1 a 6', 'Zoom de 100% a 3200%'],
        ['Ctrl + e Ctrl -', 'Aproximar e afastar'],
        ['Ctrl+0', 'Caber na tela'],
        ['F7', 'A prévia do tamanho de verdade'],
        ["Ctrl+' · Ctrl+Shift+'", 'A grade · fios de cada ponto'],
        ['F10', 'A barra de menus (as setas andam entre eles)'],
        ['Arrastar a pega ⠿', 'Leva as cores ou as camadas para a esquerda, a direita ou embaixo'],
        ['Ctrl+Z · Ctrl+Y', 'Desfazer · refazer'],
        ['?', 'Estes atalhos'],
      ],
    },
  ];
  /** A folha das paletas aberta. */
  protected readonly paletteOpen = signal(false);
  /** As paletas importadas da conta (sincronizadas na nuvem, sempre à mão como padrão do sistema). */
  private readonly gallery = inject(PixelGallery);
  protected readonly importedPalettes = this.gallery.palettes;
  /** A pastilha sendo arrastada para outro lugar (o número dela). */
  protected readonly dragging = signal<number | null>(null);
  /** O Tamanho da tela (C): os campos e a âncora, enquanto a folha dele está aberta. */
  protected readonly sizing = signal<{ w: number; h: number; anchor: Anchor; target: 'tela' | 'selecao' } | null>(null);

  /** A folha da Grade aberta, com o que está escrito nos campos (a mesa já mostra as linhas novas). */
  protected readonly gridding = signal<PixelGrid | null>(null);
  protected readonly GRID_MAX = GRID_MAX;
  protected readonly GRID_MAX_LABEL = GRID_MAX.toLocaleString('pt-BR');

  /** A tela debaixo do pedaço solto, e o desenho de antes de ele soltar (o passo do desfazer). */
  private under0: string[] | null = null;
  private floatBefore: Snap | null = null;
  /** A última seleção tirada (Ctrl+Shift+D a traz de volta). */
  private lastSel: Mask | null = null;
  /** O que o Ctrl+C e o Ctrl+X guardaram (o pedaço, onde ele estava e as cores dele). */
  private clip: SharedClip | null = null;
  /** O pedaço guardado como foi para a área de transferência do computador (para saber se ela ainda é dele). */
  private shot: ClipShot | null = null;
  /**
   * O pedaço ainda não chegou à área de transferência (a gravação está andando, ou o navegador não deixou): o que há nela
   * é de antes dele, e colar é colar o pedaço. Sem a gravação, só até sair da janela: de fora pode vir outra coisa.
   */
  private clipAhead = false;
  /** A gravação de agora na área de transferência; null: nenhuma. */
  private writing: Promise<boolean> | null = null;
  /** O pedaço como foi solto (ou depois do último virar e girar): esticar parte sempre dele, para não estragar o desenho. */
  private scaleSrc: Float | null = null;
  protected readonly hasClip = signal(false);
  private undos: Snap[] = [];
  private redos: Snap[] = [];
  /** O arrasto de agora (pintar, mover, aproximar). */
  private dragNow: Drag | null = null;
  private get drag(): Drag | null {
    return this.dragNow;
  }
  private set drag(d: Drag | null) {
    this.dragNow = d;
    this.busy.set(!!d);
  }
  /** Há um arrasto: a folha mostra o que ele faz, e não o que um toque faria. */
  private readonly busy = signal(false);
  /** Os ponteiros na mesa agora (dois dedos aproximam). */
  private readonly pointers = new Map<number, { x: number; y: number }>();
  /**
   * O toque de um ponto só (o balde, a varinha, o conta-gotas) no dedo, esperando ele subir: se virar pinça,
   * nada acontece.
   */
  private pendingTap: { c: Cell; tool: StudioTool } | null = null;
  /** O ponteiro do traço de agora (outro não continua o traço dele). */
  private strokePointer: number | null = null;
  /** O último ponto pintado (o Shift risca a reta desde ele). */
  private lastPainted: Cell | null = null;
  /** As cores de antes de a cor da frente começar a ser editada: a troca inteira é um passo do desfazer. */
  private colorsBefore: Snap | null = null;
  /** A roda do mouse, somada até dar um passo de zoom (o trackpad manda pedacinhos). */
  private wheelSum = 0;
  /** A mesa já teve tamanho: o desenho foi posto para caber nela. */
  private fitted = false;

  constructor() {
    const destroy = inject(DestroyRef);
    if (typeof matchMedia === 'function') {
      const mq = matchMedia(WIDE);
      const wide = () => {
        // a frente e o fundo mudam de lugar: o foco que estava num deles vai junto
        const had = (document.activeElement as HTMLElement | null)?.closest?.('.ff-cor.frente, .ff-cor.fundo, .ff-trocar');
        const which = had ? ['.ff-cor.frente', '.ff-cor.fundo', '.ff-trocar'].find((q) => had.matches(q)) : null;
        this.wide.set(mq.matches);
        if (which) afterNextRender(() => this.dialog().nativeElement.querySelector<HTMLElement>(which)?.focus(), { injector: this.injector });
      };
      mq.addEventListener('change', wide);
      destroy.onDestroy(() => mq.removeEventListener('change', wide));
    }
    // a cor da frente que veio de longe (as teclas [ e ], o conta-gotas) rola para a vista na paleta; também quando a
    // paleta muda de forma (o tamanho das pastilhas, um grupo que abre ou fecha)
    effect(() => {
      this.fg();
      this.swatchSize();
      this.folded();
      afterNextRender(() => this.showInk(), { injector: this.injector });
    });
    // a camada escolhida (a nova, a do teclado ou do menu) rola para a vista dentro da lista
    effect(() => {
      this.chosenId();
      this.layerCount();
      this.layersOpen();
      afterNextRender(() => this.keepLayerInView(), { injector: this.injector });
    });
    // a folha da imagem aberta quando o ateliê some: o endereço da prévia não fica segurando a imagem
    destroy.onDestroy(() => {
      const q = this.importAsk();
      if (q) URL.revokeObjectURL(q.url);
    });
    // o pedaço copiado em outra aba habilita o Colar do menu aqui também
    this.hasClip.set(hasSharedClip());
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === PIXEL_CLIP_KEY) this.hasClip.set(!!this.clip || hasSharedClip());
    };
    window.addEventListener('storage', onStorage);
    destroy.onDestroy(() => window.removeEventListener('storage', onStorage));
    // o rascunho: na hora quando a aba some (o celular que troca de app, a aba fechada) e quando o ateliê sai da tela;
    // às pressas primeiro (a gravação do banco começada aqui pode ser cortada com a página saindo)
    const hide = () => {
      this.stashDraft();
      void this.flushDraft();
    };
    const hidden = () => {
      if (document.visibilityState === 'hidden') hide();
    };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', hide);
    destroy.onDestroy(() => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', hide);
      void this.flushDraft().finally(() => this.unhold?.());
    });
    afterNextRender(() => {
      const sync = this.begin();
      const el = this.dialog().nativeElement;
      if (!el.open) el.showModal();
      const mesa = this.mesa().nativeElement;
      const measure = () => {
        const r = mesa.getBoundingClientRect();
        this.view.set({ w: r.width, h: r.height });
        if (!this.fitted && r.width > 0 && !this.opening()) {
          this.fitted = true;
          this.fit();
        }
      };
      measure();
      void sync?.then(measure);
      const ro = new ResizeObserver(measure);
      ro.observe(mesa);
      destroy.onDestroy(() => ro.disconnect());
      // (o foco vai para a folha, sem o contorno de teclado: ninguém usou o teclado ainda)
      this.board().nativeElement.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    });
  }

  /**
   * Abre o desenho da folha (e o rascunho que continua). O escrito por extenso abre na hora; o de um arquivo, quando ele
   * chega (a promessa). O que não chega fecha o ateliê, dizendo por quê: nada é desenhado por cima dele.
   */
  private begin(): Promise<void> | null {
    const src = this.values()['pixels'] ?? '';
    const resume = this.draft() ? this.resume() : null;
    if (!localPixelId(src) && !resume?.doc) {
      this.fill(this.values(), this.stack() as StoredLayer[] | undefined);
      this.opened = this.snap();
      this.openedInk = this.shows();
      this.startDraft();
      return null;
    }
    this.opening.set(true);
    return (async () => {
      try {
        if (localPixelId(src)) {
          const doc = await this.files.doc([src]);
          if (!doc) throw new Error('A pixel art ainda não chegou a este aparelho. Tente de novo daqui a pouco.');
          this.fillDoc(doc);
        } else this.fill(this.values(), this.stack() as StoredLayer[] | undefined);
        this.opened = this.snap();
        this.openedInk = this.shows();
        if (resume?.doc) {
          const id = localPixelId(resume.from ?? '');
          const bytes = id ? await this.files.bytes(id) : null;
          this.fillDoc(await fromPlain(resume.doc, bytes && parseAse(bytes)));
        }
        this.startDraft();
        this.animNotice.set(this.frames() > 1);
        this.opening.set(false);
      } catch (e) {
        this.toasts.show(e instanceof Error && e.message ? e.message : 'Essa pixel art não abriu no ateliê.');
        this.exit();
      }
    })();
  }

  /** Põe um documento no ateliê, sem passo no desfazer. */
  private fillDoc(doc: PixelDoc): void {
    const dots = [...doc.layers].reverse().filter((l): l is DotsLayer => l.kind === 'pontos');
    const top = dots.find((l) => !l.hidden) ?? dots[0];
    this.w.set(doc.w);
    this.h.set(doc.h);
    this.layers.set([...doc.layers]);
    this.current.set(top.id);
    this.rows.set(top.rows);
    this.palette.set(doc.palette);
    this.colors.set(doc.colors);
    this.groups.set(sanitizeInkGroups(doc.groups, this.count()));
    this.ops.set(doc.ops);
    this.grade.set(doc.grade ?? GRID_DEFAULT);
    this.zona.set(!!doc.zona);
    this.base.set(doc.base);
    // (um grupo enorme, o das cores de uma imagem, começa recolhido)
    this.openFolds((g) => g.inks.length > 64);
    if (this.fg() > this.count()) this.fg.set(Math.min(1, this.count()));
  }

  /** O documento de agora (o que se salva e se baixa). */
  private doc(): PixelDoc {
    return { w: this.w(), h: this.h(), palette: this.palette(), colors: this.colors(), groups: this.groups(), layers: this.stackNow(), ops: this.ops(), base: this.base(), grade: this.grade(), zona: this.zona() };
  }

  /** Há alguma coisa à mostra (um ponto, ou uma camada guardada que desenha)? */
  private shows(): boolean {
    return hasInk(this.flat()) || this.paint().some((p) => p.layer.kind === 'guardada');
  }

  /** Põe o desenho no ateliê (os valores e, numa obra da galeria, a pilha), sem passo no desfazer. */
  private fill(v: WidgetValues, stored: StoredLayer[] | undefined): void {
    const w = clampSide(v['width']);
    const h = clampSide(v['height']);
    this.w.set(w);
    this.h.set(h);
    const rows = gridOf(v['pixels'] ?? '', w, h);
    const stack = this.layered() ? readLayers(stored, { w, h, rows }) : singleLayer(rows);
    // abre na camada de pontos de cima que está à mostra (onde se desenha por último; a escondida não pinta)
    const dots = [...stack].reverse().filter((l): l is DotsLayer => l.kind === 'pontos');
    const top = dots.find((l) => !l.hidden) ?? dots[0] ?? (stack[0] as DotsLayer);
    this.base.set(null);
    this.ops.set([]);
    this.grade.set(GRID_DEFAULT);
    this.zona.set(false);
    this.layers.set(stack);
    this.current.set(top.id);
    this.rows.set(top.rows);
    this.palette.set(paletteWord(v['palette'] ?? '') ?? DEFAULT_PALETTE);
    this.colors.set(parseColors(v['colors'] ?? '') ?? {});
    this.groups.set(sanitizeInkGroups(parseInkGroups(v['groups'] ?? ''), this.count()));
    this.openFolds(() => false);
    if (this.fg() > this.count()) this.fg.set(Math.min(1, this.count()));
  }

  /** Ao abrir: cada grupo como a pessoa o deixou neste aparelho; o que ela nunca mexeu, pelo `first`. */
  private openFolds(first: (g: InkGroup) => boolean): void {
    const kept = new Map(this.look().grupos);
    this.folded.set(new Set(this.groups().filter((g) => kept.get(g.name) ?? first(g)).map((g) => g.name)));
  }

  // ===== o rascunho (PLANO-RASCUNHOS-PIXEL.md, rodada 2) =====

  /** O rascunho deste ateliê (o id), quando já há um. */
  private draftId: string | null = null;
  /** O rascunho veio de antes, com o desenho de quando o ateliê abriu (o da ficha): descartar volta a ele, não o apaga. */
  private draftCarried = false;
  private draftBase = '';
  private draftCreated = 0;
  /** A pessoa já respondeu (salvou, copiou, descartou): o rascunho não é mais deste ateliê. */
  private draftSettled = false;
  private draftTimer: ReturnType<typeof setTimeout> | null = null;
  private draftDue = 0;
  private unhold: (() => void) | null = null;
  /** Quando o rascunho foi guardado por último (a barra de estado mostra), ou null. */
  protected readonly draftSaved = signal<number | null>(null);
  /** O navegador não deixa guardar o rascunho (a barra de estado avisa). */
  protected readonly draftOff = computed(() => !!this.draft() && !this.drafts.available());

  /** A hora de uma gravação, como o relógio mostra ("14:32"). */
  protected clock(t: number): string {
    return new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  /** Depois de abrir: o rascunho que continua (o desenho dele por cima do salvo) e a trava. */
  private startDraft(): void {
    const t = this.draft();
    if (!t) return;
    const r = this.resume();
    this.draftBase = r?.base ?? t.base ?? draftKey(this.values());
    this.draftId = r?.id ?? t.draftId ?? null;
    // o da ficha (o mesmo rascunho de antes, também quando o Desfazer de um Descartar o traz de volta)
    this.draftCarried = !!t.draftId && this.draftId === t.draftId;
    this.draftCreated = r?.createdAt ?? Date.now();
    if (this.draftId) this.unhold = this.drafts.hold(this.draftId);
    if (r) {
      if (!r.doc) this.fill(r.values, r.layers);
      this.draftSaved.set(r.savedAt || null);
    }
  }

  /** A aba está sumindo: o rascunho de agora, guardado na hora (`PixelDrafts.stash`), sem esperar o banco. */
  private stashDraft(): void {
    if (!this.draft() || this.draftSettled || !this.opened) return;
    if (!this.changedSinceOpen() && !this.draftCarried) return;
    this.drafts.stash(this.draftOf(this.snap()));
  }

  /** A mudança chegou: grava o rascunho um pouco depois (e no máximo a cada cinco segundos desenhando sem parar). */
  private scheduleDraft(): void {
    if (!this.draft() || this.draftSettled) return;
    const now = Date.now();
    if (!this.draftTimer) this.draftDue = now + DRAFT_MAX_MS;
    else clearTimeout(this.draftTimer);
    this.draftTimer = setTimeout(() => void this.flushDraft(), Math.max(0, Math.min(DRAFT_QUIET_MS, this.draftDue - now)));
  }

  /** O rascunho com o desenho de agora (ou outro: o de quando abriu, no Descartar do rascunho da ficha). */
  private draftOf(s: Snap): PixelDraft {
    const t = this.draft()!;
    if (!this.draftId) {
      this.draftId = newDraftId();
      this.unhold = this.drafts.hold(this.draftId);
    }
    const src = this.values()['pixels'] ?? '';
    // o que não se escreve por extenso (veio de um arquivo, é grande, tem muitas cores, tem uma grade sua ou o Só na zona) vai como documento
    const r = sameGrid(s.grade, GRID_DEFAULT) && !s.zona ? this.writtenOf(s) : null;
    const doc: PlainDoc | null = r ? null : plainOf({ w: s.w, h: s.h, palette: s.palette, colors: s.colors, groups: s.groups, layers: s.layers, ops: s.ops, base: null, grade: s.grade, zona: s.zona });
    return { id: this.draftId, origin: t.origin, title: t.title, values: r?.values ?? { width: String(s.w), height: String(s.h) }, ...(r?.layers ? { layers: r.layers } : {}), ...(doc ? { doc, ...(localPixelId(src) ? { from: src } : this.resume()?.from ? { from: this.resume()!.from } : {}) } : {}), base: this.draftBase, createdAt: this.draftCreated, savedAt: Date.now() };
  }

  /**
   * Grava o rascunho agora. Sem mudança desde que abriu, não há o que guardar (e o rascunho que havia, desfeito até
   * o de antes, sai; o da ficha fica, com o desenho que a ficha tem).
   */
  private async flushDraft(): Promise<void> {
    if (this.draftTimer) clearTimeout(this.draftTimer);
    this.draftTimer = null;
    if (!this.draft() || this.draftSettled || !this.opened) return;
    if (!this.changedSinceOpen() && !this.draftCarried) {
      if (this.draftId) {
        const id = this.draftId;
        this.draftId = null;
        this.unhold?.();
        this.unhold = null;
        this.draftSaved.set(null);
        await this.drafts.remove(id);
      }
      return;
    }
    const d = this.draftOf(this.snap());
    if (await this.drafts.put(d)) this.draftSaved.set(d.savedAt);
  }

  /**
   * A pessoa respondeu. Salvar e a cópia: o rascunho em dia, e quem recebe o desenho o tira quando guardar (o id vai
   * junto; a cópia de dentro de uma ficha ganha um rascunho só dela). Descartar: o rascunho sai (o da ficha volta ao
   * desenho que a ficha tem).
   */
  private async settleDraft(answer: 'salvar' | 'copia' | 'descartar'): Promise<string | null> {
    if (!this.draft()) return null;
    // o rascunho em dia antes de o desenho sair, mas com teto: um banco preso não segura o Salvar
    if (answer !== 'descartar') await Promise.race([this.flushDraft(), new Promise((r) => setTimeout(r, DRAFT_QUIET_MS))]);
    this.draftSettled = true;
    if (this.draftTimer) clearTimeout(this.draftTimer);
    this.draftTimer = null;
    const id = this.draftId;
    if (answer === 'copia' && this.draftCarried && id) {
      // a cópia vai para um rascunho dela (quem a guardar o tira), e o da ficha volta ao desenho que a ficha tem
      const copy: PixelDraft = { ...this.draftOf(this.snap()), id: newDraftId(), origin: { kind: 'nova' } };
      await this.drafts.put(copy);
      await this.drafts.put(this.draftOf(this.opened!));
      return copy.id;
    }
    if (answer === 'descartar' && id) {
      if (this.draftCarried) {
        await this.drafts.put(this.draftOf(this.opened!));
      } else await this.drafts.remove(id);
    }
    return id;
  }

  /** O desenho de quando o ateliê abriu: sair com o mesmo não pergunta nada (D2). */
  private opened: Snap | null = null;
  /** O desenho de quando abriu tinha algum ponto (descartar volta a ele; sem ponto, o desenho some). */
  private openedInk = false;
  /** Fechando (a pergunta de sair aberta): outro Pronto, ou outro Esc, não abre outra. */
  private closing = false;
  /** O ateliê está saindo de propósito: o `close` do `<dialog>` agora é o fim (ver `onDialogClosed`). */
  private leaving = false;

  /** Um desenho escrito por extenso (o rascunho de um simples); null, ele só cabe num arquivo. */
  private writtenOf(s: Snap): { values: WidgetValues; layers: StoredLayer[] | undefined } | null {
    const count = inkCount(s.palette, s.colors);
    if (this.base() || s.w > PIXEL_MAX || s.h > PIXEL_MAX || count > INK_MAX || s.layers.some((l) => l.kind === 'guardada' || l.opacity !== undefined || l.blend || l.level) || Object.values(s.colors).some((c) => c.length > 7)) return null;
    return {
      values: { pixels: writeGrid(flattenLayers(s.layers, s.w, s.h)), width: String(s.w), height: String(s.h), palette: s.palette, colors: writeColors(s.colors, s.palette), groups: writeInkGroups(s.groups, count) },
      layers: this.layered() ? writeLayers(s.layers) : undefined,
    };
  }

  /** Mudou alguma coisa desde que o ateliê abriu (o desenho escrito, não o desfazer: desfazer tudo é não mudar nada). */
  protected changedSinceOpen(): boolean {
    return !!this.opened && !sameDrawing(this.opened, this.snap());
  }

  /**
   * Sair (o Pronto, o Esc, o menu Arquivo): sem mudança, fecha; com mudança, a pergunta de sempre (D3): Salvar, Salvar
   * como cópia (com um original), Descartar, ou voltar ao ateliê (o Esc e o clique fora, o seguro).
   */
  protected async close(): Promise<void> {
    if (this.closing) return;
    if (this.opening()) {
      this.exit();
      return;
    }
    this.endStroke();
    this.anchor();
    if (!this.changedSinceOpen()) {
      this.exit();
      return;
    }
    this.closing = true;
    try {
      const answer = await this.askLeave();
      if (answer === null) return;
      if (answer === 'descartar') {
        // o que foi descartado, para o Desfazer (antes de o rascunho sair do banco)
        const gone = this.draft() ? this.draftOf(this.snap()) : null;
        await this.settleDraft('descartar');
        if (gone) this.discarded.emit(gone);
        this.exit();
        return;
      }
      if (!(await this.readyToClose())) return;
      // o arquivo fica guardado antes de o desenho sair: sem onde guardar, o ateliê continua aberto e nada se perde
      let values: WidgetValues = { pixels: '', width: String(this.w()), height: String(this.h()) };
      if (this.shows()) {
        try {
          values = srcValues((await this.files.save(this.doc())).src);
        } catch (e) {
          this.say(e instanceof ImageProblem ? e.message : 'Não deu para guardar o desenho. Ele continua aqui; tente de novo.');
          return;
        }
      }
      const draft = await this.settleDraft(answer);
      const r: StudioResult = { values, layers: undefined, draft };
      if (answer === 'copia') this.copied.emit(r);
      else this.saved.emit(r);
      this.exit();
    } finally {
      this.closing = false;
    }
  }

  /** A pergunta de sair: o que fazer com as mudanças. */
  private async askLeave(): Promise<'salvar' | 'copia' | 'descartar' | null> {
    // continuando um rascunho guardado, descartar leva ele junto (o Desfazer do aviso o traz de volta)
    const r = this.resume();
    const gone = (this.openedInk ? 'o desenho volta a ser o de antes' : 'o desenho some') + (r && !this.draftCarried ? `, e o rascunho guardado ${draftWhen(r.savedAt)} também sai` : '');
    if (this.copy()) {
      const c = await this.confirm.choose({
        title: 'Salvar as mudanças?',
        text: `Salvando como cópia, o desenho vai para uma pixel art nova na galeria, e o original fica como era. Descartando, ${gone}.`,
        confirm: 'Salvar',
        secondary: 'Salvar como cópia',
        third: 'Descartar',
        cancel: 'Voltar ao ateliê',
        icon: ICON.pronto,
      });
      return c === 'confirm' ? 'salvar' : c === 'secondary' ? 'copia' : c === 'third' ? 'descartar' : null;
    }
    const c = await this.confirm.choose({
      title: 'Salvar as mudanças?',
      text: `Descartando, ${gone}.`,
      confirm: 'Salvar',
      secondary: 'Descartar',
      cancel: 'Voltar ao ateliê',
      icon: ICON.pronto,
    });
    return c === 'confirm' ? 'salvar' : c === 'secondary' ? 'descartar' : null;
  }

  /** Fecha de propósito (a resposta já foi dada, ou não havia o que perguntar). */
  private exit(): void {
    this.leaving = true;
    const el = this.dialog().nativeElement;
    if (el.open) el.close();
    else this.closed.emit();
  }

  /**
   * O `<dialog>` fechou. De propósito, é o fim. Sem ser (o Chrome fecha o diálogo no segundo Esc seguido, mesmo com
   * o `cancel` segurado, D4): com mudança, ele abre de novo e pergunta; nada se perde por um Esc a mais.
   */
  protected onDialogClosed(): void {
    if (this.leaving || !this.changedSinceOpen()) {
      this.leaving = true;
      this.closed.emit();
      return;
    }
    this.dialog().nativeElement.showModal();
    void this.close();
  }

  // ===== o desenho e o desfazer =====

  private snap(): Snap {
    return { layers: this.stackNow(), current: this.current(), w: this.w(), h: this.h(), palette: this.palette(), colors: this.colors(), groups: this.groups(), ops: this.ops(), grade: this.grade(), zona: this.zona() };
  }

  /** O desenho de agora com outros pontos na camada escolhida (o de antes de um traço, para o desfazer). */
  private snapWith(rows: string[]): Snap {
    const s = this.snap();
    return { ...s, layers: setRows(s.layers, s.current, rows) };
  }

  /** Conta o desenho de agora a quem acompanha (o achatado e, numa obra da galeria, a pilha). */
  private emit(): void {
    // (só o desenho pequeno: escrever um grande a cada traço travaria, e quem salva espera o `saved`)
    const r = this.w() * this.h() <= FOLLOW_AREA ? this.writtenOf(this.snap()) : null;
    if (r) {
      this.changed.emit(r.values);
      if (this.layered()) this.stackChanged.emit(r.layers);
    }
    this.scheduleDraft();
  }

  /** Guarda no desfazer o desenho de antes de uma mudança. */
  private remember(before: Snap): void {
    this.undos.push(before);
    if (this.undos.length > UNDO_MAX) this.undos.shift();
    this.redos = [];
    this.syncHistory();
  }

  private syncHistory(): void {
    this.canUndo.set(this.undos.length > 0);
    this.canRedo.set(this.redos.length > 0);
  }

  private restore(s: Snap): void {
    this.float.set(null);
    this.scaleSrc = null;
    this.under0 = null;
    this.floatBefore = null;
    if (s.w !== this.w() || s.h !== this.h()) this.sel.set(null);
    this.w.set(s.w);
    this.h.set(s.h);
    // (a escolhida que não existe mais nessa pilha: a de pontos de cima)
    const active = s.layers.find((l): l is DotsLayer => l.id === s.current && l.kind === 'pontos') ?? [...s.layers].reverse().find((l): l is DotsLayer => l.kind === 'pontos')!;
    this.layers.set(s.layers);
    this.current.set(active.id);
    this.rows.set(active.rows);
    if (this.chosenRef() && !s.layers.some((l) => l.id === this.chosenRef())) this.chosenRef.set(null);
    this.palette.set(s.palette);
    this.colors.set(s.colors);
    this.groups.set(s.groups);
    this.ops.set(s.ops);
    this.grade.set(s.grade);
    if (this.marked().size) this.marked.set(new Set());
    this.clampInks();
    this.emit();
    this.syncHistory();
  }

  /**
   * Uma mudança de uma vez só (o balde, virar, limpar, a tela): um passo no desfazer. `rows` são os pontos novos da
   * camada escolhida; `layers`, a pilha nova inteira.
   */
  private change(next: Partial<Snap> & { rows?: string[] }, said: string): void {
    this.anchor();
    const before = this.snap();
    const { rows, ...rest } = next;
    const after: Snap = { ...before, ...rest };
    if (rows) after.layers = setRows(after.layers, after.current, rows);
    // os grupos só com as cores que a paleta ainda tem (ela pode ter diminuído)
    after.groups = sanitizeInkGroups(after.groups, inkCount(after.palette, after.colors));
    if (sameSnap(before, after)) return;
    this.remember(before);
    this.restore(after);
    this.said.set(said);
  }

  protected undo(): void {
    // (no meio de um traço, ele termina antes: o desfazer volta o traço inteiro; o pedaço solto assenta)
    this.endStroke();
    this.anchor();
    const prev = this.undos.pop();
    if (!prev) return;
    this.redos.push(this.snap());
    this.restore(prev);
    this.said.set('Desfeito');
  }

  protected redo(): void {
    this.endStroke();
    this.anchor();
    const next = this.redos.pop();
    if (!next) return;
    this.undos.push(this.snap());
    this.restore(next);
    this.said.set('Refeito');
  }

  /** As cores escolhidas dentro da paleta de agora (ela pode ter diminuído). */
  private clampInks(): void {
    const n = this.count();
    if (this.fg() > n) this.fg.set(Math.min(1, n));
    if (this.bg() > n) this.bg.set(0);
  }

  // ===== pintar =====

  /** Os pontos que o pincel cobre num caminho, com a simetria, dentro da tela. */
  private cover(path: readonly Cell[]): Cell[] {
    const all = this.footprint(path);
    return this.dithering() ? all.filter((c) => ditherKeeps(c, this.dither())) : all;
  }

  /** O que o pincel cobre, com a simetria, dentro da tela, antes do pontilhado (a mira desenha os pulados). */
  private footprint(path: readonly Cell[]): Cell[] {
    const t = this.active();
    const size = t === 'lapis' || t === 'borracha' || SHAPES.includes(t) ? this.brush() : 1;
    return mirrored(this.inZone(stampCells(path, size, this.shape()), path), this.symmetry(), this.w(), this.h()).filter((c) => this.paintable(c));
  }

  /** A zona do traço, da forma ou da seleção que está sendo puxada (a de onde começou), com o "Só na zona". */
  private readonly strokeZone = signal<Box | null>(null);

  /** A zona que vale num ponto: a do arrasto de agora, ou a do ponto (fora da tela, a mais perto). Null: a tela toda. */
  private zoneFor(c: Cell): Box | null {
    if (!this.zona()) return null;
    return this.strokeZone() ?? zoneAt(this.grade(), intoBox({ x: 0, y: 0, w: this.w(), h: this.h() }, c));
  }

  /** Só os pontos da zona do toque, o fim do caminho (antes da simetria: ela espelha o que coube na zona). */
  private inZone(cells: Cell[], path: readonly Cell[]): Cell[] {
    const at = path.at(-1);
    const z = at ? this.zoneFor(at) : null;
    return z ? cells.filter((c) => inBox(z, c)) : cells;
  }

  /** A moldura da zona em que o toque cairia (ou a do arrasto de agora), cortada na tela. */
  protected readonly zoneMark = computed<Box | null>(
    () => {
      if (!this.zona() || this.refLayer() || !ZONED.includes(this.active())) return null;
      const c = this.hover() ?? (this.keyboard() ? this.cursor() : null);
      const z = this.strokeZone() ?? (c && this.zoneFor(c));
      return z && clipBox(z, this.w(), this.h());
    },
    { equal: (a, b) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h) },
  );
  protected readonly zoned = computed(() => !this.refLayer() && ZONED.includes(this.active()));

  /** Shift+Z: liga e desliga o "Só na zona". Ligar mostra a grade (sem as linhas, a zona não diz onde acaba). */
  protected toggleZone(): void {
    this.zona.update((v) => !v);
    if (this.zona() && !this.gridOn()) this.setLook({ grade: true });
    this.said.set(this.zona() ? `Só na zona: o que começa numa zona de ${gridLabel(this.grade())} não sai dela` : 'As ferramentas valem na tela toda');
    this.scheduleDraft();
  }

  /** O pontilhado vale agora: escolhido, e com o lápis ou a borracha na mão. */
  protected readonly dithering = computed(() => this.dither() !== 'nenhum' && (this.active() === 'lapis' || this.active() === 'borracha'));

  /** O ponto pode ser pintado: dentro da tela e, com uma seleção, dentro dela (como no Aseprite). */
  private paintable(c: Cell): boolean {
    if (c.x < 0 || c.y < 0 || c.x >= this.w() || c.y >= this.h()) return false;
    const s = this.sel();
    return !s || !this.selActive() || s.bits[c.y * s.w + c.x] === 1;
  }

  /** O nome de uma cor, como se fala: "transparente", "cor b". */
  protected inkName(n: number): string {
    return n === 0 ? 'transparente' : `cor ${this.inkLabel(n)}`;
  }

  /** A marca de uma cor: a letra dela (até 61), ou o número. */
  protected inkLabel(n: number): string {
    return n <= INK_MAX ? inkChar(n) : String(n);
  }

  /** O ponto debaixo do toque, com a ferramenta dada; `alt`: o botão direito (a cor do fundo). */
  private press(c: Cell, tool: StudioTool, alt: boolean, shift: boolean, mod = false, shiftAlt = false): void {
    const ink = alt ? this.bg() : this.fg();
    if (tool === 'selecao' || tool === 'varinha' || tool === 'mover') {
      this.pressSelection(c, tool, shift, shiftAlt, mod);
      return;
    }
    if (tool !== 'conta-gotas' && this.blockedByHidden()) return;
    // pintar assenta o pedaço solto (a seleção continua, no lugar dele)
    this.anchor();
    if (tool === 'conta-gotas') {
      // fora da folha, o transparente (como no Aseprite): o esquerdo na frente, o direito no fundo
      const n = this.inside(c) ? Math.max(0, inkIndex(this.flat()[c.y][c.x])) : 0;
      const pick = n <= this.count() ? n : 0;
      if (alt) this.bg.set(pick);
      else this.fg.set(pick);
      this.said.set(`${alt ? 'Fundo' : 'Frente'}: ${this.inkName(pick)}`);
      return;
    }
    if (tool === 'balde') {
      if (!this.inside(c)) return;
      if (!this.paintable(c)) return;
      const before = this.rows();
      let rows = before;
      for (const at of mirrored([c], this.symmetry(), this.w(), this.h())) rows = (this.contiguous() ? floodFill : replaceInk)(rows, at, ink, this.w(), this.h(), this.zoneFor(at));
      // com uma seleção, o balde não passa dela
      if (this.selActive()) rows = rows.map((r, y) => [...r].map((ch, x) => (this.paintable({ x, y }) ? ch : before[y][x])).join(''));
      this.change({ rows }, `Balde de ${this.inkName(ink)}`);
      return;
    }
    this.strokeZone.set(this.zoneFor(c));
    if (SHAPES.includes(tool)) {
      this.drag = { kind: 'forma', tool, ink, from: c, to: c, square: shift, center: false, before: this.rows() };
      this.shapeAt(c, shift, false);
      return;
    }
    const erase = tool === 'borracha';
    const paintInk = erase ? 0 : ink;
    const before = this.rows();
    const from = shift && this.lastPainted ? this.lastPainted : c;
    const path = lineCells(from, c);
    this.drag = { kind: 'pinta', ink: paintInk, erase, last: c, before, path: [] };
    this.stroke(path);
  }

  /** Pinta um pedaço do arrasto (a reta do último ponto ao de agora), com o pixel perfeito no lápis de um ponto. */
  private stroke(path: readonly Cell[]): void {
    const d = this.drag;
    if (d?.kind !== 'pinta') return;
    let rows = this.rows();
    // (com o pontilhado não há L: os pontos pintados nunca se encostam pelo lado)
    const perfect = this.perfect() && !this.dithering() && !d.erase && this.brush() === 1 && this.active() === 'lapis';
    for (const p of path) {
      const last = d.path.at(-1);
      if (last && last.x === p.x && last.y === p.y) continue;
      d.path.push(p);
      rows = paintCells(rows, this.cover([p]), d.ink);
      if (!perfect) continue;
      const corner = perfectCorner(d.path);
      if (!corner) continue;
      // o canto do L volta a ser o que era antes do traço
      for (const m of this.cover([corner])) rows = paintCells(rows, [m], Math.max(0, inkIndex(d.before[m.y]?.[m.x] ?? '0')));
      d.path.splice(d.path.length - 2, 1);
    }
    if (!sameRows(rows, this.rows())) {
      this.rows.set(rows);
      this.emit();
    }
    this.lastPainted = path.at(-1) ?? this.lastPainted;
  }

  /** A forma puxada até `to`: desenhada por cima dos pontos de antes dela (a prévia é o resultado). */
  private shapeAt(to: Cell, square: boolean, center: boolean): void {
    const d = this.drag;
    if (d?.kind !== 'forma') return;
    Object.assign(d, { to, square, center });
    let path: Cell[];
    if (d.tool === 'linha') {
      const end = square ? snapLine(d.from, to) : to;
      const from = center ? { x: 2 * d.from.x - end.x, y: 2 * d.from.y - end.y } : d.from;
      path = lineCells(from, end);
      this.shapeSize.set(`${Math.abs(end.x - from.x) + 1} × ${Math.abs(end.y - from.y) + 1}`);
    } else {
      const b = shapeBox(d.from, to, square, center);
      const fill = this.filled();
      path = d.tool === 'retangulo' ? rectCells(b.x0, b.y0, b.x1, b.y1, fill) : ellipseCells(b.x0, b.y0, b.x1, b.y1, fill);
      this.shapeSize.set(`${b.x1 - b.x0 + 1} × ${b.y1 - b.y0 + 1}`);
    }
    // (cheia, a forma é a caixa: o pincel engrossaria a beirada para fora dela)
    const cells = d.tool !== 'linha' && this.filled() ? mirrored(this.inZone(path, [d.from]), this.symmetry(), this.w(), this.h()).filter((c) => this.inside(c)) : this.cover(path);
    const rows = paintCells(d.before, cells, d.ink);
    if (!sameRows(rows, this.rows())) {
      this.rows.set(rows);
      this.emit();
    }
  }

  /** O Shift ou o Ctrl apertado (ou solto) com a forma na mão: ela muda na hora, sem esperar o mouse andar. */
  private shapeKeys(e: KeyboardEvent): boolean {
    const d = this.drag;
    if (d?.kind !== 'forma' || (e.key !== 'Shift' && e.key !== 'Control' && e.key !== 'Meta')) return false;
    this.shapeAt(d.to, e.shiftKey, e.ctrlKey || e.metaKey);
    return true;
  }

  /** Termina o arrasto: um passo só no desfazer (se mudou alguma coisa). */
  private endStroke(): void {
    const d = this.drag;
    this.drag = null;
    this.strokeZone.set(null);
    this.shapeSize.set(null);
    // um clique sem arrastar, com a Seleção, tira a seleção (como no Aseprite); o Ctrl+Shift+D traz a de
    // antes do clique, não o ponto que ele escolheu
    if (d?.kind === 'sel' && d.mode === 'trocar' && d.from.x === d.to.x && d.from.y === d.to.y) {
      this.sel.set(d.base);
      this.deselect();
    }
    if ((d?.kind === 'pinta' || d?.kind === 'forma') && !sameRows(d.before, this.rows())) this.remember(this.snapWith(d.before));
    if (d?.kind === 'ref' && !sameSnap(d.before, this.snap())) this.remember(d.before);
  }

  /** Desfaz o arrasto de agora sem guardar nada (o segundo dedo chegou: era um gesto, não um traço). */
  private cancelStroke(): void {
    const d = this.drag;
    this.drag = null;
    this.strokeZone.set(null);
    // a seleção puxada pela metade volta a ser a de antes; o pedaço que andava volta ao lugar
    if (d?.kind === 'sel') this.sel.set(d.base);
    if (d?.kind === 'escala' && this.scaleSrc) this.placeFloat(scaleFloat(this.scaleSrc, d.start));
    if (d?.kind === 'ref') this.restore(d.before);
    if (d?.kind === 'mov') {
      const f = this.float();
      if (f) this.placeFloat({ ...f, x: d.x, y: d.y });
    }
    this.shapeSize.set(null);
    if ((d?.kind === 'pinta' || d?.kind === 'forma') && !sameRows(d.before, this.rows())) {
      this.rows.set(d.before);
      this.emit();
    }
  }

  private inside(c: Cell): boolean {
    return c.x >= 0 && c.y >= 0 && c.x < this.w() && c.y < this.h();
  }

  // ===== o mouse, a caneta e os dedos =====

  /** O ponto da folha debaixo do ponteiro (fora dela também: o traço continua pela beirada). */
  private cellAt(e: { clientX: number; clientY: number }): Cell {
    const r = this.board().nativeElement.getBoundingClientRect();
    const z = r.width / this.w() || this.zoom();
    return { x: Math.floor((e.clientX - r.left) / z), y: Math.floor((e.clientY - r.top) / z) };
  }

  protected down(e: PointerEvent): void {
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    // a folha das cores do celular aberta: o toque na mesa só a fecha (não pinta onde o dedo caiu); no
    // computador o painel é a tira da direita, sempre à vista, e o clique pinta
    if (this.colorsOpen() && matchMedia(SHEET_MEDIA).matches) {
      e.preventDefault();
      this.colorsOpen.set(false);
      return;
    }
    const mesa = this.mesa().nativeElement;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      mesa.setPointerCapture?.(e.pointerId);
    } catch {
      // (o ponteiro que o navegador já soltou: o arrasto segue sem a captura)
    }
    e.preventDefault();
    this.board().nativeElement.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    this.keyboard.set(false);
    this.colorsOpen.set(false);
    // o segundo dedo: o traço do primeiro era o começo do gesto
    if (this.pointers.size === 2) {
      this.pendingTap = null;
      this.cancelStroke();
      const [a, b] = [...this.pointers.values()];
      this.drag = { kind: 'pinca', dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, zoom: this.zoom(), panX: this.panX(), panY: this.panY() };
      return;
    }
    if (this.pointers.size > 2 || this.drag) return;
    const handle = (e.target as Element | null)?.closest?.('[data-alca]')?.getAttribute('data-alca') as Handle | null;
    if (this.refLayer() && e.button === 0 && this.active() !== 'mao') {
      if (this.refShown()) this.startRefDrag(handle ?? 'mover', e);
      else this.said.set(`A ${this.refLayer()!.name} está escondida: mostre para mover`);
      return;
    }
    if (handle && e.button === 0 && this.startScale(handle, e)) return;
    if (e.button === 1 || this.active() === 'mao') {
      this.drag = { kind: 'vista', x: e.clientX, y: e.clientY, panX: this.panX(), panY: this.panY() };
      return;
    }
    const c = this.cellAt(e);
    this.cursor.set({ x: Math.max(0, Math.min(this.w() - 1, c.x)), y: Math.max(0, Math.min(this.h() - 1, c.y)) });
    this.strokePointer = e.pointerId;
    // Shift+Alt na Seleção e na Varinha é o "tirar", qualquer que seja a ordem das teclas (o Alt sozinho
    // já tinha posto o conta-gotas na mão)
    const selecting = this.tool() === 'selecao' || this.tool() === 'varinha';
    const tool = selecting && e.shiftKey && e.altKey ? this.tool() : this.active();
    // (o transparente de fora da folha é o da mesa vazia: a prévia e o aviso por cima dela não dão cor)
    if (tool === 'conta-gotas' && !this.inside(c) && overMesaPiece(e)) return;
    // o que age num toque só espera o dedo subir: um segundo dedo (a pinça) não deixa uma mancha, uma
    // seleção ou uma cor trocada para trás
    if ((tool === 'balde' || tool === 'varinha' || tool === 'conta-gotas') && e.pointerType === 'touch') {
      this.pendingTap = { c, tool };
      return;
    }
    this.press(c, tool, e.button === 2, e.shiftKey, e.ctrlKey || e.metaKey, e.shiftKey && e.altKey);
  }

  protected move(e: PointerEvent): void {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const c = this.cellAt(e);
    const was = this.hover();
    const now = e.pointerType === 'mouse' && this.inside(c) ? c : null;
    if (was?.x !== now?.x || was?.y !== now?.y) this.hover.set(now);
    this.offSheet.set(e.pointerType === 'mouse' && !now && !overMesaPiece(e));
    const d = this.drag;
    if (!d) return;
    if (d.kind === 'vista') {
      this.panX.set(d.panX + e.clientX - d.x);
      this.panY.set(d.panY + e.clientY - d.y);
    } else if (d.kind === 'pinca' && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const want = d.zoom * (dist / d.dist);
      const z = ZOOMS.reduce((best, v) => (Math.abs(v - want) < Math.abs(best - want) ? v : best), ZOOMS[0]);
      // o ponto debaixo do meio dos dedos fica debaixo deles
      const r = this.mesa().nativeElement.getBoundingClientRect();
      const ox = d.mid.x - r.left - this.view().w / 2 - d.panX;
      const oy = d.mid.y - r.top - this.view().h / 2 - d.panY;
      this.zoom.set(z);
      this.panX.set(d.panX + (mid.x - d.mid.x) + ox - (ox * z) / d.zoom);
      this.panY.set(d.panY + (mid.y - d.mid.y) + oy - (oy * z) / d.zoom);
    } else if ((d.kind === 'sel' || d.kind === 'mov') && e.pointerId === this.strokePointer) {
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        this.pointers.delete(e.pointerId);
        this.endStroke();
        return;
      }
      if (d.kind === 'sel') {
        const zone = this.strokeZone();
        const to = zone ? intoBox(zone, c) : c;
        if (to.x === d.to.x && to.y === d.to.y) return;
        d.to = to;
        this.sel.set(combineMask(d.base, rectMask(this.w(), this.h(), d.from, to), d.mode));
      } else {
        const f = this.float();
        if (!f) return;
        const x = d.x + c.x - d.from.x;
        const y = d.y + c.y - d.from.y;
        if (x !== f.x || y !== f.y) this.placeFloat({ ...f, x, y });
      }
    } else if (d.kind === 'ref' && e.pointerId === this.strokePointer) {
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        this.pointers.delete(e.pointerId);
        this.endStroke();
        return;
      }
      this.refTo(d, e.clientX, e.clientY);
    } else if (d.kind === 'escala' && e.pointerId === this.strokePointer) {
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        this.pointers.delete(e.pointerId);
        this.endStroke();
        return;
      }
      this.scaleTo(d, e.clientX, e.clientY, e.shiftKey);
    } else if (d.kind === 'forma' && e.pointerId === this.strokePointer) {
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        this.pointers.delete(e.pointerId);
        this.endStroke();
        return;
      }
      const center = e.ctrlKey || e.metaKey;
      if (c.x !== d.to.x || c.y !== d.to.y || e.shiftKey !== d.square || center !== d.center) this.shapeAt(c, e.shiftKey, center);
    } else if (d.kind === 'pinta' && e.pointerId === this.strokePointer) {
      // o botão solto onde a mesa não ouviu (fora da janela): o traço acaba aqui
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        this.pointers.delete(e.pointerId);
        this.endStroke();
        return;
      }
      if (c.x === d.last.x && c.y === d.last.y) return;
      this.stroke(lineCells(d.last, c).slice(1));
      d.last = c;
    }
  }

  protected up(e: PointerEvent): void {
    if (!this.pointers.delete(e.pointerId)) return;
    const tap = this.pendingTap;
    this.pendingTap = null;
    if (tap && e.type === 'pointerup' && this.pointers.size === 0) this.press(tap.c, tap.tool, false, false);
    if (this.drag?.kind === 'pinca') {
      // o primeiro dedo que sai acaba o gesto; o outro não começa um traço
      if (this.pointers.size === 0) this.drag = null;
      return;
    }
    if (this.pointers.size === 0) this.endStroke();
  }

  protected leave(): void {
    this.hover.set(null);
    this.offSheet.set(false);
  }

  /** A roda: aproxima e afasta no ponto do mouse; com o Shift, anda de lado. */
  protected wheel(e: WheelEvent): void {
    e.preventDefault();
    if (e.shiftKey && !e.ctrlKey) {
      this.panX.update((x) => x - (e.deltaY || e.deltaX));
      return;
    }
    // (a pinça do trackpad chega com o Ctrl e passos pequenos; a roda, com passos grandes)
    this.wheelSum += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    const step = e.ctrlKey ? 30 : 60;
    if (Math.abs(this.wheelSum) < step) return;
    const dir = this.wheelSum < 0 ? 1 : -1;
    this.wheelSum = 0;
    this.zoomAt(stepZoom(this.zoom(), dir), e.clientX, e.clientY);
  }

  /** Muda o zoom deixando parado o ponto da tela dado (o mouse); sem ponto, o meio da mesa. */
  protected zoomAt(z: number, clientX?: number, clientY?: number): void {
    const before = this.zoom();
    if (z === before) return;
    const r = this.mesa().nativeElement.getBoundingClientRect();
    const ox = clientX === undefined ? 0 : clientX - r.left - this.view().w / 2 - this.panX();
    const oy = clientY === undefined ? 0 : clientY - r.top - this.view().h / 2 - this.panY();
    this.zoom.set(z);
    this.panX.update((x) => Math.round(x + ox - (ox * z) / before));
    this.panY.update((y) => Math.round(y + oy - (oy * z) / before));
    this.said.set(`Zoom ${zoomLabel(z)}`);
  }

  /** O zoom vizinho do de agora (os botões − e +). */
  protected zoomStep(dir: 1 | -1): number {
    return stepZoom(this.zoom(), dir);
  }

  /** O desenho inteiro no meio da mesa, no maior zoom em que cabe (Ctrl+0). */
  protected fit(): void {
    const v = this.view();
    // (no celular a folga em volta é menor: a folha é o que importa)
    // (no computador, 28: o bastante para o desenho não ficar embaixo das réguas, de 24 e 20)
    this.zoom.set(fitZoom(this.w(), this.h(), v.w, v.h, v.w < 560 ? 16 : 28));
    this.panX.set(0);
    this.panY.set(0);
  }

  // ===== o teclado (os atalhos do Aseprite) =====

  protected onKey(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (target?.closest?.('input, select, textarea, [role="menu"]') || this.sizing() || this.gridding()) return;
    if (this.shapeKeys(e)) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    // o Esc no meio do arrasto da pega: a parte fica onde estava (antes de soltar a seleção ou as marcadas)
    if (e.key === 'Escape' && this.moving()) {
      e.preventDefault();
      this.endGrip();
      this.said.set('Ficou onde estava');
      return;
    }
    if (k === 'f7' && !mod && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      this.togglePreview();
      return;
    }
    if (k === 'f10' && !mod && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      this.focusBar();
      return;
    }
    if (mod && !e.altKey) {
      if (k === 'z' || k === 'y') {
        e.preventDefault();
        if (k === 'y' || e.shiftKey) this.redo();
        else this.undo();
      } else if (k === '0') {
        e.preventDefault();
        this.fit();
      } else if (k === '=' || k === '+') {
        e.preventDefault();
        this.zoomAt(stepZoom(this.zoom(), 1));
      } else if (k === '-') {
        e.preventDefault();
        this.zoomAt(stepZoom(this.zoom(), -1));
      } else if (k === 'a') {
        e.preventDefault();
        this.selectAll();
      } else if (k === 'd') {
        e.preventDefault();
        if (e.shiftKey) this.reselect();
        else this.deselect();
      } else if (k === 'i' && e.shiftKey) {
        e.preventDefault();
        this.invertSel();
      } else if (k === 'c' || k === 'x') {
        if (!this.hasSel()) return;
        e.preventDefault();
        this.copySel(k === 'x');
      } else if (k === 'e' && this.layered()) {
        e.preventDefault();
        this.mergeLayerDown(this.current());
      } else if (k === "'" || k === '"' || e.code === 'Quote') {
        e.preventDefault();
        if (e.shiftKey) this.toggleDots();
        else this.toggleGrid();
      }
      return;
    }
    if (e.key === 'Alt') {
      // o conta-gotas enquanto segura (e o menu do navegador não abre); com o Shift, na seleção, é o "tirar"
      e.preventDefault();
      const selecting = this.tool() === 'selecao' || this.tool() === 'varinha';
      if (!e.repeat && !this.drag && !(selecting && e.shiftKey)) this.held.set('conta-gotas');
      return;
    }
    if (e.key === 'Escape' && this.marked().size) {
      e.preventDefault();
      this.clearMarks();
      return;
    }
    if (e.key === 'Escape' && this.refLayer()) {
      e.preventDefault();
      this.chosenRef.set(null);
      this.said.set(`De volta à ${this.activeLayer().name}`);
      return;
    }
    if ((k === 'delete' || k === 'backspace') && this.refLayer()) {
      e.preventDefault();
      this.removeLayer(this.refLayer()!.id);
      return;
    }
    if (e.key === 'Escape' && (this.float() || maskAny(this.sel()))) {
      // o Esc solta a seleção antes de fechar o ateliê
      e.preventDefault();
      this.deselect();
      return;
    }
    if (e.key === ' ' && this.onBoard(e)) {
      e.preventDefault();
      if (!e.repeat && !this.drag) this.held.set('mao');
      return;
    }
    if (e.altKey) {
      if (this.onBoard(e)) this.nudge(e);
      return;
    }
    // U: o retângulo (de novo, cheio ou não); Shift+U: a elipse; L: a linha
    if (k === 'u') {
      e.preventDefault();
      const t: StudioTool = e.shiftKey ? 'elipse' : 'retangulo';
      if (this.tool() === t) this.toggleFilled();
      else this.pickTool(t);
      return;
    }
    if (k === 'z' && e.shiftKey) {
      e.preventDefault();
      this.toggleZone();
      return;
    }
    if (k === 'l' && !e.shiftKey) {
      e.preventDefault();
      this.pickTool('linha');
      return;
    }
    if (k === 'l' && e.shiftKey && !mod && !e.altKey && this.layered()) {
      e.preventDefault();
      this.toggleLayersOpen();
      return;
    }
    if (e.shiftKey && (k === 'h' || k === 'v')) {
      e.preventDefault();
      if (k === 'h') this.flipSide();
      else this.flipUpside();
      return;
    }
    if (e.key === '?') {
      e.preventDefault();
      this.openKeys();
      return;
    }
    if (this.layered() && e.shiftKey && k === 'n') {
      e.preventDefault();
      this.addLayer();
      return;
    }
    if (this.layered() && k === 'f2') {
      e.preventDefault();
      this.startRename(this.current());
      return;
    }
    if (e.shiftKey && k === 'o') {
      e.preventDefault();
      this.outlineInk();
      return;
    }
    const tool = ({ m: 'selecao', w: 'varinha', v: 'mover', b: 'lapis', p: 'lapis', e: 'borracha', g: 'balde', i: 'conta-gotas', h: 'mao' } as Record<string, StudioTool>)[k];
    if (tool && !e.shiftKey) {
      e.preventDefault();
      this.pickTool(tool);
      return;
    }
    if (/^[1-6]$/.test(e.key)) {
      e.preventDefault();
      this.zoomAt(ZOOM_KEYS[Number(e.key) - 1]);
      return;
    }
    if (k === 'x') {
      e.preventDefault();
      this.swapInks();
      return;
    }
    if (k === '[' || k === '9' || k === ']' || k === '0') {
      e.preventDefault();
      this.stepInk(k === '[' || k === '9' ? -1 : 1);
      return;
    }
    if (k === '-' || k === '+' || k === '=') {
      e.preventDefault();
      this.setBrush(this.brush() + (k === '-' ? -1 : 1));
      return;
    }
    if (k === 'c') {
      e.preventDefault();
      this.openSize();
      return;
    }
    if (k === 'a' || k === 'f4') {
      e.preventDefault();
      this.editInk();
      return;
    }
    if ((k === 'delete' || k === 'backspace') && this.hasSel()) {
      e.preventDefault();
      this.clearSel();
      return;
    }
    // (o Enter num botão é o clique dele, não o assentar)
    if (k === 'enter' && this.float() && !target?.closest?.('button, a')) {
      e.preventDefault();
      this.anchor();
      this.said.set('Pedaço assentado');
      return;
    }
    if (!this.onBoard(e)) return;
    const step = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<string, [number, number]>)[k];
    const ref = this.refLayer();
    if (step && ref) {
      e.preventDefault();
      const n = e.shiftKey ? 8 : 1;
      const clamp = (v: number) => Math.max(-REF_REACH, Math.min(REF_REACH, v));
      this.setRef(ref.id, { ...ref.ref, x: clamp(ref.ref.x + step[0] * n), y: clamp(ref.ref.y + step[1] * n) }, 'Referência movida');
      return;
    }
    if (step && this.hasSel()) {
      // as setas movem o que está escolhido (Shift: de 8 em 8)
      e.preventDefault();
      this.nudgeSel(step[0] * (e.shiftKey ? 8 : 1), step[1] * (e.shiftKey ? 8 : 1));
      return;
    }
    if (step) {
      e.preventDefault();
      const c = this.cursor();
      const n = e.shiftKey ? 8 : 1;
      const next = { x: Math.min(this.w() - 1, Math.max(0, c.x + step[0] * n)), y: Math.min(this.h() - 1, Math.max(0, c.y + step[1] * n)) };
      this.cursor.set(next);
      this.keyboard.set(true);
      this.sayCell(next);
      return;
    }
    if (k === 'enter' || k === 'delete' || k === 'backspace') {
      e.preventDefault();
      const c = this.clampCursor();
      this.keyboard.set(true);
      const tool = k === 'enter' ? this.tool() : 'borracha';
      // (com a Seleção, a Varinha, o Mover ou a Mão, o Enter pinta com o lápis: não tira a seleção)
      const paints = tool === 'mao' || tool === 'mover' || tool === 'selecao' || tool === 'varinha' ? 'lapis' : tool;
      this.press(c, paints, false, e.shiftKey);
      this.endStroke();
      this.sayCell(c);
    }
  }

  /** A janela perdeu o foco (o Alt+Tab): a tecla segurada não volta a subir aqui, então a ferramenta solta. */
  protected onBlur(): void {
    this.held.set(null);
  }

  protected onKeyUp(e: KeyboardEvent): void {
    if (this.shapeKeys(e)) return;
    if ((e.key === 'Alt' && this.held() === 'conta-gotas') || (e.key === ' ' && this.held() === 'mao')) {
      e.preventDefault();
      this.held.set(null);
    }
  }

  private onBoard(e: KeyboardEvent): boolean {
    return e.target === this.board().nativeElement;
  }

  /** Alt e as setas: o desenho todo anda um ponto (o que sai de um lado volta pelo outro). */
  private nudge(e: KeyboardEvent): void {
    const step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    if (!step) return;
    e.preventDefault();
    if (this.blockedByHidden()) return;
    this.change({ rows: shiftGrid(this.rows(), step[0], step[1], this.w(), this.h()) }, this.dotsTotal() > 1 ? 'Camada empurrada' : 'Desenho empurrado');
  }

  private clampCursor(): Cell {
    const c = this.cursor();
    const next = { x: Math.min(c.x, this.w() - 1), y: Math.min(c.y, this.h() - 1) };
    this.cursor.set(next);
    return next;
  }

  private sayCell(c: Cell): void {
    this.said.set(`Linha ${c.y + 1}, coluna ${c.x + 1}: ${this.inkName(Math.max(0, inkIndex(this.flat()[c.y]?.[c.x] ?? '0')))}`);
  }

  // ===== a régua de cima =====

  protected pickTool(t: StudioTool): void {
    if (this.refLayer()) {
      this.chosenRef.set(null);
      this.tool.set(t);
      this.said.set(`${this.TOOLS.find((o) => o.value === t)?.label ?? ''}, na ${this.activeLayer().name}`);
      return;
    }
    this.tool.set(t);
    this.said.set(this.TOOLS.find((o) => o.value === t)?.label ?? '');
  }

  protected toggleFilled(): void {
    this.setLook({ cheia: !this.filled() });
    this.said.set(this.filled() ? 'Forma cheia' : 'Só a beirada da forma');
  }

  protected setBrush(n: number): void {
    this.setLook({ pincel: Math.max(1, Math.min(BRUSH_MAX, n)) });
    this.said.set(`Pincel de ${this.brush()}`);
  }

  protected toggleGrid(): void {
    this.setLook({ grade: !this.gridOn() });
    this.said.set(this.gridOn() ? `Grade de ${gridLabel(this.grade())} ligada` : 'Grade desligada');
  }

  protected toggleDots(): void {
    this.setLook({ fios: !this.gridDots() });
    this.said.set(this.gridDots() ? 'Fios dos pontos ligados' : 'Fios dos pontos desligados');
  }

  protected flipSide(): void {
    if (this.transformSel((f) => ({ ...f, rows: flipRows(f.rows, 'h'), mask: flipMask(f.mask, 'h') }), 'Seleção virada de lado')) return;
    if (this.blockedByTiles()) return;
    this.change({ layers: mapDots(this.stackNow(), (r) => flipH(r, this.w(), this.h())), ops: this.withOp({ kind: 'vira', dir: 'h', w: this.w(), h: this.h() }), grade: this.gridAfter({ kind: 'vira', dir: 'h', w: this.w(), h: this.h() }) }, 'Desenho virado de lado');
  }

  protected flipUpside(): void {
    if (this.transformSel((f) => ({ ...f, rows: flipRows(f.rows, 'v'), mask: flipMask(f.mask, 'v') }), 'Seleção de cabeça para baixo')) return;
    if (this.blockedByTiles()) return;
    this.change({ layers: mapDots(this.stackNow(), (r) => flipV(r, this.w(), this.h())), ops: this.withOp({ kind: 'vira', dir: 'v', w: this.w(), h: this.h() }), grade: this.gridAfter({ kind: 'vira', dir: 'v', w: this.w(), h: this.h() }) }, 'Desenho de cabeça para baixo');
  }

  /** As mudanças da tela com mais uma (só contam num desenho que veio de um arquivo). */
  private withOp(op: CanvasOp): CanvasOp[] {
    return this.base() ? [...this.ops(), op] : this.ops();
  }

  /** A grade depois de a tela inteira mudar: a que a pessoa escolheu acompanha o desenho. */
  private gridAfter(m: GridMove): PixelGrid {
    return moveGrid(this.grade(), m);
  }

  /** A paleta renumerada por `fn`, para os frames que o ateliê não mostra. */
  private paletteOp(fn: (rows: string[]) => string[]): CanvasOp[] {
    return this.withOp({ kind: 'paleta', map: [...(fn([probeRow(this.count())])[0] ?? '')].map((ch) => Math.max(0, inkIndex(ch))) });
  }

  /** O tilemap ainda não vira nem gira: virar a tela o deixaria para trás. */
  private blockedByTiles(): boolean {
    if (!this.layers().some((l) => l.kind === 'guardada' && l.what === 'ladrilhos')) return false;
    this.say('Esta pixel art tem um tilemap, que o ateliê ainda não vira nem gira. Dá para virar só a seleção.');
    return true;
  }

  /** Girar: a seleção (no meio de onde estava) ou a tela inteira (a largura troca com a altura). */
  protected rotate(dir: 'cw' | 'ccw' | '180'): void {
    const said = dir === 'cw' ? 'girado 90° para a direita' : dir === 'ccw' ? 'girado 90° para a esquerda' : 'girado 180°';
    const moved = this.transformSel((f) => {
      const mask = rotateMask(f.mask, dir);
      return { x: f.x + Math.floor((f.mask.w - mask.w) / 2), y: f.y + Math.floor((f.mask.h - mask.h) / 2), rows: rotateRows(f.rows, dir), mask };
    }, `Seleção ${said}`);
    if (moved) return;
    if (this.blockedByTiles()) return;
    const layers = mapDots(this.stackNow(), (r) => rotateRows(r, dir));
    const w = dir === '180' ? this.w() : this.h();
    const h = dir === '180' ? this.h() : this.w();
    this.change({ layers, w, h, ops: this.withOp({ kind: 'gira', dir, w: this.w(), h: this.h() }), grade: this.gridAfter({ kind: 'gira', dir, w: this.w(), h: this.h() }) }, `Desenho ${said}`);
    if (dir !== '180') this.fit();
  }

  /** Shift+O: o contorno com a cor da frente em volta do que está pintado (só na seleção, se tiver). */
  protected outlineInk(): void {
    if (this.blockedByHidden()) return;
    if (this.fg() === 0) {
      this.said.set('Escolha uma cor para o contorno');
      return;
    }
    this.anchor();
    this.change({ rows: outline(this.rows(), this.w(), this.h(), this.fg(), maskAny(this.sel()) ? this.sel() : null) }, `Contorno de ${this.inkName(this.fg())}`);
  }

  /** A tela do tamanho da seleção (Recortar na seleção). */
  protected cropToSel(): void {
    this.anchor();
    const s = this.sel();
    const b = s && maskBounds(s);
    if (!b) return;
    const layers = mapRefs(
      mapDots(this.stackNow(), (r) => r.slice(b.y, b.y + b.h).map((row) => row.slice(b.x, b.x + b.w))),
      (r) => ({ ...r, x: r.x - b.x, y: r.y - b.y }),
    );
    this.change({ layers: this.shiftKept(layers, -b.x, -b.y), w: b.w, h: b.h, ops: this.withOp({ kind: 'tela', dx: -b.x, dy: -b.y, w: b.w, h: b.h }), grade: this.gridAfter({ kind: 'anda', dx: -b.x, dy: -b.y }) }, `Tela recortada em ${b.w} por ${b.h}`);
    this.sel.set(null);
    this.fit();
  }

  // ===== a seleção =====

  /** O toque com a Seleção, a Varinha ou o Mover. */
  private pressSelection(c: Cell, tool: StudioTool, shift: boolean, shiftAlt: boolean, copy: boolean): void {
    const mode = shiftAlt ? 'tirar' : shift ? 'somar' : 'trocar';
    const s = this.sel();
    const insideSel = (m: Mask | null) => !!m && this.inside(c) && m.bits[c.y * m.w + c.x] === 1;
    const f = this.float();
    const onFloat = !!f && c.x >= f.x && c.y >= f.y && c.x < f.x + f.mask.w && c.y < f.y + f.mask.h && f.mask.bits[(c.y - f.y) * f.mask.w + c.x - f.x] === 1;
    // o Mover (em qualquer lugar: o que está escolhido anda), ou a Seleção puxada de dentro dela; com o Ctrl, uma cópia
    if (tool === 'mover' || (tool === 'selecao' && mode === 'trocar' && (onFloat || (!f && insideSel(s))))) {
      if (this.blockedByHidden() || !this.liftSel(copy)) return;
      const lifted = this.float()!;
      this.drag = { kind: 'mov', from: c, x: lifted.x, y: lifted.y };
      return;
    }
    this.anchor();
    if (tool === 'varinha') {
      if (!this.inside(c)) return;
      this.sel.set(combineMask(s, wandMask(this.rows(), this.w(), this.h(), c, this.contiguous(), this.zoneFor(c)), mode));
      this.said.set('Mancha escolhida');
      return;
    }
    const zone = this.zoneFor(c);
    this.strokeZone.set(zone);
    const from = zone ? intoBox(zone, c) : c;
    this.drag = { kind: 'sel', from, to: from, mode, base: s };
    this.sel.set(combineMask(s, rectMask(this.w(), this.h(), from, from), mode));
  }

  /**
   * Solta o que está escolhido (ou a tela inteira, sem seleção) num pedaço que flutua por cima: a tela fica
   * com o buraco (ou sem ele, `copy`). Já solto, continua o mesmo. False: não há nada para soltar.
   */
  private liftSel(copy: boolean): boolean {
    if (this.float()) return true;
    const s = this.sel();
    const m = maskAny(s) ? s : this.fullMask();
    const out = lift(this.rows(), m, copy);
    if (!out) return false;
    this.floatBefore = this.snap();
    this.scaleSrc = null;
    this.under0 = out.base;
    this.placeFloat(out.float);
    return true;
  }

  /** O pedaço solto num lugar novo (ou virado): a folha mostra a tela com ele por cima. */
  private placeFloat(f: Float): void {
    this.float.set(f);
    this.rows.set(composite(this.under0 ?? this.rows(), f));
    this.emit();
  }

  /** Vira, gira… o pedaço solto (soltando a seleção antes, se precisa). False: não há seleção. */
  private transformSel(fn: (f: Float) => Float, said: string): boolean {
    if (!this.hasSel()) return false;
    if (!this.liftSel(false)) return false;
    this.placeFloat(fn(this.float()!));
    // (o pedaço virado é o novo ponto de partida do esticar)
    this.scaleSrc = this.float();
    this.said.set(said);
    return true;
  }

  /** O pedaço solto assenta na tela (um passo do desfazer, se mudou algo); a seleção fica onde ele ficou. */
  protected anchor(): void {
    const f = this.float();
    if (!f) return;
    this.sel.set(placedMask(f, this.w(), this.h()));
    this.float.set(null);
    this.scaleSrc = null;
    this.under0 = null;
    const before = this.floatBefore;
    this.floatBefore = null;
    if (before && !sameSnap(before, this.snap())) this.remember(before);
  }

  /** A tela inteira escolhida. */
  private fullMask(): Mask {
    return rectMask(this.w(), this.h(), { x: 0, y: 0 }, { x: this.w() - 1, y: this.h() - 1 });
  }

  protected selectAll(): void {
    this.anchor();
    this.sel.set(this.fullMask());
    this.said.set('Tudo escolhido');
  }

  protected deselect(): void {
    this.anchor();
    if (maskAny(this.sel())) this.lastSel = this.sel();
    this.sel.set(null);
    this.said.set('Seleção tirada');
  }

  protected reselect(): void {
    const m = this.lastSel;
    if (!m || m.w !== this.w() || m.h !== this.h()) return;
    this.anchor();
    this.sel.set(m);
    this.said.set('Seleção de volta');
  }

  protected invertSel(): void {
    this.anchor();
    const s = this.sel();
    this.sel.set(maskAny(s) ? invertMask(s) : this.fullMask());
    this.said.set('Seleção invertida');
  }

  /** Delete: o que está escolhido vira transparente (o pedaço solto some). */
  protected clearSel(): void {
    if (this.blockedByHidden()) return;
    const f = this.float();
    if (f) {
      const before = this.floatBefore;
      this.rows.set(this.under0 ?? this.rows());
      this.float.set(null);
      this.scaleSrc = null;
      this.under0 = null;
      this.floatBefore = null;
      this.emit();
      if (before && !sameSnap(before, this.snap())) this.remember(before);
      this.said.set('Pedaço apagado');
      return;
    }
    const s = this.sel();
    if (!maskAny(s)) return;
    this.change({ rows: this.rows().map((r, y) => [...r].map((ch, x) => (s.bits[y * s.w + x] ? '0' : ch)).join('')) }, 'Seleção apagada');
  }

  /** As setas com a seleção: o pedaço anda (soltando antes, se precisa). */
  private nudgeSel(dx: number, dy: number): void {
    if (!this.liftSel(false)) return;
    const f = this.float()!;
    this.placeFloat({ ...f, x: f.x + dx, y: f.y + dy });
    this.said.set(`Seleção em ${f.x + dx}, ${f.y + dy}`);
  }

  /** Ctrl+C e Ctrl+X: o pedaço escolhido guardado para colar (recortar deixa o buraco). */
  protected copySel(cut: boolean): void {
    if (cut && this.blockedByHidden()) return;
    const f = this.float();
    const picked = f ? { ...f, rows: [...f.rows] } : (lift(this.rows(), maskAny(this.sel()) ? this.sel()! : this.fullMask(), true)?.float ?? null);
    this.clip = picked ? makeSharedClip(picked, this.palette(), this.colors()) : null;
    if (this.clip) saveSharedClip(this.clip);
    this.hasClip.set(!!this.clip || hasSharedClip());
    this.shareClip();
    if (cut) this.clearSel();
    this.said.set(cut ? 'Recortado' : 'Copiado');
  }

  /** O pedaço guardado vai também para a área de transferência do computador, como imagem. */
  private shareClip(): void {
    const c = this.clip;
    if (!c) return;
    const art = { w: c.float.mask.w, h: c.float.mask.h, rows: c.float.rows, palette: 'propria' as const, colors: c.colors };
    this.shot = sharedClipShot(c);
    this.clipAhead = true;
    // uma gravação por vez: a de um pedaço grande não termina depois da de um pequeno copiado logo em seguida
    const write = this.writing ? this.writing.then(() => copyPixels(art)) : copyPixels(art);
    this.writing = write;
    void write.then((ok) => {
      if (this.writing === write) this.writing = null;
      // (outro pedaço copiado no meio: a vez é da gravação dele)
      if (this.clip !== c) return;
      if (ok) this.clipAhead = false;
      else addEventListener('blur', () => this.clip === c && (this.clipAhead = false), { once: true });
    });
  }

  /** Cola o último que foi copiado: o pedaço (desta ou de outra aba), se a imagem é a dele (ou de antes dele); senão, a imagem. */
  private async pasteLast(image: Blob | null): Promise<void> {
    if (this.importing() || this.importAsk()) return;
    const immediate = this.clip && this.clipAhead ? this.clip : !image ? (readSharedClip() ?? this.clip) : null;
    if (immediate) {
      this.pasteClip(immediate);
      return;
    }
    if (!image) return;
    const shared = readSharedClip();
    const piece =
      (shared && (await isClipShot(image, sharedClipShot(shared))) ? shared : null) ??
      (this.clip && this.shot && (await isClipShot(image, this.shot)) ? this.clip : null);
    // (o ateliê pode ter fechado enquanto a imagem era lida)
    if (!this.dialog().nativeElement.open) return;
    if (piece) this.pasteClip(piece);
    else await this.askImport(image);
  }

  /** O Colar do menu: sem o evento do Ctrl+V, pergunta ao navegador o que há na área de transferência. */
  protected async pasteFromMenu(): Promise<void> {
    const image = this.clipAhead ? null : await clipboardImage();
    if (!this.dialog().nativeElement.open) return;
    if (!image && !this.clip && !hasSharedClip()) this.said.set('Não há imagem nem pedaço copiado para colar');
    else await this.pasteLast(image);
  }

  /** Ctrl+V: o pedaço guardado solto no lugar de onde veio (dentro da tela), pronto para mover. */
  protected pasteClip(piece: SharedClip | null = this.clip ?? readSharedClip()): void {
    if (!piece || this.blockedByHidden()) return;
    this.anchor();
    this.sel.set(null);
    const adapted = adaptSharedClip(piece, this.palette(), this.colors(), DOC_INKS);
    const c = adapted.float;
    const x = Math.max(0, Math.min(c.x, this.w() - c.mask.w));
    const y = Math.max(0, Math.min(c.y, this.h() - c.mask.h));
    this.floatBefore = this.snap();
    if (adapted.colors) this.colors.set(adapted.colors);
    this.scaleSrc = null;
    this.under0 = this.rows();
    this.placeFloat({ ...c, x, y });
    this.tool.set('mover');
    this.said.set('Colado: arraste ou use as setas, e Enter para assentar');
  }

  protected clear(): void {
    this.change({ rows: blankGrid(this.w(), this.h()) }, this.dotsTotal() > 1 ? `${this.activeLayer().name} limpa` : 'Folha limpa');
  }

  // ===== a barra de menus (Arquivo, Editar, Selecionar, Imagem, Camada, Cores, Exibir, Ajuda) =====

  /**
   * Os menus da barra de cima, como os de todo programa de desenho: cada ação do ateliê mora num deles, com o atalho
   * impresso na ponta (quem não decorou acha; quem decorou confere). O que não vale agora aparece apagado.
   */
  protected readonly barMenus = computed<BarMenu[]>(() => {
    const sel = this.hasSel();
    const what = sel ? 'a seleção' : 'o desenho';
    const layered = this.layered();
    const menus: BarMenu[] = [
      {
        id: 'arquivo',
        label: 'Arquivo',
        icon: ICON.pasta,
        sections: [
          [
            { id: 'imagem', label: 'Trazer uma imagem…', hint: 'Nas cores da paleta, com as cores dela ou como referência (também colando ou soltando na mesa)', icon: ICON.imagem, dialog: true, run: () => this.chooseImage() },
            ...(layered ? [{ id: 'referencia', label: 'Imagem de referência…', hint: 'Fica no papel para copiar; não entra no desenho', icon: ICON.imagem, disabled: this.refsTotal() >= PIXEL_REFS_MAX, run: () => this.chooseRef() }] : []),
          ],
          [
            { id: 'baixar', label: 'Baixar em PNG', hint: 'Cada ponto um quadrado, para mostrar', icon: ICON.baixar, run: () => void this.download(false) },
            { id: 'baixar-original', label: 'Baixar no tamanho original', hint: 'Um pixel por ponto, para abrir num editor de pixel art', icon: ICON.baixar, run: () => void this.download(true) },
            { id: 'baixar-aseprite', label: 'Baixar em .aseprite', hint: 'Abre no Aseprite, com as camadas e tudo o que é dele', icon: ICON.baixar, run: () => void this.downloadFile('aseprite') },
            { id: 'baixar-pxmurall', label: 'Baixar em .pxmurall', hint: 'O arquivo do Murall: também os grupos de cores e as referências', icon: ICON.baixar, run: () => void this.downloadFile('pxmurall') },
          ],
          [{ id: 'pronto', label: 'Pronto', hint: 'Sai do ateliê (com mudança, pergunta se salva)', icon: ICON.pronto, keys: 'Esc', run: () => void this.close() }],
        ],
      },
      {
        id: 'editar',
        label: 'Editar',
        icon: ICON.editar,
        sections: [
          [
            { id: 'desfazer', label: 'Desfazer', icon: ICON.desfazer, keys: 'Ctrl+Z', disabled: !this.canUndo(), run: () => this.undo() },
            { id: 'refazer', label: 'Refazer', icon: ICON.refazer, keys: 'Ctrl+Y', disabled: !this.canRedo(), run: () => this.redo() },
          ],
          [
            { id: 'recortar', label: 'Recortar', icon: ICON.tesoura, keys: 'Ctrl+X', disabled: !sel, run: () => this.copySel(true) },
            { id: 'copiar', label: 'Copiar', icon: ICON.copiar, keys: 'Ctrl+C', disabled: !sel, run: () => this.copySel(false) },
            { id: 'colar', label: 'Colar', icon: ICON.colar, keys: 'Ctrl+V', disabled: !this.hasClip() && !canReadClipboard(), run: () => void this.pasteFromMenu() },
            { id: 'apagar-sel', label: 'Apagar a seleção', icon: ICON.borracha, keys: 'Delete', disabled: !sel, run: () => this.clearSel() },
          ],
          [{ id: 'limpar', label: this.dotsTotal() > 1 ? 'Limpar a camada' : 'Limpar a folha', icon: ICON.apagar, danger: true, run: () => this.clear() }],
        ],
      },
      {
        id: 'selecionar',
        label: 'Selecionar',
        icon: ICON.semDesenho,
        sections: [
          [
            { id: 'tudo', label: 'Selecionar tudo', icon: ICON.semDesenho, keys: 'Ctrl+A', run: () => this.selectAll() },
            { id: 'tirar', label: 'Tirar a seleção', icon: ICON.fechar, keys: 'Ctrl+D', disabled: !sel, run: () => this.deselect() },
            { id: 'de-volta', label: 'Trazer a seleção de volta', icon: ICON.desfazer, keys: 'Ctrl+Shift+D', run: () => this.reselect() },
            { id: 'inverter', label: 'Inverter a seleção', icon: ICON.trocarCores, keys: 'Ctrl+Shift+I', run: () => this.invertSel() },
          ],
          [
            { id: 'tamanho-sel', label: 'Tamanho da seleção…', hint: 'Esticar ou encolher o que está escolhido', icon: ICON.tamanhoDaTela, dialog: true, disabled: !sel, run: () => this.openSize('selecao') },
            { id: 'recortar-tela', label: 'Recortar a tela na seleção', icon: ICON.recortarTela, disabled: !sel, run: () => this.cropToSel() },
            ...(this.float() ? [{ id: 'assentar', label: 'Assentar o pedaço', icon: ICON.pronto, keys: 'Enter', run: () => this.anchorNow() }] : []),
          ],
        ],
      },
      {
        id: 'imagem',
        label: 'Imagem',
        icon: ICON.imagem,
        sections: [
          [{ id: 'tamanho', label: 'Tamanho da tela…', icon: ICON.tamanhoDaTela, keys: 'C', dialog: true, run: () => this.openSize() }],
          [
            { id: 'lado', label: 'Virar de lado', hint: `Vira ${what}`, icon: ICON.virarDeLado, keys: 'Shift+H', run: () => this.flipSide() },
            { id: 'cabeca', label: 'Virar de cabeça para baixo', hint: `Vira ${what}`, icon: ICON.virarDeCabeca, keys: 'Shift+V', run: () => this.flipUpside() },
            { id: 'direita', label: 'Girar 90° para a direita', hint: `Gira ${what}`, icon: ICON.girarDireita, run: () => this.rotate('cw') },
            { id: 'esquerda', label: 'Girar 90° para a esquerda', hint: `Gira ${what}`, icon: ICON.girarEsquerda, run: () => this.rotate('ccw') },
            { id: 'meia-volta', label: 'Girar 180°', hint: `Gira ${what}`, icon: ICON.girarMeiaVolta, run: () => this.rotate('180') },
          ],
          [{ id: 'contorno', label: 'Contorno com a cor da frente', icon: ICON.moldura, keys: 'Shift+O', run: () => this.outlineInk() }],
        ],
      },
      ...(layered
        ? [
            {
              id: 'camada',
              label: 'Camada',
              icon: ICON.camadas,
              sections: [
                [
                  { id: 'nova', label: 'Camada nova', icon: ICON.novaCamada, keys: 'Shift+N', disabled: this.dotsTotal() >= PIXEL_LAYERS_MAX, run: () => this.addLayer() },
                  { id: 'nova-ref', label: 'Imagem de referência…', icon: ICON.imagem, disabled: this.refsTotal() >= PIXEL_REFS_MAX, run: () => this.chooseRef() },
                ],
                ...this.layerSections(this.chosenId()),
              ],
            },
          ]
        : []),
      {
        id: 'cores',
        label: 'Cores',
        icon: ICON.paleta,
        sections: [
          [
            { id: 'trocar-ff', label: 'Trocar a frente com o fundo', icon: ICON.trocarCores, keys: 'X', run: () => this.swapInks() },
            { id: 'cor-antes', label: 'A cor anterior', icon: ICON.anterior, keys: '[', run: () => this.stepInk(-1) },
            { id: 'cor-depois', label: 'A próxima cor', icon: ICON.proximo, keys: ']', run: () => this.stepInk(1) },
            { id: 'nova-cor', label: 'Acrescentar uma cor', icon: ICON.adicionar, disabled: this.count() >= DOC_INKS, run: () => this.addInk() },
          ],
          ...this.colorItems(),
        ],
      },
      {
        id: 'exibir',
        label: 'Exibir',
        icon: ICON.ver,
        sections: [
          [
            { id: 'aproximar', label: 'Aproximar', icon: ICON.aproximar, keys: 'Ctrl++', run: () => this.zoomAt(this.zoomStep(1)) },
            { id: 'afastar', label: 'Afastar', icon: ICON.afastar, keys: 'Ctrl+-', run: () => this.zoomAt(this.zoomStep(-1)) },
            { id: 'caber', label: 'Caber na tela', icon: ICON.caber, keys: 'Ctrl+0', run: () => this.fit() },
            { id: 'real', label: 'Tamanho de verdade (100%)', icon: ICON.tamanhoDaTela, keys: '1', run: () => this.zoomAt(ZOOM_KEYS[0]) },
          ],
          [
            { id: 'grade', label: `Grade de ${gridLabel(this.grade())}`, hint: "Ctrl+' liga e desliga", icon: ICON.fios, on: this.gridOn(), keys: "Ctrl+'", run: () => this.toggleGrid() },
            { id: 'tamanho-grade', label: 'Tamanho da grade…', hint: 'De quantos em quantos pontos, e de onde as linhas começam', icon: ICON.tamanhoDaGrade, dialog: true, run: () => this.openGrid() },
            { id: 'zona', label: 'Só na zona da grade', hint: 'O lápis, o balde, a varinha e as outras não saem da zona em que começaram', icon: ICON.soNaZona, on: this.zona(), keys: 'Shift+Z', run: () => this.toggleZone() },
            { id: 'fios', label: 'Fios de cada ponto', hint: "Ctrl+Shift+' liga e desliga", icon: ICON.grade, on: this.gridDots(), keys: "Ctrl+Shift+'", run: () => this.toggleDots() },
            { id: 'previa', label: 'Prévia', hint: 'O desenho inteiro, no canto da mesa: puxe em diagonal para mudar o tamanho', icon: ICON.ver, on: this.previewOn(), keys: 'F7', run: () => this.togglePreview() },
            { id: 'reguas', label: 'Réguas', hint: 'Os números dos pontos em volta da mesa', icon: ICON.regua, on: this.rulersOn(), run: () => this.toggleRulers() },
          ],
          this.swatchItems(),
          this.placeItems('cores'),
          ...(this.layered() ? [[...this.placeItems('camadas'), this.layersOpenItem()], this.layerViewItems()] : []),
        ],
      },
      {
        id: 'ajuda',
        label: 'Ajuda',
        icon: ICON.ajuda,
        sections: [[{ id: 'atalhos', label: 'Atalhos do teclado', icon: ICON.ajuda, keys: '?', dialog: true, run: () => this.openKeys() }]],
      },
    ];
    return menus;
  });

  /**
   * Os nomes da barra, na ordem (o Camada só nas obras da galeria). À parte das opções: os nomes não mudam ao pintar, e
   * as opções (que leem a pilha, a seleção, as cores em uso) só se montam com um menu aberto.
   */
  protected readonly barNames = computed(() =>
    [
      { id: 'arquivo', label: 'Arquivo', icon: ICON.pasta },
      { id: 'editar', label: 'Editar', icon: ICON.editar },
      { id: 'selecionar', label: 'Selecionar', icon: ICON.semDesenho },
      { id: 'imagem', label: 'Imagem', icon: ICON.imagem },
      { id: 'camada', label: 'Camada', icon: ICON.camadas },
      { id: 'cores', label: 'Cores', icon: ICON.paleta },
      { id: 'exibir', label: 'Exibir', icon: ICON.ver },
      { id: 'ajuda', label: 'Ajuda', icon: ICON.ajuda },
    ].filter((m) => m.id !== 'camada' || this.layered()),
  );

  /** O menu da barra aberto agora ("tudo": o Menu do celular, com os nomes dos outros); null, nenhum. */
  protected readonly barOpen = signal<string | null>(null);
  /** O menu da barra que o Tab alcança (o último com o foco; as setas andam entre os outros). */
  protected readonly barFocus = signal('arquivo');
  /**
   * O último menu da barra que fechou e o último aperto num nome, e quando: o aperto no nome do menu aberto o fecha (o
   * menu fecha com qualquer aperto fora dele), e o clique desse aperto não o reabre.
   */
  private barShut = { id: '', at: 0 };
  private barDown = { id: '', at: 0 };

  protected readonly barCaption = computed(() => {
    const id = this.barOpen();
    return id === 'tudo' ? 'Menu' : (this.barNames().find((m) => m.id === id)?.label ?? '');
  });

  protected readonly barSections = computed<MenuSections>(() => {
    const id = this.barOpen();
    if (!id) return [];
    if (id === 'tudo') return [this.barNames().map((m) => ({ id: m.id, label: m.label, icon: m.icon, run: () => this.openBar(m.id, this.barBy) }))];
    return this.barMenus().find((m) => m.id === id)?.sections ?? [];
  });

  /** Quem abriu o Menu do celular (o menu escolhido nele abre do mesmo jeito). */
  private barBy: MenuBy = 'mouse';

  /** O botão de um menu da barra (no celular, os nomes ficam escondidos: o do Menu). */
  private barButton(id: string): HTMLElement | null {
    const root = this.dialog().nativeElement;
    const own = root.querySelector<HTMLElement>(`.barra-menus [data-menu="${id}"]`);
    return own?.offsetParent ? own : root.querySelector<HTMLElement>('.barra-menus .menu-geral');
  }

  /** Abre um menu da barra embaixo do nome dele; pelo teclado, o foco vai para a primeira opção. */
  protected openBar(id: string, by: MenuBy, back?: HTMLElement): void {
    const btn = back ?? this.barButton(id);
    if (!btn) return;
    this.endStroke();
    const r = btn.getBoundingClientRect();
    this.barOpen.set(id);
    this.barMenu().show({ key: 'barra-' + id, x: r.left, y: r.bottom + 2, back: btn, by });
  }

  protected barPress(id: string): void {
    this.barDown = { id, at: performance.now() };
  }

  protected barClick(id: string, e: MouseEvent): void {
    // o mesmo nome de novo fecha: o aperto nele (fora do menu) já o fechou, e este clique não reabre
    const shut = this.barShut;
    if (shut.id === id && this.barDown.id === id && this.barDown.at >= shut.at && this.barDown.at - shut.at < 80) {
      this.barShut = { id: '', at: 0 };
      return;
    }
    const by: MenuBy = e.detail === 0 ? 'teclado' : 'mouse';
    if (id === 'tudo') this.barBy = by;
    this.openBar(id, by, e.currentTarget as HTMLElement);
  }

  /** Com um menu aberto, passar o mouse no nome de outro abre aquele (como nos programas). */
  protected barHover(id: string, e: PointerEvent): void {
    const open = this.barOpen();
    if (e.pointerType !== 'mouse' || !open || open === 'tudo' || open === id) return;
    this.openBar(id, 'mouse', e.currentTarget as HTMLElement);
  }

  protected barClosed(): void {
    this.barShut = { id: this.barOpen() ?? '', at: performance.now() };
    this.barOpen.set(null);
  }

  /** As setas dos lados dentro de um menu: o vizinho abre, com o foco na primeira opção. */
  protected barSide(dir: 1 | -1): void {
    const open = this.barOpen();
    if (!open || open === 'tudo') return;
    const ids = this.barNames().map((m) => m.id);
    const next = ids[(ids.indexOf(open) + dir + ids.length) % ids.length];
    this.barFocus.set(next);
    this.openBar(next, 'teclado');
  }

  /** No nome de um menu: as setas dos lados andam entre eles, a de baixo (Enter, espaço) abre. */
  protected barKey(e: KeyboardEvent, id: string): void {
    const ids = this.barNames().map((m) => m.id);
    const i = ids.indexOf(id);
    let to: string | null = null;
    if (e.key === 'ArrowRight' && i >= 0) to = ids[(i + 1) % ids.length];
    else if (e.key === 'ArrowLeft' && i >= 0) to = ids[(i - 1 + ids.length) % ids.length];
    else if (e.key === 'Home') to = ids[0];
    else if (e.key === 'End') to = ids[ids.length - 1];
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      if (id === 'tudo') this.barBy = 'teclado';
      this.openBar(id, 'teclado', e.currentTarget as HTMLElement);
      return;
    } else if (e.key === 'Escape') {
      // o Esc no nome volta para a folha (o ateliê não fecha por engano)
      e.preventDefault();
      e.stopPropagation();
      this.board().nativeElement.focus({ preventScroll: true });
      return;
    }
    if (!to) return;
    e.preventDefault();
    e.stopPropagation();
    this.barFocus.set(to);
    this.dialog().nativeElement.querySelector<HTMLElement>(`.barra-menus [data-menu="${to}"]`)?.focus();
  }

  /** F10: o foco no primeiro menu da barra (no celular, no Menu). */
  private focusBar(): void {
    const first = this.barNames()[0]?.id ?? 'arquivo';
    this.barFocus.set(first);
    this.barButton(first)?.focus();
  }

  protected togglePreview(): void {
    this.setLook({ previa: !this.look().previa });
    this.previewLeave();
    this.said.set(this.previewOn() ? 'Prévia à mostra' : 'Prévia escondida');
  }

  protected toggleRulers(): void {
    this.setLook({ reguas: !this.look().reguas });
    this.said.set(this.rulersOn() ? 'Réguas à mostra' : 'Réguas escondidas');
  }

  /** O ponteiro na mesa: perto da prévia, ou no que se puxa dela (por cima da folha ela não recebe o ponteiro: a mesa é quem vê). */
  protected previewNear(e: PointerEvent): void {
    const el = this.preview()?.nativeElement;
    if (!el) return;
    const hand = !!(e.target as Element | null)?.closest?.('.previa-tam');
    if (hand !== this.previewHand()) this.previewHand.set(hand);
    // a caixa medida uma vez por tamanho da mesa e da obra (pintando, cada movimento mediria de novo)
    const key = `${this.view().w}x${this.view().h}:${this.w()}x${this.h()}:${this.lookKey()}`;
    if (this.previewBox?.key !== key || !el.isConnected) this.previewBox = { key, r: el.getBoundingClientRect() };
    const r = this.previewBox.r;
    const near = e.clientX >= r.left - 12 && e.clientX <= r.right + 12 && e.clientY >= r.top - 12 && e.clientY <= r.bottom + 12;
    if (near !== this.previewShy()) this.previewShy.set(near);
  }

  /** O Assentar do menu Selecionar (o Enter na folha faz o mesmo). */
  private anchorNow(): void {
    this.anchor();
    this.said.set('Pedaço assentado');
  }

  /** Baixa o desenho (o achatado, como a pixel art fica) em PNG: grande, ou um pixel por ponto (`original`). */
  protected async download(original: boolean): Promise<void> {
    this.anchor();
    const art = docRaster(this.doc());
    const blob = await rasterToPng(art, original);
    if (!blob) {
      this.say('O navegador não conseguiu fazer o PNG');
      return;
    }
    downloadBlob(blob, pngName({ title: this.artName() }, new Set(), original ? { w: art.w, h: art.h } : undefined));
    this.said.set(original ? 'Baixando no tamanho original' : 'Baixando em PNG');
  }

  /** Baixa o arquivo de agora (sem salvar): o do Aseprite, ou o do Murall. */
  protected async downloadFile(kind: 'aseprite' | 'pxmurall'): Promise<void> {
    this.anchor();
    try {
      downloadBlob(await this.files.docFile(this.doc(), kind, this.artName()), fileName(this.artName(), kind));
      this.said.set(`Baixando em .${kind}`);
    } catch {
      this.say('Não consegui montar o arquivo agora. Tente de novo.');
    }
  }

  /** As camadas guardadas andam com a tela (o que elas desenham; o arquivo anda na hora de salvar). */
  private shiftKept(layers: readonly Layer[], dx: number, dy: number): Layer[] {
    return layers.map((l) => (l.kind === 'guardada' && l.raster ? { ...l, raster: { ...l.raster, x: l.raster.x + dx, y: l.raster.y + dy } } : l));
  }

  /** A camada guardada não se edita aqui: diz o que ela é, e que ela fica. */
  private isKept(id: string): boolean {
    const l = this.stackNow().find((x) => x.id === id);
    if (l?.kind !== 'guardada') return false;
    this.say(`${l.name}: ${KEPT_WHAT[l.what]}. O ateliê ainda não edita, mas ela fica guardada como veio`);
    return true;
  }

  // ===== as camadas (PLANO-CAMADAS.md, rodada 2) =====

  /** A escolhida está escondida: pintar não pinta (como no Aseprite), e o ateliê diz por quê. */
  private blockedByHidden(): boolean {
    const l = this.activeLayer();
    if (!l.hidden) return false;
    this.say(`A ${l.name} está escondida: mostre para pintar`);
    return true;
  }

  /** O aviso de agora na barra de estado (no lugar da dica, por uns segundos), e para o leitor de tela. */
  protected readonly notice = signal<string | null>(null);
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;
  private say(text: string): void {
    this.said.set(text);
    this.notice.set(text);
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => this.notice.set(null), 3000);
  }

  /** O cursor da mesa diz que não pinta: a escolhida escondida, com uma ferramenta que pinta. */
  protected readonly cantPaint = computed(() => !this.refLayer() && this.activeLayer().hidden && !['mao', 'selecao', 'varinha', 'conta-gotas'].includes(this.active()));

  /** Alt+↑ e Alt+↓ numa fileira do painel: a camada sobe ou desce na pilha (o arrastar, pelo teclado). */
  protected layerKey(e: KeyboardEvent, id: string): void {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    e.stopPropagation();
    this.stepLayer(id, e.key === 'ArrowUp' ? 1 : -1);
    queueMicrotask(() => this.dialog().nativeElement.querySelector<HTMLElement>(`[data-camada="${CSS.escape(id)}"] .camada-escolher`)?.focus());
  }

  /** Escolhe a camada onde se pinta (não é um passo do desfazer: só muda onde se pinta). */
  protected selectLayer(id: string): void {
    const l = this.stackNow().find((x) => x.id === id);
    if (l?.kind === 'ref') {
      this.endStroke();
      this.anchor();
      this.chosenRef.set(id);
      this.said.set(`${l.name}: arraste para mover, as alças mudam o tamanho`);
      return;
    }
    if (this.isKept(id)) return;
    this.chosenRef.set(null);
    if (id === this.current()) return;
    if (!l || l.kind !== 'pontos') return;
    this.endStroke();
    this.anchor();
    this.layers.set(this.stackNow());
    this.current.set(id);
    this.rows.set(l.rows);
    this.said.set(`${l.name}${l.hidden ? ', escondida' : ''}`);
  }

  /** Uma camada nova, em branco, logo acima da escolhida (Shift+N), já escolhida. */
  protected addLayer(): void {
    this.addLayerWith(blankGrid(this.w(), this.h()), '');
  }

  /** Uma camada nova com os pontos dados acima da escolhida (a imagem trazida, por exemplo), um passo do desfazer. */
  private addLayerWith(rows: string[], said: string, extra: Partial<Snap> = {}, name = ''): void {
    const base = extra.layers ?? this.stackNow();
    if (dotsCount(base) >= PIXEL_LAYERS_MAX) {
      this.said.set(`Cabem ${PIXEL_LAYERS_MAX} camadas numa pixel art`);
      return;
    }
    const layer: Layer = { id: newLayerId(), name: name || nextLayerName(base.filter((l) => l.kind === 'pontos')), hidden: false, kind: 'pontos', rows };
    this.chosenRef.set(null);
    this.change({ ...extra, layers: settleLevel(insertAbove(base, this.current(), { ...layer, ...(this.activeLayer().level ? { level: this.activeLayer().level } : {}) }), layer.id), current: layer.id }, said || `${layer.name} nova`);
  }

  protected duplicateLayer(id: string): void {
    if (this.isKept(id)) return;
    if (this.isFull(id)) {
      this.said.set(this.stackNow().find((l) => l.id === id)?.kind === 'ref' ? `Cabem ${PIXEL_REFS_MAX} referências numa pixel art` : `Cabem ${PIXEL_LAYERS_MAX} camadas numa pixel art`);
      return;
    }
    const out = duplicateLayer(this.stackNow(), id);
    if (!out) return;
    const copy = out.layers.find((l) => l.id === out.made)!;
    // (a referência duplicada fica escolhida; a de pontos vira onde se pinta)
    if (copy.kind === 'ref') {
      this.change({ layers: out.layers }, 'Referência duplicada');
      this.chosenRef.set(out.made);
    } else {
      this.chosenRef.set(null);
      this.change({ layers: out.layers, current: out.made }, 'Camada duplicada');
    }
  }

  /** Já não cabe outra camada do tipo da `id` (de pontos, ou referência)? */
  private isFull(id: string): boolean {
    return this.stackNow().find((l) => l.id === id)?.kind === 'ref' ? this.refsTotal() >= PIXEL_REFS_MAX : this.dotsTotal() >= PIXEL_LAYERS_MAX;
  }

  /** Apaga a camada (a última de pontos fica: uma pixel art tem sempre onde pintar). */
  protected removeLayer(id: string): void {
    const stack = this.stackNow();
    const l = stack.find((x) => x.id === id);
    if (!l || this.isKept(id) || (l.kind === 'pontos' && dotsCount(stack) <= 1)) return;
    const layers = stack.filter((x) => x.id !== id);
    // a escolhida apagada: escolhe a de pontos logo abaixo (ou a de cima, se era a de baixo)
    const next = id === this.current() ? (dotsBelow(stack, id) ?? [...layers].reverse().find((x): x is DotsLayer => x.kind === 'pontos')!).id : this.current();
    this.change({ layers, current: next }, `${l.name} apagada`);
  }

  /** Juntar com a de baixo (Ctrl+E). */
  protected mergeLayerDown(id: string): void {
    if (this.isKept(id)) return;
    const top = this.stackNow().find((l) => l.id === id);
    const below = dotsBelow(this.stackNow(), id);
    if (top && below && (top.level ?? 0) !== (below.level ?? 0)) {
      this.say('A de baixo está em outro grupo: leve uma para perto da outra antes de juntar');
      return;
    }
    if (top?.hidden) {
      this.say(`A ${top.name} está escondida: mostre para juntar`);
      return;
    }
    const out = mergeDown(this.stackNow(), id);
    if (!out) {
      this.said.set('Não há camada embaixo para juntar');
      return;
    }
    const mixed = top?.kind === 'pontos' && below && [top, below].some((l) => l.opacity !== undefined || l.blend || l.rows.some((r) => [...new Set(r)].some((ch) => (this.inks()[Math.max(0, inkIndex(ch))]?.length ?? 7) > 7))) ? this.mixDown(top, below) : null;
    this.change({ layers: mixed ? out.layers.map((l) => (l.id === below!.id ? mixed.layer : l)) : out.layers, current: out.into, ...(mixed ? { colors: mixed.colors } : {}) }, 'Camadas juntadas');
  }

  /**
   * As duas camadas juntas com a opacidade e a mesclagem da de cima: as cores que saem da mistura entram na paleta (as que
   * não couberem viram a mais perto que já há).
   */
  private mixDown(top: DotsLayer, below: DotsLayer): { layer: DotsLayer; colors: Record<number, string> } {
    const w = this.w();
    const h = this.h();
    const out = rowsRaster(below.rows, w, h, this.lut());
    drawSheet(out, { raster: rowsRaster(top.rows, w, h, this.lut()), x: 0, y: 0, opacity: top.opacity ?? 255, blend: top.blend ?? 0 });
    const colors = { ...this.colors() };
    const by = new Map<number, number>();
    this.lut().forEach((c, i) => i > 0 && i <= this.count() && !by.has(c) && by.set(c, i));
    let n = this.count();
    const rows: string[] = [];
    for (let y = 0; y < h; y++) {
      let row = '';
      for (let x = 0; x < w; x++) {
        const c = out.px[y * w + x];
        if (!(c >>> 24)) {
          row += '0';
          continue;
        }
        let ink = by.get(c);
        if (ink === undefined) {
          if (n < DOC_INKS) colors[(ink = ++n)] = hexOf(c);
          else ink = Math.max(1, inkIndex(quantize([c & 255, (c >> 8) & 255, (c >> 16) & 255, 255], 1, 1, this.inks())[0]));
          by.set(c, ink);
        }
        row += inkChar(ink);
      }
      rows.push(row);
    }
    return { layer: { ...below, rows }, colors };
  }

  /** Mostra ou esconde a camada: a escondida não entra na pixel art (um passo do desfazer, porque muda o desenho). */
  protected toggleLayer(id: string): void {
    const l = this.stackNow().find((x) => x.id === id);
    if (!l) return;
    this.change({ layers: this.stackNow().map((x) => (x.id === id ? { ...x, hidden: !x.hidden } : x)) }, `${l.name} ${l.hidden ? 'à mostra' : 'escondida'}`);
  }

  /** Um lugar para cima (`1`) ou para baixo (`-1`) na pilha. */
  protected stepLayer(id: string, dir: 1 | -1): void {
    const i = this.stackNow().findIndex((l) => l.id === id);
    const to = i + dir;
    if (i < 0 || to < 0 || to >= this.stackNow().length || this.isKept(id)) return;
    this.change({ layers: settleLevel(moveLayerTo(this.stackNow(), id, to), id) }, dir > 0 ? 'Camada para cima' : 'Camada para baixo');
  }

  protected startRename(id: string): void {
    this.naming.set(id);
    afterNextRender(
      () => {
        const input = this.dialog().nativeElement.querySelector<HTMLInputElement>('.camada-linha .camada-nome-campo');
        input?.focus();
        input?.select();
      },
      { injector: this.injector },
    );
  }

  /** O nome escrito ali mesmo: Enter (ou sair do campo) grava; vazio, volta ao de antes. */
  protected finishRename(id: string, raw: string | null): void {
    if (this.naming() !== id) return;
    this.naming.set(null);
    const name = raw === null ? '' : cleanLayerName(raw);
    const l = this.stackNow().find((x) => x.id === id);
    if (l && name && name !== l.name) this.change({ layers: this.stackNow().map((x) => (x.id === id ? { ...x, name } : x)) }, `Camada renomeada: ${name}`);
    queueMicrotask(() => this.dialog().nativeElement.querySelector<HTMLElement>(`[data-camada="${CSS.escape(id)}"] .camada-escolher`)?.focus());
  }

  protected renameKey(e: KeyboardEvent, id: string): void {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      this.finishRename(id, (e.target as HTMLInputElement).value);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.finishRename(id, null);
    }
  }

  // arrastar uma fileira do painel para outro lugar da pilha
  protected layerDragStart(e: DragEvent, id: string): void {
    this.layerDrag.set(id);
    e.dataTransfer?.setData('text/plain', id);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }

  protected layerDragOver(e: DragEvent): void {
    if (this.layerDrag() !== null) e.preventDefault();
  }

  /** Soltou em cima de outra fileira: vai para o lugar dela na pilha. */
  protected layerDrop(e: DragEvent, onto: string): void {
    const id = this.layerDrag();
    this.layerDrag.set(null);
    if (!id || id === onto) return;
    e.preventDefault();
    const to = this.stackNow().findIndex((l) => l.id === onto);
    if (to >= 0 && !this.isKept(id)) this.change({ layers: settleLevel(moveLayerTo(this.stackNow(), id, to), id) }, 'Camada mudou de lugar');
  }

  /** O menu de uma camada: no "…" do painel (a escolhida) ou no botão direito de uma fileira. */
  protected openLayerMenu(e: MouseEvent, id: string, head = false): void {
    e.preventDefault();
    this.menuLayer.set(id);
    this.menuHead.set(head);
    const btn = e.currentTarget as HTMLElement;
    const r = btn.getBoundingClientRect();
    const byKeys = e.detail === 0;
    this.layerMenu().show({ key: 'camada-' + id, x: byKeys || e.type === 'click' ? r.left : e.clientX, y: byKeys || e.type === 'click' ? r.bottom + 4 : e.clientY, back: btn, by: byKeys ? 'teclado' : 'mouse' });
  }

  /** O "…" do cabeçalho das camadas: o menu da escolhida e, por último, como a lista mostra e onde ela fica. */
  private readonly menuHead = signal(false);
  protected readonly layerItems = computed<MenuSections>(() => [
    ...this.layerSections(this.menuLayer()),
    ...(this.menuHead() ? [this.layerViewItems(), this.placeItems('camadas')] : []),
  ]);

  private layerSections(id: string | null): MenuItem[][] {
    const stack = this.stackNow();
    const i = stack.findIndex((l) => l.id === id);
    const l = stack[i];
    if (!l || !id) return [];
    const full = this.isFull(id);
    const canMerge = l.kind === 'pontos' && !l.hidden && !!dotsBelow(stack, id);
    return [
      [
        { id: 'renomear', label: 'Renomear', icon: ICON.editar, keys: 'F2', run: () => this.startRename(id) },
        { id: 'esconder', label: l.hidden ? 'Mostrar' : 'Esconder', hint: 'A escondida não entra na pixel art', icon: l.hidden ? ICON.ver : ICON.esconder, run: () => this.toggleLayer(id) },
        ...(full || l.kind === 'guardada' ? [] : [{ id: 'duplicar', label: 'Duplicar', icon: ICON.camadas, run: () => this.duplicateLayer(id) }]),
      ],
      [
        ...(i < stack.length - 1 && l.kind !== 'guardada' ? [{ id: 'subir', label: 'Subir', icon: ICON.acima, run: () => this.stepLayer(id, 1) }] : []),
        ...(i > 0 && l.kind !== 'guardada' ? [{ id: 'descer', label: 'Descer', icon: ICON.abaixo, run: () => this.stepLayer(id, -1) }] : []),
        ...(canMerge ? [{ id: 'juntar', label: 'Juntar com a de baixo', icon: ICON.juntar, keys: 'Ctrl+E', run: () => this.mergeLayerDown(id) }] : []),
      ],
      ...(l.kind === 'ref' || (l.kind === 'pontos' && this.dotsTotal() > 1) ? [[{ id: 'apagar', label: 'Apagar a camada', icon: ICON.apagar, danger: true, run: () => this.removeLayer(id) }]] : []),
    ].filter((sec) => sec.length);
  }

  /**
   * Fechar com as camadas com desenho todas escondidas: a pixel art precisa de algo à mostra, então pergunta antes
   * (mostrar todas e sair, ou voltar). True: pode fechar.
   */
  private async readyToClose(): Promise<boolean> {
    if (!this.layered() || this.shows()) return true;
    const hidden = this.stackNow().some((l) => l.kind === 'pontos' && l.hidden && hasInk(l.rows));
    if (!hidden) return true;
    const yes = await this.confirm.ask({
      title: 'Tudo escondido',
      text: 'As camadas com desenho estão todas escondidas, e a pixel art precisa de algo à mostra.',
      confirm: 'Mostrar todas e sair',
      cancel: 'Voltar ao ateliê',
      tone: 'neutro',
      icon: null,
    });
    if (yes) this.change({ layers: this.stackNow().map((l) => ({ ...l, hidden: false })) }, 'Todas as camadas à mostra');
    return yes;
  }

  /** O nome no alto do menu da camada. */
  protected readonly menuLayerName = computed(() => {
    const name = this.stackNow().find((l) => l.id === this.menuLayer())?.name ?? 'Camada';
    // o do cabeçalho também tem o que é de todas: o nome diz as duas coisas
    return this.menuHead() ? `Camadas · ${name}` : name;
  });

  /** Os atalhos da folha do ?: os das camadas só onde há camadas. */
  protected readonly keyGroups = computed(() => (this.layered() ? this.KEYS : this.KEYS.filter((g) => g.title !== 'Camadas')));

  /** No celular: a folha que sobe, nas cores ou nas camadas (o mesmo botão de novo fecha). */
  protected openSheet(tab: 'cores' | 'camadas'): void {
    const same = this.colorsOpen() && this.sheetTab() === tab;
    this.sheetTab.set(tab);
    this.colorsOpen.set(!same);
  }

  /** O Esc do ateliê (o `cancel` do `<dialog>`, nunca o de um seletor de arquivo: ver OwnCancel): nunca fecha sozinho; sai pelo caminho de sempre, que pergunta se mudou. */
  protected onCancel(e: Event): void {
    e.preventDefault();
    if (this.moving()) {
      this.endGrip();
      this.said.set('Ficou onde estava');
      return;
    }
    void this.close();
  }

  // ===== as cores =====

  /** Escolhe a cor da frente (ou a do fundo, `alt`); a borracha e o conta-gotas voltam para o lápis. */
  protected chooseInk(n: number, alt = false): void {
    if (alt) {
      this.bg.set(n);
      this.said.set(`Fundo: ${this.inkName(n)}`);
      return;
    }
    this.fg.set(n);
    if (this.tool() === 'borracha' || this.tool() === 'conta-gotas') this.tool.set('lapis');
    this.said.set(`Frente: ${this.inkName(n)}`);
  }

  protected swatchMenu(e: MouseEvent, n: number): void {
    e.preventDefault();
    this.chooseInk(n, true);
  }

  /** A paleta rola sozinha até a pastilha da frente (só ela: a folha do celular e o ateliê ficam parados). */
  private showInk(): void {
    const box = this.dialog().nativeElement.querySelector<HTMLElement>('.cores-paleta');
    inView(box, box?.querySelector<HTMLElement>('.pastilha.on'));
  }

  /** A camada escolhida à vista na lista (só a lista rola). */
  private keepLayerInView(): void {
    const box = this.dialog().nativeElement.querySelector<HTMLElement>('.camadas-lista');
    inView(box, box?.querySelector<HTMLElement>('.camada-linha.on'));
  }

  /** X: a cor da frente troca com a do fundo. */
  protected swapInks(): void {
    const f = this.fg();
    this.fg.set(this.bg());
    this.bg.set(f);
    this.said.set(`Frente: ${this.inkName(this.fg())}; fundo: ${this.inkName(this.bg())}`);
  }

  /** [ e ]: a cor anterior e a próxima da paleta (dando a volta). */
  protected stepInk(dir: 1 | -1): void {
    // na ordem da tela: as soltas, depois cada grupo; a escolhida num grupo recolhido abre ele
    const order = inkOrder(this.groups(), this.count());
    const n = order.length;
    const at = Math.max(0, order.indexOf(this.fg()));
    const ink = order[(((at + dir) % n) + n) % n];
    this.chooseInk(ink);
    const g = this.groups()[groupOfInk(this.groups(), ink)];
    if (g && this.folded().has(g.name)) this.setFolded(g.name, false);
  }

  /** A paleta escolhida: os números ficam (o desenho troca de cor junto, como no Aseprite). */
  protected setPalette(value: string): void {
    const p = paletteWord(value);
    if (!p || p === this.palette()) return;
    // as cores acrescentadas (as que passam da paleta de antes) continuam as mesmas; as trocadas, não
    this.change({ palette: p, colors: keptColors(this.palette(), p, this.colors()) },`Paleta ${PALETTES.find((x) => x.value === p)?.label ?? ''}`);
  }

  /** A paleta escolhida na folha: mantendo os números (`setPalette`) ou as cores (cada uma na mais perto). */
  protected applyPalette(p: { palette: PaletteName; convert: boolean }): void {
    if (!p.convert) {
      this.setPalette(p.palette);
      return;
    }
    if (p.palette === this.palette() && !Object.keys(this.colors()).length) return;
    const from = drawingInks(this.palette(), this.colors());
    const to = drawingInks(p.palette, {});
    const layers = mapDots(this.stackNow(), (r) => convertRows(r, from, to));
    const groups = this.groupsAfter((r) => convertRows(r, from, to), to.length - 1);
    this.change({ layers, palette: p.palette, colors: {}, groups, ops: this.paletteOp((r) => convertRows(r, from, to)) }, `Paleta ${PALETTES.find((x) => x.value === p.palette)?.label ?? ''}, com as cores mais perto`);
  }

  /** Uma paleta importada de fora: vira a Própria, mantendo os índices ou convertendo para as cores mais perto. */
  protected applyCustomPalette(p: { label: string; colors: readonly string[]; convert: boolean }): void {
    if (!p.colors.length) return;
    const nextColors: Record<number, string> = {};
    p.colors.forEach((c, i) => (nextColors[i + 1] = c));
    if (!p.convert) {
      this.change({ palette: 'propria', colors: nextColors }, `Paleta ${p.label}`);
      return;
    }
    const from = drawingInks(this.palette(), this.colors());
    const to: (string | null)[] = [null, ...p.colors];
    const layers = mapDots(this.stackNow(), (r) => convertRows(r, from, to));
    const groups = this.groupsAfter((r) => convertRows(r, from, to), p.colors.length);
    this.change({ layers, palette: 'propria', colors: nextColors, groups, ops: this.paletteOp((r) => convertRows(r, from, to)) }, `Paleta ${p.label}, com as cores mais perto`);
  }

  protected choosePaletteFile(): void {
    this.paletteFile().nativeElement.click();
  }

  protected fromPaletteFile(e: Event): void {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void this.importPaletteFile(file, file.name);
  }

  /** Lê um arquivo de paleta de fora, guarda na conta (sincroniza) e aplica convertendo para as cores mais perto. */
  async importPaletteFile(file: Blob, name = file instanceof File ? file.name : ''): Promise<void> {
    try {
      const parsed = await parsePaletteFile(file, name);
      const item = this.gallery.savePalette(parsed);
      this.applyCustomPalette({ label: item.label, colors: item.colors, convert: true });
    } catch (err) {
      this.toasts.show(err instanceof PaletteImportError ? err.message : 'Não foi possível ler essa paleta.');
    }
  }

  protected saveCustomPalette(parsed: ParsedPalette): void {
    this.gallery.savePalette(parsed);
  }

  protected removeCustomPalette(id: string): void {
    this.gallery.removePalette(id);
  }

  /**
   * Uma mudança na ordem ou no tamanho da paleta: ela vira a própria (todas as cores escritas). A cor do fundo
   * segue a dela para o número novo (a que saiu vira o transparente).
   */
  private ownPalette(fn: (rows: string[]) => { rows: string[]; colors: Record<number, string> }, said: string): void {
    const bgColor = this.bg() > 0 ? this.inks()[this.bg()] : null;
    const { layers, out } = acrossDots(this.stackNow(), fn);
    const groups = this.groupsAfter((r) => fn(r).rows, inkCount('propria', out.colors));
    this.change({ layers, palette: 'propria', colors: out.colors, groups, ops: this.paletteOp((r) => fn(r).rows) }, said);
    if (bgColor) {
      const at = Object.entries(out.colors).find(([, c]) => c === bgColor)?.[0];
      this.bg.set(at ? Number(at) : 0);
    }
  }

  /**
   * Os grupos depois de uma conta que renumera a paleta (`fn`, a que passa nas fileiras): ela passa na fileira de prova,
   * que diz para onde foi cada número. `count`: quantas cores a paleta tem depois.
   */
  private groupsAfter(fn: (rows: string[]) => string[], count: number): InkGroup[] {
    return remapInkGroups(this.groups(), fn([probeRow(this.count())])[0] ?? '', count);
  }

  /** Tira a cor da frente: os pontos dela ficam transparentes e as de depois descem um número. */
  protected removeFg(): void {
    const n = this.fg();
    if (n < 1 || this.count() <= 1) return;
    const inks = drawingInks(this.palette(), this.colors());
    this.ownPalette((rows) => removeInk(rows, inks, n), `A ${this.inkName(n)} saiu da paleta`);
    this.fg.set(Math.min(n, this.count()));
  }

  /** As cores usadas em cada camada, guardadas pela grade dela (só a que se pinta refaz a conta). */
  private readonly usedCache = new RowsCache((rows) => usedInks(rows));
  /**
   * As cores que nenhum ponto usa, em nenhuma camada (a escondida também: a cor dela está em uso). Vazio quando o
   * desenho não tem ponto nenhum (tirar todas deixaria a paleta sem cor).
   */
  protected readonly unused = computed(() => {
    const used = new Set<number>();
    for (const l of this.stackNow()) if (l.kind === 'pontos') for (const i of this.usedCache.of(l.rows)) used.add(i);
    return used.size ? unusedInks(used, this.count()) : [];
  });

  /** Tira da paleta todas as cores sem uso: as que ficam descem na mesma ordem, e a frente segue a cor dela. */
  protected removeUnused(): void {
    const gone = this.unused();
    if (!gone.length) return;
    const inks = drawingInks(this.palette(), this.colors());
    const fgColor = this.fg() > 0 ? this.inks()[this.fg()] : null;
    const n = gone.length;
    this.ownPalette((rows) => removeInks(rows, inks, gone), n === 1 ? 'A cor sem uso saiu da paleta' : `${n} cores sem uso saíram da paleta`);
    const at = fgColor ? this.inks().indexOf(fgColor, 1) : 0;
    this.fg.set(at > 0 ? at : fgColor ? Math.min(1, this.count()) : 0);
  }

  /** Leva a cor da frente um lugar para trás ou para a frente (o desenho não muda). */
  protected moveFg(dir: 1 | -1): void {
    const n = this.fg();
    const to = n + dir;
    if (n < 1 || to < 1 || to > this.count()) return;
    this.moveSwatch(n, to);
  }

  private moveSwatch(from: number, to: number): void {
    if (from === to) return;
    const inks = drawingInks(this.palette(), this.colors());
    this.ownPalette((rows) => moveInk(rows, inks, from, to), `A cor ${inkChar(from)} agora é a ${inkChar(to)}`);
    // a frente segue a cor dela: a que andou vai junto; as do caminho andam um lugar
    const fg = this.fg();
    if (fg === from) this.fg.set(to);
    else if (from < to && fg > from && fg <= to) this.fg.set(fg - 1);
    else if (from > to && fg >= to && fg < from) this.fg.set(fg + 1);
  }

  /** Ordena a paleta pela luz ou pelo tom (o desenho não muda). */
  protected sortPalette(by: 'luz' | 'tom'): void {
    const fgColor = this.inks()[this.fg()];
    const inks = drawingInks(this.palette(), this.colors());
    this.ownPalette((rows) => sortInks(rows, inks, by), by === 'luz' ? 'Paleta pela luz' : 'Paleta pelo tom');
    const at = this.inks().indexOf(fgColor ?? null, 1);
    if (at > 0) this.fg.set(at);
  }

  // arrastar uma pastilha para outro lugar
  protected swatchDragStart(e: DragEvent, n: number): void {
    if (n < 1) return;
    // pegar uma marcada leva todas as marcadas, no maço do Kanban; pegar outra leva só ela
    const many = this.marked().has(n) && this.marked().size > 1;
    this.dragging.set(n);
    this.draggingMany.set(many);
    e.dataTransfer?.setData('text/plain', inkChar(n));
    if (!e.dataTransfer) return;
    e.dataTransfer.effectAllowed = 'move';
    if (many) {
      const img = this.dragImage(e.currentTarget as HTMLElement, n);
      e.dataTransfer.setDragImage(img, 22, 22);
      setTimeout(() => img.remove());
    }
  }

  /** O maço que segue o ponteiro levando várias: a pastilha pega por cima, até duas marcadas por baixo, e quantas vão. */
  private dragImage(top: HTMLElement, n: number): HTMLElement {
    const root = this.dialog().nativeElement;
    const under = this.markedList()
      .filter((x) => x !== n)
      .map((x) => root.querySelector<HTMLElement>(`.pastilha[data-cor="${x}"]`))
      .filter((el): el is HTMLElement => !!el);
    const copy = (el: HTMLElement) => {
      const c = el.cloneNode(true) as HTMLElement;
      c.removeAttribute('data-cor');
      c.classList.remove('on', 'fundo', 'marcada', 'arrastada');
      c.querySelector('.pastilha-marca')?.remove();
      return c;
    };
    const holder = document.createElement('div');
    for (const name of scopeOf(top)) holder.setAttribute(name, '');
    holder.className = 'maco-cores';
    holder.append(dragPile(top, under, this.markedList().length, copy, scopeOf(top)));
    root.append(holder);
    return holder;
  }

  /** As cores do arrasto de agora: as marcadas (o maço) ou a pega. */
  private dragged(): number[] {
    const n = this.dragging();
    if (n === null) return [];
    return this.draggingMany() ? this.markedList() : [n];
  }

  protected endDrag(): void {
    this.dragging.set(null);
    this.draggingMany.set(false);
    this.dropZone.set(null);
  }

  /** Arrastando por cima de um grupo (ou das soltas): ele recebe, e se acende quando as cores mudariam de grupo. */
  protected zoneOver(e: DragEvent, zone: number): void {
    const from = this.dragging();
    if (from === null) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    const moving = this.draggingMany() || groupOfInk(this.groups(), from) !== zone;
    this.dropZone.set(moving ? zone : null);
  }

  protected zoneLeave(e: DragEvent, zone: number): void {
    const into = e.relatedTarget as Node | null;
    if (into && (e.currentTarget as Node).contains(into)) return;
    if (this.dropZone() === zone) this.dropZone.set(null);
  }

  /** Soltou no grupo (no nome, no vazio, entre as pastilhas) ou nas soltas: as cores mudam de grupo. */
  protected zoneDrop(e: DragEvent, zone: number): void {
    const list = this.dragged();
    this.endDrag();
    if (!list.length) return;
    e.preventDefault();
    this.putInGroup(list, zone);
  }

  /** O clique na pastilha: escolhe a cor (e desmarca); com Ctrl, marca ou desmarca; com Shift, marca o intervalo. */
  protected swatchClick(e: MouseEvent, n: number): void {
    if (n > 0 && (e.ctrlKey || e.metaKey)) {
      const next = new Set(this.marked());
      if (next.has(n)) next.delete(n);
      else next.add(n);
      this.marked.set(next);
      this.markAnchor = n;
      return;
    }
    if (n > 0 && e.shiftKey) {
      const order = this.shownOrder();
      const to = order.indexOf(n);
      let from = order.indexOf(this.markAnchor ?? this.fg());
      if (from < 0) from = to;
      this.marked.set(new Set(order.slice(Math.min(from, to), Math.max(from, to) + 1)));
      return;
    }
    this.clearMarks();
    this.markAnchor = n;
    this.chooseInk(n);
  }

  /** As cores à mostra, na ordem da tela (sem o transparente e sem as dos grupos recolhidos): o intervalo do Shift. */
  private shownOrder(): number[] {
    const hidden = new Set(this.groups().flatMap((g) => (this.folded().has(g.name) ? g.inks : [])));
    return inkOrder(this.groups(), this.count()).filter((x) => x > 0 && !hidden.has(x));
  }

  protected clearMarks(): void {
    if (this.marked().size) this.marked.set(new Set());
  }

  /** Um grupo por família de cor (Cinzas, Vermelhos, Azuis…), no lugar dos de agora: um passo do desfazer. */
  protected groupByHue(): void {
    const groups = groupsByHue(drawingInks(this.palette(), this.colors()));
    this.change({ groups }, `Cores agrupadas pelo tom, em ${groups.length} grupos`);
    this.folded.set(new Set());
    this.forgetFolds(groups.map((g) => g.name));
  }

  protected swatchDragOver(e: DragEvent, n: number): void {
    if (this.dragging() !== null && n > 0) e.preventDefault();
  }

  protected swatchDrop(e: DragEvent, n: number): void {
    // no transparente, quem recebe é a área das soltas (o drop sobe até ela)
    if (n < 1) return;
    const from = this.dragging();
    const list = this.dragged();
    this.endDrag();
    if (from === null) return;
    e.preventDefault();
    // para outro grupo (ou para as soltas), muda o grupo; dentro do mesmo, muda o lugar (só uma: o maço não tem lugar)
    const to = groupOfInk(this.groups(), n);
    if (list.length > 1) this.putInGroup(list, to);
    else if (to !== groupOfInk(this.groups(), from)) this.putInGroup([from], to);
    else this.moveSwatch(from, n);
  }

  /** O menu das cores (o "…" ao lado da paleta). */
  protected openColorsMenu(e: MouseEvent): void {
    const btn = e.currentTarget as HTMLElement;
    const r = btn.getBoundingClientRect();
    this.colorsMenu().show({ key: 'cores', x: r.left, y: r.bottom + 4, back: btn, by: e.detail === 0 ? 'teclado' : 'mouse' });
  }

  protected readonly colorItems = computed<MenuSections>(() => [
    [
      { id: 'paletas', label: 'Trocar a paleta…', icon: ICON.paleta, dialog: true, run: () => this.paletteOpen.set(true) },
      { id: 'importar-paleta', label: 'Importar paleta…', hint: '.gpl, .hex, .pal, .act, .aseprite ou imagem', icon: ICON.enviar, dialog: true, run: () => this.choosePaletteFile() },
      { id: 'luz', label: 'Ordenar pela luz', icon: ICON.ordenarCrescente, run: () => this.sortPalette('luz') },
      { id: 'tom', label: 'Ordenar pelo tom', icon: ICON.brilho, run: () => this.sortPalette('tom') },
      ...(this.unused().length
        ? [{ id: 'sem-uso', label: this.unused().length === 1 ? 'Tirar a cor sem uso' : `Tirar as ${this.unused().length} cores sem uso`, hint: 'As que nenhum ponto usa, em nenhuma camada', icon: ICON.borracha, run: () => this.removeUnused() }]
        : []),
    ],
    ...(this.fg() > 0
      ? [
          [
            { id: 'lugar-tras', label: 'Um lugar para trás', hint: 'A cor da frente troca de lugar com a de antes (o desenho não muda)', icon: ICON.anterior, disabled: this.fg() <= 1, run: () => this.moveFg(-1) },
            { id: 'lugar-frente', label: 'Um lugar para a frente', hint: 'A cor da frente troca de lugar com a de depois (o desenho não muda)', icon: ICON.proximo, disabled: this.fg() >= this.count(), run: () => this.moveFg(1) },
            ...(this.fgSwapped() ? [{ id: 'voltar-paleta', label: 'Voltar à da paleta', icon: ICON.desfazer, run: () => this.resetInk() }] : []),
          ],
        ]
      : []),
    this.groupMoves(),
    ...(this.fg() > 0 && this.count() > 1 ? [[{ id: 'tirar-cor', label: `Tirar a cor ${inkChar(this.fg())}`, icon: ICON.apagar, danger: true, run: () => this.removeFg() }]] : []),
  ]);

  /** O tamanho das pastilhas, no "…" das cores e no Exibir. */
  private readonly swatchItems = computed<MenuItem[]>(() =>
    SWATCH_SIZES.map((s) => ({
      id: 'cores-' + s.value,
      label: s.label,
      icon: ICON.grade,
      on: this.look().cores === s.value,
      run: () => {
        this.setLook({ cores: s.value });
        this.said.set(s.label);
      },
    })),
  );

  /** O menu do painel das cores: o da barra, com o tamanho das pastilhas. */
  protected readonly panelColorItems = computed<MenuSections>(() => {
    const [first, ...rest] = this.colorItems();
    return [first, this.swatchItems(), ...rest];
  });

  /** O botão direito no vazio do painel das cores: o menu das cores, no ponteiro (a pastilha e o grupo têm o deles). */
  protected paletteMenu(e: MouseEvent): void {
    if (e.defaultPrevented || (e.target as Element).closest('input')) return;
    e.preventDefault();
    this.colorsMenu().show({ key: 'cores', x: e.clientX, y: e.clientY, back: e.currentTarget as HTMLElement, by: 'mouse' });
  }

  // ===== os grupos das cores (PLANO-GRUPOS-CORES.md) =====

  /** A leva do menu das cores que mexe nos grupos: o grupo novo e, com uma cor na frente, para onde ela vai. */
  private groupMoves(): MenuItem[] {
    const groups = this.groups();
    const full = groups.length >= INK_GROUPS_MAX;
    // com cores marcadas, o menu fala delas; sem, da cor da frente
    const marks = this.markedList();
    const k = marks.length;
    const items: MenuItem[] = [
      k
        ? { id: 'novo-grupo', label: k === 1 ? 'Novo grupo com a marcada' : `Novo grupo com as ${k} marcadas`, hint: full ? `Cabem ${INK_GROUPS_MAX} grupos` : 'O nome sai das cores; o desenho não muda', icon: ICON.novaPasta, disabled: full, run: () => this.newGroup(marks) }
        : { id: 'novo-grupo', label: 'Novo grupo', hint: full ? `Cabem ${INK_GROUPS_MAX} grupos` : 'Para organizar as cores (o desenho não muda)', icon: ICON.novaPasta, disabled: full, run: () => this.newGroup() },
      { id: 'pelo-tom', label: 'Agrupar pelo tom', hint: groups.length ? 'Um grupo por família de cor, no lugar dos de agora (Ctrl+Z desfaz)' : 'Um grupo por família de cor: Cinzas, Vermelhos, Azuis…', icon: ICON.simples, run: () => this.groupByHue() },
    ];
    const n = this.fg();
    const moving = k ? marks : n > 0 ? [n] : [];
    if (!moving.length || !groups.length) return items;
    const who = k > 1 ? `As ${k} marcadas vão` : k === 1 ? 'A marcada vai' : `A cor ${inkChar(n)} vai`;
    const at = new Set(moving.map((x) => groupOfInk(groups, x)));
    groups.forEach((g, i) => {
      if (at.size > 1 || !at.has(i)) items.push({ id: 'grupo-' + i, label: k > 1 ? `Pôr as ${k} em ${g.name}` : `Pôr em ${g.name}`, hint: `${who} para o grupo ${g.name}`, icon: ICON.pasta, run: () => this.putInGroup(moving, i) });
    });
    if ([...at].some((i) => i >= 0)) {
      const inGroups = [...at].filter((i) => i >= 0);
      const one = inGroups.length === 1 ? groups[inGroups[0]] : null;
      items.push({ id: 'soltar', label: one ? `Tirar de ${one.name}` : 'Tirar dos grupos', hint: k > 1 ? 'As marcadas voltam a ficar soltas' : 'Volta a ficar solta', icon: ICON.desfazer, run: () => this.putInGroup(moving, -1) });
    }
    return items;
  }

  /** Um grupo novo no fim, com as cores dadas (o nome sai delas), já com o nome aberto para escrever. */
  protected newGroup(inks: readonly number[] = []): void {
    const groups = this.groups();
    if (groups.length >= INK_GROUPS_MAX) return;
    const name = suggestGroupName(
      inks.map((n) => this.inks()[n]).filter((c): c is string => !!c),
      groups.map((g) => g.name),
    );
    this.change({ groups: addGroup(groups, name, inks) }, inks.length ? `Grupo ${name} novo, com ${inks.length === 1 ? 'a cor' : `as ${inks.length} cores`}` : `Grupo ${name} novo: arraste cores para ele (Ctrl ou Shift + clique marcam várias)`);
    this.forgetFolds([name]);
    this.startGroupRename(this.groups().length - 1);
  }

  /** As cores para o grupo `to` (-1: soltas): o desenho e os números não mudam. */
  protected putInGroup(inks: readonly number[], to: number): void {
    const g = this.groups()[to];
    const who = inks.length === 1 ? `A cor ${inkChar(inks[0])}` : `${inks.length} cores`;
    this.change({ groups: moveToGroup(this.groups(), inks, to) }, g ? `${who} em ${g.name}` : inks.length === 1 ? `${who} ficou solta` : `${who} ficaram soltas`);
    if (g && this.folded().has(g.name)) this.setFolded(g.name, false);
  }

  /** Um grupo novo (ou desfeito) não herda o recolhido de um de antes com o mesmo nome. */
  private forgetFolds(names: readonly string[]): void {
    const kept = this.look().grupos;
    if (kept.some((g) => names.includes(g[0]))) this.setLook({ grupos: names.reduce((all, n) => rememberGroup(all, n, null), kept) });
  }

  private setFolded(name: string, shut: boolean): void {
    const next = new Set(this.folded());
    if (shut) next.add(name);
    else next.delete(name);
    this.folded.set(next);
  }

  protected toggleFold(i: number): void {
    const g = this.groups()[i];
    if (!g) return;
    const shut = !this.folded().has(g.name);
    this.setFolded(g.name, shut);
    this.setLook({ grupos: rememberGroup(this.look().grupos, g.name, shut) });
    // o que some não fica marcado: arrastar ou pôr num grupo levaria cores que não se veem
    if (shut && g.inks.some((n) => this.marked().has(n))) this.marked.set(new Set([...this.marked()].filter((n) => !g.inks.includes(n))));
  }

  /** F2 na seta do grupo renomeia. */
  protected groupKey(e: KeyboardEvent, i: number): void {
    if (e.key !== 'F2') return;
    e.preventDefault();
    e.stopPropagation();
    this.startGroupRename(i);
  }

  protected startGroupRename(i: number): void {
    this.groupNaming.set(i);
    afterNextRender(
      () => {
        const input = this.dialog().nativeElement.querySelector<HTMLInputElement>('.grupo-nome-campo');
        input?.focus();
        input?.select();
      },
      { injector: this.injector },
    );
  }

  /** O nome escrito ali mesmo: Enter (ou sair do campo) grava; vazio ou o Esc, fica o de antes. */
  protected finishGroupRename(i: number, raw: string | null): void {
    if (this.groupNaming() !== i) return;
    this.groupNaming.set(null);
    const name = raw === null ? '' : cleanGroupName(raw);
    const g = this.groups()[i];
    if (g && name && name !== g.name) {
      const shut = this.folded().has(g.name);
      this.change({ groups: this.groups().map((x, k) => (k === i ? { ...x, name } : x)) }, `Grupo renomeado: ${name}`);
      if (shut) {
        this.setFolded(g.name, false);
        this.setFolded(name, true);
      }
      // o lembrado vai com o nome novo (que pode ser o de um grupo lembrado noutro desenho)
      const kept = this.look().grupos;
      if (kept.some((x) => x[0] === g.name || x[0] === name)) this.setLook({ grupos: rememberGroup(rememberGroup(kept, g.name, null), name, shut) });
    }
    queueMicrotask(() => this.dialog().nativeElement.querySelector<HTMLElement>(`[data-grupo="${i}"] .grupo-seta`)?.focus());
  }

  protected groupRenameKey(e: KeyboardEvent, i: number): void {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      this.finishGroupRename(i, (e.target as HTMLInputElement).value);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.finishGroupRename(i, null);
    }
  }

  /** O grupo um lugar para cima (-1) ou para baixo (1) no painel. */
  protected stepGroup(i: number, dir: 1 | -1): void {
    this.change({ groups: moveGroup(this.groups(), i, dir) }, dir < 0 ? 'Grupo para cima' : 'Grupo para baixo');
  }

  /** O grupo desfeito: as cores dele ficam soltas (nenhuma sai da paleta). */
  protected dissolveGroup(i: number): void {
    const g = this.groups()[i];
    if (!g) return;
    this.change({ groups: removeGroup(this.groups(), i) }, g.inks.length ? `Grupo ${g.name} desfeito: as cores ficaram soltas` : `Grupo ${g.name} desfeito`);
    this.setFolded(g.name, false);
    this.forgetFolds([g.name]);
  }

  /** O menu de um grupo: no "…" do grupo ou no botão direito no nome dele. */
  protected openGroupMenu(e: MouseEvent, i: number): void {
    if ((e.target as Element).closest('input')) return;
    e.preventDefault();
    this.menuGroup.set(i);
    const btn = e.currentTarget as HTMLElement;
    const r = btn.getBoundingClientRect();
    const byKeys = e.detail === 0;
    const atBtn = byKeys || e.type === 'click';
    this.groupMenu().show({ key: 'grupo-' + i, x: atBtn ? r.left : e.clientX, y: atBtn ? r.bottom + 4 : e.clientY, back: btn, by: byKeys ? 'teclado' : 'mouse' });
  }

  protected readonly menuGroupName = computed(() => this.groups()[this.menuGroup() ?? -1]?.name ?? 'Grupo');

  protected readonly groupItems = computed<MenuSections>(() => {
    const i = this.menuGroup() ?? -1;
    const groups = this.groups();
    const g = groups[i];
    if (!g) return [];
    const shut = this.folded().has(g.name);
    return [
      [
        { id: 'renomear', label: 'Renomear', icon: ICON.editar, keys: 'F2', run: () => this.startGroupRename(i) },
        { id: 'recolher', label: shut ? 'Abrir' : 'Recolher', icon: shut ? ICON.abrir : ICON.recolher, run: () => this.toggleFold(i) },
      ],
      [
        ...(i > 0 ? [{ id: 'subir', label: 'Subir', icon: ICON.acima, run: () => this.stepGroup(i, -1) }] : []),
        ...(i < groups.length - 1 ? [{ id: 'descer', label: 'Descer', icon: ICON.abaixo, run: () => this.stepGroup(i, 1) }] : []),
      ],
      [{ id: 'desfazer-grupo', label: 'Desfazer o grupo', hint: 'As cores ficam, soltas; o desenho não muda', icon: ICON.desfazer, run: () => this.dissolveGroup(i) }],
    ].filter((sec) => sec.length);
  });

  /** "+": uma cor nova no fim da paleta (a cópia da da frente), já escolhida e aberta para editar. */
  protected addInk(): void {
    const n = this.count() + 1;
    if (n > DOC_INKS) return;
    const color = this.inks()[this.fg()] ?? '#808080';
    this.change({ colors: { ...this.colors(), [n]: color } }, `Cor ${this.inkLabel(n)} acrescentada`);
    this.fg.set(n);
    this.editInk();
  }

  /** O foco no mapa de cor da frente (A, F4 ou dois toques na pastilha); no celular, a folha das cores sobe. */
  protected editInk(): void {
    if (this.fg() < 1) return;
    this.sheetTab.set('cores');
    if (matchMedia(SHEET_MEDIA).matches) this.colorsOpen.set(true);
    afterNextRender(() => this.colorMap()?.focus(), { injector: this.injector });
  }

  /**
   * A cor escolhida no seletor (ou escrita no campo) vira a da frente: um passo do desfazer por edição. No
   * meio da escrita (`typing`), só a de seis letras vale: "#abc" viraria "#aabbcc" embaixo do dedo.
   */
  protected setInkColor(value: string, typing = false): void {
    const n = this.fg();
    const t = value.trim();
    if (typing && !/^#?[0-9a-f]{6}$/i.test(t)) return;
    const hex = normalHex(t.startsWith('#') ? t : '#' + t);
    if (n < 1 || !hex || hex === this.inks()[n]) return;
    if (!this.colorsBefore) this.colorsBefore = this.snap();
    // a cor meio transparente (de um arquivo do Aseprite) continua meio transparente: aqui muda só a cor
    const was = this.inks()[n] ?? '';
    this.colors.set({ ...this.colors(), [n]: was.length === 9 && hex.length === 7 ? hex + was.slice(7) : hex });
    this.emit();
  }

  /** Terminou de editar (o seletor fechou, o campo perdeu o foco): o passo do desfazer entra. */
  protected inkEdited(): void {
    const before = this.colorsBefore;
    this.colorsBefore = null;
    if (before && !sameSnap(before, this.snap())) this.remember(before);
  }

  /** A cor trocada volta a ser a da paleta. */
  protected resetInk(): void {
    const n = this.fg();
    const { [n]: _, ...rest } = this.colors();
    this.change({ colors: rest }, `A ${this.inkName(n)} voltou à da paleta`);
  }

  /** O voltar do painel some ao ser usado: pelo teclado, o foco vai para o campo do Hex (pelo mouse, fica como estava). */
  protected resetInkHere(): void {
    const key = this.dialog().nativeElement.querySelector('.voltar-paleta');
    const had = !!key && key === document.activeElement && key.matches(':focus-visible');
    this.resetInk();
    if (had) afterNextRender(() => this.dialog().nativeElement.querySelector<HTMLElement>('.hex-campo input')?.focus(), { injector: this.injector });
  }

  /** A cor da frente é trocada (diferente da paleta) e dá para voltar. */
  protected readonly fgSwapped = computed(() => {
    const n = this.fg();
    return n >= 1 && n <= paletteColors(this.palette()).length && !!this.colors()[n];
  });

  protected swatchTitle(n: number): string {
    return n === 0 ? 'Transparente (0)' : `Cor ${this.inkLabel(n)} · ${this.inks()[n]}`;
  }

  // ===== o tamanho da tela (C) =====

  protected openKeys(): void {
    this.keysOpen.set(true);
    afterNextRender(() => this.keysSheet()?.nativeElement.showModal(), { injector: this.injector });
  }

  protected closeKeys(): void {
    const el = this.keysSheet()?.nativeElement;
    if (el?.open) el.close();
    this.keysOpen.set(false);
  }

  protected openSize(target: 'tela' | 'selecao' = 'tela'): void {
    const box = target === 'selecao' ? this.selBox() : null;
    if (target === 'selecao' && !box) return;
    this.sizing.set({ w: box?.w ?? this.w(), h: box?.h ?? this.h(), anchor: { x: 1, y: 1 }, target });
    afterNextRender(() => this.sizeSheet()?.nativeElement.showModal(), { injector: this.injector });
  }

  protected setSizing(p: Partial<{ w: number; h: number; anchor: Anchor }>): void {
    this.sizing.update((s) => (s ? { ...s, ...p } : s));
  }

  protected closeSize(): void {
    const el = this.sizeSheet()?.nativeElement;
    if (el?.open) el.close();
    this.sizing.set(null);
    this.board().nativeElement.focus({ preventScroll: true });
  }

  protected applySize(): void {
    const s = this.sizing();
    if (!s) return;
    if (s.target === 'selecao') {
      this.resizeSel(studioSide(s.w, 1), studioSide(s.h, 1), s.anchor);
      this.closeSize();
      return;
    }
    const w = studioSide(s.w, this.w());
    const h = studioSide(s.h, this.h());
    const off = anchorOffset(this.w(), this.h(), w, h, s.anchor);
    const layers = mapRefs(
      mapDots(this.stackNow(), (r) => resizeCanvas(r, this.w(), this.h(), w, h, s.anchor)),
      (r) => ({ ...r, x: r.x + off.x, y: r.y + off.y }),
    );
    if (w * h > AREA_MAX) {
      this.closeSize();
      this.say(`${w} × ${h} é mais do que um navegador aguenta pintar. Tente um lado menor.`);
      return;
    }
    this.change({ layers: this.shiftKept(layers, off.x, off.y), w, h, ops: this.withOp({ kind: 'tela', dx: off.x, dy: off.y, w, h }), grade: this.gridAfter({ kind: 'anda', dx: off.x, dy: off.y }) }, `Tela de ${w} por ${h} pontos`);
    this.closeSize();
    this.fit();
  }

  // ===== a grade sob medida (PLANO-ATELIE-ASEPRITE.md, rodada G) =====

  protected openGrid(): void {
    this.gridding.set({ ...this.grade() });
    afterNextRender(
      () => {
        const sheet = this.gridSheet()?.nativeElement;
        sheet?.showModal();
        this.clearOfSheet(sheet);
      },
      { injector: this.injector },
    );
  }

  /** A vista de antes de a folha da Grade empurrar o desenho para cima (volta ao fechar). */
  private panBeforeGrid: number | null = null;

  /**
   * No celular a folha sobe por cima da metade de baixo da mesa: o desenho vai para o vão de cima dela, que é onde se
   * confere a grade nova (o mais alto que couber, com o começo à mostra).
   */
  private clearOfSheet(sheet: HTMLDialogElement | undefined): void {
    const mesa = this.board().nativeElement.closest('.mesa');
    if (!sheet || !mesa || !matchMedia(SHEET_MEDIA).matches) return;
    const room = sheet.getBoundingClientRect().top - mesa.getBoundingClientRect().top;
    const tall = this.h() * this.zoom();
    if (room <= 0 || room >= this.view().h) return;
    this.panBeforeGrid = this.panY();
    const middle = tall + 16 <= room ? room / 2 : tall / 2 + 8;
    this.panY.set(Math.round(middle - this.view().h / 2));
  }

  protected setGridding(p: Partial<PixelGrid>): void {
    this.gridding.update((g) => (g ? { ...g, ...p } : g));
  }

  /** A grade dos campos, se eles já dizem uma (um campo vazio no meio da escrita não diz). */
  protected readonly gridTyped = computed(() => {
    const g = this.gridding();
    const side = (n: number) => Math.min(GRID_MAX, Math.round(n));
    return g && cleanGrid({ ...g, w: side(g.w), h: side(g.h) });
  });

  /** A caixa da seleção vira a primeira zona (o "Selection as Grid" do Aseprite). */
  protected gridFromSel(): void {
    const g = cleanGrid(this.selBox());
    if (g) this.gridding.set(g);
  }

  protected closeGrid(): void {
    const el = this.gridSheet()?.nativeElement;
    if (el?.open) el.close();
    this.gridding.set(null);
    if (this.panBeforeGrid !== null) this.panY.set(this.panBeforeGrid);
    this.panBeforeGrid = null;
    this.board().nativeElement.focus({ preventScroll: true });
  }

  protected applyGrid(): void {
    const grade = this.gridTyped();
    if (!grade) return;
    // (quem mexe na grade quer vê-la)
    if (!this.gridOn()) this.setLook({ grade: true });
    this.change({ grade }, `Grade de ${gridLabel(grade)}`);
    this.closeGrid();
  }

  // ===== esticar a seleção (PLANO-CAMADAS.md, rodada 3) =====

  /** A caixa do que está escolhido: o pedaço solto onde está, ou a beirada da seleção. */
  protected readonly selBox = computed<Box | null>(() => {
    const f = this.float();
    if (f) return { x: f.x, y: f.y, w: f.mask.w, h: f.mask.h };
    const s = this.sel();
    return (maskAny(s) && maskBounds(s)) || null;
  });

  /** As alças aparecem com a Seleção e o Mover, havendo o que esticar (e a camada à mostra). */
  protected readonly handles = computed(() => {
    const t = this.active();
    const r = this.refShown();
    const b = r ? r.ref : this.refLayer() ? null : this.selBox();
    if (!b || (!r && ((t !== 'selecao' && t !== 'mover') || this.activeLayer().hidden))) return [];
    const z = this.zoom();
    const left = this.boardLeft();
    const top = this.boardTop();
    return ALL_HANDLES.map((h) => {
      const x = h.includes('w') ? 0 : h.includes('e') ? 1 : 0.5;
      const y = h.includes('n') ? 0 : h.includes('s') ? 1 : 0.5;
      return { h, left: left + (b.x + x * b.w) * z, top: top + (b.y + y * b.h) * z };
    });
  });

  /** Puxou uma alça: solta o que está escolhido (se ainda não está) e guarda de onde o esticar parte. */
  private startScale(handle: Handle, e: PointerEvent): boolean {
    if (this.blockedByHidden() || !this.liftSel(false)) return false;
    const f = this.float()!;
    this.scaleSrc ??= f;
    this.strokePointer = e.pointerId;
    this.drag = { kind: 'escala', handle, start: { x: f.x, y: f.y, w: f.mask.w, h: f.mask.h }, x: e.clientX, y: e.clientY };
    return true;
  }

  /** O pedaço do tamanho da alça puxada até o ponteiro (Shift: na proporção, como no Aseprite). */
  private scaleTo(d: Extract<Drag, { kind: 'escala' }>, clientX: number, clientY: number, keep: boolean): void {
    const src = this.scaleSrc;
    if (!src) return;
    const z = this.zoom();
    const box = capBox(resizeBox(d.start, d.handle, (clientX - d.x) / z, (clientY - d.y) / z, keep ? 'proporcao' : 'livre', { min: 1 }), d.handle);
    const f = this.float();
    if (f && f.x === box.x && f.y === box.y && f.mask.w === box.w && f.mask.h === box.h) return;
    this.placeFloat(scaleFloat(src, box));
    this.said.set(`Seleção de ${box.w} por ${box.h}`);
  }

  /** O Tamanho da seleção (a folha do Tamanho da tela): o ponto da âncora fica parado. */
  private resizeSel(w: number, h: number, anchor: Anchor): void {
    const b = this.selBox();
    if (!b || this.blockedByHidden() || !this.liftSel(false)) return;
    this.scaleSrc ??= this.float();
    const x = b.x + Math.round(((b.w - w) * anchor.x) / 2);
    const y = b.y + Math.round(((b.h - h) * anchor.y) / 2);
    this.placeFloat(scaleFloat(this.scaleSrc!, { x, y, w, h }));
    this.said.set(`Seleção de ${w} por ${h}`);
  }

  // ===== as referências (PLANO-CAMADAS.md, rodada 5) =====

  /** O arquivo que vem é uma referência nova, ou a imagem nova da escolhida. */
  private fileForRef: 'nova' | 'trocar' | null = null;
  /** A pilha de antes de mexer na opacidade (a régua inteira é um passo do desfazer). */
  private opacityBefore: Snap | null = null;

  protected chooseRef(replace = false): void {
    if (!replace && this.refsTotal() >= PIXEL_REFS_MAX) {
      this.said.set(`Cabem ${PIXEL_REFS_MAX} referências numa pixel art`);
      return;
    }
    this.fileForRef = replace ? 'trocar' : 'nova';
    this.file().nativeElement.click();
  }

  /**
   * Guarda a imagem (no armazém das imagens das anotações, encolhida a 900 px: ela sincroniza com a obra) e a deita no
   * papel, inteira e no meio, na metade da opacidade, numa camada própria no fundo da pilha; ou troca a imagem da
   * referência escolhida, no mesmo lugar e largura.
   */
  async addReference(file: Blob, replace = false): Promise<void> {
    if (this.importing()) return;
    if (!(replace && this.refLayer()) && this.refsTotal() >= PIXEL_REFS_MAX) {
      this.said.set(`Cabem ${PIXEL_REFS_MAX} referências numa pixel art`);
      this.importError.set(`Cabem ${PIXEL_REFS_MAX} referências numa pixel art: apague uma para trazer outra.`);
      return;
    }
    this.importing.set(true);
    this.importError.set(null);
    try {
      const img = await this.images.add(file);
      const src = localImageUrl(img.id);
      const old = this.refLayer();
      if (replace && old) {
        this.setRef(old.id, { ...old.ref, src, h: Math.round(((old.ref.w * img.altura) / Math.max(1, img.largura)) * 100) / 100 }, 'Imagem da referência trocada');
        return;
      }
      const name = cleanLayerName(file instanceof File ? file.name.replace(/\.[a-z0-9]+$/i, '') : '') || nextLayerName(this.stackNow(), 'Referência');
      const layer: RefLayer = { id: newLayerId(), name, hidden: false, kind: 'ref', ref: { src, ...fitRef(img.largura, img.altura, this.w(), this.h()), opacity: 0.5 } };
      // no fundo da pilha: o desenho fica nítido por cima dela, como num decalque (arrastar a fileira a põe por cima)
      this.change({ layers: [layer, ...this.stackNow()] }, `Referência ${name}: arraste para mover, as alças mudam o tamanho`);
      this.chosenRef.set(layer.id);
    } catch (err) {
      this.importError.set(err instanceof ImageProblem ? err.message : 'Essa imagem não abriu. Tente outra (PNG, JPG, WebP, GIF).');
      this.said.set('A imagem não abriu.');
    } finally {
      this.importing.set(false);
    }
  }

  /** A referência num lugar novo (um passo do desfazer). */
  private setRef(id: string, ref: PixelRef, said: string): void {
    this.change({ layers: this.stackNow().map((l) => (l.id === id && l.kind === 'ref' ? { ...l, ref } : l)) }, said);
  }

  /** Começa a mover (no papel) ou a esticar (numa alça) a referência escolhida. */
  private startRefDrag(mode: Handle | 'mover', e: PointerEvent): void {
    const r = this.refLayer();
    if (!r) return;
    this.strokePointer = e.pointerId;
    this.drag = { kind: 'ref', id: r.id, mode, start: { x: r.ref.x, y: r.ref.y, w: r.ref.w, h: r.ref.h }, x: e.clientX, y: e.clientY, before: this.snap() };
  }

  /** A referência até o ponteiro: movida, ou esticada sempre na proporção da foto (com fração: ela não é feita de pontos). */
  private refTo(d: Extract<Drag, { kind: 'ref' }>, clientX: number, clientY: number): void {
    const z = this.zoom();
    const dx = (clientX - d.x) / z;
    const dy = (clientY - d.y) / z;
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const raw = d.mode === 'mover' ? { ...d.start, x: r2(d.start.x + dx), y: r2(d.start.y + dy) } : resizeBox(d.start, d.mode, dx, dy, 'proporcao', { min: 0.5, round: r2, sizeRound: r2 });
    if (raw.w > REF_REACH || raw.h > REF_REACH) return;
    const box = { ...raw, x: Math.max(-REF_REACH, Math.min(REF_REACH, raw.x)), y: Math.max(-REF_REACH, Math.min(REF_REACH, raw.y)) };
    this.layers.set(this.stackNow().map((l) => (l.id === d.id && l.kind === 'ref' ? { ...l, ref: { ...l.ref, ...box } } : l)));
    this.emit();
  }

  /** A régua da opacidade: muda na hora; soltar (o change) fecha o passo do desfazer. */
  protected setRefOpacity(value: number, done = false): void {
    const r = this.refLayer();
    if (!r) return;
    this.opacityBefore ??= this.snap();
    const opacity = Math.max(0.1, Math.min(1, Math.round(value) / 100));
    if (opacity !== r.ref.opacity) {
      this.layers.set(this.stackNow().map((l) => (l.id === r.id && l.kind === 'ref' ? { ...l, ref: { ...l.ref, opacity } } : l)));
      this.emit();
    }
    if (!done) return;
    const before = this.opacityBefore;
    this.opacityBefore = null;
    if (!sameSnap(before, this.snap())) this.remember(before);
    this.said.set(`Opacidade da referência: ${Math.round(opacity * 100)}%`);
  }

  /** A referência inteira no papel de novo, no meio. */
  protected fitRefToCanvas(): void {
    const r = this.refLayer();
    if (r) this.setRef(r.id, { ...r.ref, ...fitRef(r.ref.w, r.ref.h, this.w(), this.h()) }, 'Referência no tamanho do papel');
  }

  /** O endereço da imagem de uma camada de referência (para a miniatura do painel). */
  protected refSrc(l: Layer): string | null {
    return l.kind === 'ref' ? l.ref.src : null;
  }

  // ===== trazer de uma imagem (PLANO-CAMADAS.md, rodada 6: a pergunta) =====

  /** A imagem que chegou (pelo menu, colada ou solta), já lida e convertida dos dois jeitos, esperando a resposta. */
  protected readonly importAsk = signal<ImportAsk | null>(null);
  private readonly importSheet = viewChild<ElementRef<HTMLDialogElement>>('trazer');

  protected chooseImage(): void {
    this.file().nativeElement.click();
  }

  protected fromFile(e: Event): void {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const forRef = this.fileForRef;
    this.fileForRef = null;
    if (forRef) {
      if (file) void this.addReference(file, forRef === 'trocar');
      return;
    }
    if (file) void this.askImport(file);
  }

  /**
   * O Ctrl+V em qualquer lugar do ateliê (o foco pode estar num botão, como o Imagem depois do Copiar do
   * menu); num campo, é o colar do campo.
   */
  protected onPaste(e: ClipboardEvent): void {
    if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
    const file = imageFileOf(e.clipboardData);
    if (!file && !this.clip && !hasSharedClip()) return;
    e.preventDefault();
    void this.pasteLast(file);
  }

  /** Soltar uma imagem na mesa: a folha pergunta como ela vem. */
  protected takeImage(e: DragEvent): void {
    const file = imageFileOf(e.dataTransfer);
    if (!file) return;
    e.preventDefault();
    void this.askImport(file);
  }

  protected dragOver(e: DragEvent): void {
    if ([...(e.dataTransfer?.items ?? [])].some((i) => i.kind === 'file' && i.type.startsWith('image/'))) e.preventDefault();
  }

  /**
   * Lê a imagem uma vez, encolhida até a tela de agora (inteira, no meio, sem deformar; o quase transparente fica
   * transparente), e já a converte dos dois jeitos, para a folha "Trazer a imagem" mostrar como cada um fica: nas
   * cores da paleta (cada ponto na mais perto), ou com as cores dela (o corte na mediana: 16 numa tela de 16, 32 numa
   * de 32, até 61). Na galeria, a terceira resposta é deixá-la como referência.
   */
  async askImport(file: Blob): Promise<void> {
    if (this.importing() || this.importAsk()) return;
    this.importing.set(true);
    this.importError.set(null);
    try {
      // um .aseprite (ou .pxmurall) entra como imagem: o primeiro frame, como ele se vê
      if (await isPixelFile(file)) {
        const png = await rasterToPng(await composeFrame(parseAse(new Uint8Array(await file.arrayBuffer()))), true);
        if (!png) throw new Error();
        file = new File([png], file instanceof File ? file.name : 'pixel-art', { type: 'image/png' });
      }
      const bitmap = await createImageBitmap(file);
      const w = this.w();
      const h = this.h();
      const fit = fitInGrid(bitmap.width, bitmap.height, w, h);
      const data = shrink(bitmap, fit.w, fit.h);
      bitmap.close();
      const place = (part: string[]) =>
        blankGrid(w, h).map((row, y) => {
          const line = part[y - fit.y];
          return line === undefined ? row : row.slice(0, fit.x) + line + row.slice(fit.x + line.length);
        });
      const own = medianCut(data, Math.min(INK_MAX, Math.max(8, Math.round(Math.sqrt(w * h)))));
      const ownInks = own.length ? [null, ...own] : null;
      const ownColors: Record<number, string> = {};
      ownInks?.forEach((c, i) => c && (ownColors[i] = c));
      // (a colada chega como "image.png": esse nome não diz nada)
      const base = file instanceof File ? cleanLayerName(file.name.replace(/\.[a-z0-9]+$/i, '')) : '';
      const name = base && !/^image$/i.test(base) ? base : 'Imagem colada';
      this.importAsk.set({
        file,
        name,
        url: URL.createObjectURL(file),
        palRows: place(quantize(data, fit.w, fit.h, drawingInks(this.palette(), this.colors()))),
        ownRows: ownInks ? place(quantize(data, fit.w, fit.h, ownInks)) : null,
        ownInks,
        ownColors,
        choice: 'paleta',
      });
      afterNextRender(() => this.importSheet()?.nativeElement.showModal(), { injector: this.injector });
    } catch {
      this.importError.set('Essa imagem não abriu. Tente outra (PNG, JPG, WebP, GIF).');
      this.said.set('Essa imagem não abriu.');
    } finally {
      this.importing.set(false);
    }
  }

  protected setImportChoice(choice: ImportChoice): void {
    this.importAsk.update((q) => (q ? { ...q, choice } : q));
  }

  /** As outras camadas já têm desenho: os pontos da imagem vêm numa camada nova (na galeria). */
  protected readonly importIntoLayer = computed(() => this.layered() && hasInk(this.flat()));

  /** Fecha a folha sem trazer nada (Cancelar, Esc), ou depois de trazer. */
  protected closeImport(): void {
    const q = this.importAsk();
    if (!q) return;
    URL.revokeObjectURL(q.url);
    this.importAsk.set(null);
    const el = this.importSheet()?.nativeElement;
    if (el?.open) el.close();
    this.board().nativeElement.focus({ preventScroll: true });
  }

  /** A resposta: nas cores da paleta, com as cores dela, ou como referência. Os pontos são um passo do desfazer. */
  protected applyImport(): void {
    const q = this.importAsk();
    if (!q) return;
    this.closeImport();
    const w = this.w();
    const h = this.h();
    if (q.choice === 'referencia' && this.layered()) {
      void this.addReference(q.file);
      return;
    }
    if (q.choice === 'cores' && q.ownRows && q.ownInks) {
      const n = q.ownInks.length - 1;
      if (this.importIntoLayer()) {
        // as outras camadas passam para a cor mais perto da paleta nova; a imagem vem numa camada nova
        const from = drawingInks(this.palette(), this.colors());
        const to = q.ownInks;
        const layers = mapDots(this.stackNow(), (r) => convertRows(r, from, to));
        const groups = this.groupsAfter((r) => convertRows(r, from, to), n);
        this.addLayerWith(q.ownRows, `${q.name} numa camada nova, com as ${n} cores dela`, { ops: this.paletteOp((r) => convertRows(r, from, to)), layers, palette: 'propria', colors: q.ownColors, groups }, q.name);
        // (o desenho inteiro com as cores dela: os grupos ficam, vazios, para a pessoa encher de novo)
      } else this.change({ rows: q.ownRows, palette: 'propria', colors: q.ownColors, groups: this.groups().map((g) => ({ ...g, inks: [] })) }, `Imagem trazida para ${w} por ${h} pontos, com as ${n} cores dela`);
      return;
    }
    if (this.importIntoLayer()) this.addLayerWith(q.palRows, `${q.name} numa camada nova, nas cores da paleta`, {}, q.name);
    else this.change({ rows: q.palRows }, `Imagem trazida para ${w} por ${h} pontos, nas cores da paleta`);
  }

  /** As prévias de cada resposta, no tamanho da tela. */
  protected readonly importPreviews = computed(() => {
    const q = this.importAsk();
    if (!q) return null;
    const w = this.w();
    const h = this.h();
    return {
      paleta: { w, h, rows: q.palRows, palette: this.palette(), colors: this.colors() },
      cores: q.ownRows ? { w, h, rows: q.ownRows, palette: 'propria' as PaletteName, colors: q.ownColors } : null,
    };
  });

  // ===== o que a mesa desenha =====

  /** Os fios entre os pontos (os de dentro, sem a beirada), os que `keep` aceita pelo número deles. */
  protected readonly dotLines = computed(() => {
    const d = this.gridDrawn();
    return gridLines(this.w(), this.h(), (x) => !d?.wide || (x - d.g.x) % d.g.w !== 0, (y) => !d?.tall || (y - d.g.y) % d.g.h !== 0);
  });
  protected readonly majorLines = computed(() => {
    const d = this.gridDrawn();
    return d ? gridLines(this.w(), this.h(), (x) => d.wide && (x - d.g.x) % d.g.w === 0, (y) => d.tall && (y - d.g.y) % d.g.h === 0) : '';
  });
  /**
   * A grade que a mesa mostra: a da pixel art, ou a que está sendo escolhida na folha dela (mesmo com a grade escondida).
   * Só as linhas que deixam espaço entre si na tela (de longe, as de uma zona pequena virariam uma mancha).
   */
  private readonly gridDrawn = computed<{ g: PixelGrid; wide: boolean; tall: boolean } | null>(
    () => {
      const g = this.gridding() ? (this.gridTyped() ?? this.grade()) : this.gridOn() ? this.grade() : null;
      return g && { g, wide: g.w * this.zoom() >= GRID_ROOM, tall: g.h * this.zoom() >= GRID_ROOM };
    },
    { equal: (a, b) => a === b || (!!a && !!b && sameGrid(a.g, b.g) && a.wide === b.wide && a.tall === b.tall) },
  );
  /** A mira: os pontos que o toque pinta (o pincel, com a simetria). */
  protected readonly aim = computed(() => {
    const c = this.hover();
    const t = this.active();
    // (com a referência escolhida o papel move a foto: nada pinta)
    if (this.refLayer()) return [];
    if (!c || t === 'mao' || t === 'selecao' || t === 'varinha' || t === 'mover') return [];
    if (t === 'conta-gotas' || t === 'balde') return [c];
    return this.cover([c]);
  });
  /** Os pontos do pincel que o pontilhado pula: a mira os contorna, para o pincel não sumir debaixo do mouse. */
  protected readonly aimSkipped = computed(() => {
    const c = this.hover();
    if (!c || !this.dithering() || this.refLayer()) return [];
    return this.footprint([c]).filter((p) => !ditherKeeps(p, this.dither()));
  });
  /** O eixo da simetria, nas contas da folha. */
  protected readonly axes = computed(() => {
    const s = this.symmetry();
    return { v: s === 'lado' || s === 'ambas', h: s === 'cima' || s === 'ambas' };
  });

  /** Os números das réguas: a cada passo que cabe (1, 2, 4, 8 ou 16 pontos), conforme o zoom. */
  protected readonly rulerStep = computed(() => [1, 2, 4, 8, 16, 32, 64, 128, 256, 512].find((s) => s * this.zoom() >= 28) ?? 512);
  protected readonly rulerX = computed(() => ticks(this.w(), this.rulerStep()));
  protected readonly rulerY = computed(() => ticks(this.h(), this.rulerStep()));

  /** A cor debaixo do mouse, para a barra de estado (fora da folha, com o conta-gotas, o transparente que ele pega). */
  protected readonly under = computed(() => {
    const c = this.hover();
    if (!c) return this.offSheet() && this.active() === 'conta-gotas' ? { n: 0, color: this.inks()[0] } : null;
    const n = Math.max(0, inkIndex(this.flat()[c.y]?.[c.x] ?? '0'));
    return { n, color: this.inks()[n] };
  });

  /** O que os modificadores fazem na ferramenta de agora, na barra de estado. */
  protected readonly hint = computed(() => (this.zona() && this.zoned() ? 'Só na zona da grade · ' : '') + this.toolHint());
  private readonly toolHint = computed(() => {
    if (this.refLayer()) return 'Arraste para mover a referência · as alças mudam o tamanho · setas: um ponto · escolha uma ferramenta para voltar a desenhar';
    switch (this.active()) {
      case 'selecao':
        return 'Puxe para escolher · Shift: soma · Shift+Alt: tira · arraste de dentro para mover · as alças esticam (Shift: na proporção) · Esc: tira';
      case 'varinha':
        return 'Escolhe a mancha da cor · Shift: soma · Shift+Alt: tira';
      case 'mover':
        return 'Arraste o que está escolhido (ou tudo) · Ctrl ao começar: uma cópia · as alças esticam (Shift: na proporção) · setas: um ponto · Enter: assenta';
      case 'lapis':
        return (this.dithering() ? 'Pontilhado: um ponto sim, um não · ' : '') + 'Shift: reta desde o último ponto · Alt: conta-gotas · Espaço: arrastar a vista';
      case 'borracha':
        return (this.dithering() ? 'Apaga um ponto sim, um não' : 'Apaga para o transparente') + ' · Shift: reta desde o último ponto · Espaço: arrastar a vista';
      case 'balde':
        return this.contiguous() ? 'Pinta a mancha da mesma cor · o direito, com a cor do fundo' : 'Pinta toda a cor, em qualquer lugar · o direito, com a do fundo';
      case 'conta-gotas':
        return 'Esquerdo: a cor da frente · direito: a do fundo · fora da folha: o transparente';
      case 'linha':
        return 'Shift: deitada, em pé ou a 45° · Ctrl: do meio para fora · o direito, com a cor do fundo';
      case 'retangulo':
      case 'elipse':
        return 'Shift: quadrado e círculo · Ctrl: do meio para fora · U de novo: cheia ou só a beirada';
      default:
        return 'Arraste para mover a vista · a roda aproxima';
    }
  });

  /**
   * A prévia: o maior tamanho inteiro (1×, 2×, 3×…) que cabe em 112 pontos de tela, ou o que a pessoa puxou
   * (`previewZoom`).
   */
  protected readonly previewScale = computed(() => {
    const want = this.look().previaTam;
    return previewZoom(Math.max(this.w(), this.h()), want, want === null ? 0 : this.previewRoom());
  });

  /** O nome de um ponto da âncora, para quem não vê: "em cima, à esquerda", "no meio". */
  protected anchorName(a: Anchor): string {
    const v = ['em cima', 'no meio', 'embaixo'][a.y];
    const h = ['à esquerda', 'no meio', 'à direita'][a.x];
    return a.x === 1 && a.y === 1 ? 'No meio' : a.x === 1 ? cap(v) + ', no meio' : a.y === 1 ? 'No meio, ' + h : cap(v) + ', ' + h;
  }

  /** O nome da ferramenta de agora (a barra de estado sem o mouse em cima, e as dicas do painel). */
  /** O desenho da ferramenta de agora (a referência escolhida: o da imagem), ao lado do nome na fita das opções. */
  protected readonly toolIcon = computed(() => (this.refLayer() ? ICON.imagem : (this.TOOLS.find((t) => t.value === this.active())?.icon ?? ICON.editar)));
  protected readonly toolLabel = computed(() => (this.refLayer() ? 'Referência' : (this.TOOLS.find((t) => t.value === this.active())?.label ?? '')));
  /** As dicas da ferramenta, uma por linha. */
  protected readonly hintLines = computed(() => this.hint().split(' · ').map(cap));

  protected readonly label = computed(() => `Folha de ${this.w()} por ${this.h()} pontos. Setas andam; Enter pinta com a ${this.inkName(this.fg())}.`);
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Os bytes RGBA da imagem encolhida para `w` × `h`, pela metade a cada passo até chegar. */
function shrink(image: ImageBitmap, w: number, h: number): Uint8ClampedArray {
  let src: CanvasImageSource = image;
  let sw = image.width;
  let sh = image.height;
  while (sw / 2 >= w * 2 && sh / 2 >= h * 2) {
    const half = document.createElement('canvas');
    half.width = Math.round(sw / 2);
    half.height = Math.round(sh / 2);
    const ctx = half.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, half.width, half.height);
    [src, sw, sh] = [half, half.width, half.height];
  }
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

/** O maior pedaço esticado (o dobro da maior tela): passar disso só pinta fora da tela, e a conta pesaria a cada movimento. */
const STRETCH_MAX = STUDIO_SIDE * 2;

/** Até onde a folha é o SVG de sempre, e até onde cada mudança é contada por extenso a quem acompanha. */
const BIG_AREA = PIXEL_MAX * PIXEL_MAX;
const FOLLOW_AREA = 64 * 64;
/** O menor espaço entre duas linhas da grade, em pixels da tela. */
const GRID_ROOM = 8;
/** O que cada camada guardada é, para a frase. */
const KEPT_WHAT = { grupo: 'um grupo de camadas', ladrilhos: 'um tilemap', referencia: 'uma referência do Aseprite' } as const;

/** Um lado da tela do ateliê, entre 1 e o maior (o que não é número vira `fallback`). */
function studioSide(n: number, fallback: number): number {
  return Number.isFinite(n) && n >= 1 ? Math.min(STUDIO_SIDE, Math.round(n)) : fallback;
}

/** A caixa até o teto do esticar, presa no lado oposto ao da alça puxada. */
function capBox(b: Box, h: Handle): Box {
  const w = Math.min(b.w, STRETCH_MAX);
  const hh = Math.min(b.h, STRETCH_MAX);
  return { x: h.includes('w') ? b.x + b.w - w : b.x, y: h.includes('n') ? b.y + b.h - hh : b.y, w, h: hh };
}

function sameRows(a: readonly string[], b: readonly string[]): boolean {
  return a === b || (a.length === b.length && a.every((r, i) => r === b[i]));
}

function sameSnap(a: Snap, b: Snap): boolean {
  return (
    a.w === b.w &&
    a.h === b.h &&
    a.palette === b.palette &&
    a.current === b.current &&
    sameGrid(a.grade, b.grade) &&
    sameStack(a.layers, b.layers) &&
    JSON.stringify(a.colors) === JSON.stringify(b.colors) &&
    JSON.stringify(a.groups) === JSON.stringify(b.groups) &&
    // (virar um frame simétrico não muda o que se vê, mas vira os outros frames)
    JSON.stringify(a.ops) === JSON.stringify(b.ops)
  );
}

/** O mesmo desenho (sem ligar para a camada escolhida nem para o caminho até ele). */
function sameDrawing(a: Snap, b: Snap): boolean {
  return a.zona === b.zona && sameSnap({ ...a, current: '' }, { ...b, current: '' });
}

/** O ponteiro está numa peça por cima da mesa (a prévia, o aviso da animação), e não na mesa vazia? */
function overMesaPiece(e: Event): boolean {
  return !!(e.target as Element | null)?.closest?.('.previa-caixa, .aviso-animacao');
}

function gridLines(w: number, h: number, keepX: (x: number) => boolean, keepY: (y: number) => boolean): string {
  let d = '';
  for (let x = 1; x < w; x++) if (keepX(x)) d += `M${x} 0V${h}`;
  for (let y = 1; y < h; y++) if (keepY(y)) d += `M0 ${y}H${w}`;
  return d;
}

/** Os números de uma régua: 0, passo, 2 × passo… até o fim. */
function ticks(n: number, step: number): number[] {
  const out: number[] = [];
  for (let i = 0; i <= n; i += step) out.push(i);
  return out;
}
