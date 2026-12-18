import { PixelPiece } from './pixel-gallery';
import { artDoc, docRaster } from './aseprite/pixel-doc';
import { pixelArtOf } from './pixel-gallery';
import { rasterToPng, pngName, pngScale } from './pixel-png';

describe('a pixel art em PNG', () => {
  const piece: PixelPiece = { id: 'p', title: 'Gato preto', art: ['16x8', '1'], createdAt: '2026-11-16T10:00:00.000Z', at: '2026-11-16T10:00:00.000Z' };

  it('o grande passa de 512 px no lado maior; o original tem um pixel por ponto', async () => {
    expect(pngScale(16, 8)).toBe(32);
    const big = await createImageBitmap((await rasterToPng(docRaster(artDoc(pixelArtOf(piece)))))!);
    expect([big.width, big.height]).toEqual([512, 256]);
    const small = await createImageBitmap((await rasterToPng(docRaster(artDoc(pixelArtOf(piece))), true))!);
    expect([small.width, small.height]).toEqual([16, 8]);
  });

  it('usa o nome exato da imagem independente do tamanho e não repete', () => {
    expect(pngName(piece)).toBe('Gato preto.png');
    expect(pngName(piece, new Set(), { w: 16, h: 8 })).toBe('Gato preto.png');
    expect(pngName({ title: 'imagem_polaroid' })).toBe('imagem_polaroid.png');
    expect(pngName({ title: 'imagem_polaroid' }, new Set(), { w: 32, h: 32 })).toBe('imagem_polaroid.png');
    expect(pngName({ title: 'imagem_polaroid.png' })).toBe('imagem_polaroid.png');
    expect(pngName({ title: 'imagem_polaroid' }, new Set(['imagem_polaroid.png']), { w: 16, h: 8 })).toBe('imagem_polaroid-2.png');
    expect(pngName({ title: '' })).toBe('pixel-art.png');
  });
});
