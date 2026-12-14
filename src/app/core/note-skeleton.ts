import { plainText } from './rich-text';

/**
 * A anotação em linhas mudas (as pílulas das miniaturas das pastas, ui/folder-card.ts): a largura do título e a de
 * até três linhas, em %, medidas no texto de verdade, para cada miniatura ter o desenho da sua. Sem texto, só o
 * título.
 */
export interface NoteSkeleton {
  title: number;
  lines: readonly number[];
}

/** Quantas letras enchem a linha do título e a do texto: estreitas, para a quebra das palavras aparecer. */
const TITLE_COLS = 18;
const COLS = 24;
const MAX_LINES = 3;
/** Daqui para a frente o texto nem é lido (até o fim da linha, para não cortar um widget no meio). */
const READ = 1500;

/** O tamanho escrito: a letra do japonês e do chinês ocupa duas. */
const span = (s: string) => s.length + (s.match(/[　-鿿가-힯＀-｠]/g)?.length ?? 0);
const percent = (n: number, cols: number, least: number) => Math.round(Math.min(100, Math.max(least, (n / cols) * 100)));

/** As larguras de `text` quebrado em linhas de `COLS` letras, palavra por palavra, as primeiras `MAX_LINES`. */
function lineWidths(text: string): number[] {
  const end = text.indexOf('\n', READ);
  const out: number[] = [];
  for (const line of plainText(end < 0 ? text : text.slice(0, end)).split('\n')) {
    let at = 0;
    for (const word of line.split(/\s+/)) {
      const n = span(word);
      if (!n) continue;
      if (at && at + 1 + n > COLS) {
        out.push(percent(at, COLS, 18));
        if (out.length === MAX_LINES) return out;
        at = n;
      } else at += n + (at ? 1 : 0);
      // a palavra maior que a linha (um link, o japonês sem espaços) segue nas de baixo
      for (; at > COLS; at -= COLS) {
        out.push(100);
        if (out.length === MAX_LINES) return out;
      }
    }
    if (at) out.push(percent(at, COLS, 18));
    if (out.length >= MAX_LINES) return out.slice(0, MAX_LINES);
  }
  return out;
}

/** Guardado por anotação (a parede refaz a lista das pastas a cada mudança; o texto, quase nunca). */
const known = new WeakMap<object, NoteSkeleton>();

/** As linhas mudas de uma anotação (ou de um desejo, com a descrição dele). `key`: o objeto dela, que muda com ela. */
export function noteSkeleton(key: object, title: string, text: string | undefined): NoteSkeleton {
  let s = known.get(key);
  if (!s) known.set(key, (s = { title: percent(span(title.trim()), TITLE_COLS, 30), lines: text?.trim() ? lineWidths(text) : [] }));
  return s;
}
