import { Injectable, inject, signal } from '@angular/core';
import { CloudAccount, CloudError } from './cloud-account';
import { ImageStore, StoredImage } from './image-store';
import { inPool } from './pool';
import { PIXEL_TYPE } from './images';
import { headerOf, isAse } from './aseprite/ase-file';
import { Cloud } from './cloud-config';
import { oneTabAtATime } from './tab-lock';

/** Por que as imagens pararam de subir, para a folha da imagem e o Sair dizerem. */
export interface ImageSendProblem {
  code: string;
  message: string;
}

/** O porquê curto, para caber numa frase ("…ainda não subiu para a nuvem (sem conexão)"). */
export function shortReason(problem: ImageSendProblem | null): string | null {
  if (!problem) return null;
  const known: Record<string, string> = {
    'sem-rede': 'sem conexão',
    'imagens-hoje': 'chegou ao limite de imagens do dia',
    'cota-imagens': 'o espaço de imagens da sua conta acabou',
    'imagens-cheio': 'a nuvem está sem lugar para imagens',
    'cota-diaria': 'a nuvem chegou ao limite de hoje',
  };
  return known[problem.code] ?? 'a nuvem não aceitou agora';
}

/** Quanto tempo a fila espera depois de um "não" que não passa logo (o limite do dia, a cota, a nuvem cheia). */
const WAIT_AFTER: Record<string, number> = {
  'imagens-hoje': 60 * 60_000,
  'cota-imagens': 60 * 60_000,
  'imagens-cheio': 6 * 60 * 60_000,
  'cota-diaria': 60 * 60_000,
  'imagens-indisponiveis': 15 * 60_000,
  'imagem-tipo': 15 * 60_000,
};
/** O que a nuvem nunca vai aceitar para aquela imagem (mandar de novo não adianta). */
const NEVER = new Set(['imagem-grande', 'imagem-tipo', 'imagem-vazia', 'imagem-id-em-uso', 'imagem-diferente']);
/** Depois de não achar uma imagem na nuvem, quanto esperar para perguntar de novo. */
const MISSING_RETRY_MS = 60_000;
/** Quantas imagens descem ao mesmo tempo (um aparelho novo abrindo um mural cheio não dispara cem pedidos). */
const PARALLEL = 4;
/** Quantas imagens sobem ao mesmo tempo, depois de a primeira dizer que a nuvem está aceitando. */
const SEND_AT_ONCE = 3;
/** Pedidos feitos dentro deste tempo são da mesma tela: a tela mais nova passa na frente da de antes. */
const SCREEN_MS = 250;
/** Quanto espera quando a nuvem diz "devagar" (o freio dela é por minuto), e quantas vezes. */
const SLOW_MS = 15_000;
const SLOW_TRIES = 8;

/** Uma descida esperando a vez. */
interface Waiting {
  id: string;
  screen: number;
  go: () => void;
}

/**
 * As imagens coladas e a nuvem (PLANO-IMAGENS.md, rodada 3): a fila que manda as que só estão aqui
 * (`PUT /v1/imagens/:id`, uma por vez) e a descida da que falta neste aparelho (`GET`, até quatro ao
 * mesmo tempo). Quem decide quando mandar é a sincronização (core/cloud-sync.ts): só com a conta dona
 * do mural deste navegador.
 *
 * Com muitas de uma vez (PLANO-GRANDES-VOLUMES.md), desce primeiro a tela mais nova (rolar, ou trocar de aba, passa na
 * frente do que se pediu antes), a que saiu da tela antes da vez não desce, e o "devagar" da nuvem faz esperar, sem
 * dar a imagem por perdida.
 *
 * O plano grátis é poupado: cada imagem sobe uma vez; cada aparelho baixa cada imagem uma vez (fica no
 * IndexedDB); a que falta na nuvem só é pedida de novo depois de um minuto; e um "não" que não passa
 * logo (o limite do dia, a cota da conta, a nuvem cheia) para a fila por um tempo, em vez de insistir a
 * cada sincronização.
 */
@Injectable({ providedIn: 'root' })
export class ImageSync {
  private readonly account = inject(CloudAccount);
  private readonly images = inject(ImageStore);
  private readonly cloud = inject(Cloud);

  /** O último "não" da nuvem para a fila (null: subindo, ou nada a subir). */
  readonly problem = signal<ImageSendProblem | null>(null);
  /** Sobe a cada rodada da sincronização: quem não achou uma imagem procura de novo (passado o minuto). */
  readonly round = signal(0);

  private sending: Promise<void> | null = null;
  private waitUntil = 0;
  private readonly missing = new Map<string, number>();
  private readonly loading = new Map<string, Promise<string | null>>();
  private active = 0;
  /** As descidas esperando a vez (ver `nextWaiting`). */
  private readonly queue: Waiting[] = [];
  /** Quantas peças da tela querem cada imagem (a que ninguém quer mais não desce), e as pedidas sem peça (sempre descem). */
  private readonly wants = new Map<string, number>();
  private readonly must = new Set<string>();
  private screen = 0;
  private lastAsk = 0;
  /** A nuvem pediu para ir devagar: até quando as descidas esperam. */
  private slowUntil = 0;
  /** Quantas sobem e quantas descem agora, para o bilhete de andamento (null: nenhuma). */
  readonly uploading = signal<{ done: number; total: number } | null>(null);
  readonly downloading = signal<{ done: number; total: number } | null>(null);

