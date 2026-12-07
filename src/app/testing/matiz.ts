/**
 * O matiz (OKLCH, em graus) de uma cor como o navegador a devolve em `getComputedStyle`: `rgb(…)`, `rgba(…)`,
 * `color(srgb …)` ou `oklch(…)` (as cores feitas com `oklch(from …)`, PLANO-MATIZES.md). Para os testes conferirem
 * que um tom tirado de uma cor ficou no matiz dela. Sem cor (transparente, cinza puro), NaN.
 */
export function matiz(cor: string): number {
  cor = cor.trim();
  const ok = /^oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)/.exec(cor);
  if (ok) return Number(ok[2]) < 0.002 ? NaN : Number(ok[3]);
  const hex = /^#([0-9a-f]{6})$/i.exec(cor.trim());
  if (hex) cor = `rgb(${[0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).join(', ')})`;
  const nums = (cor.match(/-?[\d.]+(e-?\d+)?/g) ?? []).map(Number);
  if (nums.length < 3) return NaN;
  const [r, g, b] = cor.startsWith('color(') ? nums.slice(0, 3) : nums.slice(0, 3).map((n) => n / 255);
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  if (Math.hypot(a, bb) < 0.002) return NaN;
  return ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
}

/** A distância entre dois matizes, pelo lado mais curto do círculo (0 a 180). */
export function distanciaDeMatiz(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}
