import { PASTA_ID_RE } from '../../../contrato/api-v1/notas';
import { DOC_INKS } from './aseprite/pixel-doc';
import { sanitizeTags } from './note-labels';
import { PixelArt, gridOf, hasInk, normalHex, readPixelArt, readPixelRef, writePixelArt, writePixelRef } from './pixel-art';
import { StoredLayer, flattenStored, plainStack, sanitizeLayers } from './pixel-layers';
import { WISH_NOTE_MAX, WISH_TAGS_MAX, cleanWishNote } from './review';
import { WidgetValues, parseWidgetLine, widgetDef, widgetLine } from './widgets';

/**
 * A galeria de pixel arts (PLANO-PIXEL-ARTS.md): as obras guardadas da conta, fora de qualquer mural. Cada obra
 * é o desenho do widget `{{pixel: …}}` (o endereço do arquivo dela e o jeito, PLANO-ASEPRITE.md; a de antes, o desenho
 * escrito por extenso), com um título, tags, uma pasta e uma descrição. Guardada neste navegador e no mural privado da nuvem (`pixelArts`), obra a obra:
 * vale a mudada por último, e a apagada fica apagada (`mergePixelGallery`, o modelo dos Gastos). Nunca no mural
 * público. Tudo aqui é puro.
 */

/** O tamanho do título, das tags e da descrição (os da Wishlist: a mesma folha e a mesma legenda). */
export const PIXEL_TITLE_MAX = 80;
export const PIXEL_TAGS_MAX = WISH_TAGS_MAX;
export const PIXEL_NOTE_MAX = WISH_NOTE_MAX;
/** Até quantas obras (cada uma pesa só o nome, as tags e o endereço do arquivo, que mora à parte). */
export const PIXEL_GALLERY_MAX = 3000;
/**
 * O peso que a galeria pode ter, em letras dos desenhos (o `art` e as camadas): com obras de até 256 × 256, umas
 * poucas muito picadas encheriam o armazenamento do navegador e o mural da nuvem antes das 500. Como o teto das
 * obras, só barra a obra nova.
 */
export const PIXEL_GALLERY_TEXT_MAX = 2_500_000;

/** O peso da obra, em letras do desenho e das camadas (ver `PIXEL_GALLERY_TEXT_MAX`). */
export function pieceWeight(p: Pick<PixelPiece, 'art' | 'layers'>): number {
  let n = 0;
  for (const a of p.art) n += a.length;
  for (const l of p.layers ?? []) n += l.rows?.length ?? 0;
  return n;
}

/**
 * O grupo das pastas da galeria, em `NotesConfig.folders` (as das Anotações, como a Wishlist): com os dois-pontos,
 * que a chave de um grupo das Anotações nunca tem do jeito que se escreve (um grupo "Pixel" seria `pixel`).
 */
export const PIXEL_FOLDER_GROUP = 'galeria:pixel-arts';
/**
 * A cor das tags da galeria mora nas cores das tags da Wishlist (`NotesConfig.wishTagColors`), com a chave
 * `'pixel|<tag>'`: um espaço próprio ao lado dos murais (nenhum mural se chama assim).
 */
export const PIXEL_TAG_SPACE = 'pixel';
/** O tamanho do que um desenho escrito pode ter (256 × 256 com letras, sem abreviar, cabe com folga). */
const ART_TEXT_MAX = 70_000;

/** A largura, a altura e os frames do arquivo de uma obra. */
export type PixelSize = [w: number, h: number, frames: number];

function cleanSize(raw: unknown): PixelSize | undefined {
  return Array.isArray(raw) && raw.length === 3 && raw.every((n) => Number.isInteger(n) && n > 0 && n <= 65_535) ? (raw as PixelSize) : undefined;
}

/** A obra já mora num arquivo? */
export function pieceSrc(p: Pick<PixelPiece, 'art'>): string | null {
  return readPixelRef(p.art)?.src ?? null;
}

