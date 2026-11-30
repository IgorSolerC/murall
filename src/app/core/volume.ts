import { WritableSignal, signal } from '@angular/core';
import { writeJson } from './storage';

/**
 * Os volumes do site, de 0 a 1, cada um num canal: o de tudo o que toca (`siteVolume`: os widgets de áudio e de vídeo,
 * o vinil das fichas de música, o sininho e a música do Pomodoro) e o só da música do Pomodoro (`pomodoroVolume`, por
 * cima do do site). Valem neste aparelho (localStorage, como as escolhas de Desempenho), e as abas abertas andam
 * juntas. Mudar aqui muda na hora o que está tocando.
 *
 * Calar guarda o volume de antes, e o alto-falante volta para ele. Cada canal é lido na primeira vez que alguém o
 * usa, e não no módulo: a limpeza do logout roda depois dos imports (regra do CLAUDE.md).
 */
const FULL = 1;
/** Abaixo disso, o volume não serve para voltar depois de calar. */
const SETTLE_MIN = 0.15;

interface Stored {
  v: number;
  /** Para onde o alto-falante volta depois de calar: o último volume solto (sem ele, o cheio). */
  antes?: number;
}

const clamp = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);

export class VolumeChannel {
  private state: WritableSignal<Stored> | null = null;

  /** `key`: a chave do aparelho (o prefixo é o que a limpeza do logout procura). */
  constructor(readonly key: string) {}

  private read(): Stored {
    try {
      const raw = JSON.parse(localStorage.getItem(this.key) ?? 'null') as Partial<Stored> | null;
      if (!raw || typeof raw !== 'object') return { v: FULL };
      return { v: clamp(raw.v, FULL), antes: raw.antes === undefined ? undefined : clamp(raw.antes, FULL) };
    } catch {
      return { v: FULL };
    }
  }

  private get now(): WritableSignal<Stored> {
    if (!this.state) {
      this.state = signal<Stored>(this.read());
      // outra aba mexeu: esta acompanha (o que já está tocando aqui também)
      if (typeof window !== 'undefined') {
        window.addEventListener('storage', (e) => {
          if (e.key === this.key || e.key === null) this.state!.set(this.read());
        });
      }
    }
    return this.state;
  }

  /** O volume, de 0 (calado) a 1. */
  readonly value = (): number => this.now().v;

  private write(next: Stored): void {
    this.now.set(next);
    writeJson(this.key, next);
  }

  /** Durante o arrasto: o volume muda na hora, e o de voltar (de antes de calar) fica onde estava. */
  set(v: number): void {
    const next = clamp(v, FULL);
    const cur = this.now();
    if (next === cur.v) return;
    this.write({ v: next, antes: cur.antes });
  }

  /**
   * A pessoa soltou a barra: é para lá que o alto-falante volta depois de calar. Os miúdos (do teclado descendo até o
   * zero, um a um) não contam: voltar a 3% seria quase calado.
   */
  settle(): void {
    const cur = this.now();
    if (cur.v >= SETTLE_MIN && cur.v !== cur.antes) this.write({ v: cur.v, antes: cur.v });
  }

  /** O alto-falante: cala, ou volta ao volume de antes de calar (sem nenhum, o cheio). */
  toggleMute(): void {
    const cur = this.now();
    if (cur.v > 0) this.write({ v: 0, antes: cur.v >= SETTLE_MIN ? cur.v : cur.antes });
    else this.write({ v: cur.antes && cur.antes > 0 ? cur.antes : FULL, antes: cur.antes });
  }
}

/** O volume de todo som do site. */
export const siteVolume = new VolumeChannel('meu-mural:volume');
/** O volume só da música do Pomodoro, por cima do do site (o sininho não muda). */
export const pomodoroVolume = new VolumeChannel('meu-mural:pomodoro-volume');

/** O volume do site, de 0 (calado) a 1. */
export const soundVolume = (): number => siteVolume.value();
/** O volume em que a música do Pomodoro toca: o do site vezes o dela. */
export const pomodoroMusicVolume = (): number => siteVolume.value() * pomodoroVolume.value();

export const setSoundVolume = (v: number): void => siteVolume.set(v);
export const settleSoundVolume = (): void => siteVolume.settle();
export const toggleMute = (): void => siteVolume.toggleMute();
