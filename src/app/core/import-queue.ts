import { computed, signal } from '@angular/core';

/**
 * A fila de trazer arquivos do computador (as imagens da galeria, PLANO-FILA-IMAGENS.md; os textos do mural de
 * anotações, PLANO-SOLTAR-NOTAS.md): os arquivos soltos (ou escolhidos) entram aqui e são lidos um por vez, em
 * lotes. Cada lote chega à galeria (ou ao mural) assim que fica pronto (a página pergunta das grandes, se for preciso,
 * e faz as obras), e só então o próximo é lido: as obras aparecem enquanto o resto espera, e a
 * memória guarda no máximo um lote de imagens lidas. Soltar outra leva no meio entra no fim da fila.
 *
 * A fila não sabe ler nem fazer obras: quem usa dá o `read` (o arquivo lido, ou por que não abriu) e o `land` (o
 * lote pronto, com a pergunta e as obras feitas). Ela conta: quantas entraram, quantas já foram lidas, quantas
 * chegaram, e cada arquivo que ficou de fora com o motivo. No fim, `done` recebe tudo isso, uma vez por leva.
 */

/** Até quantas imagens num lote (as de uma soltada comum cabem num lote só: a mesma pergunta de sempre). */
export const LOTE_MAX = 24;
/** Até quantos bytes de pixels lidos um lote guarda (uma imagem de 2048 × 2048 são 16 MB). */
export const LOTE_BYTES = 192 * 1024 * 1024;

/** Por que um arquivo não virou pixel art (ou anotação). */
export type LeftReason = 'nao-imagem' | 'nao-texto' | 'nao-abriu' | 'grande' | 'transparente' | 'cheia' | 'parou' | 'cancelou' | 'saiu';

export interface LeftFile {
  name: string;
  why: LeftReason;
}

/** Um arquivo lido: a imagem (como a página a quer), o peso dela na memória e se ela pergunta (maior que 64). */
export type QueueRead<T> = { image: T; bytes: number } | { fail: 'nao-abriu' | 'grande' };

/** O que a página fez de um lote. */
export interface LoteLanded<P> {
  made: P[];
  /** Os que ficaram de fora no caminho (toda transparente, a galeria encheu). */
  left: LeftFile[];
  /** A pergunta foi cancelada: a fila para, e o lote não veio (nada dele em `made` nem em `left`). */
  cancelled?: boolean;
}

/** O lote: as imagens, o lugar da leva (`W`: na galeria, a pasta), e se ainda há mais na fila depois dele. */
export interface Lote<T, W = string | null> {
  images: T[];
  folder: W;
  /** O primeiro lote desta leva (a parede vai até ele). */
  first: boolean;
  /** Quantas imagens ainda esperam na fila depois deste lote. */
  after: number;
}

/** O fim de uma leva. */
export interface QueueDone<P> {
  made: P[];
  left: LeftFile[];
}

export interface QueueHost<T, P, W = string | null> {
  read(file: File): Promise<QueueRead<T>>;
  land(lote: Lote<T, W>): Promise<LoteLanded<P>>;
  /** Cabe mais alguma obra na galeria? Cheia, a fila para na hora (o resto nem é lido). */
  full(): boolean;
  done(result: QueueDone<P>): void;
}

/** Um respiro entre uma imagem e outra: a página desenha o andamento e responde ao toque. */
export function breathe(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}

export class ImportQueue<T, P, W = string | null> {
  private readonly jobs: { files: File[]; folder: W }[] = [];
  /** Imagens que entraram nesta leva. */
  readonly total = signal(0);
  /** Já lidas (as que não abriram contam: já passaram). */
  readonly read = signal(0);
  /** Já viraram obras. */
  readonly made = signal(0);
  /** A fila está andando. */
  readonly running = signal(false);
  /** Quantas faltam ler. */
  readonly waiting = computed(() => this.total() - this.read());
  private stopped: 'parou' | 'saiu' | null = null;
  private result: QueueDone<P> = { made: [], left: [] };
  private loop: Promise<void> | null = null;

