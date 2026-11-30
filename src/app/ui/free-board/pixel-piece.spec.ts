import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { artDoc } from '../../core/aseprite/pixel-doc';
import { ImageStore } from '../../core/image-store';
import { localPixelId } from '../../core/images';
import { FbNode } from '../../core/free-board';
import { PixelFiles } from '../../core/pixel-files';
import { pieceLook } from './far-look';
import { pieceInfo } from './scene';
import { pixelCanvas } from './thumbs';

describe('a pixel art de um arquivo no canvas, de longe', () => {
  it('a peça pede a miniatura pelo id do arquivo, e ela sai com os pontos nítidos', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const f = await TestBed.inject(PixelFiles).save(artDoc({ w: 2, h: 1, rows: ['12'], palette: 'propria', colors: { 1: '#ff0000', 2: '#0000ff' } }));
    const id = localPixelId(f.src)!;
    const node = { id: 'n1', t: 'w', x: 0, y: 0, w: 100, h: 50, src: `{{pixel: ${f.src} | figurinha}}` } as unknown as FbNode;
    const info = pieceInfo(node);
    expect(info).toEqual({ kind: 'widget', image: id });
    expect(pieceLook(node, null, info).inner).toEqual({ kind: 'image', id, frame: 'recorte' });
    const canvas = await pixelCanvas((await TestBed.inject(ImageStore).get(id))!.blob, 64);
    expect([canvas.width, canvas.height]).toEqual([64, 32]);
    const ctx = canvas.getContext('2d')!;
    expect([...ctx.getImageData(31, 10, 2, 1).data]).toEqual([255, 0, 0, 255, 0, 0, 255, 255]);
    // a escrita por extenso continua sem miniatura (os pontos dela estão no texto)
    expect(pieceInfo({ ...node, src: '{{pixel: 1x1 | 1}}' } as FbNode).image).toBeNull();
  });
});
