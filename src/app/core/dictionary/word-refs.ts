import type { PalavraEscrita } from '../../../../contrato/api-v1/widgets-dicionario';
import { Word } from './dictionary';
import { looseRomaji, toHiragana } from './kana';

/**
 * As palavras escritas num widget (`来る#JP0039`, `行く`, `taberu`) achadas no dicionário: pelo id; senão, pela escrita,
 * pela leitura e pelo romaji, nessa ordem. Das homógrafas, a primeira na ordem de estudo. Puro.
 */

interface RefIndex {
  byId: Map<string, Word>;
  byText: Map<string, Word>;
  byReading: Map<string, Word>;
  byRomaji: Map<string, Word>;
}

/** Um índice por lista de palavras (o dicionário não muda: montado uma vez). */
const indexes = new WeakMap<readonly Word[], RefIndex>();

const bare = (t: string) => t.replace(/[〜～？?\s]/g, '');

function indexOf(words: readonly Word[]): RefIndex {
  let ix = indexes.get(words);
  if (!ix) {
    ix = { byId: new Map(), byText: new Map(), byReading: new Map(), byRomaji: new Map() };
    const put = (m: Map<string, Word>, k: string, w: Word) => {
      if (k && !m.has(k)) m.set(k, w);
    };
    for (const w of [...words].sort((a, b) => a.order - b.order)) {
      ix.byId.set(w.id, w);
      put(ix.byText, w.text, w);
    }
    // a escrita sem o 〜 e sem o ？ só depois das escritas inteiras (人 é 人, não 〜人)
    for (const w of [...words].sort((a, b) => a.order - b.order)) {
      put(ix.byText, bare(w.text), w);
      put(ix.byReading, bare(toHiragana(w.reading)), w);
      put(ix.byRomaji, looseRomaji(w.romaji), w);
    }
    indexes.set(words, ix);
  }
  return ix;
}

/** O verbete de uma palavra escrita, ou null. */
export function wordOfRef(words: readonly Word[], ref: PalavraEscrita): Word | null {
  const ix = indexOf(words);
  const byId = ref.id ? ix.byId.get(ref.id) : undefined;
  if (byId) return byId;
  const t = ref.texto.normalize('NFC').trim();
  if (!t) return null;
  // só o id, escrito sem o "#"
  const solo = /^JP\d{4}$/.test(t) ? ix.byId.get(t) : undefined;
  return solo ?? ix.byText.get(t) ?? ix.byText.get(bare(t)) ?? ix.byReading.get(bare(toHiragana(t))) ?? (/^[a-zāâīîūûēêōô'?\s-]+$/i.test(t) ? ix.byRomaji.get(looseRomaji(t)) : undefined) ?? null;
}

/** As palavras achadas (sem repetir, na ordem escrita) e as que não estão no dicionário. */
export function resolveRefs(words: readonly Word[], refs: readonly PalavraEscrita[]): { found: Word[]; lost: PalavraEscrita[] } {
  const found = new Set<Word>();
  const lost: PalavraEscrita[] = [];
  for (const r of refs) {
    const w = wordOfRef(words, r);
    if (w) found.add(w);
    else lost.push(r);
  }
  return { found: [...found], lost };
}

/** Uma palavra do dicionário como o widget a escreve. */
export function refOfWord(w: Word): PalavraEscrita {
  return { texto: w.text, id: w.id };
}