  constructor(
    private readonly host: QueueHost<T, P, W>,
    private readonly limits = { count: LOTE_MAX, bytes: LOTE_BYTES },
  ) {}

  /**
   * Põe os arquivos no fim da fila, para a pasta `folder` (os que não são imagem já vêm em `left`); a fila anda se
   * estava parada. A promessa acaba quando a fila esvazia (a leva inteira, com o que entrou no meio).
   */
  add(files: readonly File[], folder: W, left: readonly LeftFile[] = []): Promise<void> {
    // a fila está parando (Parar, ou a página saindo): a leva nova espera ela acabar e começa outra, sem ser contada
    // como parada
    if (this.stopped && this.loop) return this.loop.then(() => this.add(files, folder, left));
    if (!this.running()) {
      this.stopped = null;
      this.result = { made: [], left: [] };
      this.total.set(0);
      this.read.set(0);
      this.made.set(0);
    }
    this.result.left.push(...left);
    if (files.length) {
      this.jobs.push({ files: [...files], folder });
      this.total.update((n) => n + files.length);
    }
    if (!this.loop) this.loop = this.run().finally(() => (this.loop = null));
    return this.loop;
  }

  /** Para a fila: o que já chegou fica; o lote no meio e o resto não vêm (`why` diz por quê, no aviso). */
  stop(why: 'parou' | 'saiu' = 'parou'): void {
    if (this.running() && !this.stopped) this.stopped = why;
  }

  private async run(): Promise<void> {
    this.running.set(true);
    let first = true;
    try {
      while (this.jobs.length && !this.stopped) {
        const job = this.jobs[0];
        if (this.host.full()) {
          this.leaveRest('cheia');
          break;
        }
        const images: T[] = [];
        const names: string[] = [];
        let bytes = 0;
        while (job.files.length && images.length < this.limits.count && bytes < this.limits.bytes && !this.stopped) {
          const file = job.files.shift()!;
          let got: QueueRead<T>;
          try {
            got = await this.host.read(file);
          } catch {
            got = { fail: 'nao-abriu' };
          }
          this.read.update((n) => n + 1);
          if ('fail' in got) this.result.left.push({ name: file.name, why: got.fail });
          else {
            images.push(got.image);
            names.push(file.name);
            bytes += got.bytes;
          }
          await breathe();
        }
        if (!job.files.length && this.jobs[0] === job) this.jobs.shift();
        if (this.stopped) {
          for (const name of names) this.result.left.push({ name, why: this.stopped });
          break;
        }
        if (!images.length) continue;
        let landed: LoteLanded<P>;
        try {
          landed = await this.host.land({ images, folder: job.folder, first, after: this.waiting() });
        } catch {
          // (um erro no meio não pode calar a leva: o lote conta como não aberto, e a fila segue)
          landed = { made: [], left: names.map((name) => ({ name, why: 'nao-abriu' as const })) };
        }
        this.result.left.push(...landed.left);
        if (landed.made.length) {
          first = false;
          this.result.made.push(...landed.made);
          this.made.update((n) => n + landed.made.length);
        }
        if (landed.cancelled) {
          // (a folha fechada porque a página saiu não foi um Cancelar: o aviso diz o motivo de verdade)
          // (o lote cancelado não veio inteiro: a página não traz nada dele)
          const why = this.stopped ?? 'cancelou';
          for (const name of names) this.result.left.push({ name, why });
          this.leaveRest(why);
          break;
        }
        // (o "Só as pequenas": as grandes que não vieram foram escolha, não falha)
      }
      if (this.stopped) this.leaveRest(this.stopped);
    } finally {
      this.jobs.length = 0;
      this.running.set(false);
      const result = this.result;
      this.result = { made: [], left: [] };
      this.host.done(result);
    }
  }

  /** Todo o resto da fila fica de fora, pelo motivo. */
  private leaveRest(why: LeftReason): void {
    for (const job of this.jobs) for (const f of job.files) this.result.left.push({ name: f.name, why });
    const n = this.jobs.reduce((k, j) => k + j.files.length, 0);
    this.jobs.length = 0;
    this.read.update((k) => k + n);
  }
}