export interface PixelPiece {
  id: string;
  /** O nome da obra; vazio, "Sem título". */
  title: string;
  /** O desenho: os parâmetros do widget `{{pixel: …}}`, sem a legenda (ver `writePixelArt`). Sempre com tinta. */
  art: string[];
  /** As tags, limpas e sem repetir; sem o campo, nenhuma. */
  tags?: string[];
  /** A pasta (o id, em `NotesConfig.folders`, grupo `PIXEL_FOLDER_GROUP`); sem o campo, a raiz. */
  folder?: string;
  /** A descrição: o texto das anotações (Markdown), até `PIXEL_NOTE_MAX` letras; sem o campo, nenhuma. */
  note?: string;
  /**
   * As camadas de onde o desenho saiu (core/pixel-layers.ts), de baixo para cima: o `art` é sempre o achatado delas.
   * Sem o campo, a obra tem uma camada só (o próprio `art`).
   */
  layers?: StoredLayer[];
  /** O tamanho do desenho e quantos frames o arquivo guarda (a ordem por tamanho e o rótulo, sem abrir o arquivo). */
  size?: PixelSize;
  createdAt: string;
  /** A última mudança (a junção fica com a mais nova). */
  at: string;
}

/** Até quantas paletas importadas ficam salvas na conta. */
export const PIXEL_PALETTES_MAX = 64;

/** Uma paleta importada pela conta: acompanha a pessoa em todos os aparelhos como se fosse do sistema. */
export interface SavedPalette {
  id: string;
  label: string;
  colors: string[];
  createdAt: string;
  at: string;
}

export interface PixelGalleryState {
  /** Na ordem de criação (a mesma em todo aparelho: as impressões batem). */
  pieces: PixelPiece[];
  /** As apagadas, pelo id, com a data (a apagada só volta mudada depois dela). */
  removed: Record<string, string>;
  /** As paletas importadas pela conta (omitido quando vazio, para manter a impressão de antes). */
  palettes?: SavedPalette[];
  /** As paletas removidas, pelo id, com a data (a removida só volta se reimportada depois). */
  removedPalettes?: Record<string, string>;
}

export const EMPTY_PIXEL_GALLERY: PixelGalleryState = { pieces: [], removed: {} };

/**
 * O que o editar muda numa obra; o resto (id, datas) fica. Com `layers` (mesmo `undefined`: volta a uma camada só),
 * as camadas mandam e o desenho do `art` sai delas; sem a chave, as de antes ficam se ainda dão o mesmo desenho.
 */
export type PixelPatch = Partial<Pick<PixelPiece, 'title' | 'art' | 'tags' | 'folder' | 'note' | 'layers' | 'size'>>;

const ID_RE = /^[\w-]{1,64}$/;

function isStamp(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v));
}

/**
 * O desenho escrito do jeito de sempre (a grade, os pontos abreviados, a paleta e o jeito só quando não são os
 * de sempre), sem a legenda. Null: não é desenho, ou não tem nenhum ponto.
 */
export function cleanArt(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || !raw.every((a) => typeof a === 'string')) return null;
  if (raw.reduce((n: number, a: string) => n + a.length, 0) > ART_TEXT_MAX) return null;
  const file = readPixelRef(raw as string[]);
  if (file) return writePixelRef(file.src, file.look);
  const art = readPixelArt(raw as string[]);
  if (!hasInk(art.rows)) return null;
  return writePixelArt({ ...art, caption: '' });
}

/**
 * A obra com as mudanças, limpa: o título curto, o desenho escrito do jeito de sempre, e cada campo opcional só
 * quando tem valor (nenhuma tag, a raiz e a descrição vazia saem). Null: o desenho não vale.
 */
