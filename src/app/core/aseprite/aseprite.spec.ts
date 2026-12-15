import { ASE_SAMPLES, sampleBytes } from '../../testing/aseprite-amostras';
import { drawingInks, inkChar, inkIndex, paintCells, flipH } from '../pixel-art';
import { DotsLayer, insertAbove, mapDots, moveLayerTo, newLayerId } from '../pixel-layers';
import { moveInk, resizeCanvas } from '../pixel-tools';
import { rotateRows } from '../pixel-selection';
import { layersOf } from './ase-chunks';
import { ASE_MAGIC, AseFile, AseProblem, MURALL_CHUNK, asAseprite, fileGrid, headerOf, isAse, parseAse, withHeader, writeAse } from './ase-file';
import { Raster, composeFrame } from './compose';
import { readMurall, withMurall } from './murall-chunk';
import { OUT_OF_PALETTE, PixelDoc, artDoc, blankDoc, cleanPlain, docFrames, docRaster, fitLevel, fromPlain, plainDoc, plainOf, rasterArt, readDoc, readDocBytes, writeDoc } from './pixel-doc';

/** A impressão do frame, com o transparente sempre zero (o PNG do Aseprite não guarda a cor dele). */
async function print(r: Raster): Promise<string> {
  const px = r.px.map((c) => (c >>> 24 ? c : 0));
  const hash = await crypto.subtle.digest('SHA-256', px.buffer as ArrayBuffer);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
const reopen = (f: AseFile) => parseAse(writeAse(f));
const top = (d: PixelDoc) => [...d.layers].reverse().find((l): l is DotsLayer => l.kind === 'pontos' && !l.hidden)!;
const painted = (d: PixelDoc, ink = 3): PixelDoc => {
  const t = top(d);
  return { ...d, layers: d.layers.map((l) => (l === t ? { ...t, rows: paintCells(t.rows, [{ x: 1, y: 1 }], ink) } : l)) };
};

// as amostras vieram do Aseprite 1.3.18 (scripts/aseprite-amostras.lua), com a impressão do PNG que ele mesmo exportou:
// 19 mesclagens e grupo com opacidade, indexado, indexado com fundo, cinza com alfa e tilemap com ladrilhos virados
describe('O .aseprite', () => {
  for (const s of ASE_SAMPLES) {
    describe(s.name, () => {
      const bytes = sampleBytes(s);

      it('lido e gravado, sai igual byte a byte', () => {
        expect(isAse(bytes)).toBeTrue();
        expect(same(writeAse(parseAse(bytes), ASE_MAGIC), bytes)).toBeTrue();
      });

      it('mostra o mesmo que o Aseprite mostra', async () => {
        expect(await print(await composeFrame(parseAse(bytes)))).toBe(s.frame1);
      });

      it('aberto no ateliê mostra o mesmo, e salvo sem mudança é o mesmo arquivo', async () => {
        const doc = await readDocBytes(bytes);
        expect(await print(docRaster(doc))).toBe(s.frame1);
        expect(same(asAseprite(await writeDoc(doc)), bytes)).toBeTrue();
      });

      it('com um ponto pintado, o resto fica: os outros frames, as tags, os slices, os tilesets e os dados', async () => {
        const base = parseAse(bytes);
        const out = reopen(await writeDoc(painted(await readDoc(base))));
        expect(out.frames.length).toBe(base.frames.length);
        for (let f = 1; f < base.frames.length; f++) {
          expect(out.frames[f].duration).toBe(base.frames[f].duration);
          expect(await print(await composeFrame(out, f))).toBe(await print(await composeFrame(base, f)));
        }
        // todo bloco que não é a cel pintada nem a paleta continua lá, com os mesmos bytes
        const kept = base.frames[0].chunks.filter((c) => c.type !== 0x2005 && c.type !== 0x2004);
        for (const c of kept) expect(out.frames[0].chunks.some((x) => x.type === c.type && same(x.data, c.data))).toBeTrue();
        expect(await print(await composeFrame(out))).not.toBe(s.frame1);
        const doc = await readDoc(out);
        expect(await print(docRaster(doc))).toBe(await print(await composeFrame(out)));
      });

      it('uma camada nova, renomeada, escondida e mudada de lugar: os outros frames continuam nas camadas deles', async () => {
        const base = parseAse(bytes);
        const doc = await readDoc(base);
        let layers = insertAbove(doc.layers, top(doc).id, { id: newLayerId(), name: 'Nova é', hidden: true, kind: 'pontos', rows: paintCells(top(doc).rows, [{ x: 0, y: 0 }], 1) });
        layers = layers.map((l, i) => (i === 0 ? { ...l, name: 'Chão ✿' } : l));
        layers = moveLayerTo(layers, layers.at(-1)!.id, 1);
        const out = reopen(await writeDoc({ ...doc, layers }));
        const names = layersOf(out).map((l) => l.name);
        expect(names[0]).toBe('Chão ✿');
        expect(names).toContain('Nova é');
        expect(layersOf(out).length).toBe(layersOf(base).length + 1);
        expect(layersOf(out).find((l) => l.name === 'Nova é')!.flags & 1).toBe(0);
        // (o fundo mudado de lugar não muda o que se vê; as amostras com mesclagem mudam só onde a ordem mudou)
        const back = await readDoc(out);
        expect(back.layers.map((l) => l.kind)).toEqual(layers.map((l) => l.kind));
      });

      it('a tela que cresce leva os outros frames junto', async () => {
        const base = parseAse(bytes);
        const doc = await readDoc(base);
        const [w, h] = [doc.w + 6, doc.h + 4];
        const out = reopen(await writeDoc({ ...doc, w, h, layers: mapDots(doc.layers, (r) => resizeCanvas(r, doc.w, doc.h, w, h, { x: 1, y: 1 })), ops: [{ kind: 'tela', dx: 3, dy: 2, w, h }] }));
        expect(headerOf(out.header).width).toBe(w);
        for (let f = 0; f < base.frames.length; f++) {
          const a = await composeFrame(base, f);
          const b = await composeFrame(out, f);
          expect(a.px.every((c, i) => c === b.px[(Math.floor(i / a.w) + 2) * b.w + (i % a.w) + 3])).toBeTrue();
        }
      });

      if (s.name !== 'ladrilhos') {
        it('girada e virada, todos os frames giram e viram', async () => {
          const base = parseAse(bytes);
          const doc = await readDoc(base);
          const turned = reopen(await writeDoc({ ...doc, w: doc.h, h: doc.w, layers: mapDots(doc.layers, (r) => rotateRows(r, 'cw')), ops: [{ kind: 'gira', dir: 'cw', w: doc.w, h: doc.h }] }));
          const flipped = reopen(await writeDoc({ ...doc, layers: mapDots(doc.layers, (r) => flipH(r, doc.w, doc.h)), ops: [{ kind: 'vira', dir: 'h', w: doc.w, h: doc.h }] }));
          for (let f = 0; f < base.frames.length; f++) {
            const a = await composeFrame(base, f);
            const t = await composeFrame(turned, f);
            const v = await composeFrame(flipped, f);
            expect(a.px.every((c, i) => c === t.px[(i % a.w) * t.w + a.h - 1 - Math.floor(i / a.w)])).toBeTrue();
            expect(a.px.every((c, i) => c === v.px[Math.floor(i / a.w) * a.w + a.w - 1 - (i % a.w)])).toBeTrue();
          }
        });
      }
    });
  }

  const sample = (name: string) => sampleBytes(ASE_SAMPLES.find((s) => s.name === name)!);

  it('indexado: a paleta renumerada não muda a cor de nenhum frame', async () => {
    const base = parseAse(sample('indexado'));
    const doc = await readDoc(base);
    const inks = drawingInks(doc.palette, doc.colors);
    let colors = doc.colors;
    const layers = mapDots(doc.layers, (r) => {
      const o = moveInk(r, inks, 1, 4);
      colors = o.colors;
      return o.rows;
    });
    const map = [...moveInk([inks.map((_, i) => inkChar(i)).join('')], inks, 1, 4).rows[0]].map(inkIndex);
    const out = reopen(await writeDoc({ ...doc, palette: 'propria', colors, layers, ops: [{ kind: 'paleta', map }] }));
    for (let f = 0; f < 2; f++) expect(await print(await composeFrame(out, f))).toBe(await print(await composeFrame(base, f)));
  });

  it('indexado que passa de 255 cores vira RGBA por inteiro, sem mudar a cara dos frames', async () => {
    const base = parseAse(sample('indexado'));
    const doc = await readDoc(base);
    const colors = { ...doc.colors };
    for (let i = 1; i <= 300; i++) colors[i] ??= '#' + ((i * 7919) & 0xffffff).toString(16).padStart(6, '0');
    const out = reopen(await writeDoc({ ...painted(doc, 300), colors }));
    expect(headerOf(out.header).depth).toBe(32);
    expect(await print(await composeFrame(out, 1))).toBe(await print(await composeFrame(base, 1)));
    const back = await readDoc(out);
    expect(drawingInks(back.palette, back.colors).length - 1).toBe(300);
    expect(inkIndex(top(back).rows[1][1])).toBe(300);
  });

  it('cinza com uma cor: o arquivo passa a RGBA', async () => {
    const doc = await readDoc(parseAse(sample('cinza')));
    const n = drawingInks(doc.palette, doc.colors).length;
    const out = reopen(await writeDoc({ ...painted(doc, n), colors: { ...doc.colors, [n]: '#ff0000' } }));
    expect(headerOf(out.header).depth).toBe(32);
    const gray = reopen(await writeDoc(painted(doc, 5)));
    expect(headerOf(gray.header).depth).toBe(16);
  });

  it('a camada de fundo com um furo deixa de ser de fundo (o furo fica transparente)', async () => {
    const doc = await readDoc(parseAse(sample('fundo')));
    expect(top(doc).rows.join('')).not.toContain('0');
    const out = reopen(await writeDoc(painted(doc, 0)));
    expect(layersOf(out)[0].flags & 8).toBe(0);
    expect((await composeFrame(out)).px[out.frames.length ? headerOf(out.header).width + 1 : 0]).toBe(0);
    const whole = reopen(await writeDoc(painted(doc, 5)));
    expect(layersOf(whole)[0].flags & 8).toBe(8);
    // a cor do índice transparente (que só o fundo mostra) continua: só o ponto pintado muda
    const before = (await composeFrame(parseAse(sample('fundo')))).px;
    const after = (await composeFrame(whole)).px;
    expect(before.reduce((n, c, i) => n + (c === after[i] ? 0 : 1), 0)).toBe(1);
    // e, com o furo, ela vira uma cor da paleta
    const holed = (await composeFrame(out)).px;
    expect(before.reduce((n, c, i) => n + (c === holed[i] ? 0 : 1), 0)).toBe(1);
  });

  it('o grupo, o tilemap e a camada dentro do grupo chegam ao ateliê', async () => {
    const all = await readDoc(parseAse(sample('tudo')));
    expect(all.layers[1]).toEqual(jasmine.objectContaining({ kind: 'guardada', what: 'grupo', name: 'Grupo Ção' }));
    expect(all.layers[2]).toEqual(jasmine.objectContaining({ kind: 'pontos', level: 1, name: 'Multiplica', blend: 1, opacity: 200 }));
    expect(docFrames(all)).toBe(3);
    expect(plainDoc(all.layers, drawingInks(all.palette, all.colors))).toBeFalse();
    const tiles = await readDoc(parseAse(sample('ladrilhos')));
    expect(tiles.layers[1]).toEqual(jasmine.objectContaining({ kind: 'guardada', what: 'ladrilhos' }));
    // o RGBA: as cores que a paleta não tem ficam num grupo à parte
    expect(all.groups[0].name).toBe(OUT_OF_PALETTE);
  });

  it('só o que vem logo depois do grupo (ou de outra de dentro) fica dentro dele', () => {
    const dot = (id: string, level?: number): DotsLayer => ({ id, name: id, hidden: false, kind: 'pontos', rows: [], ...(level ? { level } : {}) });
    const g = { id: 'g', name: 'g', hidden: false, kind: 'guardada' as const, what: 'grupo' as const };
    expect([dot('a'), g, dot('b', 1), dot('c', 1), dot('d')].map((_, i, l) => fitLevel(l, i))).toEqual([0, 0, 1, 1, 0]);
    // a camada do grupo levada para baixo dele sai; a de fora não entra sozinha
    expect([dot('b', 1), g, dot('a'), dot('c', 1)].map((_, i, l) => fitLevel(l, i))).toEqual([0, 0, 0, 0]);
  });

  it('o arquivo estragado diz o que houve, e não trava', async () => {
    const bytes = sample('tudo');
    expect(() => parseAse(bytes.slice(0, 400))).toThrowError(AseProblem);
    expect(() => parseAse(new Uint8Array(200))).toThrowError(AseProblem);
    const huge = bytes.slice();
    huge[8] = huge[9] = huge[10] = huge[11] = 0xff;
    expect(() => parseAse(huge)).toThrowError(/grande demais/);
    const zlib = bytes.slice();
    // (os últimos bytes do frame 1 são o zlib de uma cel)
    for (let i = 8000; i < 8200; i++) zlib[i] = 0x55;
    await expectAsync(readDocBytes(zlib).then(() => composeFrame(parseAse(zlib)))).toBeRejected();
  });
});

describe('O .pxmurall', () => {
  const HEART = ['01100110', '14411441', '14444441', '14444441', '01444410', '00144100', '00011000', '00000000'];
  const heart = () => artDoc({ w: 8, h: 8, rows: HEART, palette: 'pastel', colors: { 4: '#c2185b' }, groups: [{ name: 'Quentes', inks: [4, 5] }] });

  it('uma obra do Murall: indexado, e volta com a paleta pelo nome, as trocadas e os grupos', async () => {
    const file = reopen(await writeDoc(heart()));
    expect(headerOf(file.header)).toEqual(jasmine.objectContaining({ width: 8, height: 8, depth: 8, transparent: 0, frames: 1 }));
    const back = await readDoc(file);
    expect(back).toEqual(jasmine.objectContaining({ palette: 'pastel', colors: { 4: '#c2185b' }, groups: [{ name: 'Quentes', inks: [4, 5] }] }));
    expect((back.layers[0] as DotsLayer).rows).toEqual(HEART);
    expect(back.layers[0].name).toBe('Camada 1');
    expect(same(writeAse(await writeDoc(back)), writeAse(file))).toBeTrue();
  });

  it('baixado em .aseprite, sai sem o bloco do Murall e com o número do Aseprite', async () => {
    const file = await writeDoc(heart());
    expect(file.frames[0].chunks.some((c) => c.type === MURALL_CHUNK)).toBeTrue();
    const bytes = asAseprite(file);
    expect(bytes[4] | (bytes[5] << 8)).toBe(ASE_MAGIC);
    expect(parseAse(bytes).frames[0].chunks.some((c) => c.type === MURALL_CHUNK)).toBeFalse();
    expect(await print(await composeFrame(parseAse(bytes)))).toBe(await print(docRaster(heart())));
  });

  it('guarda a referência com o lugar dela na pilha, e o campo que este site não conhece', async () => {
    const doc = heart();
    const ref = { id: 'ref1', name: 'Foto', hidden: false, kind: 'ref' as const, ref: { src: 'murall://imagem/' + 'A'.repeat(22), x: 1.5, y: 0, w: 4, h: 4, opacity: 0.5 } };
    const file = await writeDoc({ ...doc, layers: [ref, ...doc.layers, { ...ref, id: 'ref2', hidden: true }] });
    const back = await readDoc(reopen(withMurall(file, { ...readMurall(file), rest: { futuro: [1, 2] } })));
    expect(back.layers.map((l) => l.id)).toEqual(['ref1', 'a0', 'ref2']);
    const many = await writeDoc({ ...doc, layers: [ref, doc.layers[0], { ...ref, id: 'ref2' }, { ...(doc.layers[0] as DotsLayer), id: 'c2' }] });
    expect((await readDoc(reopen(many))).layers.map((l) => l.id)).toEqual(['ref1', 'a0', 'ref2', 'a1']);
    expect(back.layers[0]).toEqual(jasmine.objectContaining({ kind: 'ref', ref: ref.ref }));
    expect(back.layers[2].hidden).toBeTrue();
    expect(readMurall(await writeDoc(back)).rest).toEqual({ futuro: [1, 2] });
  });

  it('mais de 255 cores: RGBA, com todas as cores no lugar delas', async () => {
    const colors: Record<number, string> = {};
    for (let i = 1; i <= 400; i++) colors[i] = '#' + (i * 40503).toString(16).padStart(6, '0').slice(-6);
    const rows = Array.from({ length: 20 }, (_, y) => Array.from({ length: 20 }, (__, x) => inkChar(y * 20 + x + 1)).join(''));
    const file = reopen(await writeDoc(artDoc({ w: 20, h: 20, rows, palette: 'propria', colors })));
    expect(headerOf(file.header).depth).toBe(32);
    const back = await readDoc(file);
    expect((back.layers[0] as DotsLayer).rows).toEqual(rows);
    expect(back.colors).toEqual(colors);
    expect(back.groups).toEqual([]);
  });

  it('a cor meio transparente continua meio transparente', async () => {
    const file = reopen(await writeDoc(artDoc({ w: 2, h: 1, rows: ['12'], palette: 'propria', colors: { 1: '#ff000080', 2: '#00ff00' } })));
    const px = (await composeFrame(file)).px;
    expect(px[0] >>> 24).toBe(0x80);
    expect((await readDoc(file)).colors).toEqual({ 1: '#ff000080', 2: '#00ff00' });
  });

  it('em branco também é um arquivo (o rascunho sem ponto)', async () => {
    const back = await readDoc(reopen(await writeDoc(blankDoc(5, 3))));
    expect([back.w, back.h, back.layers.length]).toEqual([5, 3, 1]);
    expect((back.layers[0] as DotsLayer).rows).toEqual(['00000', '00000', '00000']);
  });

  it('uma imagem vira desenho com as cores exatas dela; com cores demais, não', () => {
    const r: Raster = { w: 2, h: 1, px: Uint32Array.from([0xff0000ff, 0]) };
    expect(rasterArt(r)).toEqual({ w: 2, h: 1, rows: ['10'], palette: 'propria', colors: { 1: '#ff0000' } });
    expect(rasterArt({ w: 300, h: 1, px: Uint32Array.from({ length: 300 }, (_, i) => (0xff000000 + i * 3) >>> 0) })).toBeNull();
  });

  it('acima de 61 cores, o ponto é um caractere fora do alfabeto, e volta o mesmo número', () => {
    for (const n of [0, 1, 61, 62, 255, 256, 4096, 49_999, 50_000]) expect(inkIndex(inkChar(n))).toBe(n);
    expect(inkChar(50_001)).toBe('0');
    expect(inkIndex('ã')).toBe(-1);
  });
});

// a grade mora no cabeçalho, onde o Aseprite a lê (PLANO-ATELIE-ASEPRITE.md, rodada G)
describe('A grade da pixel art no arquivo', () => {
  const G = { x: 2, y: 3, w: 16, h: 24 };

  it('a escolhida vai e volta, e o .aseprite baixado a leva', async () => {
    const out = reopen(await writeDoc({ ...blankDoc(32, 32), grade: G }));
    expect((await readDoc(out)).grade).toEqual(G);
    const ase = parseAse(asAseprite(out));
    expect(fileGrid(ase.header, false)).toEqual(G);
    expect((await readDoc(ase)).grade).toEqual(G);
    // a de sempre, nos dois
    const plain = reopen(await writeDoc(blankDoc()));
    expect((await readDoc(plain)).grade).toEqual({ x: 0, y: 0, w: 8, h: 8 });
    expect(fileGrid(parseAse(asAseprite(plain)).header, false)).toEqual({ x: 0, y: 0, w: 8, h: 8 });
  });

  it('o arquivo de antes, que dizia 16 × 16 sem ninguém ter escolhido, continua com a de 8; a de 16 escolhida é de 16', async () => {
    const now = await writeDoc(blankDoc(20, 20));
    const old = reopen({ ...now, header: withHeader(now.header, { gridX: 5, gridW: 16, gridH: 16 }) });
    const doc = await readDoc(old);
    expect(doc.grade).toEqual({ x: 0, y: 0, w: 8, h: 8 });
    const out = reopen(await writeDoc({ ...doc, grade: { x: 0, y: 0, w: 16, h: 16 } }));
    expect((await readDoc(out)).grade).toEqual({ x: 0, y: 0, w: 16, h: 16 });
    // (e voltar à de 8 tira a marca)
    expect(readMurall(reopen(await writeDoc({ ...(await readDoc(out)), grade: { x: 0, y: 0, w: 8, h: 8 } }))).grade).toBeUndefined();
  });

  it('a tela que muda de tamanho leva a grade uma vez só', async () => {
    const doc = await readDoc(reopen(await writeDoc({ ...blankDoc(32, 32), grade: G })));
    const out = reopen(await writeDoc({ ...doc, w: 40, h: 40, grade: { ...G, x: 6, y: 7 }, layers: mapDots(doc.layers, (r) => resizeCanvas(r, 32, 32, 40, 40, { x: 1, y: 1 })), ops: [{ kind: 'tela', dx: 4, dy: 4, w: 40, h: 40 }] }));
    expect(fileGrid(out.header, false)).toEqual({ ...G, x: 6, y: 7 });
  });

  it('o rascunho por extenso guarda a grade, e o de antes dela fica com a do arquivo', async () => {
    const file = reopen(await writeDoc({ ...blankDoc(32, 32), grade: G }));
    const doc = await readDoc(file);
    const kept = cleanPlain(JSON.parse(JSON.stringify(plainOf({ ...doc, grade: { x: 0, y: 0, w: 5, h: 6 } }))))!;
    expect((await fromPlain(kept, file)).grade).toEqual({ x: 0, y: 0, w: 5, h: 6 });
    const { grade: _, ...before } = kept;
    expect((await fromPlain(before, file)).grade).toEqual(G);
    expect((await fromPlain({ ...before, ops: [{ kind: 'tela', dx: 4, dy: 0, w: 36, h: 32 }] }, file)).grade).toEqual({ ...G, x: 6 });
  });

  it('a aba velha, que não conhece a grade nem a zona, pinta e grava sem as perder', async () => {
    const file = reopen(await writeDoc({ ...blankDoc(32, 32), grade: { x: 4, y: 0, w: 16, h: 16 }, zona: true }));
    // o site de antes: os campos novos do bloco caem no que ele não conhece (`rest`), e o cabeçalho ele não escreve
    const { grade, zona, ...meta } = readMurall(file);
    const byOld = reopen(withMurall(file, { ...meta, rest: { ...meta.rest, grade, zona } }));
    const now = await readDoc(byOld);
    expect(now.grade).toEqual({ x: 4, y: 0, w: 16, h: 16 });
    expect(now.zona).toBeTrue();
    // e pintar por aqui também não
    const again = await readDoc(reopen(await writeDoc(painted(now))));
    expect([again.grade, again.zona]).toEqual([now.grade, true]);
  });
});
