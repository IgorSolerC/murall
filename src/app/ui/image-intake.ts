import { DestroyRef, inject } from '@angular/core';
import { AseProblem } from '../core/aseprite/ase-file';
import { ImageStore } from '../core/image-store';
import { ImageProblem, hasTransparency, isPixelName } from '../core/images';
import { ImportQueue, LeftFile, LoteLanded, QueueRead } from '../core/import-queue';
import { LeftOut } from '../core/left-out';
import { PixelFiles } from '../core/pixel-files';
import type { LeftWhy } from './left-sheet';
import { QueueProgress } from './queue-progress';
import { Toasts } from './toast';

/** Uma imagem do computador já guardada neste aparelho (ou uma pixel art, com o endereço do arquivo dela). */
export type StoredPicture = { kind: 'imagem'; id: string; w: number; h: number; alpha: boolean } | { kind: 'pixel'; src: string; frames: number; look: string | null };

/** Onde as imagens de uma leva entram. */
export interface PictureSpot {
  /** Põe as de um lote no lugar; devolve quantas couberam. */
  land(pictures: readonly StoredPicture[]): number;
  /** Como o aviso fala do lugar: "no canvas", "no texto". */
  where: string;
  /** Tira de volta as desta leva (o Desfazer do aviso); sem ele, o aviso não tem Desfazer. */
  undo?: () => void;
}

/** Os motivos de uma imagem não entrar, na ordem em que o "Ver quais" mostra. */
export const IMAGE_LEFT: readonly LeftWhy[] = [
  { why: 'nao-imagem', title: 'Não são imagens', text: 'Aqui entram imagens (PNG, JPG, WebP, GIF) e pixel arts (.aseprite, .ase, .pxmurall).' },
  { why: 'nao-abriu', title: 'Não abriram', text: 'O navegador não conseguiu abrir o arquivo: ele pode estar quebrado, ou ser de outro tipo com o nome trocado.' },
  { why: 'cheia', title: 'Não couberam', text: 'O lugar chegou ao máximo que aceita.' },
  { why: 'parou', title: 'Não vieram: você parou', text: 'Ficaram na fila quando você tocou em Parar. Traga de novo para continuar.' },
  { why: 'saiu', title: 'Não vieram: você saiu', text: 'Ficaram na fila quando a tela fechou. Abra de novo e traga as que faltaram.' },
];

/** Quantas entram de cada vez (aparecem aos poucos, sem um passo por imagem). */
const LOTE = 6;

/** O aviso do fim: quantas entraram, onde, e quantas ficaram de fora. */
export function intakeText(made: number, where: string, left: number): string {
  const out = left ? (left === 1 ? ' (1 ficou de fora)' : ` (${left} ficaram de fora)`) : '';
  if (!made) return `Nenhuma imagem entrou${out}.`;
  return `${made === 1 ? '1 imagem entrou' : `${made} imagens entraram`} ${where}${out}.`;
}

/**
 * Trazer imagens do computador para onde elas se guardam no texto ou no canvas (PLANO-GRANDES-VOLUMES.md): a fila da
 * galeria (core/import-queue.ts) com o bilhete de andamento, o Parar, o "Ver quais" e o Desfazer. Uma imagem só entra
 * calada, como sempre. Para criar num construtor (usa o `inject`); a tela que fecha para a fila.
 */
export class ImageIntake {
  private readonly images = inject(ImageStore);
  private readonly pixelFiles = inject(PixelFiles);
  private readonly toasts = inject(Toasts);
  private readonly leftOut = inject(LeftOut);
  private readonly queue = new ImportQueue<StoredPicture, StoredPicture, PictureSpot>(
    {
      read: (f) => this.read(f),
      land: async (lote) => this.land(lote.images, lote.folder),
      full: () => false,
      done: ({ made, left }) => this.done(made, left),
    },
    { count: LOTE, bytes: Infinity },
  );
  private readonly progress = new QueueProgress(this.queue, { title: (n) => (n === 1 ? 'Guardando a imagem' : `Guardando ${n} imagens`) });
  private spots = new Set<PictureSpot>();
  private total = 0;
  /** Por que a última não abriu, na frase de sempre (para quando vem uma só). */
  private problem: string | null = null;
  private frames = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.queue.stop('saiu'));
  }

  /** Guarda os arquivos e os põe no lugar, em lotes; a promessa acaba quando a fila esvazia. */
  bring(list: readonly Blob[], spot: PictureSpot): Promise<void> {
    const files = list.map((b) => (b instanceof File ? b : new File([b], 'Imagem colada', { type: b.type })));
    const good = files.filter((f) => f.type.startsWith('image/') || isPixelName(f.name));
    const left: LeftFile[] = files.filter((f) => !good.includes(f)).map((f) => ({ name: f.name, why: 'nao-imagem' }));
    this.progress.starting(good.length);
    this.spots.add(spot);
    this.total += files.length;
    return this.queue.add(good, spot, left);
  }

  /** Para a fila (a tela onde elas entravam fechou). */
  stop(): void {
    this.queue.stop('saiu');
  }

  private async read(f: File): Promise<QueueRead<StoredPicture>> {
    try {
      const art = f.type.startsWith('image/') ? null : await this.pixelFiles.take(f);
      if (art) {
        this.frames = Math.max(this.frames, art.frames);
        return { image: { kind: 'pixel', src: art.src, frames: art.frames, look: art.look }, bytes: 0 };
      }
      const [img, alpha] = await Promise.all([this.images.add(f), hasTransparency(f)]);
      return { image: { kind: 'imagem', id: img.id, w: img.largura, h: img.altura, alpha: !!alpha }, bytes: 0 };
    } catch (error) {
      this.problem = error instanceof ImageProblem || error instanceof AseProblem ? error.message : 'A imagem não entrou. Tente de novo.';
      return { fail: 'nao-abriu' };
    }
  }

  private land(pictures: StoredPicture[], spot: PictureSpot): LoteLanded<StoredPicture> {
    const n = spot.land(pictures);
    return { made: pictures.slice(0, n), left: pictures.slice(n).map(() => ({ name: 'Uma imagem', why: 'cheia' as const })) };
  }

  private done(made: readonly StoredPicture[], left: readonly LeftFile[]): void {
    this.progress.ended();
    const spots = [...this.spots];
    const { total, problem, frames } = this;
    this.spots = new Set();
    this.total = 0;
    this.problem = null;
    this.frames = 0;
    if (frames > 1) this.toasts.show(`Este arquivo possui uma animação (${frames} frames). Como esta funcionalidade ainda não está implementada, aparece apenas o primeiro frame. Os outros ficam guardados.`, undefined, 9000);
    if (total <= 1) {
      const said = problem ?? (left[0]?.why === 'nao-imagem' ? 'Isso não é uma imagem.' : left[0]?.why === 'cheia' ? 'A imagem não coube.' : null);
      if (left.length && said) this.toasts.show(said);
      return;
    }
    const where = spots.length === 1 ? spots[0]!.where : 'em lugares diferentes';
    const see = left.length ? { label: 'Ver quais', run: () => this.leftOut.opened.set({ left, reasons: IMAGE_LEFT, icon: 'imagem' }) } : undefined;
    const undo = made.length && spots.every((s) => s.undo) ? { label: 'Desfazer', run: () => spots.forEach((s) => s.undo!()) } : undefined;
    this.toasts.show(intakeText(made.length, where, left.length), undo ?? see, left.length ? 9000 : 8000, undo ? see : undefined);
  }
}
