import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { gzip, readBackupFile } from './backup-file';
import { CloudAccount, CloudError } from './cloud-account';
import { FreeBoard, boardSources, sanitizeFreeBoard } from './free-board';
import { BoardRecord, FreeBoardStore } from './free-board-store';
import { localImageIds } from './images';
import { Extras, unknownOf, withUnknown } from './keep-unknown';
import { OpenPlace } from './open-place';
import { inPool } from './pool';
import { readJson, readText, writeJson, writeText } from './storage';
import { SharedGroupsStore } from './shared-groups-store';
import { SharedRole, canWrite } from './shared-notes';

/** Quanto tempo depois da última mudança o quadro sobe (seção 7.4 do plano). */
export const PUSH_AFTER_MS = 4_000;
/** Depois de uma falha (sem rede, a cota do dia, devagar), quando tenta de novo. */
const RETRY_MS = 60_000;
/** Depois do "devagar" da nuvem (2 s entre envios do mesmo quadro), quando tenta de novo. */
const SLOW_RETRY_MS = 3_000;
/** Quanto espera antes de mandar o juntado depois de um 409 (o outro aparelho acabou de gravar o mesmo quadro). */
export const AFTER_CONFLICT_MS = 2_200;
/** Quantos quadros descem ao mesmo tempo. */
const BOARDS_AT_ONCE = 4;
/** Quantas vezes junta e tenta de novo depois de um 409. */
const MAX_TRIES = 3;
/** O último `Quadros-Versao` que este aparelho conferiu (sai na limpeza do Sair: começa com `meu-mural:`). */
export const BOARDS_VERSION_KEY = 'meu-mural:quadros-versao';

interface RemoteItem {
  id: string;
  rev: number;
  apagado?: string;
  /** O grupo compartilhado do quadro (PLANO-COMPARTILHAR.md, rodada 6). */
  grupo?: string;
  /** Num quadro de outra pessoa: o seu papel nele (pelo quadro ou pelo grupo) e de quem ele é. */
  papel?: SharedRole;
  dono?: { codigo: string; nome: string };
  /** Num quadro seu: quantas pessoas foram chamadas só para ele (o Compartilhar de antes do canvas). */
  pessoas?: number;
}

/** Um quadro de outra pessoa em que você está: o seu papel e de quem ele é. */
export interface SharedBoardInfo {
  papel: SharedRole;
  dono: { codigo: string; nome: string } | null;
  grupo: string | null;
}

/** O estado de sincronia de um quadro na nuvem (para o feedback no topo do canvas aberto). */
export interface BoardSyncState {
  kind: 'salvando' | 'erro';
  message?: string;
}

/** Um acontecimento relevante da sincronia de um quadro (conflito juntado, perda de acesso, erro). */
export interface BoardSyncEvent {
  id: string;
  kind: 'juntado' | 'copia' | 'so-leitura' | 'sem-acesso' | 'erro';
  message: string;
  at: number;
}

/**
 * Os quadros do Quadro livre na nuvem (PLANO-QUADRO-LIVRE.md, seção 7), um por um, fora do mural: mexer num
 * quadro manda só ele, 4 s depois da última mudança (e ao esconder a aba, com `keepalive`). Quem gravou no meio
 * dá 409: o site baixa o de agora, junta em três vias e manda de novo. A lápide de um quadro apagado aqui sobe
 * como DELETE.
 *
 * Saber que algum quadro mudou em outro aparelho não custa pedido: o GET do mural, que o site já faz, traz o
 * `Quadros-Versao`, e só quando ele muda a lista dos quadros é pedida (`noteVersion`, chamado de CloudSync).
 */
@Injectable({ providedIn: 'root' })
export class FreeBoardSync {
  private readonly account = inject(CloudAccount);
  private readonly store = inject(FreeBoardStore);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | null = null;
  private again = false;
  private pullWanted: string | null = null;
  /** A espera depois de um 409 (os testes a encurtam). */
  afterConflictMs = AFTER_CONFLICT_MS;
  private readonly groups = inject(SharedGroupsStore);
  private readonly place = inject(OpenPlace);
  /** Os quadros de outras pessoas em que você está (o papel e o dono), da última lista (PLANO-COMPARTILHAR.md, rodada 6). */
  readonly shared = signal<ReadonlyMap<string, SharedBoardInfo>>(readShared());
  /** O grupo compartilhado que a nuvem tem para cada quadro seu, da última lista. */
  private readonly remoteGroup = new Map<string, string | null>();
  /**
   * Os quadros seus com pessoas chamadas só para eles, da última lista (o Compartilhar do quadro, de antes do canvas):
   * o elo leva essas pessoas para a anotação do canvas (PLANO-CANVAS.md, rodada 5).
   */
  readonly withPeople = signal<ReadonlySet<string>>(new Set());
  /** Estado de sincronia por quadro (salvando ou erro): lido pelo topo do canvas aberto. */
  readonly states = signal<ReadonlyMap<string, BoardSyncState>>(new Map());
  /** Último acontecimento da sincronia (conflito juntado, cópia, perda de permissão, erro). */
  readonly lastEvent = signal<BoardSyncEvent | null>(null);
  private eventSeq = 0;