export function withPixelPatch(p: PixelPiece, patch: PixelPatch): PixelPiece | null {
  const next = { ...p, ...patch };
  let art = patch.art ? cleanArt(patch.art) : next.art;
  if (!art) return null;
  let layers: StoredLayer[] | undefined;
  // a que mora num arquivo: as camadas estão nele
  if (readPixelRef(art)) layers = undefined;
  else if ('layers' in patch) {
    // as camadas mandam: o desenho do art é o achatado delas (com a grade, a paleta e o jeito do art)
    const drawn = readPixelArt(art);
    layers = (patch.layers && sanitizeLayers(patch.layers, drawn.w, drawn.h)) || undefined;
    if (layers) art = cleanArt(writePixelArt({ ...drawn, rows: flattenStored(layers, drawn.w, drawn.h), caption: '' }));
    if (!art) return null;
    // (a camada única de sempre deu o desenho e sai: a obra fica igual à de antes das camadas)
    if (layers && plainStack(layers)) layers = undefined;
    // (sem desenho novo, as de antes continuam batendo: só o desenho mudado pede a conferência)
  } else layers = p.layers && (patch.art ? agreeingLayers(p.layers, art) : p.layers);
  const { tags, folder, note, layers: _layers, size: _size, ...rest } = next;
  // o tamanho é o do arquivo: trocado o desenho, o de antes não vale mais
  const size = readPixelRef(art) ? cleanSize(patch.size ?? (patch.art && pieceSrc(p) !== pieceSrc({ art }) ? undefined : p.size)) : undefined;
  const cleanTags = sanitizeTags(tags ?? [], PIXEL_TAGS_MAX);
  const cleanNote = cleanWishNote(note);
  return {
    ...rest,
    title: cleanTitle(next.title),
    art,
    ...(cleanTags.length ? { tags: cleanTags } : {}),
    ...(typeof folder === 'string' && PASTA_ID_RE.test(folder) ? { folder } : {}),
    ...(cleanNote ? { note: cleanNote } : {}),
    ...(layers ? { layers } : {}),
    ...(size ? { size } : {}),
  };
}

/**
 * As camadas, na grade do desenho, se o achatado delas é o desenho; senão nada (o desenho manda, e a obra volta a
 * ter uma camada só). Assim o `art` e as camadas nunca discordam: mudar o desenho por fora delas (o Jeito da ficha
 * não muda os pontos; um aparelho antigo mudaria) não deixa camadas velhas penduradas.
 */
function agreeingLayers(raw: unknown, art: readonly string[]): StoredLayer[] | undefined {
  const drawn = readPixelArt(art);
  const layers = sanitizeLayers(raw, drawn.w, drawn.h);
  if (!layers || plainStack(layers)) return undefined;
  const flat = flattenStored(layers, drawn.w, drawn.h);
  const rows = gridOf(drawn.rows.join('/'), drawn.w, drawn.h);
  return flat.every((r, i) => r === rows[i]) ? layers : undefined;
}

/** O título como a pessoa escreveu (sem trocar a caixa), sem espaço sobrando, no máximo `PIXEL_TITLE_MAX` letras. */
function cleanTitle(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, PIXEL_TITLE_MAX).trim() : '';
}

/** Uma obra como foi guardada (ou veio da nuvem), conferida campo a campo; null se não serve. */
export function sanitizePixelPiece(raw: unknown): PixelPiece | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r['id'] === 'string' && ID_RE.test(r['id']) ? r['id'] : null;
  const art = cleanArt(r['art']);
  if (!id || !art || !isStamp(r['at'])) return null;
  const createdAt = isStamp(r['createdAt']) ? r['createdAt'] : r['at'];
  // (as camadas guardadas só ficam se dão o desenho guardado: a obra nunca some por causa delas)
  const size = cleanSize(r['size']);
  const layers = r['layers'] === undefined || readPixelRef(art) ? undefined : agreeingLayers(r['layers'], art);
  return withPixelPatch(
    { id, title: '', art, createdAt, at: r['at'], ...(layers ? { layers } : {}), ...(size ? { size } : {}) },
    { title: typeof r['title'] === 'string' ? r['title'] : '', tags: r['tags'] as string[], folder: r['folder'] as string, note: r['note'] as string },
  );
}

