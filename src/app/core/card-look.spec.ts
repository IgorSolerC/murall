import { CardLook, LOOK_FIELDS, LOOK_PARTS, lookFrom, mixedParts, withLookParts } from './card-look';

/** Mudar só partes do visual (PLANO-ESTETICA-EM-MASSA.md, 3). */
describe('as partes da cartolina (core/card-look.ts)', () => {
  const full: CardLook = {
    stock: 'azul', paper: 'linho', pattern: 'vichy', patternSize: 3, patternSeed: 5, patternTone: 'branco', scribble: 'cybertribal', scribbleSeed: 2, scribbleInk: 1,
    damage: 'queimado', damageSeed: 8, wear: 'orelha', wearSeed: 9, stains: [{ stain: 'cafe', seed: 1 }], decors: [{ decor: 'purpurina', seed: 4 }] as never,
  };

  it('todas as partes juntas trocam o visual inteiro; nenhuma, nada (os valores são os mesmos)', () => {
    expect(lookFrom(withLookParts({}, { look: full, parts: LOOK_PARTS }))).toEqual(lookFrom(full));
    const r = { ...full };
    const same = withLookParts(r, { look: { stock: 'rosa' }, parts: [] });
    for (const k of LOOK_FIELDS) expect(same[k]).toBe(r[k]);
  });

  it('cada parte mexe só nos campos dela', () => {
    const out = withLookParts(full, { look: { stock: 'rosa', paper: 'feltro' }, parts: ['stock'] });
    expect(out).toEqual({ ...full, stock: 'rosa' });
  });

  it('a estampa nova traz os ajustes da folha; a que ela já tinha fica com os dela', () => {
    const look: CardLook = { pattern: 'vichy', patternSize: 0, patternSeed: 99 };
    expect(withLookParts(full, { look, parts: ['pattern'] })).toEqual({ ...full, patternSeed: 99 });
    const other = withLookParts({ ...full, pattern: 'pautado' } as CardLook, { look, parts: ['pattern'] });
    expect([other.pattern, other.patternSize, other.patternTone]).toEqual(['vichy', 0, undefined]);
  });

  it('um ajuste só muda quem tem a camada', () => {
    const c = { look: { pattern: 'vichy', patternSize: 0 } as CardLook, parts: ['size'] as const };
    expect(withLookParts({ stock: 'azul' } as CardLook, c)).toEqual({ stock: 'azul' });
    expect(withLookParts(full, c)).toEqual({ ...full, patternSize: 0 });
  });

  it('sem estampa, os ajustes e o sorteio dela saem', () => {
    const out = withLookParts(full, { look: {}, parts: ['pattern'] });
    expect(Object.keys(out).filter((k) => k.startsWith('pattern'))).toEqual([]);
  });

  it('o destrutivo e o estético, cada um por si, sempre no formato do par', () => {
    expect(withLookParts(full, { look: {}, parts: ['destructive'] })).toEqual(jasmine.objectContaining({ damage: 'orelha', damageSeed: 9 }));
    expect(withLookParts(full, { look: {}, parts: ['destructive'] }).wear).toBeUndefined();
    const out = withLookParts({ damage: 'orelha', damageSeed: 9 } as CardLook, { look: { damage: 'queimado', damageSeed: 1 }, parts: ['destructive'] });
    expect(out).toEqual({ damage: 'queimado', damageSeed: 1, wear: 'orelha', wearSeed: 9 });
  });

  it('a mancha que já estava fica com o sorteio de cada ficha; a sorteada de novo e a nova vêm da folha', () => {
    const base: CardLook = { stains: [{ stain: 'cafe', seed: 1 }] };
    const mine = { stains: [{ stain: 'cafe', seed: 77 }] } as CardLook;
    const added: CardLook = { stains: [{ stain: 'cafe', seed: 1 }, { stain: 'agua', seed: 5 }] as never };
    expect(withLookParts(mine, { look: added, parts: ['stains'], base }).stains).toEqual([{ stain: 'cafe', seed: 77 }, { stain: 'agua', seed: 5 }] as never);
    expect(withLookParts(mine, { look: { stains: [{ stain: 'cafe', seed: 2 }] }, parts: ['stains'], base }).stains).toEqual([{ stain: 'cafe', seed: 2 }]);
  });

  it('diferem só pelo que se vê: o sorteio não conta, nem o ajuste de quem não tem a camada', () => {
    const a: CardLook = { stock: 'azul', pattern: 'vichy', patternSeed: 1 };
    expect([...mixedParts([a, { ...a, patternSeed: 2 }])]).toEqual([]);
    expect([...mixedParts([a, { stock: 'azul' }])]).toEqual(['pattern']);
    expect([...mixedParts([a, { ...a, stock: 'rosa', patternSize: 0 }])]).toEqual(['stock', 'size']);
  });
});
