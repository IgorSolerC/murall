import { GRID_DEFAULT, PixelGrid, cleanGrid, inBox, intoBox, moveGrid, sameGrid, zoneAt } from './pixel-grid';

/** A grade da pixel art (PLANO-ATELIE-ASEPRITE.md, rodada G). */
describe('pixel art: a grade', () => {
  const g: PixelGrid = { x: 3, y: 1, w: 16, h: 24 };

  it('confere o que veio de fora: lados inteiros, o começo dentro da primeira zona', () => {
    expect(cleanGrid({ x: 19, y: -1, w: 16, h: 24 })).toEqual({ x: 3, y: 23, w: 16, h: 24 });
    expect(cleanGrid({ w: 16, h: 24 })).toEqual({ x: 0, y: 0, w: 16, h: 24 });
    for (const bad of [null, 'x', { w: 0, h: 8 }, { w: 8, h: NaN }, { w: 8.5, h: 8 }, { w: 8, h: 99_999 }]) expect(cleanGrid(bad)).withContext(JSON.stringify(bad)).toBeNull();
  });

  it('a zona de um ponto, também antes do começo das linhas', () => {
    expect(zoneAt(g, { x: 3, y: 1 })).toEqual({ x: 3, y: 1, w: 16, h: 24 });
    expect(zoneAt(g, { x: 18, y: 24 })).toEqual({ x: 3, y: 1, w: 16, h: 24 });
    expect(zoneAt(g, { x: 19, y: 25 })).toEqual({ x: 19, y: 25, w: 16, h: 24 });
    expect(zoneAt(g, { x: 0, y: 0 })).toEqual({ x: -13, y: -23, w: 16, h: 24 });
  });

  it('dentro da caixa, e trazido para dentro dela', () => {
    const b = { x: 8, y: 0, w: 8, h: 8 };
    expect(inBox(b, { x: 15, y: 7 })).toBeTrue();
    expect(inBox(b, { x: 16, y: 7 })).toBeFalse();
    expect(intoBox(b, { x: 30, y: -4 })).toEqual({ x: 15, y: 0 });
  });

  it('a escolhida acompanha o desenho: cada ponto continua na zona dos mesmos vizinhos', () => {
    const W = 50;
    const H = 40;
    const cells = [0, 7, 18, 19, 49].flatMap((x) => [0, 1, 24, 25, 39].map((y) => ({ x, y })));
    const moves: [Parameters<typeof moveGrid>[1], (c: { x: number; y: number }) => { x: number; y: number }][] = [
      [{ kind: 'anda', dx: 5, dy: -9 }, (c) => ({ x: c.x + 5, y: c.y - 9 })],
      [{ kind: 'vira', dir: 'h', w: W, h: H }, (c) => ({ x: W - 1 - c.x, y: c.y })],
      [{ kind: 'vira', dir: 'v', w: W, h: H }, (c) => ({ x: c.x, y: H - 1 - c.y })],
      [{ kind: 'gira', dir: '180', w: W, h: H }, (c) => ({ x: W - 1 - c.x, y: H - 1 - c.y })],
      [{ kind: 'gira', dir: 'cw', w: W, h: H }, (c) => ({ x: H - 1 - c.y, y: c.x })],
      [{ kind: 'gira', dir: 'ccw', w: W, h: H }, (c) => ({ x: c.y, y: W - 1 - c.x })],
    ];
    const key = (grid: PixelGrid, c: { x: number; y: number }) => JSON.stringify(zoneAt(grid, c));
    for (const [m, to] of moves) {
      const next = moveGrid(g, m);
      for (const a of cells) for (const b of cells) expect(key(next, to(a)) === key(next, to(b))).withContext(JSON.stringify([m, a, b])).toBe(key(g, a) === key(g, b));
    }
  });

  it('a de sempre, que ninguém escolheu, continua contando do canto', () => {
    expect(moveGrid(GRID_DEFAULT, { kind: 'anda', dx: 4, dy: 4 })).toEqual(GRID_DEFAULT);
    expect(sameGrid({ ...g, x: 19 }, g)).toBeTrue();
    expect(sameGrid({ ...g, x: 4 }, g)).toBeFalse();
  });
});
