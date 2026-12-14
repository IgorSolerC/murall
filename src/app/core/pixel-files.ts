import { DestroyRef, Injectable, WritableSignal, effect, inject, signal, untracked } from '@angular/core';
import { AseFile, AseProblem, asAseprite, fileGrid, headerOf, isAse, parseAse, withHeader, writeAse } from './aseprite/ase-file';
import { sameGrid } from './pixel-grid';
import { Raster, composeFrame } from './aseprite/compose';
import { layersOf } from './aseprite/ase-chunks';
import { MurallMeta, readMurall, withMurall } from './aseprite/murall-chunk';
import { PixelDoc, artDoc, docRaster, rasterArt, readDoc, writeDoc } from './aseprite/pixel-doc';
import { CloudAccount } from './cloud-account';
import { ImageStore } from './image-store';
import { ImageSync } from './image-sync';
import { localImageId, localImageUrl, localPixelId, localPixelUrl } from './images';
import { PixelArt, PixelLook, hasInk, readPixelArt } from './pixel-art';
import { Layer, StoredLayer, readLayers } from './pixel-layers';

/** Até onde o desenho vai por cor (o SVG de sempre); maior, ou com mais cores, vai como imagem (PLANO-ASEPRITE.md, A11). */
export const VECTOR_SIDE = 256;
export const VECTOR_COLORS = 256;

/** Quantos arquivos se abrem ao mesmo tempo (uma galeria de 300 não abre 300 juntos). */
const OPEN_AT_ONCE = 6;

/** O que se sabe do arquivo de uma pixel art, já aberto para mostrar. */
export interface PixelFileView {
  w: number;
  h: number;
  /** Quantos frames ele guarda (mais de um: uma animação) e quantas camadas. */
  frames: number;
  layers: number;
  art: Pick<PixelArt, 'w' | 'h' | 'rows' | 'palette' | 'colors' | 'image'>;
}

/** A pixel art que chegou de fora (um arquivo do computador), já guardada. */
export interface ImportedPixel {
  src: string;
  w: number;
  h: number;
  frames: number;
  look: PixelLook | null;
  title: string;
}

/**
 * Os arquivos das pixel arts (PLANO-ASEPRITE.md): abre os de `murall://pixel/ID` para mostrar, para o ateliê e para
 * baixar, e guarda os novos. O arquivo nunca muda (mudar o desenho faz outro, com outro id), então cada um se abre uma
 * vez por aba. Mora no armazém das imagens (core/image-store.ts) e sobe e desce como elas (core/image-sync.ts).
 */
@Injectable({ providedIn: 'root' })
export class PixelFiles {
  private readonly images = inject(ImageStore);
  private readonly sync = inject(ImageSync);
  private readonly account = inject(CloudAccount);

  /** Cada arquivo pedido: `undefined` chegando, null não está em lugar nenhum (ou não abre). */
  private readonly views = new Map<string, WritableSignal<PixelFileView | null | undefined>>();

  constructor() {
    // o que faltava é procurado de novo quando ele chega (só ele: com centenas chegando, todos se acordavam a cada um),
    // depois de uma rodada da sincronização e quando a conta entra ou sai
    inject(DestroyRef).onDestroy(this.images.onChange((id) => this.views.get(id)?.() === null && void this.load(id)));
    effect(() => {
      this.sync.round();
      // (uma conta de mentira, num teste, pode não ter o sinal)
      this.account.signedIn?.();
      untracked(() => {
        for (const [id, s] of this.views) if (s() === null) void this.load(id);
      });
    });
  }

  /** O arquivo aberto para mostrar (um sinal: quem lê num computed acorda quando ele chega). */
  view(src: string): PixelFileView | null | undefined {
    const id = localPixelId(src);
    if (!id) return null;
    let s = this.views.get(id);
    if (!s) {
      this.views.set(id, (s = signal<PixelFileView | null | undefined>(undefined)));
      void this.load(id);
    }
    return s();
  }

