// sem importar core/mural-config.ts nem core/pixel-gallery.ts: os dois chegam a core/folders.ts, que importa este
// (um ciclo de import só quebra na build de produção); o folder-looks.spec confere que as cópias batem

/**
 * O visual de uma pasta (PLANO-PASTAS-CUSTOMIZADAS.md): a cor do papel, um enfeite, até três adesivos (junto de
 * qualquer enfeite, seção 9) e a vista padrão do que está dentro. Mora na própria pasta (`NoteFolder.look`), só com o que foi
 * escolhido: a pasta de sempre (manilha, sem enfeite, a vista do grupo) não guarda nada.
 *
 * Funções puras, sem Angular. Quem grava é o `NoteFolders.customize` (core/note-folders.ts); quem desenha, o
 * `FolderCard` (ui/folder-card.ts), com o CSS de ui/_pasta-enfeites.scss.
 */

/** As cores de papel de pasta, na ordem da cartela. A manilha é a de sempre (não se guarda). */
export const FOLDER_COLORS = [
  { id: 'manilha', label: 'Manilha' },
  { id: 'kraft', label: 'Kraft' },
  { id: 'vermelho', label: 'Vermelho' },
  { id: 'laranja', label: 'Laranja' },
  { id: 'amarelo', label: 'Amarelo' },
  { id: 'verde', label: 'Verde' },
  { id: 'azul', label: 'Azul' },
  { id: 'lilas', label: 'Lilás' },
  { id: 'rosa', label: 'Rosa' },
  { id: 'cinza', label: 'Cinza' },
  { id: 'grafite', label: 'Grafite' },
] as const;
export type FolderColor = (typeof FOLDER_COLORS)[number]['id'];
/** A cor da pasta que não escolheu nenhuma. */
export const DEFAULT_FOLDER_COLOR: FolderColor = 'manilha';

/** Os enfeites, um por pasta, na ordem da cartela (os escolhidos no protótipo, prototipos/pastas-customizadas.html). */
export const FOLDER_DECORS = [
  { id: 'costura', label: 'Pontilhado' },
  { id: 'pesponto', label: 'Pesponto' },
  { id: 'gravado', label: 'Filete gravado' },
  { id: 'etiqueta', label: 'Etiqueta' },
  { id: 'faixas', label: 'Duas faixas' },
  { id: 'lombada', label: 'Lombada de pano' },
  { id: 'canto', label: 'Faixa no canto' },
  { id: 'cantoneiras', label: 'Cantoneiras' },
  { id: 'xadrez', label: 'Xadrez' },
  { id: 'bolinhas', label: 'Bolinhas' },
  { id: 'meia-lua', label: 'Meia-lua' },
  { id: 'picotada', label: 'Borda picotada' },
  { id: 'orelha', label: 'Canto dobrado' },
  { id: 'estrelas', label: 'Estrelinhas' },
] as const;
export type FolderDecor = (typeof FOLDER_DECORS)[number]['id'];

/** Os adesivos de vinil das cartolinas (core/decor-art.ts): os fofos e os gamer. */
export const FOLDER_STICKERS = [
  { id: 'coracao', label: 'Coração' },
  { id: 'carinha', label: 'Carinha' },
  { id: 'arcoiris', label: 'Arco-íris' },
  { id: 'raio', label: 'Raio' },
  { id: 'nuvem', label: 'Nuvem' },
  { id: 'gatinho', label: 'Gatinho' },
  { id: 'controle', label: 'Controle' },
  { id: 'cogumelo', label: 'Cogumelo' },
  { id: 'fantasma', label: 'Fantasminha' },
  { id: 'estrela', label: 'Estrela' },
  { id: 'dado', label: 'Dado' },
  { id: 'cartucho', label: 'Cartucho' },
] as const;
export type FolderSticker = (typeof FOLDER_STICKERS)[number]['id'];
/** Quantos adesivos cabem numa pasta (a frente tem 128 a 160px). */
export const MAX_FOLDER_STICKERS = 3;

/** As vistas das anotações (as de `GROUP_VIEWS`, core/mural-config.ts), da Wishlist e da galeria de pixel arts. */
export const NOTE_FOLDER_VIEWS = ['completa', 'inteira', 'simples', 'lista'] as const;
export const WISH_FOLDER_VIEWS = ['recortes', 'grade'] as const;
export const PIXEL_FOLDER_VIEWS = ['mostra', 'grade'] as const;

export interface FolderLook {
  /** Sem: a manilha. */
  color?: FolderColor;
  /** Sem: nenhum. */
  decor?: FolderDecor;
  /** Os adesivos colados (com qualquer enfeite, ou sem nenhum): de 1 a 3, na ordem em que foram colados, sem repetir. */
  stickers?: FolderSticker[];
  /** A vista padrão do que está dentro, uma das do grupo da pasta (`viewsOfGroup`). Sem: a do grupo. */
  view?: string;
  /**
   * A pasta conta as anotações pendentes de dentro (as não finalizadas) e diz quando todas estão finalizadas
   * (PLANO-PASTAS-PENDENTES.md). Só nas pastas das anotações (`countsPending`); sem: a conta de sempre.
   */
  pending?: true;
}

const colorIds = new Set<string>(FOLDER_COLORS.map((c) => c.id));
const decorIds = new Set<string>(FOLDER_DECORS.map((d) => d.id));
const stickerIds = new Set<string>(FOLDER_STICKERS.map((s) => s.id));