function newer(a: PixelPiece | undefined, b: PixelPiece): boolean {
  if (!a || b.at > a.at) return true;
  if (b.at < a.at) return false;
  // a mesma obra, já convertida para o arquivo num dos aparelhos (a conversão não muda a data): vale a convertida
  if (!pieceSrc(a) !== !pieceSrc(b)) return !!pieceSrc(b);
  return JSON.stringify(b) > JSON.stringify(a);
}

/** Uma paleta importada como foi guardada (ou veio da nuvem), conferida campo a campo; null se não serve. */
export function sanitizeSavedPalette(raw: unknown): SavedPalette | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r['id'] === 'string' && ID_RE.test(r['id']) ? r['id'] : null;
  if (!id || !Array.isArray(r['colors']) || !isStamp(r['at'])) return null;
  const colors = r['colors']
    .map((c) => (typeof c === 'string' ? normalHex(c) : null))
    .filter((c): c is string => !!c)
    .slice(0, DOC_INKS);
  if (!colors.length) return null;
  const label = typeof r['label'] === 'string' ? r['label'].replace(/\s+/g, ' ').trim().slice(0, 48).trim() : '';
  const createdAt = isStamp(r['createdAt']) ? r['createdAt'] : r['at'];
  return { id, label: label || 'Paleta importada', colors, createdAt, at: r['at'] };
}

function newerPalette(a: SavedPalette | undefined, b: SavedPalette): boolean {
  if (!a || b.at > a.at) return true;
  if (b.at < a.at) return false;
  return JSON.stringify(b) > JSON.stringify(a);
}

/** Na ordem de criação; no empate, pelo id (a mesma ordem em todo aparelho). */
function byCreation(a: { createdAt: string; id: string }, b: { createdAt: string; id: string }): number {
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Já conferidas, só em ordem e sem as apagadas (o que `sanitizePixelGallery` faria, sem refazer o desenho de cada
 * uma): o armazém passa por aqui a cada mudança, com a obra mudada já limpa. O teto (`PIXEL_GALLERY_MAX`) só barra
 * a obra nova: o Desfazer e a junção com outro aparelho nunca jogam fora uma obra que existe.
 */
export function orderedGallery(
  pieces: readonly PixelPiece[],
  removed: Readonly<Record<string, string>>,
  palettes: readonly SavedPalette[] = [],
  removedPalettes: Readonly<Record<string, string>> = {},
): PixelGalleryState {
  const live = pieces.filter((p) => !(removed[p.id] && removed[p.id] >= p.at));
  const livePalettes = palettes.filter((p) => !(removedPalettes[p.id] && removedPalettes[p.id] >= p.at));
  const cleanRemovedPalettes = { ...removedPalettes };
  return {
    pieces: [...live].sort(byCreation),
    removed: { ...removed },
    ...(livePalettes.length ? { palettes: [...livePalettes].sort(byCreation) } : {}),
    ...(Object.keys(cleanRemovedPalettes).length ? { removedPalettes: cleanRemovedPalettes } : {}),
  };
}

/** A galeria como foi guardada (ou veio da nuvem), conferida obra a obra e paleta a paleta. */
export function sanitizePixelGallery(raw: unknown): PixelGalleryState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { pieces: [], removed: {} };
  const r = raw as Record<string, unknown>;
  const removed: Record<string, string> = {};
  if (r['removed'] && typeof r['removed'] === 'object' && !Array.isArray(r['removed'])) {
    for (const [id, at] of Object.entries(r['removed'] as Record<string, unknown>)) if (ID_RE.test(id) && isStamp(at)) removed[id] = at;
  }
  const pieces = new Map<string, PixelPiece>();
  // (um teto de leitura bem acima do da galeria, só contra lixo: as de dois aparelhos juntadas passam do teto)
  for (const item of Array.isArray(r['pieces']) ? r['pieces'].slice(0, PIXEL_GALLERY_MAX * 4) : []) {
    const p = sanitizePixelPiece(item);
    if (p && newer(pieces.get(p.id), p)) pieces.set(p.id, p);
  }
  const removedPalettes: Record<string, string> = {};
  if (r['removedPalettes'] && typeof r['removedPalettes'] === 'object' && !Array.isArray(r['removedPalettes'])) {
    for (const [id, at] of Object.entries(r['removedPalettes'] as Record<string, unknown>)) if (ID_RE.test(id) && isStamp(at)) removedPalettes[id] = at;
  }
  const palettes = new Map<string, SavedPalette>();
  for (const item of Array.isArray(r['palettes']) ? r['palettes'].slice(0, PIXEL_PALETTES_MAX * 4) : []) {
    const p = sanitizeSavedPalette(item);
    if (p && newerPalette(palettes.get(p.id), p)) palettes.set(p.id, p);
  }
  return orderedGallery([...pieces.values()], removed, [...palettes.values()], removedPalettes);
}