  /**
   * O desenho de uma pixel art para mostrar, escrita por extenso ou num arquivo. `undefined` enquanto o arquivo chega;
   * null, ele não está em lugar nenhum.
   */
  art(args: readonly string[]): PixelArt | null | undefined {
    const a = readPixelArt(args);
    if (!a.src) return a;
    const v = this.view(a.src);
    return v && { ...a, ...v.art };
  }

  /** O que já se sabe de um arquivo, sem ir buscar (o que acabou de ser guardado). */
  known(src: string): PixelFileView | null {
    return this.views.get(localPixelId(src) ?? '')?.() ?? null;
  }

  /** Sem conta, mas com nuvem: quem visita (o que falta não está à mostra, e não "a caminho"). */
  publicSide(): boolean {
    return !!this.sync.publicUrl('x');
  }

  /** Os arquivos que esperam a vez de abrir: poucos por vez, e a página respira entre eles. */
  private readonly opening: string[] = [];
  private working = 0;

  private async load(id: string): Promise<void> {
    if (!this.opening.includes(id)) this.opening.push(id);
    if (this.working >= OPEN_AT_ONCE) return;
    this.working++;
    try {
      for (let next = this.opening.shift(); next !== undefined; next = this.opening.shift()) await this.loadOne(next);
    } finally {
      this.working--;
    }
  }

  private async loadOne(id: string): Promise<void> {
    let next: PixelFileView | null = null;
    try {
      const file = await this.open(id);
      next = file && (await viewOf(file));
    } catch {
      // (um arquivo estragado: a peça diz que ele não abriu)
    }
    this.views.get(id)?.set(next);
  }

  /** Os bytes de um arquivo guardado (deste aparelho, ou da nuvem); null, não está em lugar nenhum. */
  async bytes(id: string): Promise<Uint8Array<ArrayBuffer> | null> {
    const blob = await this.sync.file(id).catch(() => null);
    return blob && new Uint8Array(await blob.arrayBuffer());
  }

  private async open(id: string): Promise<AseFile | null> {
    const bytes = await this.bytes(id);
    return bytes && parseAse(bytes);
  }

  /** O documento para o ateliê: o do arquivo, ou o desenho escrito (com as camadas de antes, se ele as tinha). Null: não chegou. */
  async doc(args: readonly string[], layers?: readonly Layer[]): Promise<PixelDoc | null> {
    const a = readPixelArt(args);
    if (!a.src) return artDoc(a, layers);
    const file = await this.open(localPixelId(a.src)!);
    if (!file) return null;
    await this.bringRefs(file);
    return readDoc(file);
  }

  /** O desenho em RGBA, um pixel por ponto (o PNG, a capa). Null: o arquivo não chegou. */
  async raster(args: readonly string[]): Promise<Raster | null> {
    const a = readPixelArt(args);
    if (!a.src) return docRaster(artDoc(a));
    const file = await this.open(localPixelId(a.src)!);
    return file && composeFrame(file);
  }

  /** Guarda o documento num arquivo novo. `id`: com este id (a conversão de antes). */
  async save(doc: PixelDoc, id?: string): Promise<{ src: string; w: number; h: number; frames: number }> {
    return this.keep(await writeDoc(doc), id);
  }

  private async keep(from: AseFile, id?: string): Promise<{ src: string; w: number; h: number; frames: number }> {
    // as imagens de referência vão dentro do arquivo: assim elas não dependem de a nuvem guardar cada uma, e chegam a
    // quem abre a pixel art de outra pessoa numa compartilhada
    const file = withMurall(from, { ...readMurall(from), ...(await this.withImages(from)) });
    const { width: w, height: h } = headerOf(file.header);
    const stored = await this.images.addFile(writeAse(file) as Uint8Array<ArrayBuffer>, w, h, id);
    // o que acabou de ser guardado já se mostra, sem voltar ao banco
    const view = await viewOf(file).catch(() => null);
    if (view) {
      const s = this.views.get(stored.id);
      if (s) s.set(view);
      else this.views.set(stored.id, signal<PixelFileView | null | undefined>(view));
    }
    return { src: localPixelUrl(stored.id), w, h, frames: file.frames.length };
  }

