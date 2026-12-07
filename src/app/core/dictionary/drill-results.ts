import { Injectable, inject } from '@angular/core';
import type { TreinoNoTexto } from '../../../../contrato/api-v1/widgets-dicionario';
import { localDay } from '../dates';
import { answerKey } from '../widget-answers';
import { AnswerPlace, OLD_DRILL_RESULTS_KEY, WidgetAnswers, answerPlace } from '../widget-answers-store';
import { drillIdentity } from './drill-widget';

/**
 * O resultado do último treino de cada widget Treino (PLANO-WIDGETS-DICIONARIO.md, seção 4): o carimbo "18 de 20 · hoje"
 * da anotação. É de quem treinou: não vai para o texto (a anotação compartilhada não muda por alguém ter treinado), e
 * mora nas respostas dos widgets (core/widget-answers-store.ts), que vão para a conta e atravessam os aparelhos
 * (PLANO-QUESTAO.md, seção 4b). O treino é achado pelo `id:` dele e, sem, pelo que ele treina (`drillKey`): o mesmo
 * treino sem id em duas anotações tem o mesmo carimbo.
 */

/** Onde o carimbo morava antes das respostas dos widgets (entra nelas uma vez e sai). */
export const DRILL_RESULTS_KEY = OLD_DRILL_RESULTS_KEY;

export interface DrillResult {
  right: number;
  total: number;
  /** O dia (AAAA-MM-DD) e a hora em que acabou, em milissegundos. */
  day: string;
  at: number;
}

/** A chave de um treino pelo que ele treina: duas contas FNV do texto (62 bits: não se esbarram). */
export function drillKey(what: string): string {
  return answerKey('treino', what);
}

/** Onde o carimbo de um treino mora: pelo id dele e, sem (ou do tempo de antes do id), pelo que ele treina. */
export function drillPlace(t: TreinoNoTexto): AnswerPlace {
  return answerPlace('treino', t.id, drillIdentity(t));
}

@Injectable({ providedIn: 'root' })
export class DrillResults {
  private readonly answers = inject(WidgetAnswers);

  of(place: AnswerPlace): DrillResult | null {
    const a = this.answers.of(place);
    if (a?.kind !== 'treino' || a.right === undefined || a.total === undefined || !a.day) return null;
    return { right: a.right, total: a.total, day: a.day, at: Date.parse(a.at) };
  }

  put(place: AnswerPlace, right: number, total: number, now = new Date()): void {
    this.answers.put(place, { kind: 'treino', right, total, day: localDay(now) });
  }

  /** O resultado de um treino volta ao de antes (o Desfazer do fim); sem nenhum antes, sai (e sai nos outros aparelhos). */
  back(place: AnswerPlace, before: DrillResult | null): void {
    if (before) this.answers.put(place, { kind: 'treino', right: before.right, total: before.total, day: before.day });
    else this.answers.clear(place);
  }
}
