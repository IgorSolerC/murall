import { TreinoNoTexto, escreveTreino, treinoPadrao } from '../../../../contrato/api-v1/widgets-dicionario';
import { plural } from '../text';
import { MarkLookup, Word } from './dictionary';
import { DrillSetup, WAY_INFO, drillPool, trainable } from './drill';
import { refOfWord, resolveRefs } from './word-refs';

/**
 * O widget Treino ligado ao Treino do dicionário: o que está escrito vira a montagem da mesa (`setupOf`) e as palavras
 * que se treinam (`poolOf`), e a montagem feita na folha vira o que se escreve (`withSetup`). Puro.
 */

/** A montagem da mesa de um treino escrito. */
export function setupOf(t: TreinoNoTexto, words: readonly Word[]): DrillSetup {
  const picked = t.palavras.length > 0;
  return {
    ways: [...t.treinar],
    source: picked ? 'todas' : (t.de ?? 'todas'),
    // o treino ainda sem palavras começa no Escolher: um treino pronto é, quase sempre, de palavras escolhidas
    pick: picked || !t.de ? 'escolher' : 'todas',
    chosen: resolveRefs(words, t.palavras).found.map((w) => w.id),
    needs: picked ? treinoPadrao().escrita : { ...t.escrita },
    hints: [...t.dicas],
    show: [...t.mostrar],
    size: t.quantas,
    order: t.ordem,
    by: t.responder,
    wrong: t.erradas,
  };
}

/** O treino com a montagem feita na folha: o título, o jeito e a lista ficam como estavam. */
export function withSetup(t: TreinoNoTexto, s: DrillSetup, words: readonly Word[]): TreinoNoTexto {
  const byId = new Map(words.map((w) => [w.id, w]));
  const picked = s.pick === 'escolher';
  return {
    ...t,
    treinar: [...s.ways],
    palavras: picked ? s.chosen.flatMap((id) => byId.get(id) ?? []).map(refOfWord) : [],
    de: picked ? null : s.source,
    escrita: { ...s.needs },
    dicas: [...s.hints],
    mostrar: [...s.show],
    quantas: s.size,
    ordem: s.order ?? 'sorteio',
    responder: s.by ?? 'escrita',
    erradas: s.wrong ?? 'uma-vez',
  };
}

export interface DrillPool {
  /** As que se treinam, na ordem escrita (as escolhidas) ou na do dicionário. */
  pool: Word[];
  /** As escritas que não estão no dicionário, e as que estão mas não se treinam (〜ます). */
  lost: string[];
  untrainable: Word[];
}

/** As palavras de um treino escrito: as escolhidas, exatamente elas; ou as do De onde, de quem treina. */
export function poolOf(t: TreinoNoTexto, words: readonly Word[], marks: MarkLookup): DrillPool {
  if (t.palavras.length) {
    const { found, lost } = resolveRefs(words, t.palavras);
    return { pool: found.filter(trainable), lost: lost.map((r) => r.texto || r.id!), untrainable: found.filter((w) => !trainable(w)) };
  }
  return { pool: t.de ? drillPool(words, setupOf(t, words), marks) : [], lost: [], untrainable: [] };
}

const SOURCE_SAID = { aprendidas: 'das suas aprendidas', favoritas: 'das suas favoritas', todas: 'do dicionário inteiro' } as const;
const HINT_SAID = { som: 'som', romaji: 'romaji', traducao: 'tradução' } as const;
const SHOW_SAID = { escrito: 'escrito', falado: 'falado' } as const;

const any = (l: readonly string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ou ${l.at(-1)}`);

/** Os jeitos por extenso ("Escrever à mão e Português → japonês"). */
export function waysSaid(t: TreinoNoTexto): string {
  const l = t.treinar.map((w) => WAY_INFO[w].label);
  return l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`;
}

/** Quantas palavras, e de onde: "65 palavras", "20 de 65 palavras", "20 de 130 palavras, das suas aprendidas". */
export function wordsSaid(t: TreinoNoTexto, n: number): string {
  const drawn = t.quantas && t.quantas < n ? `${t.quantas} de ${plural(n, 'palavra', 'palavras')}` : plural(n, 'palavra', 'palavras');
  return t.palavras.length || !t.de ? drawn : `${drawn}, ${SOURCE_SAID[t.de]}`;
}

/** O que mais o treino diz: as dicas, como mostra o japonês e a ordem, só o que não é o de sempre. */
export function detailsSaid(t: TreinoNoTexto): string[] {
  const out: string[] = [];
  if (t.treinar.includes('escrever') && t.dicas.length < 3) out.push(`dica: ${any(t.dicas.map((d) => HINT_SAID[d]))}`);
  if (t.treinar.includes('jp-pt') && t.mostrar.length < 2) out.push(`japonês ${any(t.mostrar.map((m) => SHOW_SAID[m]))}`);
  if (t.ordem === 'lista' && t.palavras.length) out.push('na ordem da lista');
  if (t.responder === 'leitura' && t.escrita.kanji !== 'sem') out.push('pela leitura');
  if (t.erradas === 'voltam') out.push('as erradas voltam');
  return out;
}

/** O que o treino treina, para o carimbo dele: sem o título e a aparência (mudar o nome não apaga o resultado). */
export function drillIdentity(t: TreinoNoTexto): string {
  // as palavras pelo id quando têm (a mesma palavra escrita de outro jeito é a mesma)
  const palavras = t.palavras.map((p) => ({ texto: p.id ?? p.texto, id: null }));
  return (escreveTreino({ ...t, titulo: '', jeito: 'folha', lista: 'fechada', palavras }) ?? []).join('|');
}