  /**
   * Um arquivo do computador (.aseprite, .ase ou .pxmurall) guardado como pixel art, com tudo o que ele tem. As imagens
   * de referência que o .pxmurall traz dentro ficam guardadas como suas. Lança (`AseProblem`) o que não abre.
   */
  async import(bytes: Uint8Array): Promise<ImportedPixel> {
    const file = parseAse(bytes);
    // abre antes de guardar: um arquivo estragado por dentro não vira uma obra que nunca aparece
    await composeFrame(file).catch((e: unknown) => {
      throw e instanceof AseProblem ? e : new AseProblem('O arquivo está estragado por dentro: uma camada não abre.');
    });
    const { title, look, refs, ...meta } = readMurall(file);
    const kept: NonNullable<typeof refs> = [];
    for (const r of refs ?? []) {
      const { data, ...ref } = r;
      if (!data) {
        // (sem a imagem dentro, só serve a que já está aqui)
        if (await this.images.get(localImageId(r.ref.src) ?? '')) kept.push(ref);
        continue;
      }
      try {
        const blob = new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/webp' });
        const img = await this.images.add(blob);
        kept.push({ ...ref, ref: { ...ref.ref, src: localImageUrl(img.id) } });
      } catch {
        // a referência que não abre fica de fora; o desenho vem inteiro
      }
    }
    // (guardado, ele vira um arquivo daqui: a grade de 16 × 16 do Aseprite ganha a marca de que é mesmo essa)
    const { w, h } = fileGrid(file.header, !!meta.grade);
    const made = await this.keep(withMurall(file, { ...meta, ...(kept.length ? { refs: kept } : {}), ...(w === 16 && h === 16 ? { grade: true as const } : {}) }));
    return { ...made, look: look ?? null, title: title ?? '' };
  }

  /** Um arquivo (solto, colado ou escolhido) guardado; null, ele não é uma pixel art. Lança o que não abre. */
  async take(file: Blob): Promise<ImportedPixel | null> {
    if (!(await isPixelFile(file))) return null;
    return this.import(new Uint8Array(await file.arrayBuffer()));
  }

  /** O arquivo da pixel art; a escrita por extenso vira um na hora. Null: não chegou. */
  private async fileOf(args: readonly string[], stored?: readonly StoredLayer[]): Promise<AseFile | null> {
    const a = readPixelArt(args);
    if (a.src) return this.open(localPixelId(a.src)!);
    return writeDoc(artDoc(a, readLayers(stored, a)));
  }

  /** O `.aseprite` para baixar: só o que o Aseprite conhece. */
  async aseprite(args: readonly string[], stored?: readonly StoredLayer[]): Promise<Blob | null> {
    const file = await this.fileOf(args, stored);
    return file && new Blob([asAseprite(shownGrid(file)) as Uint8Array<ArrayBuffer>], { type: 'application/x-aseprite' });
  }

  /** O `.pxmurall` para baixar: o arquivo inteiro, com o jeito, o nome e as imagens de referência dentro. */
  async pxmurall(args: readonly string[], title: string, stored?: readonly StoredLayer[]): Promise<Blob | null> {
    const file = await this.fileOf(args, stored);
    if (!file) return null;
    return new Blob([(await this.packed(file, readPixelArt(args).look, title)) as Uint8Array<ArrayBuffer>], { type: 'application/x-pxmurall' });
  }

  /** O documento do ateliê nos dois formatos, sem guardar nada. */
  async docFile(doc: PixelDoc, kind: 'aseprite' | 'pxmurall', title: string): Promise<Blob> {
    const file = await writeDoc(doc);
    const bytes = kind === 'aseprite' ? asAseprite(file) : await this.packed(file, 'pixel', title);
    return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/x-' + kind });
  }

