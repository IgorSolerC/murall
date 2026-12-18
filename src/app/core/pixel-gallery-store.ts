import { SyncSoon } from './sync-soon';
import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { PixelFiles } from './pixel-files';
import { DOC_INKS } from './aseprite/pixel-doc';
import { normalHex, readPixelRef } from './pixel-art';
import {
  PixelGalleryState,
  PixelPatch,
  PixelPiece,
  PixelSize,
  PIXEL_GALLERY_MAX,
  PIXEL_GALLERY_TEXT_MAX,
  PIXEL_PALETTES_MAX,
  SavedPalette,
  mergePixelGallery,
  orderedGallery,
  pieceWeight,
  sanitizePixelGallery,
  withPixelPatch,
} from './pixel-gallery';
import { IMPORTED_PALETTES_KEY, readImportedPalettes } from './pixel-palette-import';
import { stampAfter } from './dates';
import { newId } from './review';
import { keepsUnknown, onOtherTab, writeJson } from './storage';
import { fromOtherTab } from './tab-join';

/** As obras deste navegador (saem na limpeza do logout pelo prefixo, e com "Apagar o save"). */
export const PIXEL_GALLERY_KEY = 'meu-mural:pixel-arts:v1';

function read(): PixelGalleryState {
  try {
    return sanitizePixelGallery(JSON.parse(localStorage.getItem(PIXEL_GALLERY_KEY) ?? 'null'));
  } catch {
    return sanitizePixelGallery(null);
  }
}

/**
 * A galeria de pixel arts (PLANO-PIXEL-ARTS.md; ver core/pixel-gallery.ts): guardada neste navegador e, com conta,
 * no mural privado da nuvem (`pixelArts`, juntada obra a obra, ver core/cloud-sync.ts). Cada mudança que alguém
 * pode querer desfazer devolve como desfazer (a obra volta como era, mais nova que a mudança desfeita).
 */
@Injectable({ providedIn: 'root' })
export class PixelGallery {
  private readonly soon = inject(SyncSoon);
  readonly state = signal<PixelGalleryState>(read());
  readonly pieces = computed(() => this.state().pieces);
  readonly count = computed(() => this.pieces().length);
  /** As paletas importadas da conta (mais recente primeiro), sincronizadas na nuvem. */
  readonly palettes = computed(() => [...(this.state().palettes ?? [])].reverse());
  /** Quando a galeria mudou aqui (para a sincronização enviar). */
  readonly changedAt = signal(0);
  /** O topo (ou o N) pediu uma obra nova: a página abre a ficha. */
  readonly compose = signal(0);

  /**
   * O navegador não deixou guardar a última gravação (sem espaço): as obras valem até recarregar (e, com conta, vão
   * para a nuvem do mesmo jeito). A fila de imagens diz isso no aviso do fim.
   */
  readonly unsaved = signal(false);
  private readonly files = inject(PixelFiles);

  /** O tamanho do arquivo, quando o desenho mudou e o arquivo já está aberto aqui (acabou de ser guardado). */
  private sized<T extends PixelPatch>(patch: T): T {
    const src = patch.art && !patch.size && readPixelRef(patch.art)?.src;
    const v = src ? untracked(() => this.files.known(src)) : null;
    return v ? { ...patch, size: [v.w, v.h, v.frames] } : patch;
  }

  /**
   * As obras de antes convertidas para o arquivo delas (core/pixel-upgrade.ts): só o desenho muda de lugar, e a data
   * fica, porque ninguém mexeu na obra. A que mudou no meio da conversão fica para a próxima vez.
   */
  convert(list: readonly { from: PixelPiece; art: string[]; size: PixelSize }[]): void {
    const by = new Map(list.map((c) => [c.from.id, c]));
    const st = this.state();
    let changed = false;
    const pieces = st.pieces.map((p) => {
      const c = by.get(p.id);
      if (!c || c.from !== p) return p;
      const next = withPixelPatch(p, { art: c.art, size: c.size });
      if (!next) return p;
      changed = true;
      return next;
    });
    if (changed) this.set(orderedGallery(pieces, st.removed, st.palettes, st.removedPalettes));
  }

  constructor() {
    effect(() => {
      const state = this.state();
      untracked(() => this.persist(state));
    });
    // outra aba mexeu na galeria: esta acompanha, sem gravar a de antes por cima
    // numa aba velha, o que outra build pôs e esta não conhece fica (ver core/keep-unknown.ts)
    keepsUnknown(PIXEL_GALLERY_KEY, sanitizePixelGallery);
    inject(DestroyRef).onDestroy(onOtherTab(PIXEL_GALLERY_KEY, (before) => this.state.set(fromOtherTab(PIXEL_GALLERY_KEY, before, this.state(), read, sanitizePixelGallery))));
    this.migrateLegacyPalettes();
  }

