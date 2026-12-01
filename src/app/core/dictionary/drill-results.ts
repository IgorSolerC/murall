import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { localDay } from '../dates';
import { onOtherTab, readJson, writeJson } from '../storage';

/**
 * O resultado do último treino de cada widget Treino (PLANO-WIDGETS-DICIONARIO.md, seção 4): o carimbo "18 de 20 · hoje"
 * da anotação. É de quem treinou, neste aparelho: não vai para o texto (a anotação compartilhada não muda por alguém ter
 * treinado) nem para a nuvem, e sai na limpeza do logout pelo prefixo. O treino é achado pelo que ele treina
 * (`drillKey`): o mesmo treino em duas anotações tem o mesmo carimbo, e mudar o treino começa outro.
 */
export const DRILL_RESULTS_KEY = 'meu-mural:dicionario:treinos:v1';

export interface DrillResult {
  right: number;
  total: number;
  /** O dia (AAAA-MM-DD) e a hora em que acabou, em milissegundos. */
  day: string;
  at: number;
}

/** Quantos treinos ficam guardados (os mais antigos saem). */
export const RESULTS_MAX = 400;

type Results = Readonly<Record<string, DrillResult>>;

const count = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10_000;

export function sanitizeResults(raw: unknown): Results {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const ok = Object.entries(raw as Record<string, Partial<DrillResult> | null>).filter(
    ([k, r]) => /^[a-z0-9]{1,40}$/.test(k) && !!r && count(r.right) && count(r.total) && r.right <= r.total && r.total > 0 && typeof r.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.day) && Number.isFinite(r.at),
  ) as [string, DrillResult][];
  return newest(ok.map(([k, r]) => [k, { right: r.right, total: r.total, day: r.day, at: r.at }]));
}

function newest(list: [string, DrillResult][]): Results {
  return Object.fromEntries(list.sort((a, b) => b[1].at - a[1].at).slice(0, RESULTS_MAX));
}

/** De dois lados (esta aba e o navegador), o mais novo de cada treino. */
export function mergeResults(a: Results, b: Results): Results {
  const out = new Map(Object.entries(a));
  for (const [k, r] of Object.entries(b)) if ((out.get(k)?.at ?? -1) < r.at) out.set(k, r);
  return newest([...out]);
}

/** A chave de um treino pelo que ele treina: duas contas FNV do texto (62 bits: não se esbarram). */
export function drillKey(what: string): string {
  const fnv = (seed: number) => {
    let h = seed >>> 0;
    for (let i = 0; i < what.length; i++) h = Math.imul(h ^ what.charCodeAt(i), 0x01000193) >>> 0;
    return h.toString(36);
  };
  return `t${fnv(0x811c9dc5)}x${fnv(0x2f7a31c9)}`;
}

@Injectable({ providedIn: 'root' })
export class DrillResults {
  private readonly state = signal<Results>(sanitizeResults(readJson(DRILL_RESULTS_KEY)));

  constructor() {
    inject(DestroyRef).onDestroy(onOtherTab(DRILL_RESULTS_KEY, () => this.state.update((s) => mergeResults(s, sanitizeResults(readJson(DRILL_RESULTS_KEY))))));
  }

  of(key: string): DrillResult | null {
    return this.state()[key] ?? null;
  }

  put(key: string, right: number, total: number, now = new Date()): void {
    this.state.update((s) => mergeResults(mergeResults(s, sanitizeResults(readJson(DRILL_RESULTS_KEY))), { [key]: { right, total, day: localDay(now), at: now.getTime() } }));
    writeJson(DRILL_RESULTS_KEY, this.state());
  }

  /** O resultado de um treino volta ao de antes (o Desfazer do fim). */
  back(key: string, before: DrillResult | null): void {
    this.state.update((s) => {
      const { [key]: _, ...rest } = mergeResults(s, sanitizeResults(readJson(DRILL_RESULTS_KEY)));
      return before ? { ...rest, [key]: before } : rest;
    });
    writeJson(DRILL_RESULTS_KEY, this.state());
  }
}
