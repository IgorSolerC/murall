import { canonicalJson } from './canonical-json';

describe('canonicalJson', () => {
  it('produz o mesmo texto independentemente da ordem das chaves', () => {
    const a = { b: 2, a: 1, nested: { z: true, y: [1, { d: 'x', c: null }] } };
    const b = { nested: { y: [1, { c: null, d: 'x' }], z: true }, a: 1, b: 2 };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(canonicalJson(a)).toBe('{"a":1,"b":2,"nested":{"y":[1,{"c":null,"d":"x"}],"z":true}}');
  });

  it('segue as mesmas regras do JSON.stringify para tipos especiais e toJSON', () => {
    const date = new Date('2026-12-10T00:00:00.000Z');
    const obj = {
      d: date,
      u: undefined,
      fn: () => 1,
      n: NaN,
      inf: Infinity,
      arr: [undefined, () => 1, NaN, 'texto "com" \n quebra'],
    };
    expect(canonicalJson(obj)).toBe(
      JSON.stringify({
        arr: [null, null, null, 'texto "com" \n quebra'],
        d: date.toISOString(),
        inf: null,
        n: null,
      }),
    );
  });

  it('lança TypeError em referência circular', () => {
    const loop: Record<string, unknown> = {};
    loop['self'] = loop;
    expect(() => canonicalJson(loop)).toThrowError(TypeError);
  });
});