  /** O estado de sincronia do quadro `id`, ou null se está em dia. */
  stateOf(id: string): BoardSyncState | null {
    return this.states().get(id) ?? null;
  }

  private setState(id: string, state: BoardSyncState | null): void {
    const cur = this.states();
    const prev = cur.get(id);
    if (!state && !prev) return;
    if (state && prev && state.kind === prev.kind && state.message === prev.message) return;
    const next = new Map(cur);
    if (state) next.set(id, state);
    else next.delete(id);
    this.states.set(next);
  }

  private emitEvent(id: string, kind: BoardSyncEvent['kind'], message: string): void {
    this.lastEvent.set({ id, kind, message, at: ++this.eventSeq });
  }

  /** O seu papel no quadro: dono do seu, ou o que a nuvem disse do de outra pessoa. */
  roleOf(id: string): SharedRole {
    return this.shared().get(id)?.papel ?? 'dono';
  }

  /**
   * O grupo compartilhado que um quadro seu deve ter na nuvem: o do grupo dele, se ele for compartilhado;
   * `undefined` enquanto os grupos não foram conferidos (não diz nada, para não tirar por engano).
   */
  private wantedGroup(board: FreeBoard): string | null | undefined {
    const g = this.groups.ofCategory(board.grupo);
    // (só num grupo em que você escreve: a nuvem não marca o de quem só lê, e o quadro subiria de novo a cada lista)
    if (g) return canWrite(g.papel) ? g.id : null;
    return this.groups.synced() ? null : undefined;
  }

  constructor() {
    // uma mudança daqui: o envio espera 4 s parado (sem atrasar um pull já pedido nem rodar sem nada sujo)
    effect(() => {
      this.store.version();
      if (!this.account.signedIn() || !this.store.hasDirty()) return;
      untracked(() => {
        if (this.pullWanted === null) this.schedule(PUSH_AFTER_MS);
      });
    });
    const hide = () => {
      if (document.visibilityState === 'hidden') void this.flush(true);
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', hide);
    // o quadro de outra pessoa aparece no grupo compartilhado dele, com o nome que o grupo tem aqui (PLANO-FLASHCARDS-GRUPO.md, D8)
    effect(() => {
      const shared = this.shared();
      const names = this.groups.names();
      const places = new Map<string, string>();
      for (const [id, info] of shared) {
        const name = info.grupo ? names.get(info.grupo) : undefined;
        if (name) places.set(id, name);
      }
      untracked(() => this.store.setPlaces(places));
    });
    // um grupo virou compartilhado (ou deixou de ser): os quadros seus dele sobem de novo, com o grupo
    effect(() => {
      this.groups.byName();
      this.groups.synced();
      untracked(() => void this.regroup());
    });
    inject(DestroyRef, { optional: true })?.onDestroy(() => {
      clearTimeout(this.timer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', hide);
    });
  }

  /** O `Quadros-Versao` do GET do mural: mudou desde a última conferência, a lista dos quadros é pedida. */
  noteVersion(raw: string | null): void {
    if (raw === null || !/^\d{1,16}$/.test(raw)) return;
    if (raw === readText(BOARDS_VERSION_KEY)) return;
    this.pullWanted = raw;
    this.schedule(0);
  }

  /** Manda agora o que está por mandar (o Pronto, fechar o quadro, esconder a aba). */
  flush(keepalive = false): Promise<void> {
    clearTimeout(this.timer);
    return this.run(keepalive);
  }

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(false), ms);
  }