/** A galeria de outro aparelho juntada à daqui: cada obra e paleta na versão mais nova, e a apagada fica apagada. */
export function mergePixelGallery(here: PixelGalleryState, there: PixelGalleryState): PixelGalleryState {
  const removed: Record<string, string> = { ...here.removed };
  for (const [id, at] of Object.entries(there.removed)) if (!removed[id] || at > removed[id]) removed[id] = at;
  const pieces = new Map<string, PixelPiece>();
  for (const p of [...here.pieces, ...there.pieces]) if (newer(pieces.get(p.id), p)) pieces.set(p.id, p);
  const removedPalettes: Record<string, string> = { ...(here.removedPalettes ?? {}) };
  for (const [id, at] of Object.entries(there.removedPalettes ?? {})) if (!removedPalettes[id] || at > removedPalettes[id]) removedPalettes[id] = at;
  const palettes = new Map<string, SavedPalette>();
  for (const p of [...(here.palettes ?? []), ...(there.palettes ?? [])]) if (newerPalette(palettes.get(p.id), p)) palettes.set(p.id, p);
  return orderedGallery([...pieces.values()], removed, [...palettes.values()], removedPalettes);
}

/** O que vai para a nuvem: null sem nenhuma obra, paleta nem apagada (o mural de antes da galeria fica com a mesma impressão). */
export function pixelGalleryToSync(state: PixelGalleryState): PixelGalleryState | null {
  return state.pieces.length || Object.keys(state.removed).length || (state.palettes?.length ?? 0) || Object.keys(state.removedPalettes ?? {}).length ? state : null;
}

/** O widget da pixel art: o ateliê e a ficha falam pelos valores dele (os mesmos da folha do widget). */
const PIXEL_WIDGET = widgetDef('pixel')!;

/** O desenho da obra nos valores do widget (os pontos, a grade, a paleta, as cores e o jeito), para o ateliê. */
export function artValues(art: readonly string[]): WidgetValues {
  return PIXEL_WIDGET.read(art);
}

/** O que a ficha põe no lugar dos pontos quando o desenho passa a morar num arquivo. */
export function srcValues(src: string): WidgetValues {
  return { pixels: src, width: '', height: '', palette: '', colors: '', groups: '' };
}

/** Os valores do widget de volta para o desenho guardado (sem a legenda); null sem nenhum ponto. */
export function valuesArt(values: WidgetValues): string[] | null {
  return cleanArt(PIXEL_WIDGET.write({ ...values, caption: '' }) ?? []);
}

/** O título como a obra o guarda (os espaços de sobra saem), para comparar o que a ficha tem com o guardado. */
export function pieceTitleOf(raw: string): string {
  return cleanTitle(raw);
}

/** O desenho da obra, lido uma vez por obra (a obra mudada é outro objeto, e a de antes sai sozinha). */
const arts = new WeakMap<PixelPiece, PixelArt>();
export function pixelArtOf(p: PixelPiece): PixelArt {
  let art = arts.get(p);
  if (!art) {
    art = readPixelArt(p.art);
    // (a do arquivo: o tamanho vem da obra; os pontos, de quem desenha, ver core/pixel-files.ts)
    if (art.src && p.size) art = { ...art, w: p.size[0], h: p.size[1] };
    arts.set(p, art);
  }
  return art;
}