/** As vistas que uma pasta do grupo pode ter (pela chave do grupo, a de `NoteFolder.group`); vazia: nenhuma. */
export function viewsOfGroup(group: string): readonly string[] {
  if (group.startsWith('desejos:')) return WISH_FOLDER_VIEWS;
  // o grupo das pastas da galeria (`PIXEL_FOLDER_GROUP`, core/pixel-gallery.ts)
  if (group === 'galeria:pixel-arts') return PIXEL_FOLDER_VIEWS;
  // as mini-pastas dos templates do texto não são cards de pasta
  if (group.startsWith('templates:')) return [];
  return NOTE_FOLDER_VIEWS;
}

/** As pastas deste grupo podem contar as pendentes? Só as das anotações: na Wishlist e na galeria nada se finaliza. */
export function countsPending(group: string): boolean {
  return viewsOfGroup(group) === NOTE_FOLDER_VIEWS;
}

/**
 * O que veio guardado (ou da nuvem, ou do mural de outra pessoa): só o que este site conhece, sem os valores de
 * sempre (a manilha). Nada escolhido: undefined (a pasta fica sem `look`). O guardado antes da seção 9, quando os
 * adesivos eram um enfeite (`decor: 'adesivos'`), vira só os adesivos (um id fora do catálogo de enfeites).
 */
export function sanitizeFolderLook(raw: unknown, group: string): FolderLook | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const out: FolderLook = {};
  if (typeof r['color'] === 'string' && colorIds.has(r['color']) && r['color'] !== DEFAULT_FOLDER_COLOR) out.color = r['color'] as FolderColor;
  if (typeof r['decor'] === 'string' && decorIds.has(r['decor'])) out.decor = r['decor'] as FolderDecor;
  const list = Array.isArray(r['stickers']) ? r['stickers'] : [];
  const stickers = [...new Set(list.filter((s): s is FolderSticker => typeof s === 'string' && stickerIds.has(s)))].slice(0, MAX_FOLDER_STICKERS);
  // nenhum adesivo: o campo não é guardado
  if (stickers.length) out.stickers = stickers;
  if (typeof r['view'] === 'string' && viewsOfGroup(group).includes(r['view'])) out.view = r['view'];
  if (r['pending'] === true && countsPending(group)) out.pending = true;
  return Object.keys(out).length ? out : undefined;
}

/** O visual por inteiro, com os valores de sempre no lugar do que não foi escolhido (para desenhar e comparar). */
export function lookOf(look: FolderLook | undefined): Required<Pick<FolderLook, 'color'>> & FolderLook {
  return { ...look, color: look?.color ?? DEFAULT_FOLDER_COLOR };
}

/** Dois visuais iguais (o que não foi escolhido conta como o de sempre)? */
export function sameFolderLook(a: FolderLook | undefined, b: FolderLook | undefined): boolean {
  const x = lookOf(a);
  const y = lookOf(b);
  return x.color === y.color && x.decor === y.decor && x.view === y.view && !!x.pending === !!y.pending && (x.stickers ?? []).join() === (y.stickers ?? []).join();
}

/** Os campos do visual de uma pasta. */
export type FolderLookField = keyof FolderLook;

/**
 * Só o que se escolheu mudar no visual (PLANO-ESTETICA-EM-MASSA.md, 2); o campo que não vem fica como está em cada
 * pasta. Null no enfeite: nenhum; na vista: a do grupo. A lista vazia de adesivos tira todos. `pending` false: a
 * pasta para de contar as pendentes.
 */
export interface FolderLookPatch {
  color?: FolderColor;
  decor?: FolderDecor | null;
  stickers?: readonly FolderSticker[];
  view?: string | null;
  pending?: boolean;
}

/** O visual com a mudança por cima: só os campos dela mudam (quem grava saneia). */
export function patchFolderLook(look: FolderLook | undefined, patch: FolderLookPatch): FolderLook {
  const out: FolderLook = { ...look };
  if (patch.color !== undefined) out.color = patch.color;
  if (patch.decor !== undefined) {
    delete out.decor;
    if (patch.decor) out.decor = patch.decor;
  }
  if (patch.stickers !== undefined) {
    delete out.stickers;
    if (patch.stickers.length) out.stickers = [...patch.stickers];
  }
  if (patch.view !== undefined) {
    delete out.view;
    if (patch.view) out.view = patch.view;
  }
  if (patch.pending !== undefined) {
    delete out.pending;
    if (patch.pending) out.pending = true;
  }
  return out;
}

/** O valor de um campo do visual, para comparar (o que não foi escolhido conta como o de sempre). */
export function folderLookKey(look: FolderLook | undefined, field: FolderLookField): string {
  const l = lookOf(look);
  if (field === 'pending') return l.pending ? 'sim' : '';
  return field === 'stickers' ? (l.stickers ?? []).join() : (l[field] ?? '');
}

/**
 * O visual `now` com os campos que `set` mudou em `was` de volta ao de antes: só os que ainda estão como `set` os
 * deixou (o que outra pessoa ou outro aparelho mudou depois fica). O Desfazer de customizar.
 */
export function revertedFolderLook(now: FolderLook | undefined, set: FolderLook | undefined, was: FolderLook | undefined): FolderLook {
  const back: FolderLookPatch = {};
  const free = (f: FolderLookField) => folderLookKey(set, f) !== folderLookKey(was, f) && folderLookKey(now, f) === folderLookKey(set, f);
  if (free('color')) back.color = lookOf(was).color;
  if (free('decor')) back.decor = was?.decor ?? null;
  if (free('stickers')) back.stickers = was?.stickers ?? [];
  if (free('view')) back.view = was?.view ?? null;
  if (free('pending')) back.pending = !!was?.pending;
  return patchFolderLook(now, back);
}
