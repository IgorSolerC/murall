/**
 * As respostas de quem lê aos widgets que se respondem (PLANO-QUESTAO.md, seção 4b): a Questão (as escolhidas e se já
 * respondeu) e o Treino do Dicionário (o carimbo "18 de 20 · hoje"). São de quem respondeu, nunca do texto: a anotação
 * compartilhada não muda por alguém ter respondido. Guardadas neste navegador e, com conta, no mural privado da nuvem
 * (`respostas`), juntadas resposta a resposta: vale a mudada por último (o molde das marcas do Dicionário). Puro.
 *
 * Cada resposta é achada pelo `id` do widget (`q:k3f9a2`, `t:k3f9a2`), que não muda quando se mexe no texto da questão
 * ou nas palavras do treino; o widget escrito à mão, sem id, é achado pelo conteúdo (`answerKey`). O "Tentar de novo"
 * (e o Desfazer do treino, quando não havia nada antes) é uma lápide com hora (`gone`): o apagar também atravessa os
 * aparelhos, e a resposta de antes, de outro aparelho, não volta.
 */

/** Os widgets que guardam resposta. */
export type AnswerKind = 'questao' | 'treino';

export interface WidgetAnswer {
  /** A chave do widget: `q:` ou `t:` e o id dele, ou a conta do conteúdo (`answerKey`). */
  id: string;
  kind: AnswerKind;
  /** Questão: as alternativas escolhidas (a contar de 0), em ordem. */
  chosen?: number[];
  /** Questão: já apertou Responder. */
  sent?: boolean;
  /**
   * Questão: a forma das alternativas quando ela respondeu (o modo, quantas e quais certas). As escolhidas são
   * posições: se o autor puser, tirar ou mudar de lugar as alternativas, a resposta de antes apontaria para outras, e
   * deixa de valer (corrigir o texto de uma não muda a forma).
   */
  alts?: string;
  /** Treino: quantas acertou, de quantas, e o dia (AAAA-MM-DD) em que acabou. */
  right?: number;
  total?: number;
  day?: string;
  /** Apagada (o "Tentar de novo"): fica só a hora, para a junção. */
  gone?: true;
  /** Quando mudou por último (ISO): a junção fica com a mais nova. */
  at: string;
}

export interface WidgetAnswersState {
  answers: WidgetAnswer[];
}

export const NO_ANSWERS: WidgetAnswersState = { answers: [] };

/** Quantas respostas ficam guardadas, lápides incluídas (as mais velhas saem). */
export const ANSWERS_MAX = 3000;

const ID_RE = /^[\w:#-]{1,80}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const isStamp = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v));
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10_000;

function sanitizeAnswer(raw: unknown): WidgetAnswer | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r['id'] !== 'string' || !ID_RE.test(r['id']) || !isStamp(r['at'])) return null;
  if (r['kind'] !== 'questao' && r['kind'] !== 'treino') return null;
  const a: WidgetAnswer = { id: r['id'], kind: r['kind'], at: r['at'] };
  if (r['gone'] === true) return { ...a, gone: true };
  if (a.kind === 'questao') {
    const chosen = Array.isArray(r['chosen']) ? r['chosen'].filter((i): i is number => Number.isInteger(i) && i >= 0 && i < 12) : [];
    a.chosen = [...new Set(chosen)].sort((x, y) => x - y);
    if (r['sent'] === true) a.sent = true;
    if (typeof r['alts'] === 'string' && /^[a-z0-9]{1,40}$/.test(r['alts'])) a.alts = r['alts'];
    return a;
  }
  if (!isCount(r['right']) || !isCount(r['total']) || r['right'] > r['total'] || r['total'] === 0) return null;
  if (typeof r['day'] !== 'string' || !DAY_RE.test(r['day'])) return null;
  return { ...a, right: r['right'], total: r['total'], day: r['day'] };
}

/** A mais nova fica; no mesmo instante, a maior pelo texto (os dois aparelhos escolhem a mesma). */
function newer(a: WidgetAnswer | undefined, b: WidgetAnswer): boolean {
  if (!a) return true;
  if (b.at !== a.at) return b.at > a.at;
  return JSON.stringify(b) > JSON.stringify(a);
}

/** As mais novas primeiro até o teto; guardadas pela chave, para as duas pontas escreverem igual. */
function ordered(map: Map<string, WidgetAnswer>): WidgetAnswersState {
  let list = [...map.values()];
  if (list.length > ANSWERS_MAX) list = list.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, ANSWERS_MAX);
  return { answers: list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) };
}

export function sanitizeAnswers(raw: unknown): WidgetAnswersState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return NO_ANSWERS;
  const list = (raw as Record<string, unknown>)['answers'];
  const map = new Map<string, WidgetAnswer>();
  // um teto de leitura, só contra lixo (o de guardar é o `ANSWERS_MAX`)
  for (const item of Array.isArray(list) ? list.slice(0, ANSWERS_MAX * 4) : []) {
    const a = sanitizeAnswer(item);
    if (a && newer(map.get(a.id), a)) map.set(a.id, a);
  }
  return ordered(map);
}

/** As respostas de dois lados juntas, uma a uma: vale a mudada por último. */
export function mergeAnswers(here: WidgetAnswersState, there: WidgetAnswersState): WidgetAnswersState {
  const map = new Map<string, WidgetAnswer>();
  for (const a of [...here.answers, ...there.answers]) if (newer(map.get(a.id), a)) map.set(a.id, a);
  return ordered(map);
}

/** O que vai para a nuvem: null sem nenhuma (o mural de antes das respostas fica com a mesma impressão). */
export function answersToSync(state: WidgetAnswersState): WidgetAnswersState | null {
  return state.answers.length ? state : null;
}

/** Quantas respostas dizem alguma coisa (as lápides não contam). */
export function answersCount(state: WidgetAnswersState): number {
  return state.answers.filter((a) => !a.gone).length;
}

/** A chave de um widget pelo id escrito nele (`q:k3f9a2`). */
export function answerIdKey(kind: AnswerKind, id: string): string {
  return `${kind === 'questao' ? 'q' : 't'}:${id}`;
}

/**
 * A chave de um widget pelo que ele é (o widget sem id): duas contas FNV do texto (62 bits: não se esbarram). A do
 * Treino é a de sempre (`t…x…`, a mesma do carimbo de antes desta loja); a da Questão leva o `q` na frente.
 */
export function answerKey(kind: AnswerKind, what: string): string {
  const fnv = (seed: number) => {
    let h = seed >>> 0;
    for (let i = 0; i < what.length; i++) h = Math.imul(h ^ what.charCodeAt(i), 0x01000193) >>> 0;
    return h.toString(36);
  };
  return `${kind === 'questao' ? 'q' : 't'}${fnv(0x811c9dc5)}x${fnv(0x2f7a31c9)}`;
}