  /** Uma rodada por vez: a lista (se o contador mudou) e os envios. */
  private run(keepalive: boolean): Promise<void> {
    if (!this.account.signedIn()) return Promise.resolve();
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      try {
        if (this.pullWanted !== null) await this.pull();
        await this.push(keepalive);
      } catch (e) {
        // sem rede, a cota do dia, a nuvem fora: tudo continua neste aparelho e tenta de novo depois
        // (o "devagar" da nuvem passa logo: tenta de novo em segundos, não em um minuto)
        if (!(e instanceof CloudError) || e.status !== 401) this.schedule(e instanceof CloudError && e.status === 429 ? SLOW_RETRY_MS : RETRY_MS);
      } finally {
        this.running = null;
        if (this.again) {
          this.again = false;
          this.schedule(this.pullWanted !== null ? 0 : PUSH_AFTER_MS);
        }
      }
    })();
    return this.running;
  }

  // ===== baixar =====

  private async pull(): Promise<void> {
    const wanted = this.pullWanted;
    const res = await this.account.requestRaw('/v1/eu/quadros');
    const versao = res.headers.get('Quadros-Versao') ?? wanted;
    const body = (await res.json().catch(() => null)) as { quadros?: RemoteItem[] } | null;
    const remote = new Map((body?.quadros ?? []).filter((q) => typeof q?.id === 'string' && Number.isSafeInteger(q.rev)).map((q) => [q.id, q]));
    // os de outras pessoas (com o papel) e o grupo que a nuvem tem para os seus
    const wasShared = new Set(this.shared().keys());
    const shared = new Map<string, SharedBoardInfo>();
    this.remoteGroup.clear();
    for (const q of remote.values()) {
      if (q.papel && q.papel !== 'dono') shared.set(q.id, { papel: q.papel, dono: q.dono ?? null, grupo: q.grupo ?? null });
      else this.remoteGroup.set(q.id, q.grupo ?? null);
    }
    this.shared.set(shared);
    writeJson(SHARED_BOARDS_KEY, Object.fromEntries(shared));
    this.withPeople.set(new Set([...remote.values()].filter((q) => !q.papel && !q.apagado && (q.pessoas ?? 0) > 0).map((q) => q.id)));
    /** Os que descem: os mexidos noutro aparelho e os que ainda não estão aqui. */
    const todo: { id: string; rev: number; rec: BoardRecord | null }[] = [];
    for (const rec of await this.store.all()) {
      const r = remote.get(rec.id);
      if (!r) {
        // o quadro de outra pessoa que saiu da lista (você saiu dele, ou do grupo dele): sai daqui também
        if (wasShared.has(rec.id)) {
          await this.store.dropRecord(rec.id);
          continue;
        }
        // a nuvem não tem mais (a lápide saiu depois de 30 dias): o que ainda está aqui sobe de novo, como novo
        if (rec.rev > 0) await (rec.quadro ? this.store.resetRev(rec.id) : this.store.dropRecord(rec.id));
        continue;
      }
      if (r.apagado) {
        // apagado em outro aparelho: sem mudança aqui, sai; mexido aqui, vira uma cópia (mexida vence apagada)
        if (rec.quadro && rec.sujo) {
          await this.store.keepCopy(rec.id);
          this.emitEvent(rec.id, 'copia', 'Este quadro foi apagado em outro aparelho. Suas mudanças ficaram numa cópia.');
        } else {
          await this.store.dropRecord(rec.id);
        }
        this.setState(rec.id, null);
        continue;
      }
      if (r.rev > rec.rev) todo.push({ id: rec.id, rev: r.rev, rec });
    }
    // os que existem na nuvem e não aqui (o primeiro login deste aparelho, um quadro novo de outro)
    const here = new Set((await this.store.all()).map((r) => r.id));
    for (const r of remote.values()) if (!r.apagado && !here.has(r.id)) todo.push({ id: r.id, rev: r.rev, rec: null });
    // o quadro aberto primeiro (também se a pessoa abrir outro no meio); poucos ao mesmo tempo
    const next = () => {
      const open = todo.findIndex((t) => t.id === this.place.board());
      return (open > 0 ? todo.splice(open, 1)[0] : todo.shift()) ?? null;
    };
    await inPool(BOARDS_AT_ONCE, next, (t) => this.fetchInto(t.id, t.rev, t.rec));
    if (versao !== null) writeText(BOARDS_VERSION_KEY, versao);
    if (this.pullWanted === wanted) this.pullWanted = null;
    await this.regroup();
  }

  /** Os quadros seus cujo grupo compartilhado na nuvem não é o de agora: sobem de novo (o envio leva o grupo). */
  private async regroup(): Promise<void> {
    if (!this.account.signedIn() || !this.remoteGroup.size) return;
    for (const b of this.store.boards()) {
      if (this.shared().has(b.id) || !this.remoteGroup.has(b.id)) continue;
      const wanted = this.wantedGroup(b);
      if (wanted === undefined || wanted === (this.remoteGroup.get(b.id) ?? null)) continue;
      this.remoteGroup.set(b.id, wanted);
      await this.store.markDirty(b.id);
    }
  }

  /** Baixa o quadro e o junta com o daqui (o 410 é o apagado no meio: a próxima lista resolve). */
  private async fetchInto(id: string, rev: number, rec: BoardRecord | null): Promise<void> {
    let res: Response;
    try {
      res = await this.account.requestRaw(`/v1/eu/quadros/${id}${rec?.rev ? `?rev=${rec.rev}` : ''}`);
    } catch (e) {
      if (e instanceof CloudError && (e.status === 404 || e.status === 410)) return;
      throw e;
    }
    if (res.status === 204) return;
    const read = await readBoard(res);
    const at = Number(res.headers.get('Quadro-Rev')) || rev;
    if (read) await this.store.applyRemote(id, read.board, at, read.extras);
  }

  // ===== enviar =====

  private async push(keepalive: boolean): Promise<void> {
    let retryError: unknown = null;
    for (const rec of await this.store.dirty()) {
      try {
        if (!rec.quadro) {
          await this.remove(rec, keepalive);
          continue;
        }
        await this.send(rec, keepalive, 0);
      } catch (e) {
        // sessão expirou: interrompe toda a rodada imediatamente
        if (e instanceof CloudError && e.status === 401) throw e;
        // erro definitivo de um quadro específico (ex.: grande demais ou cota): registra só nele e segue os outros
        if (e instanceof CloudError && (e.status === 413 || e.status === 400)) {
          this.setState(rec.id, { kind: 'erro', message: e.message });
          this.emitEvent(rec.id, 'erro', e.message);
          continue;
        }
        this.setState(rec.id, {
          kind: 'erro',
          message: e instanceof CloudError ? e.message : 'Sem conexão com a nuvem. Tentando de novo em breve.',
        });
        retryError ??= e;
      }
    }
    if (retryError) throw retryError;
  }

  /**
   * A lápide sobe como DELETE, com a versão que este aparelho viu: se outro mexeu depois (409), a mexida vence
   * (D10) e o quadro de lá volta para cá no lugar da lápide.
   */
  private async remove(rec: BoardRecord, keepalive: boolean): Promise<void> {
    try {
      const res = await this.account.requestRaw(`/v1/eu/quadros/${rec.id}`, { method: 'DELETE', keepalive, headers: { 'Quadro-Rev-Base': String(rec.rev) } });
      this.noteOwnVersion((await res.json().catch(() => null)) as { versao?: number } | null);
      await this.store.dropRecord(rec.id);
    } catch (e) {
      if (!(e instanceof CloudError) || e.status !== 409) throw e;
      const rev = (e.body as { rev?: number } | null)?.rev;
      if (typeof rev === 'number') await this.fetchInto(rec.id, rev, null);
    }
  }

  /** O envio mudou o contador da conta só por causa deste aparelho: anota, para a lista não ser pedida à toa. */
  private noteOwnVersion(out: { versao?: number } | null): void {
    const seen = readText(BOARDS_VERSION_KEY);
    if (typeof out?.versao === 'number' && seen !== null && Number(seen) === out.versao - 1) writeText(BOARDS_VERSION_KEY, String(out.versao));
  }

  private async send(rec: BoardRecord, keepalive: boolean, tries: number): Promise<void> {
    const board = rec.quadro!;
    this.setState(rec.id, { kind: 'salvando' });
    // com o que o quadro da nuvem tem e esta build não conhece (outra build gravou; ver core/keep-unknown.ts)
    const quadro = await gzip(JSON.stringify(withUnknown(board, rec.extras)));
    // o quadro e a lista das imagens em partes: a lista de um quadro grande não cabe num cabeçalho
    const form = new FormData();
    form.append('quadro', new Blob([quadro], { type: 'application/gzip' }));
    form.append('imagens', JSON.stringify(localImageIds(boardSources(board))));
    try {
      const res = await this.account.requestRaw(`/v1/eu/quadros/${rec.id}`, {
        method: 'PUT',
        // `keepalive` aceita até 64 KB: o quadro maior vai na próxima rodada
        keepalive: keepalive && quadro.size < 56_000,
        headers: {
          'Quadro-Rev-Base': String(rec.rev),
          // o público e o grupo compartilhado são do dono: no quadro de outra pessoa, nem vão (a nuvem não ouviria)
          ...(this.shared().has(rec.id)
            ? {}
            : {
                // público: quem visita o mural vê o quadro e as imagens dele (rodada 6 do Quadro livre)
                'Quadro-Publico': board.publico ? '1' : '0',
                // o grupo compartilhado do quadro (PLANO-COMPARTILHAR.md, rodada 6): só quando os grupos já foram conferidos
                ...(groupHeader(this.wantedGroup(board))),
              }),
        },
        body: form,
      });
      const out = (await res.json().catch(() => null)) as { rev?: number; versao?: number } | null;
      if (typeof out?.rev === 'number') await this.store.markSynced(rec.id, out.rev, board);
      this.noteOwnVersion(out);
      this.setState(rec.id, null);
      if (tries > 0) this.emitEvent(rec.id, 'juntado', 'Alterações de outro aparelho foram juntadas.');
    } catch (e) {
      // quem só lê o quadro de outra pessoa (ou deixou de poder escrever): a mexida daqui não sobe; volta o da nuvem
      if (e instanceof CloudError && e.status === 403) {
        await this.store.dropRecord(rec.id);
        if (rec.rev > 0) await this.fetchInto(rec.id, rec.rev, null);
        this.setState(rec.id, null);
        this.emitEvent(rec.id, 'so-leitura', 'Você só pode ver este quadro agora. As mudanças daqui foram desfeitas.');
        this.pullWanted = '';
        this.again = true;
        return;
      }
      // perdeu acesso ao quadro (removido do quadro ou do grupo compartilhado): não entra em loop de resetRev
      if (e instanceof CloudError && e.status === 409 && e.code === 'quadro-de-outro') {
        await this.store.dropRecord(rec.id);
        this.setState(rec.id, null);
        this.emitEvent(rec.id, 'sem-acesso', 'Você não tem mais acesso a este quadro.');
        this.pullWanted = '';
        this.again = true;
        return;
      }
      if (!(e instanceof CloudError) || e.status !== 409 || tries >= MAX_TRIES) throw e;
      const conflict = e.body as { rev?: number; apagado?: string } | null;
      if (conflict?.apagado) {
        await this.store.keepCopy(rec.id);
        this.setState(rec.id, null);
        this.emitEvent(rec.id, 'copia', 'Este quadro foi apagado em outro aparelho. Suas mudanças ficaram numa cópia.');
        return;
      }
      // outro aparelho gravou antes: baixa o de agora, junta e manda de novo
      if (typeof conflict?.rev === 'number' && conflict.rev > 0) await this.fetchInto(rec.id, conflict.rev, { ...rec, rev: 0 });
      else await this.store.resetRev(rec.id);
      const next = (await this.store.dirty()).find((r) => r.id === rec.id);
      // a nuvem recusa dois envios do mesmo quadro em menos de 2 s: espera o do outro aparelho assentar
      if (!next?.quadro) {
        this.setState(rec.id, null);
        this.emitEvent(rec.id, 'juntado', 'Alterações de outro aparelho foram juntadas.');
        return;
      }
      await new Promise((r) => setTimeout(r, this.afterConflictMs));
      await this.send(next, keepalive, tries + 1);
    }
  }
}