  /** Traz paletas importadas que ficaram no armazenamento antigo deste aparelho para a conta sincronizada. */
  private migrateLegacyPalettes(): void {
    const legacy = readImportedPalettes();
    if (!legacy.length) return;
    for (const p of [...legacy].reverse()) this.savePalette({ label: p.label, colors: p.colors });
    try {
      localStorage.removeItem(IMPORTED_PALETTES_KEY);
    } catch {
      // ignore
    }
  }

  /**
   * Grava a galeria agora (o effect grava sozinho; quem precisa saber já se deu certo, como o aviso do fim da fila de
   * imagens, chama direto). False: o navegador não deixou (ver `unsaved`).
   */
  persist(state = this.state()): boolean {
    const ok = writeJson(PIXEL_GALLERY_KEY, state);
    this.unsaved.set(!ok);
    return ok;
  }

  ask(): void {
    this.compose.update((n) => n + 1);
  }

  /** As obras pelo id (as páginas procuram muitas de uma vez: as marcadas, o menu, as pastas). */
  private readonly byId = computed(() => new Map(this.pieces().map((p) => [p.id, p])));

  get(id: string): PixelPiece | undefined {
    return this.byId().get(id);
  }

  /** O peso da galeria, em letras dos desenhos (ver `PIXEL_GALLERY_TEXT_MAX`). */
  readonly weight = computed(() => this.pieces().reduce((n, p) => n + pieceWeight(p), 0));

  /** Cabe mais uma obra? */
  readonly full = computed(() => this.count() >= PIXEL_GALLERY_MAX || this.weight() >= PIXEL_GALLERY_TEXT_MAX);

  /** Uma obra nova com o desenho e os campos (null: o desenho não vale, ou a galeria está cheia, de obras ou de peso). */
  create(fields: PixelPatch & Pick<PixelPiece, 'art'>): PixelPiece | null {
    return this.createMany([fields])[0];
  }

  /**
   * Várias obras novas numa gravação só (a fila de imagens do computador traz um lote de cada vez), na ordem da
   * lista: cada uma criada um milésimo depois da anterior (a última agora), para a ordem de criação ser a da lista em
   * todo aparelho.
   * Cada posição da resposta é a obra feita, ou null (o desenho não vale, ou a galeria encheu, de obras ou de peso).
   */
  createMany(list: readonly (PixelPatch & Pick<PixelPiece, 'art'>)[]): (PixelPiece | null)[] {
    let count = this.count();
    let weight = this.weight();
    const base = Date.now();
    const made: PixelPiece[] = [];
    const out = list.map((fields, i) => {
      if (count >= PIXEL_GALLERY_MAX || weight >= PIXEL_GALLERY_TEXT_MAX) return null;
      const now = new Date(base - (list.length - 1 - i)).toISOString();
      const piece = withPixelPatch({ id: newId(), title: '', art: [], createdAt: now, at: now }, this.sized(fields));
      if (!piece || weight + pieceWeight(piece) > PIXEL_GALLERY_TEXT_MAX) return null;
      count++;
      weight += pieceWeight(piece);
      made.push(piece);
      return piece;
    });
    if (made.length) this.put(made);
    return out;
  }

  /**
   * Muda a obra (só o que vem em `patch`) e devolve como desfazer: os campos mudados voltam como eram, se ninguém
   * os mudou de novo no meio. Null: nada mudou (ou a obra não existe, ou o desenho não vale).
   */
  update(id: string, patch: PixelPatch): (() => void) | null {
    return this.updateMany([{ id, patch }]);
  }


  /**
   * Muda várias obras numa gravação só (a folha das marcadas) e devolve como desfazer: em cada uma, os campos que
   * mudaram voltam como eram, onde ninguém os mudou de novo no meio. Null: nada mudou.
   */
  updateMany(list: readonly { id: string; patch: PixelPatch }[]): (() => void) | null {
    const changed: { before: PixelPiece; after: PixelPiece }[] = [];
    for (const { id, patch } of list) {
      const before = this.get(id);
      const after = before && withPixelPatch(before, this.sized(patch));
      if (before && after && JSON.stringify(after) !== JSON.stringify(before)) changed.push({ before, after });
    }
    if (!changed.length) return null;
    this.put(changed.map((c) => c.after));
    const keys = ['title', 'art', 'tags', 'folder', 'note', 'layers', 'size'] as const;
    const stamped = new Map(changed.map((c) => [c.before.id, this.get(c.before.id)!]));
    return () => {
      const back: PixelPiece[] = [];
      for (const { before } of changed) {
        const after = stamped.get(before.id)!;
        const now = this.get(before.id);
        if (!now) continue;
        const patch: PixelPatch = {};
        for (const k of keys) {
          if (JSON.stringify(after[k]) !== JSON.stringify(before[k]) && JSON.stringify(now[k]) === JSON.stringify(after[k])) (patch as Record<string, unknown>)[k] = before[k] ?? (k === 'tags' ? [] : k === 'title' ? '' : undefined);
        }
        const next = Object.keys(patch).length ? withPixelPatch(now, patch) : null;
        if (next) back.push(next);
      }
      if (back.length) this.put(back);
    };
  }

