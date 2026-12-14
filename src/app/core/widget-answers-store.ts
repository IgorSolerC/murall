import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { semId } from '../../../contrato/api-v1/widget-id';
import { corDaQuestao } from '../../../contrato/api-v1/widget-questao';
import { stampAfter } from './dates';
import { keepsUnknown, onOtherTab, readJson, removeKey, storageFrozen, writeJson } from './storage';
import { fromOtherTab } from './tab-join';
import { AnswerKind, NO_ANSWERS, WidgetAnswer, WidgetAnswersState, answerIdKey, answerKey, answersCount, mergeAnswers, sanitizeAnswers } from './widget-answers';

/** As respostas deste navegador (saem na limpeza do logout pelo prefixo). */
export const WIDGET_ANSWERS_KEY = 'meu-mural:respostas-widgets:v1';

/**
 * O carimbo dos treinos de antes desta loja (core/dictionary/drill-results.ts guardava só neste aparelho): entra uma
 * vez, com a hora de cada um, e sai.
 */
export const OLD_DRILL_RESULTS_KEY = 'meu-mural:dicionario:treinos:v1';

function read(): WidgetAnswersState {
  try {
    return sanitizeAnswers(JSON.parse(localStorage.getItem(WIDGET_ANSWERS_KEY) ?? 'null'));
  } catch {
    return NO_ANSWERS;
  }
}

/** Os carimbos guardados à moda antiga (`{ chave: { right, total, day, at } }`), como respostas. */
function oldDrills(): WidgetAnswersState {
  const raw = readJson<Record<string, { right?: unknown; total?: unknown; day?: unknown; at?: unknown }>>(OLD_DRILL_RESULTS_KEY);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return NO_ANSWERS;
  const answers = Object.entries(raw).flatMap(([id, r]) => {
    const at = typeof r?.at === 'number' && Number.isFinite(r.at) ? new Date(r.at).toISOString() : null;
    return at ? [{ id, kind: 'treino', right: r.right, total: r.total, day: r.day, at }] : [];
  });
  return sanitizeAnswers({ answers });
}

/** Onde um widget guarda a resposta: pelo id (se tem) e pelo conteúdo (o de antes do id). */
export interface AnswerPlace {
  /** A chave em que se grava. */
  key: string;
  /** A chave do conteúdo, onde a resposta de antes do id pode estar (igual a `key` no widget sem id). */
  old: string;
}

/**
 * A chave de um widget: pelo `id:` escrito nele (o que fica quando o texto muda) e, sem ele, pelo conteúdo. `what`
 * diz o que conta como o mesmo widget (a Questão, a linha sem o id; o Treino, o que ele treina).
 */
export function answerPlace(kind: AnswerKind, id: string | null | undefined, what: string): AnswerPlace {
  const old = answerKey(kind, what);
  return { key: id ? answerIdKey(kind, id) : old, old };
}

/** O conteúdo de uma Questão para a chave: a linha dela sem o id e sem a cor (trocar a cor não perde a resposta). */
export const questionWhat = (args: readonly string[]): string =>
  semId(args)
    .filter((a) => !(/^\s*cor\s*:/i.test(a) && corDaQuestao(a.slice(a.indexOf(':') + 1))))
    .join('\u001f');

/**
 * As respostas de quem lê aos widgets (a Questão, o Treino; ver core/widget-answers.ts): guardadas neste navegador e,
 * com conta, no mural privado da nuvem (`respostas`, ver core/cloud-sync.ts), juntadas resposta a resposta.
 */
@Injectable({ providedIn: 'root' })
export class WidgetAnswers {
  readonly state = signal<WidgetAnswersState>(read());
  /** As respostas pela chave (as lápides também: o widget sem resposta olha para elas antes da de antes do id). */
  private readonly byId = computed(() => new Map(this.state().answers.map((a) => [a.id, a])));
  /** Quantas respostas dizem alguma coisa (as lápides não contam). */
  readonly count = computed(() => answersCount(this.state()));
  /** Sobe a cada resposta dada (ou apagada) neste aparelho: a sincronização olha para isto, não para a junção. */
  readonly answered = signal(0);

  constructor() {
    this.takeOldDrills();
    effect(() => writeJson(WIDGET_ANSWERS_KEY, this.state()));
    // outra aba respondeu: esta acompanha, sem gravar a de antes por cima
    // numa aba velha, o que outra build pôs e esta não conhece fica (ver core/keep-unknown.ts)
    keepsUnknown(WIDGET_ANSWERS_KEY, sanitizeAnswers);
    inject(DestroyRef).onDestroy(onOtherTab(WIDGET_ANSWERS_KEY, (before) => this.state.set(fromOtherTab(WIDGET_ANSWERS_KEY, before, this.state(), read, sanitizeAnswers))));
  }

  /**
   * A resposta de um widget, ou null. Pela chave dele; sem nada lá (nem lápide), a de antes do id, pelo conteúdo: a
   * questão escrita à mão que ganhou um id na folha continua respondida.
   */
  of(place: AnswerPlace): WidgetAnswer | null {
    const map = this.byId();
    const here = map.get(place.key) ?? (place.old !== place.key ? map.get(place.old) : undefined);
    return here && !here.gone ? here : null;
  }

  /** Grava a resposta do widget (mais nova que a de antes, mesmo que o relógio deste aparelho esteja atrás). */
  put(place: AnswerPlace, answer: Omit<WidgetAnswer, 'id' | 'at'>): void {
    this.set(place.key, answer);
  }

  /** Apaga a resposta do widget (o "Tentar de novo"): uma lápide, que também apaga nos outros aparelhos. */
  clear(place: AnswerPlace): void {
    const kind = (this.byId().get(place.key) ?? this.byId().get(place.old))?.kind;
    if (!kind) return;
    this.set(place.key, { kind, gone: true });
    // a de antes do id também sai: senão, ela voltaria a aparecer no lugar da apagada
    if (place.old !== place.key && this.of({ key: place.old, old: place.old })) this.set(place.old, { kind, gone: true });
  }

  /** Junta as respostas que vieram da nuvem (cada uma, a mudada por último). */
  merge(remote: WidgetAnswersState): void {
    const next = mergeAnswers(this.state(), remote);
    if (JSON.stringify(next) !== JSON.stringify(this.state())) this.state.set(next);
  }

  /** O que vai para a nuvem. */
  toSync(): WidgetAnswersState | null {
    return this.state().answers.length ? this.state() : null;
  }

  private set(id: string, answer: Omit<WidgetAnswer, 'id' | 'at'>): void {
    const before = this.byId().get(id);
    const next = { ...answer, id, at: stampAfter(before?.at) } as WidgetAnswer;
    this.state.set(mergeAnswers({ answers: this.state().answers.filter((a) => a.id !== id) }, { answers: [next] }));
    this.answered.update((n) => n + 1);
  }

  /** Os carimbos dos treinos de antes entram uma vez, e a chave velha sai (só depois de as respostas gravarem). */
  private takeOldDrills(): void {
    if (storageFrozen()) return;
    const old = oldDrills();
    if (!old.answers.length) {
      if (readJson(OLD_DRILL_RESULTS_KEY) !== null) removeKey(OLD_DRILL_RESULTS_KEY);
      return;
    }
    const next = mergeAnswers(old, this.state());
    if (writeJson(WIDGET_ANSWERS_KEY, next)) {
      this.state.set(next);
      removeKey(OLD_DRILL_RESULTS_KEY);
    }
  }
}