/** Os quadros de outras pessoas em que você está, da última lista (sai na limpeza do Sair: começa com `meu-mural:`). */
export const SHARED_BOARDS_KEY = 'meu-mural:quadros-dos-outros:v1';

function readShared(): Map<string, SharedBoardInfo> {
  const raw = readJson<Record<string, SharedBoardInfo>>(SHARED_BOARDS_KEY);
  const out = new Map<string, SharedBoardInfo>();
  for (const [id, v] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    if (v && typeof v === 'object' && typeof v.papel === 'string') out.set(id, { papel: v.papel, dono: v.dono ?? null, grupo: v.grupo ?? null });
  }
  return out;
}

/** O cabeçalho do grupo compartilhado do quadro: o id, vazio (nenhum) ou nada (ainda não se sabe). */
function groupHeader(group: string | null | undefined): Record<string, string> {
  return group === undefined ? {} : { 'Quadro-Grupo': group ?? '' };
}

/** O quadro que veio da nuvem (gzip), e o que ele tem e esta build não conhece; null se não abre. */
async function readBoard(res: Response): Promise<{ board: FreeBoard; extras: Extras | null } | null> {
  try {
    const raw: unknown = JSON.parse(await readBackupFile(await res.blob()));
    const board = sanitizeFreeBoard(raw);
    // só os campos e os itens que esta build não conhece: as posições que o saneamento arredonda não valem guardar
    return board ? { board, extras: unknownOf(raw, board, false) } : null;
  } catch {
    return null;
  }
}
