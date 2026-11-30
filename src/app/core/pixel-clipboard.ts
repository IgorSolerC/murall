import { PixelArt } from './pixel-art';
import { drawPixelArt, pngScale } from './pixel-png';

/**
 * A área de transferência do ateliê da pixel art: o pedaço copiado também vai para o Ctrl+V do computador, como imagem
 * (PNG, cada ponto um quadrado, o transparente transparente), para colar em qualquer programa. De volta no ateliê, quem
 * cola pergunta se a imagem que está lá ainda é a desse pedaço: é (nada foi copiado depois), e o pedaço volta como
 * pedaço; não é, e vale a imagem. O último a ser copiado vence.
 *
 * A pergunta é pelos pontos, e não pelos bytes: o navegador regrava o PNG no caminho.
 */

/** O pedaço como foi para a área de transferência: o tamanho da imagem e a cor de cada ponto (RGBA). */
export interface ClipShot {
  w: number;
  h: number;
  scale: number;
  dots: Uint8ClampedArray;
}

type Drawn = Pick<PixelArt, 'w' | 'h' | 'rows' | 'palette' | 'colors'>;

const pixelsOf = (canvas: HTMLCanvasElement): Uint8ClampedArray => canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;

/** Como o pedaço vai para a área de transferência. */
export function clipShot(art: Drawn): ClipShot {
  return { w: art.w, h: art.h, scale: pngScale(art.w, art.h), dots: pixelsOf(drawPixelArt(art, 1)) };
}

/** Quanto a cor de um ponto pode andar no caminho (o navegador e o sistema regravam a imagem). */
const SLACK = 4;

/** A imagem é a deste pedaço? Uma que não abre, não. */
export async function isClipShot(file: Blob, shot: ClipShot): Promise<boolean> {
  try {
    const bitmap = await createImageBitmap(file);
    const same = bitmap.width === shot.w * shot.scale && bitmap.height === shot.h * shot.scale;
    if (!same) {
      bitmap.close();
      return false;
    }
    const canvas = document.createElement('canvas');
    canvas.width = shot.w;
    canvas.height = shot.h;
    const ctx = canvas.getContext('2d')!;
    // sem borrar: um pixel do meio de cada quadrado
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmap, 0, 0, shot.w, shot.h);
    bitmap.close();
    const got = pixelsOf(canvas);
    for (let i = 0; i < got.length; i += 4) {
      // (a cor de um ponto transparente não quer dizer nada)
      if (Math.abs(got[i + 3] - shot.dots[i + 3]) > SLACK) return false;
      if (shot.dots[i + 3] <= SLACK) continue;
      for (let k = 0; k < 3; k++) if (Math.abs(got[i + k] - shot.dots[i + k]) > SLACK) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Põe o pedaço na área de transferência do computador, como imagem; false: o navegador não deixou. */
export async function copyPixels(art: Drawn): Promise<boolean> {
  if (typeof ClipboardItem === 'undefined' || typeof navigator.clipboard?.write !== 'function') return false;
  try {
    // a promessa dentro do item: o pedido sai já no toque da tecla (o Safari recusa o que espera o PNG antes)
    const png = new Promise<Blob>((resolve, reject) => drawPixelArt(art, pngScale(art.w, art.h)).toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return true;
  } catch {
    return false;
  }
}

/** O navegador deixa perguntar o que está na área de transferência (o Colar dos menus)? */
export function canReadClipboard(): boolean {
  return typeof navigator.clipboard?.read === 'function';
}

/** A imagem que está na área de transferência agora; null: nenhuma, ou a pessoa não deixou olhar. */
export async function clipboardImage(): Promise<Blob | null> {
  if (!canReadClipboard()) return null;
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (type) return await item.getType(type);
    }
  } catch {
    // sem permissão, ou vazia
  }
  return null;
}