  /** Guarda as obras numa pasta (null: a raiz), cada uma com data nova. */
  move(ids: readonly string[], folder: string | null): void {
    const want = new Set(ids);
    const changed = this.pieces()
      .filter((p) => want.has(p.id) && (p.folder ?? null) !== folder)
      .map((p) => withPixelPatch(p, { folder: folder ?? undefined }) ?? p);
    if (changed.length) this.put(changed);
  }

  /** Apaga as obras; devolve as apagadas, como eram (para o Desfazer, `restore`). */
  remove(ids: readonly string[]): PixelPiece[] {
    const st = this.state();
    const want = new Set(ids);
    const gone = st.pieces.filter((p) => want.has(p.id));
    if (!gone.length) return [];
    const removed = { ...st.removed };
    // depois da última mudança de cada uma, mesmo vinda de um aparelho com o relógio adiantado: senão ela volta na junção
    for (const p of gone) removed[p.id] = stampAfter(p.at);
    this.set(orderedGallery(st.pieces.filter((p) => !want.has(p.id)), removed, st.palettes, st.removedPalettes));
    // apagar muitas sobe logo, sem esperar os segundos de costume
    if (gone.length >= 5) this.soon.ask();
    return gone;
  }

  /** Desfazer: as obras voltam como eram, mais novas que a lápide (e que a mudança desfeita). */
  restore(list: readonly PixelPiece[]): void {
    if (!list.length) return;
    const st = this.state();
    const removed = { ...st.removed };
    for (const p of list) delete removed[p.id];
    const back = new Set(list.map((p) => p.id));
    const pieces = st.pieces.filter((p) => !back.has(p.id));
    for (const p of list) pieces.push({ ...p, at: stampAfter(st.removed[p.id] ?? this.get(p.id)?.at ?? p.at) });
    this.set(orderedGallery(pieces, removed, st.palettes, st.removedPalettes));
  }

  /** A galeria que veio de outro aparelho, juntada à daqui. */
  merge(remote: PixelGalleryState): void {
    const next = mergePixelGallery(this.state(), remote);
    if (JSON.stringify(next) !== JSON.stringify(this.state())) this.state.set(next);
  }

  /** Grava as obras (novas, ou no lugar das de mesmo id), cada uma mais nova que antes. */
  private put(list: readonly PixelPiece[]): void {
    const st = this.state();
    const by = new Map(st.pieces.map((p) => [p.id, p]));
    const removed = { ...st.removed };
    for (const p of list) {
      by.set(p.id, { ...p, at: stampAfter(by.get(p.id)?.at ?? removed[p.id]) });
      delete removed[p.id];
    }
    this.set(orderedGallery([...by.values()], removed, st.palettes, st.removedPalettes));
  }

  /** Guarda uma paleta importada na conta (sincroniza na nuvem e aparece sempre como paleta recomendada). */
  savePalette(parsed: { label: string; colors: readonly string[] }): SavedPalette {
    const colors = parsed.colors
      .map((c) => normalHex(c))
      .filter((c): c is string => !!c)
      .slice(0, DOC_INKS);
    const label = parsed.label.replace(/\s+/g, ' ').trim().slice(0, 48).trim() || 'Paleta importada';
    const st = this.state();
    const list = [...(st.palettes ?? [])];
    const removedPalettes = { ...(st.removedPalettes ?? {}) };
    const same = list.find((p) => p.label.toLowerCase() === label.toLowerCase() && p.colors.length === colors.length && p.colors.every((c, i) => c === colors[i]));
    const now = stampAfter(same?.at);
    const item: SavedPalette = same ? { ...same, label, colors, at: now } : { id: newId(), label, colors, createdAt: now, at: now };
    delete removedPalettes[item.id];
    const rest = list.filter((p) => p.id !== item.id);
    const next = [...rest, item].slice(-PIXEL_PALETTES_MAX);
    this.set(orderedGallery(st.pieces, st.removed, next, removedPalettes));
    this.soon.ask();
    return item;
  }

  /** Remove uma paleta importada da conta (e dos outros aparelhos na sincronização). */
  removePalette(id: string): void {
    const st = this.state();
    const gone = (st.palettes ?? []).find((p) => p.id === id);
    if (!gone) return;
    const removedPalettes = { ...(st.removedPalettes ?? {}), [id]: stampAfter(gone.at) };
    const next = (st.palettes ?? []).filter((p) => p.id !== id);
    this.set(orderedGallery(st.pieces, st.removed, next, removedPalettes));
    this.soon.ask();
  }

  private set(state: PixelGalleryState): void {
    this.state.set(state);
    this.changedAt.set(Date.now());
  }
}
