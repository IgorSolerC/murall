import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ASE_SAMPLES, sampleBytes } from '../testing/aseprite-amostras';
import { DotsLayer } from './pixel-layers';
import { ASE_MAGIC, fileGrid, parseAse, withHeader, writeAse } from './aseprite/ase-file';
import { readMurall } from './aseprite/murall-chunk';
import { artDoc, writeDoc } from './aseprite/pixel-doc';
import { ImageStore } from './image-store';
import { hashOf, localImageIds, localPixelId, localPixelUrl, newImageId, swapLocalImages } from './images';
import { readPixelArt, readPixelRef, writePixelRef } from './pixel-art';
import { PixelFiles, artShows } from './pixel-files';
import { PixelGallery } from './pixel-gallery-store';
import { PixelUpgrade } from './pixel-upgrade';
import { mergePixelGallery, pieceWidgetLine, pixelArtOf, sanitizePixelPiece } from './pixel-gallery';
import { parseWidgetLine, widgetDef } from './widgets';

const SRC = localPixelUrl('A'.repeat(22));
const sample = (name: string) => sampleBytes(ASE_SAMPLES.find((s) => s.name === name)!);
const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

describe('a pixel art que mora num arquivo', () => {
  let files: PixelFiles;
  beforeEach(() => {
    localStorage.removeItem('meu-mural:pixel-arts:v1');
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    files = TestBed.inject(PixelFiles);
  });

  it('o widget mostra só o endereço, o jeito e a legenda', () => {
    expect(readPixelRef([SRC, 'figurinha', 'Gato'])).toEqual({ src: SRC, look: 'figurinha', caption: 'Gato' });
    expect(readPixelRef(['8x8', '01'])).toBeNull();
    expect(writePixelRef(SRC, 'pixel')).toEqual([SRC]);
    // a legenda que é a palavra de um jeito faz o jeito ir escrito antes dela
    expect(readPixelRef(writePixelRef(SRC, 'pixel', 'Lego'))).toEqual({ src: SRC, look: 'pixel', caption: 'Lego' });
    const def = widgetDef('pixel')!;
    const line = `{{pixel: ${SRC} | lego | Meu gato | grande}}`;
    const w = parseWidgetLine(line)!;
    expect(def.write(def.read(w.args))).toEqual([SRC, 'lego', 'Meu gato']);
    expect(def.plain(w.args)).toBe('Meu gato');
    expect(def.copy!(w.args, Date.now() as never)).not.toContain('murall://');
  });

  it('a nuvem e as cópias acham o id dela como o das imagens, e trocar o id não vira uma imagem', () => {
    const a = newImageId();
    const b = newImageId();
    const text = `{{pixel: murall://pixel/${a}}}\n{{imagem: murall://imagem/${b}}}`;
    expect(localImageIds(text)).toEqual([a, b]);
    const c = newImageId();
    expect(swapLocalImages(text, new Map([[a, `murall://imagem/${c}`]]))).toBe(`{{pixel: murall://pixel/${c}}}\n{{imagem: murall://imagem/${b}}}`);
  });

  it('guarda, mostra e abre o desenho; o mesmo desenho reaproveita o arquivo', async () => {
    const doc = artDoc({ ...readPixelArt(['3x2', '123/321', 'pastel']) });
    const one = await files.save(doc);
    expect([one.w, one.h, one.frames]).toEqual([3, 2, 1]);
    expect((await files.save(doc)).src).toBe(one.src);
    // o que acabou de ser guardado já se mostra
    const art = files.art([one.src, 'lego', 'Faixa'])!;
    expect([art.w, art.h, art.look, art.caption, artShows(art)]).toEqual([3, 2, 'lego', 'Faixa', true]);
    const back = (await files.doc([one.src]))!;
    expect((back.layers[0] as DotsLayer).rows).toEqual(['123', '321']);
    expect(back.palette).toBe('pastel');
  });

  it('a que não está em lugar nenhum: undefined enquanto procura, null depois; quando chega, aparece', async () => {
    const id = newImageId();
    expect(files.view(localPixelUrl(id))).toBeUndefined();
    for (let i = 0; i < 50 && files.view(localPixelUrl(id)) === undefined; i++) await new Promise((r) => setTimeout(r, 10));
    expect(files.view(localPixelUrl(id))).toBeNull();
    const blob = (await files.aseprite(['2x1', '12']))!;
    const px = await files.pxmurall(['2x1', '12'], '');
    await TestBed.inject(ImageStore).fromCloud(id, px!, 2, 1, true);
    TestBed.tick();
    for (let i = 0; i < 50 && !files.view(localPixelUrl(id)); i++) await new Promise((r) => setTimeout(r, 10));
    expect(files.view(localPixelUrl(id))!.w).toBe(2);
    expect(blob.size).toBeGreaterThan(128);
  });

  it('um desenho maior que 256, ou de muitas cores, vai como imagem', async () => {
    const big = await files.save(artDoc({ w: 400, h: 300, rows: Array.from({ length: 300 }, () => '1'.repeat(400)), palette: 'classica', colors: {} }));
    const art = files.art([big.src])!;
    expect(art.image).toMatch(/^blob:/);
    expect([art.w, art.h, art.rows.length, artShows(art)]).toEqual([400, 300, 0, true]);
  });

  it('um .aseprite trazido fica inteiro: baixado de volta, é o mesmo arquivo, byte a byte', async () => {
    for (const name of ['tudo', 'indexado', 'ladrilhos']) {
      const bytes = sample(name);
      const got = await files.import(bytes);
      expect(localPixelId(got.src)).toBeTruthy();
      const out = await bytesOf((await files.aseprite([got.src]))!);
      expect(out.length).toBe(bytes.length);
      expect(out.every((b, i) => b === bytes[i])).toBeTrue();
    }
    expect((await files.import(sample('tudo'))).frames).toBe(3);
    await expectAsync(files.import(new Uint8Array(300))).toBeRejected();
  });

  it('o .pxmurall baixado leva o nome, o jeito, os grupos e a imagem de referência dentro, e volta com tudo', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8;
    canvas.getContext('2d')!.fillRect(0, 0, 4, 8);
    const photo = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/png'));
    const img = await TestBed.inject(ImageStore).add(photo);
    const doc = artDoc({ ...readPixelArt(['2x1', '12']), groups: [{ name: 'Duas', inks: [1, 2] }] });
    const f = await files.save({ ...doc, layers: [{ id: 'r1', name: 'Foto', hidden: false, kind: 'ref', ref: { src: `murall://imagem/${img.id}`, x: 0, y: 0, w: 2, h: 1, opacity: 0.5 } }, ...doc.layers] });
    const bytes = await bytesOf((await files.pxmurall([f.src, 'figurinha'], 'Gato'))!);
    const meta = readMurall(parseAse(bytes));
    expect([meta.title, meta.look, meta.groups, !!meta.refs![0].data]).toEqual(['Gato', 'figurinha', [{ name: 'Duas', inks: [1, 2] }], true]);
    // a guardada também leva a imagem dentro: num aparelho que não a tem, ela volta do arquivo
    expect(readMurall(parseAse((await files.bytes(localPixelId(f.src)!))!)).refs![0].data).toBeTruthy();
    await TestBed.inject(ImageStore).remove(img.id);
    await files.doc([f.src]);
    expect((await TestBed.inject(ImageStore).get(img.id))!.alheia).toBeTrue();
    const back = await files.import(bytes);
    expect([back.title, back.look]).toEqual(['Gato', 'figurinha']);
    const got = (await files.doc([back.src]))!;
    expect(got.layers.map((l) => l.kind)).toEqual(['ref', 'pontos']);
    // o .aseprite não leva nada disso
    const ase = await bytesOf((await files.aseprite([f.src]))!);
    expect(ase[4] | (ase[5] << 8)).toBe(ASE_MAGIC);
    expect(new TextDecoder().decode(ase)).not.toContain('Duas');
  });

  it('o .aseprite baixado leva a grade que o Murall mostra, também o de antes da grade (16 × 16 sem a marca)', async () => {
    const now = await writeDoc(artDoc(readPixelArt(['4x4', '1111/2222/3333/4444'])));
    // o arquivo de antes: o cabeçalho dizia 16 × 16 (o padrão do Aseprite), e aqui ele mostra a de 8
    const old = parseAse(writeAse({ ...now, header: withHeader(now.header, { gridW: 16, gridH: 16 }) }));
    const id = newImageId();
    await TestBed.inject(ImageStore).fromCloud(id, new Blob([writeAse(old) as Uint8Array<ArrayBuffer>]), 4, 4, true);
    const ase = parseAse(await bytesOf((await files.aseprite([localPixelUrl(id)]))!));
    expect(fileGrid(ase.header, false)).toEqual({ x: 0, y: 0, w: 8, h: 8 });
  });

  it('o arquivo sobrevive ao backup', async () => {
    const f = await files.save(artDoc(readPixelArt(['5x5', '11111/22222/33333/44444/55555'])));
    const store = TestBed.inject(ImageStore);
    const id = localPixelId(f.src)!;
    const backup = await store.forBackup();
    const hash = await hashOf((await store.get(id))!.blob);
    await store.remove(id);
    expect(await store.get(id)).toBeNull();
    await store.fromBackup({ imagens: backup });
    expect(await hashOf((await store.get(id))!.blob)).toBe(hash);
  });

  describe('a conversão do que era antes', () => {
    it('as obras viram arquivos sem mudar a data, com as camadas, e dois aparelhos chegam ao mesmo id', async () => {
      const gallery = TestBed.inject(PixelGallery);
      const made = gallery.create({ art: ['2x2', '12/21', 'pastel', 'figurinha'], layers: [{ id: 'l1', name: 'Fundo', rows: '1/01' }, { id: 'l2', name: 'Cima', rows: '02/2' }], title: 'Gato' })!;
      const before = gallery.get(made.id)!;
      await TestBed.inject(PixelUpgrade).run();
      const p = gallery.get(made.id)!;
      expect(p.art).toEqual([jasmine.stringMatching(/^murall:\/\/pixel\//), 'figurinha']);
      expect([p.at, p.createdAt, p.title, p.size, p.layers]).toEqual([before.at, before.createdAt, 'Gato', [2, 2, 1], undefined]);
      expect(pixelArtOf(p)).toEqual(jasmine.objectContaining({ w: 2, h: 2, look: 'figurinha' }));
      expect(pieceWidgetLine(p)).toBe(`{{pixel: ${p.art[0]} | figurinha | Gato}}`);
      const doc = (await files.doc(p.art))!;
      expect(doc.layers.map((l) => l.name)).toEqual(['Fundo', 'Cima']);
      // o outro aparelho, que ainda não converteu: vale a convertida, dos dois lados
      const there = { pieces: [before], removed: {} };
      expect(mergePixelGallery({ pieces: [p], removed: {} }, there).pieces[0].art).toEqual(p.art);
      expect(mergePixelGallery(there, { pieces: [p], removed: {} }).pieces[0].art).toEqual(p.art);
      // e guardada e lida de novo, é a mesma
      expect(sanitizePixelPiece(JSON.parse(JSON.stringify(p)))).toEqual(p);
      // convertida de novo noutro aparelho, o mesmo id
      gallery.restore([before]);
      await TestBed.inject(PixelUpgrade).run();
      expect(gallery.get(made.id)!.art).toEqual(p.art);
    });

    it('o texto da anotação: só a pixel art por extenso troca; o resto, o código e a que já é arquivo ficam', async () => {
      const up = TestBed.inject(PixelUpgrade);
      const text = ['Oi', '{{pixel: 2x2 | 12/21 | lego | Meu gato | pequeno}}', '> {{pixel: 1x1 | 3}}', '```', '{{pixel: 1x1 | 4}}', '```', `{{pixel: ${SRC}}}`, '{{pixel: Gato}}'].join('\n');
      const out = (await up.text(text)).split('\n');
      expect(out[0]).toBe('Oi');
      expect(out[1]).toMatch(/^\{\{pixel: murall:\/\/pixel\/[\w-]{22} \| lego \| Meu gato \| pequeno\}\}$/);
      expect(out[2]).toMatch(/^> \{\{pixel: murall:\/\/pixel\/[\w-]{22}\}\}$/);
      expect(out.slice(3)).toEqual(text.split('\n').slice(3));
      expect(await up.text('sem nada')).toBe('sem nada');
      // no comentário, a pixel art volta a ir por extenso (quem lê não alcança o arquivo); a que não cabe conta
      const said = await up.spelled(out[1]);
      expect(said.kept).toBe(0);
      const again = readPixelArt(parseWidgetLine(said.text)!.args);
      expect([again.w, again.h, again.look, again.caption]).toEqual([2, 2, 'lego', 'Meu gato']);
      const big = await files.save(artDoc({ w: 400, h: 1, rows: ['1'.repeat(400)], palette: 'classica', colors: {} }));
      expect((await up.spelled(`{{pixel: ${big.src}}}`)).kept).toBe(1);
      // o mesmo texto de novo não faz outro arquivo
      expect((await up.text(text)).split('\n')[1]).toBe(out[1]);
    });
  });
});