  /** Manda as que só estão aqui, uma por vez; para no primeiro "não" que não é só daquela imagem. */
  send(now = Date.now()): Promise<void> {
    if (this.sending) return this.sending;
    if (now < this.waitUntil || !this.account.signedIn()) return Promise.resolve();
    // uma aba por vez: colar sobe na hora, fora da vez da sincronização, e a outra aba mandaria a mesma
    // imagem, gastando o limite do dia. A fila é lida já com a vez: o que a outra mandou não está mais nela
    this.sending = oneTabAtATime('meu-mural:imagens', () => this.sendAll()).finally(() => (this.sending = null));
    return this.sending;
  }

  private async sendAll(): Promise<void> {
    const pending = await this.images.pending();
    const first = pending[0];
    if (!first) return;
    let done = 0;
    const step = (n: number) => this.uploading.set({ done: n, total: pending.length });
    step(0);
    try {
      // a primeira vai sozinha: com a nuvem cheia (ou sem rede), as outras nem saem
      if (!(await this.sendOne(first))) return;
      step(++done);
      const rest = pending.slice(1);
      let refused = false;
      await inPool(
        SEND_AT_ONCE,
        () => (refused ? null : (rest.shift() ?? null)),
        async (image) => {
          if (await this.sendOne(image)) step(++done);
          else refused = true;
        },
      );
    } finally {
      this.uploading.set(null);
    }
  }

  /** Manda uma; false quando a nuvem disse um "não" que vale para todas (a fila para). */
  private async sendOne(image: StoredImage): Promise<boolean> {
    try {
      await this.account.requestRaw(`/v1/imagens/${image.id}`, { method: 'PUT', body: image.blob, headers: { 'Content-Type': image.tipo } });
      await this.images.mark(image.id, 'na-nuvem');
      this.problem.set(null);
      return true;
    } catch (error) {
      if (!(error instanceof CloudError)) throw error;
      // (a nuvem de antes das pixel arts recusa o tipo: a pixel art espera o deploy, e não fica recusada para sempre)
      if (NEVER.has(error.code) && !(error.code === 'imagem-tipo' && image.tipo === PIXEL_TYPE)) {
        // (a pixel art convertida noutro aparelho da conta tem o mesmo id, e o zlib de lá pode ter outro tamanho: é a mesma)
        await this.images.mark(image.id, image.tipo === PIXEL_TYPE && error.code === 'imagem-diferente' ? 'na-nuvem' : 'recusada');
        return true;
      }
      this.problem.set({ code: error.code, message: error.message });
      this.waitUntil = Date.now() + (WAIT_AFTER[error.code] ?? 0);
      return false;
    }
  }

  /**
   * A nuvem disse que o mural usa estas imagens e ela não as tem (apagadas por estarem soltas enquanto um
   * aparelho que as usava ficou fora): as que estão aqui, suas, voltam para a fila e sobem de novo.
   */
  async lost(ids: readonly string[]): Promise<number> {
    let again = 0;
    for (const id of ids) {
      const image = await this.images.get(id);
      if (!image || image.alheia || image.estado !== 'na-nuvem') continue;
      await this.images.mark(id, 'local');
      again++;
    }
    return again;
  }

  /** Começa a próxima rodada: a fila pode tentar de novo depois de esperar (a pessoa pediu, ou apagou uma). */
  retry(): void {
    this.waitUntil = 0;
  }

  /**
   * O endereço da imagem que não está neste aparelho, baixada da nuvem com a sessão (e guardada aqui),
   * ou null: fora da conta, a nuvem não tem (ou não é sua), ou pediu há menos de um minuto.
   */
  fetch(id: string, now = Date.now()): Promise<string | null> {
    this.must.add(id);
    const job = this.ask(id, now);
    // (a marca sai com a descida; sem nenhuma, sai já)
    if (!this.loading.has(id)) this.must.delete(id);
    return job;
  }

  /**
   * Como `fetch`, para uma peça da tela: `release` diz que ela saiu (rolou para longe, fechou). A que ninguém quer mais
   * quando chega a vez dela não desce.
   */
  want(id: string, now = Date.now()): { url: Promise<string | null>; release: () => void } {
    this.wants.set(id, (this.wants.get(id) ?? 0) + 1);
    let held = true;
    return {
      // (soltou e pediu de novo, e a descida de antes tinha acabado de desistir: pede outra)
      url: this.ask(id, now).then((url) => url ?? (held && this.account.signedIn() && !this.missing.has(id) ? this.ask(id, Date.now()) : null)),
      release: () => {
        if (!held) return;
        held = false;
        const n = (this.wants.get(id) ?? 1) - 1;
        if (n > 0) this.wants.set(id, n);
        else this.wants.delete(id);
      },
    };
  }