  /** As referências do arquivo que não estão neste aparelho, repostas a partir dele (só para mostrar: não sobem). */
  private async bringRefs(file: AseFile): Promise<void> {
    for (const r of readMurall(file).refs ?? []) {
      const id = localImageId(r.ref.src);
      if (!id || !r.data || (await this.images.get(id))) continue;
      try {
        const bytes = Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: bytes[0] === 0xff ? 'image/jpeg' : bytes[0] === 0x89 ? 'image/png' : 'image/webp' });
        await this.images.fromCloud(id, blob, Math.round(r.ref.w), Math.round(r.ref.h), true);
      } catch {
        // a que não abre fica sem a foto; o desenho não depende dela
      }
    }
  }

  private async packed(file: AseFile, look: PixelLook, title: string): Promise<Uint8Array> {
    const { refs = [] } = await this.withImages(file);
    const meta = readMurall(file);
    return writeAse(withMurall(file, { ...meta, ...(refs.length ? { refs } : {}), ...(look !== 'pixel' ? { look } : {}), ...(title ? { title } : {}) }));
  }

  /** As referências do arquivo com a imagem de cada uma dentro. */
  private async withImages(file: AseFile): Promise<Pick<MurallMeta, 'refs'>> {
    const meta = readMurall(file);
    const refs = await Promise.all(
      (meta.refs ?? []).map(async (r) => {
        if (r.data) return r;
        const blob = await this.sync.file(localImageId(r.ref.src) ?? '').catch(() => null);
        if (!blob) return r;
        const b = new Uint8Array(await blob.arrayBuffer());
        let text = '';
        for (let i = 0; i < b.length; i += 0x8000) text += String.fromCharCode(...b.subarray(i, i + 0x8000));
        return { ...r, data: btoa(text) };
      }),
    );
    return refs.length ? { refs } : {};
  }
}

/** O arquivo aberto para mostrar: o desenho por cor quando ele é pequeno, a imagem quando é grande. */
async function viewOf(file: AseFile): Promise<PixelFileView> {
  const raster = await composeFrame(file);
  const { w, h } = raster;
  const small = w <= VECTOR_SIDE && h <= VECTOR_SIDE ? rasterArt(raster, VECTOR_COLORS) : null;
  const art = small ?? { w, h, rows: [], palette: 'propria' as const, colors: {}, image: (await rasterUrl(raster)) ?? undefined };
  return { w, h, frames: file.frames.length, layers: layersOf(file).filter((l) => l.type !== 1).length, art };
}

export function rasterCanvas(r: Raster): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = r.w;
  canvas.height = r.h;
  canvas.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(r.px.buffer as ArrayBuffer, r.px.byteOffset, r.px.length * 4), r.w, r.h), 0, 0);
  return canvas;
}

/** A imagem, um pixel por ponto, num endereço desta aba (PNG: nada borra). */
async function rasterUrl(r: Raster): Promise<string | null> {
  const blob = await new Promise<Blob | null>((resolve) => rasterCanvas(r).toBlob(resolve, 'image/png'));
  return blob && URL.createObjectURL(blob);
}

/** O desenho tem alguma coisa à mostra (os pontos, ou a imagem de um grande)? */
export function artShows(a: Pick<PixelArt, 'rows' | 'image'>): boolean {
  return !!a.image || hasInk(a.rows);
}

/** O arquivo é da família do Aseprite (pelo número mágico, e não pelo nome)? */
export async function isPixelFile(file: Blob): Promise<boolean> {
  return isAse(new Uint8Array(await file.slice(0, 128).arrayBuffer()));
}


/**
 * O arquivo com a grade que o Murall mostra escrita no cabeçalho, para o Aseprite abrir com a mesma (PLANO-ATELIE-ASEPRITE.md,
 * rodada G). Os de antes da grade diziam 16 × 16 sem ninguém ter escolhido, e aqui mostram a de 8; o que já diz a mesma
 * fica com os bytes como vieram.
 */
function shownGrid(file: AseFile): AseFile {
  const g = fileGrid(file.header, !!readMurall(file).grade);
  if (sameGrid(fileGrid(file.header, true), g)) return file;
  return { ...file, header: withHeader(file.header, { gridX: g.x, gridY: g.y, gridW: g.w, gridH: g.h }) };
}
