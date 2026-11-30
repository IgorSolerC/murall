/**
 * As mesclagens das camadas, com as contas do Aseprite (blend_funcs.cpp), para o Murall mostrar o mesmo que ele. As
 * cores são RGBA juntas num número (r no byte de baixo). Na ordem do formato: 0 normal, 1 multiplicar… 18 dividir.
 */

const mul = (a: number, b: number) => {
  const t = a * b + 0x80;
  return ((t >> 8) + t) >> 8;
};
const div = (a: number, b: number) => Math.floor((a * 255 + (b >> 1)) / b);
const pack = (r: number, g: number, b: number, a: number) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;

export function blendNormal(B: number, S: number, opacity: number): number {
  const sa = mul(S >>> 24, opacity);
  if (!(B >>> 24)) return pack(S & 255, (S >> 8) & 255, (S >> 16) & 255, sa);
  if (!(S >>> 24)) return B;
  const ba = B >>> 24;
  const ra = sa + ba - mul(ba, sa);
  if (!ra) return 0;
  const ch = (shift: number) => {
    const b = (B >> shift) & 255;
    return b + Math.trunc(((((S >> shift) & 255) - b) * sa) / ra);
  };
  return pack(ch(0), ch(8), ch(16), ra);
}

function merge(B: number, S: number, opacity: number): number {
  const ba = B >>> 24;
  const sa = S >>> 24;
  const ra = ba + mul(sa - ba, opacity);
  if (!ra) return 0;
  const ch = (shift: number) => {
    const b = (B >> shift) & 255;
    const s = (S >> shift) & 255;
    return !ba ? s : !sa ? b : b + mul(s - b, opacity);
  };
  return pack(ch(0), ch(8), ch(16), ra);
}

const screen = (b: number, s: number) => b + s - mul(b, s);
const hard = (b: number, s: number) => (s < 128 ? mul(b, s << 1) : screen(b, (s << 1) - 255));

/** As mesclagens canal por canal (as de matiz, 12 a 15, misturam os três: `hsl`). */
const CHANNEL: Record<number, (b: number, s: number) => number> = {
  1: mul,
  2: screen,
  3: (b, s) => hard(s, b),
  4: (b, s) => Math.min(b, s),
  5: (b, s) => Math.max(b, s),
  6: (b, s) => (b === 0 ? 0 : b >= 255 - s ? 255 : div(b, 255 - s)),
  7: (b, s) => (b === 255 ? 255 : 255 - b >= s ? 0 : 255 - div(255 - b, s)),
  8: hard,
  9: (bb, ss) => {
    const b = bb / 255;
    const s = ss / 255;
    const d = b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b);
    const r = s <= 0.5 ? b - (1 - 2 * s) * b * (1 - b) : b + (2 * s - 1) * (d - b);
    return Math.floor(r * 255 + 0.5);
  },
  10: (b, s) => Math.abs(b - s),
  11: (b, s) => b + s - 2 * mul(b, s),
  16: (b, s) => Math.min(255, b + s),
  17: (b, s) => Math.max(0, b - s),
  18: (b, s) => (b === 0 ? 0 : b >= s ? 255 : div(b, s)),
};

type Rgb = [number, number, number];
const lum = (c: Rgb) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const sat = (c: Rgb) => Math.max(...c) - Math.min(...c);

function clip(c: Rgb): Rgb {
  const l = lum(c);
  const n = Math.min(...c);
  const x = Math.max(...c);
  if (n < 0) c = c.map((v) => l + ((v - l) * l) / (l - n)) as Rgb;
  if (x > 1) c = c.map((v) => l + ((v - l) * (1 - l)) / (x - l)) as Rgb;
  return c;
}

function setLum(c: Rgb, l: number): Rgb {
  const d = l - lum(c);
  return clip([c[0] + d, c[1] + d, c[2] + d]);
}

function setSat(c: Rgb, s: number): Rgb {
  const [lo, mid, hi] = [0, 1, 2].sort((a, b) => c[a] - c[b]);
  const out: Rgb = [0, 0, 0];
  if (c[hi] > c[lo]) {
    out[mid] = ((c[mid] - c[lo]) * s) / (c[hi] - c[lo]);
    out[hi] = s;
  }
  return out;
}

function hsl(mode: number, B: Rgb, S: Rgb): Rgb {
  const l = lum(mode === 15 ? S : B);
  if (mode === 12) return setLum(setSat(S, sat(B)), l);
  if (mode === 13) return setLum(setSat(B, sat(S)), l);
  return setLum(mode === 14 ? S : B, l);
}

/** O ponto de cima (`S`) sobre o de baixo (`B`), na mesclagem e na opacidade da camada. */
export function blendPixel(mode: number, B: number, S: number, opacity: number): number {
  const ba = B >>> 24;
  const normal = blendNormal(B, S, opacity);
  const fn = CHANNEL[mode];
  if (mode === 0 || !ba || (!fn && (mode < 12 || mode > 15))) return normal;
  const b: Rgb = [B & 255, (B >> 8) & 255, (B >> 16) & 255];
  const s: Rgb = [S & 255, (S >> 8) & 255, (S >> 16) & 255];
  let m: Rgb;
  if (fn) m = [fn(b[0], s[0]), fn(b[1], s[1]), fn(b[2], s[2])];
  else m = hsl(mode, b.map((v) => v / 255) as Rgb, s.map((v) => v / 255) as Rgb).map((v) => Math.max(0, Math.min(255, Math.trunc(255 * v)))) as Rgb;
  const mixed = blendNormal(B, pack(m[0], m[1], m[2], S >>> 24), opacity);
  // (o de baixo meio transparente: a mesclagem vale na medida do alfa dele, e o resto é o normal)
  const part = merge(normal, mixed, ba);
  return merge(part, mixed, mul(ba, mul(S >>> 24, opacity)));
}

/** A opacidade da cel sobre a da camada. */
export const mulOpacity = mul;