/** O nome da obra para mostrar: o título, ou "Sem título". */
export function pieceTitle(p: Pick<PixelPiece, 'title'>): string {
  return p.title || 'Sem título';
}

/**
 * A pergunta antes de apagar obras da galeria (a fichinha de sempre, `Confirm.ask` de ui/confirm.ts), a mesma no
 * menu, na tira das marcadas e na ficha: o nome da obra (ou quantas) e o que sai junto. O Desfazer continua no
 * bilhete, depois. As cópias coladas como widget nas anotações são do texto delas e ficam.
 */
export function pixelRemovalAsk(pieces: readonly Pick<PixelPiece, 'title'>[]): { title: string; text: string; confirm: string; cancel: string } {
  const one = pieces.length === 1;
  return {
    title: one ? `Apagar “${pieceTitle(pieces[0])}”?` : `Apagar ${pieces.length} pixel arts?`,
    text: `${one ? 'Ela sai' : 'Elas saem'} da galeria com as camadas, as tags e a descrição. As cópias coladas como widget nas anotações continuam.`,
    confirm: one ? 'Apagar' : `Apagar as ${pieces.length}`,
    cancel: 'Deixar',
  };
}

/** A obra como widget, para colar numa anotação: o desenho com o título de legenda. */
export function pieceWidgetLine(p: PixelPiece): string {
  const art = pixelArtOf(p);
  if (art.src) return widgetLine('pixel', writePixelRef(art.src, art.look, p.title));
  return widgetLine('pixel', writePixelArt({ ...art, caption: p.title }) ?? p.art);
}

// ===== As pixel arts que moram nas anotações (PLANO-PIXEL-ARTS.md, 6) =====

/** Uma pixel art achada no texto de uma anotação (ou de uma resenha): o widget `{{pixel: …}}`. */
export interface FoundPixelArt {
  /** A anotação e a ordem do widget nela: o mesmo desenho duas vezes no texto são dois achados. */
  key: string;
  noteId: string;
  noteTitle: string;
  /** O desenho como a galeria guarda (sem a legenda). */
  art: string[];
  /** A legenda do widget: vira o nome da obra. */
  caption: string;
  /** Já tem uma obra com o mesmo desenho na galeria. */
  inGallery: boolean;
}

/**
 * Os widgets de pixel art de um texto, na ordem, fora dos blocos de código (lá é texto, não widget); também os de
 * dentro dos cartões (`> {{pixel: …}}`), que o texto mostra como widget.
 */
export function pixelArtsInText(text: string): { art: string[]; caption: string }[] {
  const out: { art: string[]; caption: string }[] = [];
  let fence: string | null = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/^(>\s?)+/, '').trim();
    const mark = /^(`{3,}|~{3,})/.exec(line)?.[1] ?? null;
    if (mark && (!fence || mark.startsWith(fence))) {
      fence = fence ? null : mark;
      continue;
    }
    if (fence) continue;
    const w = parseWidgetLine(line);
    if (w?.name !== 'pixel') continue;
    const art = cleanArt(w.args);
    if (art) out.push({ art, caption: readPixelArt(w.args).caption });
  }
  return out;
}

/** Todas as pixel arts das anotações, e quais já estão na galeria (pelo desenho, sem ligar para o nome). */
export function pixelArtsInNotes(notes: readonly { id: string; text: string; game: { name: string } }[], pieces: readonly PixelPiece[]): FoundPixelArt[] {
  const kept = new Set(pieces.map((p) => JSON.stringify(p.art)));
  const out: FoundPixelArt[] = [];
  for (const n of notes) {
    if (!n.text.includes('{{')) continue;
    pixelArtsInText(n.text).forEach((f, i) => out.push({ key: `${n.id}#${i}`, noteId: n.id, noteTitle: n.game.name, art: f.art, caption: f.caption, inGallery: kept.has(JSON.stringify(f.art)) }));
  }
  return out;
}