  private ask(id: string, now: number): Promise<string | null> {
    if (!this.account.signedIn()) return Promise.resolve(null);
    const known = this.loading.get(id);
    if (known) return known;
    const missed = this.missing.get(id);
    if (missed !== undefined && now - missed < MISSING_RETRY_MS) return Promise.resolve(null);
    if (now - this.lastAsk > SCREEN_MS) this.screen++;
    this.lastAsk = now;
    this.tell(1, 0);
    const job = this.slot(id, () => (this.must.has(id) || this.wants.has(id) ? this.download(id) : Promise.resolve(null))).finally(() => {
      this.loading.delete(id);
      this.must.delete(id);
      this.tell(0, 1);
    });
    this.loading.set(id, job);
    return job;
  }

  /** O andamento das descidas: `asked` a mais pedidas, `done` a mais terminadas (todas terminadas: acabou). */
  private tell(asked: number, done: number): void {
    const p = this.downloading() ?? { done: 0, total: 0 };
    const next = { done: p.done + done, total: p.total + asked };
    this.downloading.set(next.done >= next.total ? null : next);
  }

  private async download(id: string): Promise<string | null> {
    for (let tries = 0; ; tries++) {
      const wait = this.slowUntil - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      try {
        const res = await this.account.requestRaw(`/v1/imagens/${id}`);
        const blob = await res.blob();
        const { width, height } = await sizeOf(blob);
        // de outra pessoa (a nuvem diz): fica para mostrar, mas não é mural seu
        await this.images.fromCloud(id, blob, width, height, res.headers.get('Imagem-Sua') === '0');
        this.missing.delete(id);
        return this.images.url(id);
      } catch (error) {
        // a nuvem pediu para ir devagar: espera e tenta de novo (a imagem está lá)
        if (error instanceof CloudError && error.code === 'imagens-devagar' && tries < SLOW_TRIES) {
          this.slowUntil = Math.max(this.slowUntil, Date.now() + this.slowMs);
          continue;
        }
        this.missing.set(id, Date.now());
        return null;
      }
    }
  }

  /** A espera do "devagar" (os testes a encurtam). */
  slowMs = SLOW_MS;

  /**
   * O arquivo guardado (a pixel art), com os bytes: o deste aparelho; sem ele aqui, o da nuvem (com a conta, fica
   * guardado; quem visita sem conta só o lê, e a nuvem só entrega o que está à mostra). Null, não está em lugar nenhum.
   */
  async file(id: string): Promise<Blob | null> {
    const here = await this.images.get(id);
    if (here) return here.blob;
    if (this.account.signedIn()) {
      await this.fetch(id);
      return (await this.images.get(id))?.blob ?? null;
    }
    const url = this.publicUrl(id);
    if (!url) return null;
    try {
      const res = await this.slot(id, () => fetch(url, { credentials: 'omit' }));
      return res.ok ? await res.blob() : null;
    } catch {
      return null;
    }
  }

  /** Até `PARALLEL` descidas ao mesmo tempo; as outras esperam a vez (ver `nextWaiting`). */
  private async slot<T>(id: string, job: () => Promise<T>): Promise<T> {
    if (this.active >= PARALLEL) await new Promise<void>((go) => this.queue.push({ id, screen: this.screen, go }));
    this.active++;
    try {
      return await job();
    } finally {
      this.active--;
      this.nextWaiting()?.go();
    }
  }

  /** A próxima: a da tela mais nova, na ordem em que foi pedida. */
  private nextWaiting(): Waiting | undefined {
    if (!this.queue.length) return undefined;
    let best = 0;
    for (let i = 1; i < this.queue.length; i++) if (this.queue[i]!.screen > this.queue[best]!.screen) best = i;
    return this.queue.splice(best, 1)[0];
  }

  /**
   * O endereço da imagem para quem visita sem conta: um `<img>` comum direto na nuvem, sem sessão e sem
   * guardar nada (o navegador guarda 7 dias); a nuvem só entrega a que está à mostra. Null sem nuvem.
   */
  publicUrl(id: string): string | null {
    const api = this.cloud.config()?.api;
    return api ? `${api}/v1/imagens/${id}` : null;
  }

  /** A sincronização terminou uma rodada: as que faltavam são procuradas de novo. */
  synced(): void {
    this.round.update((n) => n + 1);
  }
}

/** A largura e a altura de uma imagem (para a folha dizer o tamanho); 0 se o navegador não abrir. */
async function sizeOf(blob: Blob): Promise<{ width: number; height: number }> {
  try {
    if (blob.type === PIXEL_TYPE) {
      const head = new Uint8Array(await blob.slice(0, 128).arrayBuffer());
      const h = isAse(head) ? headerOf(head) : { width: 0, height: 0 };
      return { width: h.width, height: h.height };
    }
    const bitmap = await createImageBitmap(blob);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return { width: 0, height: 0 };
  }
}
