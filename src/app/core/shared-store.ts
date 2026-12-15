import { labelKey } from './text';
import { DestroyRef, Injectable, InjectionToken, Injector, computed, effect, inject, signal, untracked } from '@angular/core';
import { CloudAccount, CloudError } from './cloud-account';
import { Cloud } from './cloud-config';
import { canonicalJson } from './canonical-json';
import { Extras, withUnknown } from './keep-unknown';
import { DataKey, LocalData, keepsUnknownData } from './local-data';
import { Review, sanitizeReview } from './review';
import { ReviewStore, SharedSink } from './review-store';
import {
  MemberRole,
  arrivalOrg,
  outOfSharedGroup,
  legacyOrg,
  orgOf,
  samePersonal,
  Personal,
  SharedConflict,
  SharedDetail,
  SharedMember,
  SharedPerson,
  SharedRole,
  canManage,
  canWrite,
  mergeNote,
  noteFrom,
  parseDetail,
  parsePerson,
  personalOf,
  sameShared,
  sanitizePersonal,
  sharedContent,
  withPersonal,
} from './shared-notes';
import { joinWithOtherTab } from './tab-join';
import { lookKey } from './category-looks';
import { OpenPlace } from './open-place';
import { chunks, inPool } from './pool';
import { oneTabAtATime } from './tab-lock';

/**
 * As anotações compartilhadas deste aparelho e a sincronização delas com a nuvem (ver
 * core/shared-notes.ts e api/src/routes/notes.ts).
 *
 * Cada anotação guarda a versão da nuvem em que este aparelho está (`base`, na `rev`) e, se houver, a
 * edição daqui que ainda não subiu (`local`). Para subir, o site diz em qual `rev` se baseou; se outra
 * pessoa gravou antes, a nuvem devolve a de agora, e as duas se juntam como no git (`mergeNote`): o que
 * só um mexeu entra, o que os dois acrescentaram fica. O que os dois mudaram de jeitos diferentes sobe
 * como conflito: a nuvem guarda as duas versões, e quem escreve escolhe uma (`resolve`).
 *
 * Fica tudo no IndexedDB, por conta (outra conta neste navegador não vê nem mexe nas de outra), e
 * funciona sem rede: a edição espera e sobe quando a conexão voltar. Nada da anotação vai no mural da
 * nuvem; só o lugar dela no mural de quem está aqui (fixada no topo, o grupo, o assunto e as tags), que
 * é da pessoa e vai para os outros aparelhos dela pelo mural privado (`places`, ver core/cloud-sync.ts),
 * nunca para a anotação.
 */

export const SHARED_KEY: DataKey = 'meu-mural:compartilhadas:v1';
/** Quanto espera para tentar de novo a volta a comum de uma que saiu do grupo, quando a nuvem não a apagou. */
const RELEASE_RETRY_MS = 10 * 60_000;
/** Sincronizar sozinho (ao entrar, de tempos em tempos, depois de editar). Os testes desligam e chamam à mão. */
export const SHARED_AUTO = new InjectionToken<boolean>('SHARED_AUTO', { providedIn: 'root', factory: () => true });

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
/** Quanto depois da última edição ela sobe. */
const PUSH_DELAY = 1_500;
/** De quanto em quanto tempo confere se algo mudou (com a aba à vista). */
const POLL_EVERY = MINUTE;
/** Com uma compartilhada aberta na leitura ou no editor: mais seguido, para ver os outros escrevendo. */
const POLL_OPEN = 15 * SECOND;
/** Com um Kanban compartilhado aberto na tela: mais seguido, para ver novas cartas, cores e status em tempo real. */
const POLL_KANBAN = 8 * SECOND;
/** Abrir um grupo compartilhado confere de novo se a última conferida tem mais que isto. */
const FRESH_ENOUGH = 10 * SECOND;
/** Quantas páginas de anotações descem ao mesmo tempo. */
const PAGES_AT_ONCE = 3;
/** De quanto em quanto tempo o que chega entra no mural. */
const LAND_EVERY = 500;
/** Quantas anotações pedir de uma vez à nuvem (a API devolve até 25). */
const DETAILS_PAGE = 25;

/** Uma anotação compartilhada neste aparelho. */
export interface SharedEntry {
  id: string;
  dono: SharedPerson;
  papel: SharedRole;
  membros: SharedMember[];
  /** A versão do conteúdo na nuvem em que este aparelho está. */
  rev: number;
  /** Sobe a cada mudança qualquer na nuvem (o conteúdo, as pessoas, o conflito). */
  versao: number;
  /** O conteúdo da nuvem na `rev` (de onde a edição daqui partiu). */
  base: Review;
  /** A edição daqui que ainda não subiu. */
  local: Review | null;
  /** A outra versão de um conflito achado aqui, que ainda não subiu junto com a `local`. */
  outra: Review | null;
  /** A `local` é a escolha num conflito (sobe tirando o conflito). */
  resolver: boolean;
  conflito: SharedConflict | null;
  atualizadoEm: string;
  atualizadoPor: SharedPerson | null;
  /** O lugar dela no mural de quem está aqui (fixada no topo, o grupo, o assunto e as tags): não vai para a nuvem. */
  pessoal: Personal;
  /** O grupo compartilhado dela (PLANO-COMPARTILHAR.md); null: a compartilhada solta. */
  grupo: string | null;
  /** Quem a escreveu, numa de grupo. */
  criadoPor: SharedPerson | null;
  /** O que o conteúdo da `base` tem e esta build não conhece: volta a cada envio (ver `SharedDetail.extras`). */
  extras?: Extras | null;
  /** A anotação como ela aparece no mural (feita uma vez por mudança, para o mural saber o que mudou). */
  view: Review;
}

/** O conteúdo que sobe: a edição daqui, com o que a da nuvem tem e esta build não conhece. */
const sentContent = (e: Pick<SharedEntry, 'extras' | 'grupo'>, r: Review) => withUnknown(sharedContent(r, !!e.grupo), e.extras);

/** Um aviso do que aconteceu sem a pessoa pedir (para o bilhete do app). */
export type SharedNotice =
  | { tipo: 'conflito'; id: string; titulo: string }
  | { tipo: 'escolhido'; id: string; titulo: string; por: string }
  /** `n`: quantas saíram juntas (um amigo apagou uma pasta inteira, você saiu do grupo). */
  | { tipo: 'saiu'; id: string; titulo: string; n: number };

/**
 * O lugar de uma anotação compartilhada no mural de quem está aqui (fixada no topo, o grupo, o assunto
 * e as tags) e quando ele mudou: vai para os outros aparelhos da pessoa, e o mudado por último vale.
 */
export interface Place {
  p: Personal;
  em: string;
}

/** Lugares demais viram lixo guardado: os mais novos ficam (uma conta tem até 500 compartilhadas). */
export const MAX_PLACES = 600;

/**
 * Quando mudou o lugar em que a anotação chega (Compartilhadas): nunca. Ninguém o escolheu, então o
 * escolhido em qualquer outro aparelho vale mais, mesmo chegando depois dela.
 */
export const ARRIVAL_AT = new Date(0).toISOString();

/** Os lugares guardados ou vindos da nuvem (id → lugar), só os que servem. */
export function sanitizePlaces(raw: unknown): Map<string, Place> {
  const out = new Map<string, Place>();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const em = (v as { em?: unknown } | null)?.em;
    if (!/^[\w-]{4,64}$/.test(id) || typeof em !== 'string' || !Number.isFinite(Date.parse(em))) continue;
    out.set(id, { p: sanitizePersonal((v as { p?: unknown }).p), em });
  }
  return newestPlaces(out);
}

function newestPlaces(map: Map<string, Place>): Map<string, Place> {
  if (map.size <= MAX_PLACES) return map;
  return new Map([...map].sort(([, a], [, b]) => (a.em < b.em ? 1 : a.em > b.em ? -1 : 0)).slice(0, MAX_PLACES));
}

/**
 * Uma compartilhada que a pessoa apagou (ou de que saiu) e a nuvem ainda não confirmou (PLANO-GRANDES-VOLUMES.md): sai
 * da tela na hora, e a lápide não deixa a conferida trazê-la de volta. Guarda a anotação como estava, para voltar se a
 * nuvem recusar.
 */
interface Leaving {
  modo: 'apagar' | 'sair';
  em: string;
  entry: SharedEntry;
  place: Place | null;
}

/** Como a nuvem respondeu a uma remoção: quantas voltaram (ela recusou) e por quê, e se ainda espera a rede. */
export interface RemovalSent {
  returned: number;
  why: string | null;
  waiting: boolean;
}

/** A resposta da nuvem para uma anotação de um lote (ver POST /v1/notas/lote na API). */
interface LoteItem {
  id: string;
  nota?: unknown;
  conflito?: true;
  sozinha?: true;
  erro?: string;
  mensagem?: string;
  status?: number;
}
/** Quantas anotações, e quantas letras, vão num lote (a API aceita até 40, e 500 mil letras). */
const LOTE_ITEMS = 40;
const LOTE_CHARS = 400_000;

/** A lista em lotes que a nuvem aceita. A maior que um lote vai num só dela. */
function pagesOf<T>(list: readonly T[], size: (x: T) => number): T[][] {
  const out: T[][] = [];
  let chars = 0;
  for (const x of list) {
    const n = size(x);
    const last = out.at(-1);
    if (!last || last.length >= LOTE_ITEMS || chars + n > LOTE_CHARS) {
      out.push([x]);
      chars = n;
    } else {
      last.push(x);
      chars += n;
    }
  }
  return out;
}

/** Quantas anotações vão num pedido de apagar (a API aceita até 500). */
const REMOVE_PAGE = 500;

/** O que vai no armazenamento: as anotações de cada conta, o lugar delas no mural, e as que estão saindo. */
interface Stored {
  contas: Record<string, unknown[]>;
  lugares: Record<string, unknown>;
  saindo: Record<string, unknown>;
}

const json = (r: Review | null, inGroup = false) => (r ? sharedContent(r, inGroup) : null);

function viewOf(e: Omit<SharedEntry, 'view'>): Review {
  return withPersonal(e.local ?? e.base, e.pessoal, !!e.grupo);
}

function entryOf(e: Omit<SharedEntry, 'view'>): SharedEntry {
  return { ...e, view: viewOf(e) };
}

function storedEntry(e: SharedEntry): unknown {
  const { view: _v, base, local, outra, conflito, extras, ...rest } = e;
  return {
    ...rest,
    // a base como veio, com o que esta build não conhece: ao ler de novo, `parseDetail` acha a mesma diferença
    base: base ? withUnknown(json(base, !!e.grupo), extras) : null,
    local: json(local, !!e.grupo),
    outra: json(outra, !!e.grupo),
    conflito: conflito ? { ...conflito, a: json(conflito.a, !!e.grupo), b: json(conflito.b, !!e.grupo) } : null,
  };
}

/**
 * Uma anotação guardada neste aparelho. A guardada antes do grupo, do assunto e das tags serem de cada
 * um (build 463) os tinha no conteúdo: eles viram os desta pessoa, e ela fica onde estava. `migrated`:
 * quando esse grupo foi escolhido (no mais tarde, quando o conteúdo guardado mudou), não a hora da
 * conversão; o aparelho que ficou fechado esse tempo todo tem o grupo de antes, e o escolhido depois
 * em outro aparelho vale mais.
 */
function readEntry(raw: unknown): (SharedEntry & { migrated?: string }) | null {
  const r = raw as Record<string, unknown> | null;
  const id = typeof r?.['id'] === 'string' ? r['id'] : null;
  if (!id) return null;
  const detail = parseDetail({ ...r, dados: r?.['base'], conflito: r?.['conflito'] });
  if (!detail) return null;
  const local = r?.['local'] ? noteFrom(r['local'], id, !!detail.grupo) : null;
  const outra = r?.['outra'] ? noteFrom(r['outra'], id, !!detail.grupo) : null;
  const stored = sanitizePersonal(r?.['pessoal']);
  const before = r?.['local'] ? sanitizeReview(r['local']) : null;
  const pessoal = legacyOrg(stored, before ? orgOf(before) : detail.orgDados);
  const entry = entryOf({
    id,
    dono: detail.dono,
    papel: detail.papel,
    membros: detail.membros,
    rev: detail.rev,
    versao: detail.versao,
    base: detail.dados,
    extras: detail.extras,
    local,
    outra: local ? outra : null,
    resolver: r?.['resolver'] === true && !!local,
    conflito: detail.conflito,
    atualizadoEm: detail.atualizadoEm,
    atualizadoPor: detail.atualizadoPor,
    pessoal,
    grupo: detail.grupo,
    criadoPor: detail.criadoPor,
  });
  return stored.org ? entry : { ...entry, migrated: before?.updatedAt ?? detail.atualizadoEm };
}

@Injectable({ providedIn: 'root' })
export class SharedStore implements SharedSink {
  private readonly data = inject(LocalData);
  private readonly store = inject(ReviewStore);
  private readonly account = inject(CloudAccount);
  private readonly cloud = inject(Cloud);
  private readonly auto = inject(SHARED_AUTO);
  private readonly injector = inject(Injector);

  /** As anotações compartilhadas da conta de agora (id → anotação). */
  readonly entries = signal<ReadonlyMap<string, SharedEntry>>(new Map());
  /**
   * Quando a lista das compartilhadas desceu inteira pela última vez nesta página (null: ainda não). O canvas só
   * converte um quadro sem anotação depois disso (core/canvas-link.ts): a anotação dele pode ser uma compartilhada.
   */
  readonly listedAt = signal<number | null>(null);
  /**
   * O lugar de cada uma no mural de quem está aqui, com quando mudou (ver `Place`), também das que
   * ainda não chegaram neste aparelho: elas já chegam no lugar escolhido em outro.
   */
  readonly places = signal<ReadonlyMap<string, Place>>(new Map());
  /**
   * A conta em que se está (null: sem conta, e as compartilhadas não aparecem). Sem rede elas continuam
   * no mural: só a sincronização espera.
   */
  private readonly accountId = computed(() => (this.account.signedIn() ? (this.account.account()?.id ?? null) : null));
  /** Quando tentar de novo a volta a comum de cada uma que saiu do grupo e que a nuvem não apagou (`releaseOutOfGroup`). */
  private readonly releaseAt = new Map<string, number>();
  /** O código de quem está aqui (quem escreveu uma de grupo é você: ver `setShared` no efeito do mural). */
  private readonly meCode = computed(() => (this.account.signedIn() ? (this.account.account()?.codigo ?? null) : null));
  /** Sincroniza: com conta e com a nuvem ligada. */
  readonly active = computed(() => this.accountId() !== null && this.cloud.config() !== null);
  /** As anotações com conflito que quem está aqui resolve (o dono, os gestores e os editores). */
  readonly conflicts = computed(() => [...this.entries().values()].filter((e) => e.conflito && canWrite(e.papel)));
  /** O último aviso (um conflito chegou, alguém escolheu antes, a anotação saiu do mural). */
  readonly notice = signal<(SharedNotice & { at: number }) | null>(null);
  /**
   * O nome de cada grupo compartilhado no mural de quem está aqui (id → nome), posto por
   * `SharedGroupsStore`: a anotação de um grupo aparece nele, seja qual for o grupo que a pessoa escolheria.
   */
  readonly groupNames = signal<ReadonlyMap<string, string>>(new Map());
  /** A anotação de grupo como o mural a vê (com o nome do grupo), uma por versão, para o mural não refazer a ficha. */
  private readonly inGroup = new Map<string, { view: Review; name: string; out: Review }>();
  /** O "finalizada para mim" posto em cada vista (ver `mine`). */
  private readonly mineMemo = new WeakMap<Review, { me: string; at: string; out: Review }>();
  /**
   * As anotações abertas agora na leitura ou no editor, e por quantas folhas (as duas leituras lado a lado
   * podem mostrar a mesma): conferidas mais seguido enquanto alguma está aberta.
   */
  private readonly watching = signal<ReadonlyMap<string, number>>(new Map());

  /** De qual conta são as `entries` (null: nenhuma carregada). */
  private loadedFor: string | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pushTimer: ReturnType<typeof setTimeout> | undefined;
  private current: Promise<void> | null = null;
  private rerun = false;
  /** As que estão saindo (ver `Leaving`), pelo id. */
  private leaving = new Map<string, Leaving>();
  /** Os pedidos de apagar a caminho. */
  private sending: Promise<RemovalSent> | null = null;
  /** Quantas remoções já houve nesta aba, e em qual delas cada uma saiu (a página pedida antes não a traz de volta). */
  private removals = 0;
  private readonly goneAt = new Map<string, number>();
  /** A nuvem recusou tirar algumas, e elas voltaram: quantas e por quê (para o bilhete do app). */
  readonly returned = signal<{ n: number; why: string; at: number } | null>(null);
  private readonly place = inject(OpenPlace);
  /**
   * As anotações que faltam chegar nesta conferida: quantas ao todo e quantas do que está aberto, e quantas de cada
   * já chegaram (null: nada chegando). Quem mostra decide se vale a pena dizer (ui/sync-progress.ts).
   */
  readonly incoming = signal<{ done: number; total: number; here: { done: number; total: number } } | null>(null);
  /** Quantas anotações novas faltam chegar de cada grupo (a chave dele), para o grupo vazio não dizer que não tem nada. */
  readonly arriving = signal<ReadonlyMap<string, number>>(new Map());
  private lastPull = 0;
  /** A versão de cada uma quando a conferida de agora começou (ver `integrateDetail`). */
  private pullStart: ReadonlyMap<string, number> = new Map();
  /** Dentro de `batch`: as mudanças esperam o fim para avisar, gravar e ir para o mural. */
  private batching: { entries: Map<string, SharedEntry> | null; unsaved: boolean; settle: boolean } | null = null;
  /** Os conflitos que já abriram o aviso neste aparelho (não avisa duas vezes do mesmo). */
  private readonly told = new Set<string>();

  constructor() {
    // numa aba velha, o que outra build pôs nas compartilhadas guardadas e esta não conhece fica (ver core/keep-unknown.ts)
    keepsUnknownData(SHARED_KEY, sanitizeStored);
    this.store.attachShared(this);
    // a conta mudou (entrou, saiu, trocou): as compartilhadas dela, e só elas
    effect(() => {
      const id = this.accountId();
      untracked(() => this.loadFor(id));
    });
    // o mural mostra o que está aqui (a de grupo, no grupo compartilhado dela)
    effect(() => this.publish());
    // outra aba mexeu: acompanha
    this.data.onExternalChange((key, before) => {
      if (key === SHARED_KEY) this.fromOtherTab(before);
    });
    if (!this.auto) return;
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => {
      clearTimeout(this.timer);
      clearTimeout(this.pushTimer);
    });
    effect(() => {
      if (this.active()) untracked(() => this.schedule(0));
      else clearTimeout(this.timer);
    });
    // abriu um grupo compartilhado: o que mudou nele vem já, sem esperar a conferida de minuto em minuto
    // abriu um grupo compartilhado (ou um Kanban compartilhado): confere na hora se já faz um tempo, e ajusta o ritmo
    effect(() => {
      const group = this.place.group();
      const kanban = this.place.kanban();
      this.groupNames();
      untracked(() => {
        if (!this.active()) return;
        const hasGroup = group !== null && [...this.groupNames().values()].some((name) => lookKey(name) === group);
        const hasKanban = kanban !== null && [...this.groupNames().values()].some((name) => lookKey(name) === kanban);
        if ((hasGroup || hasKanban) && Date.now() - this.lastPull >= FRESH_ENOUGH) this.schedule(0);
        else if (this.lastPull > 0) this.nextPoll(false);
      });
    });
    if (typeof window !== 'undefined') {
      const onVisible = () => {
        if (document.visibilityState !== 'visible' || !this.active()) return;
        if (Date.now() - this.lastPull >= FRESH_ENOUGH || this.unsent()) this.schedule(0);
        else this.nextPoll(false);
      };
      const onOnline = () => this.active() && this.schedule(0);
      document.addEventListener('visibilitychange', onVisible);
      window.addEventListener('online', onOnline);
      destroy.onDestroy(() => {
        document.removeEventListener('visibilitychange', onVisible);
        window.removeEventListener('online', onOnline);
      });
    }
  }

  /** Põe no mural (`ReviewStore.setShared`) as compartilhadas como estão agora (o efeito do construtor, e `settle`). */
  private publish(): void {
    const list = [...this.entries().values()];
    const names = this.groupNames();
    const me = this.meCode();
    untracked(() =>
      this.store.setShared(
        list.map((e) => this.mine(this.shown(e, names), me)),
        // de outra pessoa: a de outro dono que você não escreveu. A que você pôs num grupo compartilhado de
        // outra pessoa passa a ser do dono do grupo, mas é a mesma anotação daqui: ela entra no lugar da daqui.
        // Contá-la como de outra pessoa dava um id novo à daqui, que subia de novo para o grupo, sem fim.
        new Set(list.filter((e) => e.papel !== 'dono' && !(me && e.criadoPor?.codigo === me)).map((e) => e.id)),
      ),
    );
  }

  /**
   * O mural já com o que mudou aqui, sem esperar o efeito (o `ReviewStore` chama logo depois de `save`): quem salva
   * e lê de volta na mesma hora vê a anotação de agora. Com nada novo, não muda nada.
   */
  settle(): void {
    if (this.batching) {
      this.batching.settle = true;
      return;
    }
    // (a conta acabou de mudar e as dela ainda não foram lidas: quem põe é o efeito, depois de `loadFor`)
    if (untracked(() => this.accountId()) !== this.loadedFor) return;
    untracked(() => this.publish());
  }

  /**
   * Várias mudanças de uma vez: o mural fica sabendo uma vez só, e o aparelho grava uma vez só, no fim. Sem isto, cada
   * anotação regravava todas as outras (com 300 chegando, 300 vezes). Tudo dentro dele é na hora, sem esperar nada.
   */
  batch<T>(fn: () => T): T {
    if (this.batching) return fn();
    const b = (this.batching = { entries: null as Map<string, SharedEntry> | null, unsaved: false, settle: false });
    try {
      return fn();
    } finally {
      this.batching = null;
      // (uma lista nova: a de dentro mudou no lugar, e o sinal só avisa do que é outro)
      if (b.entries) this.entries.set(new Map(b.entries));
      if (b.unsaved) this.persist();
      if (b.settle) this.settle();
    }
  }

  /** A lista para mudar: dentro de um `batch`, a mesma a cada vez; fora, uma cópia que `keep` põe no lugar. */
  private draft(): Map<string, SharedEntry> {
    if (!this.batching) return new Map(this.entries());
    if (!this.batching.entries) {
      this.batching.entries = new Map(this.entries());
      this.entries.set(this.batching.entries);
    }
    return this.batching.entries;
  }

  private keep(next: Map<string, SharedEntry>): void {
    if (!this.batching) this.entries.set(next);
    this.persist();
  }

  // ——— o que o mural e as telas perguntam ———

  get(id: string): SharedEntry | undefined {
    return this.entries().get(id);
  }

  /** A anotação como o mural a mostra: a de um grupo compartilhado vai para ele, com o nome que ele tem aqui. */
  private shown(e: SharedEntry, names: ReadonlyMap<string, string>): Review {
    const name = e.grupo ? names.get(e.grupo) : undefined;
    if (!e.grupo || !name) return e.view;
    const memo = this.inGroup.get(e.id);
    if (memo && memo.view === e.view && memo.name === name) return memo.out;
    // a pasta fica: num grupo compartilhado ela é do grupo, no conteúdo (PLANO-COMPARTILHAR.md, D7). Tirá-la
    // aqui tirava a anotação da pasta na tela, e a gravação seguinte, feita a partir desta vista, a tirava
    // da nuvem para todos (PLANO-CONSERTO-GRUPOS.md, 1). Só o assunto de antes das pastas sai.
    const { subject: _s, ...rest } = e.view;
    const out = { ...rest, category: name } as Review;
    this.inGroup.set(e.id, { view: e.view, name, out });
    return out;
  }

  /**
   * Com o "finalizada para mim" de quem está logado (`Review.doneMine`, tirado do `doneBy`;
   * PLANO-FINALIZAR-PARA-MIM.md, D3). A mesma anotação de antes dá o mesmo objeto (o mural não refaz a ficha).
   */
  private mine(r: Review, me: string | null): Review {
    const at = me ? r.doneBy?.[me] : undefined;
    if (!at) return r;
    const memo = this.mineMemo.get(r);
    if (memo && memo.me === me && memo.at === at) return memo.out;
    const out: Review = { ...r, doneMine: at };
    this.mineMemo.set(r, { me: me!, at, out });
    return out;
  }

  /** As compartilhadas de um grupo compartilhado. */
  inGroupOf(grupo: string): SharedEntry[] {
    return [...this.entries().values()].filter((e) => e.grupo === grupo);
  }

  role(id: string): SharedRole | null {
    return this.entries().get(id)?.papel ?? null;
  }

  /** Lida, mas não escrita: a pessoa é leitora. */
  readOnly(id: string): boolean {
    const e = this.entries().get(id);
    return !!e && !canWrite(e.papel);
  }

  owned(): ReadonlySet<string> {
    return new Set([...this.entries().values()].filter((e) => e.papel === 'dono').map((e) => e.id));
  }

  /**
   * As compartilhadas que os outros veem no mural público de quem está aqui (as que não são privadas),
   * com o dono quando não é a própria pessoa.
   */
  publicShared(): { note: Review; dono: SharedPerson | null }[] {
    // as de grupo, nunca: quem decide se elas aparecem é o grupo, e o público dele vem da nuvem (PLANO-COMPARTILHAR.md, 4.6)
    return [...this.entries().values()].filter((e) => !e.grupo && !e.view.private).map((e) => ({ note: e.view, dono: e.papel === 'dono' ? null : e.dono }));
  }

  /**
   * Os lugares que vieram de outro aparelho da pessoa (pelo mural privado): cada um fica se for o
   * mudado por último, e a anotação que já está aqui vai para ele.
   */
  mergePlaces(remote: ReadonlyMap<string, Place>): void {
    const places = new Map(this.places());
    let changed = false;
    for (const [id, place] of remote) {
      const here = places.get(id);
      if (here && here.em >= place.em) continue;
      // o lugar de um site de antes (sem o grupo) só traz a fixada: o grupo guardado continua no lugar,
      // para o aparelho novo que a receber achar a anotação nele
      const known = here?.p.org ? here.p : this.entries().get(id)?.pessoal;
      places.set(id, place.p.org || !known?.org ? place : { p: legacyOrg(place.p, known), em: place.em });
      changed = true;
    }
    if (!changed) return;
    this.places.set(newestPlaces(places));
    for (const e of [...this.entries().values()]) {
      const place = this.places().get(e.id)?.p;
      // o lugar de um site de antes (sem o grupo): só a fixada muda, o grupo fica
      let p = place && legacyOrg(place, e.pessoal);
      // um aparelho com o site de antes da build 677 pôs a recebida no grupo Compartilhadas: ela sai dele
      const out = p && e.papel !== 'dono' ? outOfSharedGroup(p, this.places().get(e.id)!.em) : null;
      if (out) {
        p = out;
        this.setPlace(e.id, out, ARRIVAL_AT);
      }
      if (p && !samePersonal(p, e.pessoal)) this.put({ ...e, pessoal: p });
    }
    this.persist();
  }

  private setPlace(id: string, p: Personal, em = new Date().toISOString()): void {
    const places = new Map(this.places());
    places.set(id, { p, em });
    this.places.set(newestPlaces(places));
  }

  /**
   * Põe estas compartilhadas no grupo `category` do mural de quem está aqui (o dono parando de compartilhar
   * um grupo: elas ficam no grupo de mesmo nome, só dele).
   */
  placeInGroup(ids: readonly string[], category: string, keepFolder = true): void {
    if (ids.length > 1 && !this.batching) return this.batch(() => this.placeInGroup(ids, category, keepFolder));
    for (const id of ids) {
      const e = this.entries().get(id);
      if (!e) continue;
      // (noutro grupo, a pasta de antes não vale: ela é do grupo de onde a anotação saiu)
      const place = outOfGroupPlace(e, category);
      const { folder: _f, ...moved } = place;
      const pessoal = keepFolder ? place : moved;
      this.setPlace(id, pessoal);
      this.put({ ...e, pessoal });
    }
  }

  /**
   * A leitura ou o editor abriu (ou fechou) uma compartilhada: enquanto aberta, ela é conferida mais seguido.
   * Cada folha conta: a mesma aberta em duas só deixa de ser olhada quando as duas saem.
   */
  watch(id: string, on: boolean): void {
    const n = this.watching().get(id) ?? 0;
    if (on && !this.entries().has(id)) return;
    if (!on && !n) return;
    const next = new Map(this.watching());
    if (on) next.set(id, n + 1);
    else if (n > 1) next.set(id, n - 1);
    else next.delete(id);
    this.watching.set(next);
    if (on && this.auto && this.active()) {
      if (Date.now() - this.lastPull >= FRESH_ENOUGH) this.schedule(0);
      else this.nextPoll(false);
    }
  }

  /** Confere já (ao abrir uma compartilhada, ao chegar o aviso de que compartilharam algo). */
  refreshSoon(): void {
    if (this.auto && this.active()) this.schedule(0);
  }

  // ——— o que muda daqui ———

  /**
   * A anotação foi salva neste aparelho (ver `SharedSink`). Quem só lê muda só o lugar dela no próprio
   * mural (fixada, o grupo, o assunto e as tags, que são de cada um); o editor não muda a estrutura (quem
   * vê fica como está). Com `from`
   * (a versão que o editor abriu) diferente da de agora (outra pessoa gravou enquanto ele estava aberto),
   * as duas se juntam como no git.
   */
  save(review: Review, from?: Review): void {
    const e = this.entries().get(review.id);
    if (!e) return;
    const g = !!e.grupo;
    const pessoal = personalOf(review, g);
    const current = e.local ?? e.base;
    let next: Review = withPersonal(review, {}, g);
    if (!canWrite(e.papel)) next = current;
    else if (!canManage(e.papel)) next = withStructureOf(next, current);
    let local = e.local;
    let outra = e.outra;
    if (canWrite(e.papel) && !sameShared(next, current, g)) {
      if (from && !sameShared(withPersonal(from, {}, g), current, g)) {
        // o editor abriu uma versão e outra chegou por baixo: junta as duas a partir da que ele abriu
        const m = mergeNote(withPersonal(from, {}, g), current, next, g);
        local = m.merged;
        outra = m.other ?? outra;
      } else {
        local = { ...next, updatedAt: next.updatedAt > current.updatedAt ? next.updatedAt : new Date().toISOString() };
      }
    }
    if (local === e.local && outra === e.outra && samePersonal(pessoal, e.pessoal)) return;
    // o lugar mudou quando a anotação diz (agora, no que a pessoa mexe; antes, numa conversão), nunca no futuro
    const now = new Date().toISOString();
    if (!samePersonal(pessoal, e.pessoal)) this.setPlace(e.id, pessoal, review.updatedAt < now ? review.updatedAt : now);
    this.put({ ...e, local, outra, pessoal });
    if (local !== e.local) this.schedulePush();
  }

  /**
   * Compartilha uma anotação do próprio mural: ela passa a morar na nuvem à parte, com as pessoas
   * pedidas. Devolve a anotação compartilhada (ou lança CloudError com a mensagem pronta).
   */
  async share(review: Review, people: { codigo: string; papel: MemberRole }[], grupo: string | null = null): Promise<SharedEntry> {
    return this.shareOne(review, people, grupo, !!this.store.get(review.id));
  }

  /** `had`: ela estava no mural quando se pediu para compartilhar (se saiu no meio, sai da nuvem também). */
  private async shareOne(review: Review, people: { codigo: string; papel: MemberRole }[], grupo: string | null, had: boolean): Promise<SharedEntry> {
    const res = await this.account.request<{ nota: unknown }>('/v1/notas', {
      method: 'POST',
      body: { id: review.id, dados: sharedContent(review, !!grupo), membros: people, ...(grupo ? { grupo } : {}) },
    });
    const detail = parseDetail(res?.nota);
    if (!detail) throw new CloudError('A nuvem respondeu de um jeito estranho. Tente de novo.', 'resposta-invalida', 0);
    return this.shared(detail, review, had);
  }

  /** A anotação acabou de ser compartilhada (a resposta chegou): ela passa a ser a compartilhada. */
  private shared(detail: SharedDetail, review: Review, had: boolean): SharedEntry {
    // a de antes de compartilhar continua sendo a mais nova aqui, se mudou durante o pedido
    const now = this.store.get(review.id) ?? review;
    const goneHere = had && !this.store.get(review.id) && !this.entries().has(review.id) && this.store.deletedAt(review.id) !== null;
    const g = !!detail.grupo;
    const local = sameShared(withPersonal(now, {}, g), detail.dados, g) ? null : withPersonal(now, {}, g);
    // o grupo, o assunto e as tags continuam os de quem compartilhou (só para ele; num grupo, são do grupo)
    const pessoal = personalOf(now, g);
    this.setPlace(detail.id, pessoal);
    const entry = this.adopt(detail, { pessoal, local });
    // apagada aqui enquanto o pedido ia: ela sai da nuvem também, em vez de voltar ao mural
    if (goneHere) this.remove({ apagar: [detail.id] });
    else if (local) this.schedulePush();
    return entry;
  }

  /**
   * Leva várias anotações daqui para grupos compartilhados (trazer 150 textos, mudar 150 de grupo), em lotes: um pedido
   * para dezenas, e elas entram juntas. Devolve o que deu de cada uma: null (foi), ou o erro dela. O que a nuvem pede
   * que vá sozinho (um canvas) vai pelo caminho de uma, e uma só nem vira lote.
   */
  async shareMany(list: readonly { note: Review; grupo: string }[]): Promise<Map<string, unknown>> {
    const out = new Map<string, unknown>();
    /** As que estavam no mural quando se pediu; a que saiu antes da vez dela (apagada, o Desfazer) nem sobe. */
    const had = new Set(list.filter((x) => this.store.get(x.note.id)).map((x) => x.note.id));
    const left = (id: string) => had.has(id) && !this.store.get(id);
    const alone = async (x: { note: Review; grupo: string }) => {
      try {
        if (!left(x.note.id)) await this.shareOne(x.note, [], x.grupo, had.has(x.note.id));
        out.set(x.note.id, null);
      } catch (err) {
        out.set(x.note.id, err);
      }
    };
    const bodies = list.map((x) => ({ ...x, item: { id: x.note.id, grupo: x.grupo, dados: sharedContent(x.note, true) } }));
    for (const whole of pagesOf(bodies, (x) => JSON.stringify(x.item).length)) {
      const page = whole.filter((x) => !left(x.note.id));
      for (const x of whole) if (!page.includes(x)) out.set(x.note.id, null);
      if (!page.length) continue;
      if (page.length === 1) {
        await alone(page[0]!);
        continue;
      }
      const account = this.loadedFor;
      let items: LoteItem[];
      try {
        items = await this.sendLote(page.map((x) => x.item));
      } catch (err) {
        // (o lote inteiro não foi: sem rede, a nuvem de antes dele, ou um conteúdo que ela não leu)
        const passing = err instanceof CloudError && err.status !== 400 && err.status !== 404 && err.status !== 413;
        for (const x of page) {
          if (passing) out.set(x.note.id, new CloudError(err.message, err.code, 0));
          else await alone(x);
        }
        continue;
      }
      if (this.loadedFor !== account) break;
      const byId = new Map(items.map((it) => [it.id, it]));
      const later: typeof page = [];
      this.batch(() => {
        for (const x of page) {
          const it = byId.get(x.note.id);
          const detail = it?.nota ? parseDetail(it.nota) : null;
          if (detail) {
            this.shared(detail, x.note, had.has(x.note.id));
            out.set(x.note.id, null);
          } else if (it?.erro) out.set(x.note.id, new CloudError(it.mensagem ?? 'A nuvem não aceitou a anotação.', it.erro, it.status ?? 400));
          else later.push(x);
        }
      });
      for (const x of later) await alone(x);
    }
    return out;
  }

  private async sendLote(itens: readonly unknown[]): Promise<LoteItem[]> {
    const res = await this.account.request<{ itens?: unknown }>('/v1/notas/lote', { method: 'POST', body: { itens } });
    if (!Array.isArray(res?.itens)) throw new CloudError('A nuvem respondeu de um jeito estranho. Tente de novo.', 'resposta-invalida', 0);
    return res.itens.filter((x): x is LoteItem => typeof (x as LoteItem | null)?.id === 'string');
  }

  /**
   * Põe a compartilhada num grupo compartilhado, ou tira dele (`null`). Pôr: quem é dono dela e escreve no
   * grupo; ela passa a ser do dono do grupo. Tirar: o dono e os gestores do grupo.
   */
  async moveToGroup(id: string, grupo: string | null): Promise<void> {
    const before = this.entries().get(id);
    const name = before?.grupo ? (this.groupNames().get(before.grupo) ?? before.view.category ?? '') : '';
    const res = await this.account.request<{ nota?: unknown }>(`/v1/notas/${encodeURIComponent(id)}/grupo`, { method: 'PUT', body: { grupo } });
    if (!res?.nota) {
      this.drop(id, true);
      return;
    }
    // saindo do grupo, a pasta e as tags (que no grupo moram no conteúdo, e que a nuvem acabou de tirar dele)
    // passam a ser desta pessoa, como estavam antes do pedido; o grupo fica o de mesmo nome, só dela. Só depois
    // de a nuvem aceitar: recusado (quem não gere, sem rede), o lugar fica como estava
    if (before?.grupo && grupo === null && this.entries().has(id)) {
      const pessoal = outOfGroupPlace(before, name);
      this.setPlace(id, pessoal);
      this.put({ ...this.entries().get(id)!, pessoal });
    }
    this.integrateDetail(res.nota);
    // entrando num grupo, a pasta e as tags passam a ser do grupo: as que ela tinha aqui vão junto, na próxima
    // subida (vinda de outro grupo, a pasta de lá não vale aqui e sai; as tags vêm do conteúdo de lá)
    const now = this.entries().get(id);
    if (!grupo || !before || before.grupo === grupo || now?.grupo !== grupo || !canWrite(now.papel)) return;
    const folder = before.grupo ? undefined : before.pessoal.folder;
    const tags = before.grupo ? (before.local ?? before.base).tags : before.pessoal.tags;
    const current = now.local ?? now.base;
    const { folder: _f, tags: _t, ...rest } = current;
    const next = { ...rest, ...(folder ? { folder } : {}), ...(tags?.length ? { tags: [...tags] } : {}) } as Review;
    if (sameShared(next, current, true)) return;
    this.put({ ...now, local: next });
    this.schedulePush();
  }

  /** Põe alguém na anotação, ou troca o papel de quem já está (o dono e os gestores). */
  async setRole(id: string, codigo: string, papel: MemberRole): Promise<void> {
    const res = await this.account.request<{ nota: unknown }>(`/v1/notas/${encodeURIComponent(id)}/membros/${encodeURIComponent(codigo)}`, {
      method: 'PUT',
      body: { papel },
    });
    this.integrateDetail(res?.nota);
  }

  /** Tira alguém da anotação (o dono e os gestores). */
  async removeMember(id: string, codigo: string): Promise<void> {
    const res = await this.account.request<{ nota: unknown }>(`/v1/notas/${encodeURIComponent(id)}/membros/${encodeURIComponent(codigo)}`, {
      method: 'DELETE',
    });
    this.integrateDetail(res?.nota);
  }

  /**
   * Sai da anotação: ela some do seu mural (quem ficou continua com ela). Uma edição daqui que ainda não
   * subiu não vai mais, mas fica guardada (em Ajustes), como quando a anotação sai pela nuvem.
   */
  async leave(id: string): Promise<void> {
    await this.removeOrThrow(id, 'sair');
  }

  /**
   * A compartilhada sua em que não há mais ninguém (o que sobra de um grupo que você parou de compartilhar) volta a
   * ser uma anotação comum do seu mural, com o grupo, a pasta e as tags de agora, e sai da nuvem à parte. Primeiro
   * aqui, depois a nuvem: sem rede, ela volta a ser a compartilhada na próxima conferida (nada se perde), e a
   * próxima parada tenta de novo. Devolve se voltou.
   */
  async unshare(id: string): Promise<boolean> {
    const e = this.entries().get(id);
    // (com um conflito, na nuvem ou achado aqui e ainda não enviado, ela continua compartilhada até alguém escolher)
    if (!e || e.papel !== 'dono' || e.grupo || e.membros.length || e.conflito || e.outra) return false;
    if (!this.store.adoptShared(e.view)) return false;
    this.goneAt.set(id, ++this.removals);
    this.drop(id);
    try {
      await this.account.request(`/v1/notas/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      if (err instanceof CloudError && err.status === 404) return true;
      // a nuvem ainda tem: ela vai voltar como a compartilhada, e volta no lugar de agora (o grupo, a pasta e as tags)
      this.setPlace(id, e.pessoal);
      this.persist();
      return false;
    }
    return true;
  }

  /**
   * Várias voltam a ser anotações comuns do seu mural (parar de compartilhar um grupo de 180): todas de uma vez aqui, e
   * um pedido só para a nuvem tirá-las. As regras são as de `unshare`.
   */
  async unshareMany(ids: readonly string[]): Promise<void> {
    const back: SharedEntry[] = [];
    this.batch(() => {
      for (const id of ids) {
        const e = this.entries().get(id);
        if (!e || e.papel !== 'dono' || e.grupo || e.membros.length || e.conflito || e.outra) continue;
        if (!this.store.adoptShared(e.view)) continue;
        this.goneAt.set(id, ++this.removals);
        this.drop(id);
        back.push(e);
      }
    });
    for (const page of chunks(back, REMOVE_PAGE)) {
      try {
        await this.account.request('/v1/notas/apagar', { method: 'POST', body: { apagar: page.map((e) => e.id) } });
      } catch {
        // a nuvem ainda tem: elas voltam como as compartilhadas, no lugar de agora, e a próxima parada tenta de novo
        for (const e of page) this.setPlace(e.id, e.pessoal);
        this.persist();
      }
    }
  }

  /**
   * As suas que saíram de um grupo compartilhado (a nuvem guarda quem as escreveu) e ficaram sem ninguém voltam a
   * ser anotações comuns do seu mural. Quem as tira do grupo já faz isso na hora (`unshare`); aqui, a que não voltou
   * (sem rede, a aba fechou no meio) volta na conferida seguinte, em qualquer aparelho.
   */
  private async releaseOutOfGroup(): Promise<void> {
    const groups = new Set([...this.groupNames().values()].map(labelKey));
    for (const e of [...this.entries().values()]) {
      if (e.papel !== 'dono' || e.grupo || e.membros.length || !e.criadoPor) continue;
      if ((this.releaseAt.get(e.id) ?? 0) > Date.now()) continue;
      // no nome de um grupo compartilhado (o lugar de outro aparelho ainda não chegou, ou o de mesmo nome que a
      // nuvem dá a quem tira), ela voltaria para ele como uma anotação nova: fica sem grupo
      if (e.pessoal.category && groups.has(labelKey(e.pessoal.category))) this.placeInGroup([e.id], '', false);
      if (await this.unshare(e.id)) this.releaseAt.delete(e.id);
      // a nuvem não apagou (fora do ar): ela volta como a compartilhada, e a próxima tentativa espera um pouco,
      // em vez de ir e voltar a cada conferida
      else this.releaseAt.set(e.id, Date.now() + RELEASE_RETRY_MS);
    }
  }

  /** Apaga para todos (só o dono). */
  async deleteForAll(id: string): Promise<void> {
    await this.removeOrThrow(id, 'apagar');
  }

  private async removeOrThrow(id: string, modo: Leaving['modo']): Promise<void> {
    if (!this.entries().has(id)) {
      // ainda não chegou aqui (o Correio avisa antes da conferida): o pedido vai do mesmo jeito
      if (this.leaving.has(id)) return;
      const path = `/v1/notas/${encodeURIComponent(id)}${modo === 'sair' ? '/membros/eu' : ''}`;
      this.goneAt.set(id, ++this.removals);
      try {
        await this.account.request(path, { method: 'DELETE' });
      } catch (err) {
        // já não estava nela
        if (err instanceof CloudError && err.status === 404) return;
        this.goneAt.delete(id);
        throw err;
      }
      return;
    }
    const sent = await this.remove({ [modo]: [id] }, false).sent;
    if (sent.returned) throw new CloudError(sent.why ?? 'A nuvem não deixou tirar a anotação.', 'recusada', 403);
  }

  /**
   * Tira daqui, na hora, as compartilhadas pedidas (`apagar`: para todos; `sair`: só você sai dela), e pede à nuvem num
   * pedido só. O que a nuvem recusar volta, com o aviso (`returned`; `tell` falso: quem chamou avisa). Sem rede, elas
   * ficam fora do mural e o pedido vai quando ela voltar. Uma edição daqui que não subiu, ao sair, fica guardada.
   */
  remove(ask: { apagar?: readonly string[]; sair?: readonly string[] }, tell = true): { n: number; sent: Promise<RemovalSent> } {
    const going: string[] = [];
    const kept: Review[] = [];
    this.removals++;
    this.batch(() => {
      for (const [modo, ids] of [['apagar', ask.apagar ?? []], ['sair', ask.sair ?? []]] as const) {
        for (const id of ids) {
          const e = this.entries().get(id);
          if (!e) continue;
          if (modo === 'sair' && e.local && !sameShared(e.local, e.base, !!e.grupo)) kept.push(withPersonal(e.local, e.pessoal));
          this.leaving.set(id, { modo, em: new Date().toISOString(), entry: e, place: this.places().get(id) ?? null });
          this.goneAt.set(id, this.removals);
          this.drop(id);
          going.push(id);
        }
      }
      this.settle();
    });
    if (kept.length) this.store.keepVersions(kept, 'compartilhada');
    return { n: going.length, sent: going.length ? this.sendLeaving(tell) : Promise.resolve({ returned: 0, why: null, waiting: false }) };
  }

  /** Pede à nuvem que tire as que estão saindo daqui (as desta vez, e as que ficaram esperando a rede). */
  private async sendLeaving(tell = true): Promise<RemovalSent> {
    // um pedido por vez: as de agora vão logo depois do que está a caminho
    while (this.sending) await this.sending;
    this.sending = this.sendAllLeaving(tell);
    try {
      return await this.sending;
    } finally {
      this.sending = null;
    }
  }

  private async sendAllLeaving(tell: boolean): Promise<RemovalSent> {
    const out: RemovalSent = { returned: 0, why: null, waiting: false };
    const account = this.loadedFor;
    for (const ids of chunks([...this.leaving.keys()], REMOVE_PAGE)) {
      if (!account || this.loadedFor !== account || !this.active()) break;
      const of = (modo: Leaving['modo']) => ids.filter((id) => this.leaving.get(id)?.modo === modo);
      try {
        const res = await this.account.request<{ feitas?: unknown; recusadas?: unknown }>('/v1/notas/apagar', {
          method: 'POST',
          body: { apagar: of('apagar'), sair: of('sair') },
        });
        if (this.loadedFor !== account) break;
        const done = new Set(Array.isArray(res?.feitas) ? res.feitas : []);
        const refused = new Map(
          (Array.isArray(res?.recusadas) ? (res.recusadas as { id?: unknown; mensagem?: unknown }[]) : []).map((r) => [r?.id, typeof r?.mensagem === 'string' ? r.mensagem : null]),
        );
        this.batch(() => {
          for (const id of ids) {
            if (done.has(id)) this.forgetLeaving(id);
            else if (refused.has(id)) {
              out.why ??= refused.get(id) ?? null;
              if (this.bringBack(id)) out.returned++;
            }
          }
        });
      } catch (err) {
        if (!(err instanceof CloudError)) console.error(err);
        // o pedido que a nuvem nunca vai aceitar: elas voltam, em vez de sumirem daqui e ficarem lá
        if (err instanceof CloudError && (err.status === 400 || err.status === 413)) {
          out.why ??= err.message;
          this.batch(() => ids.forEach((id) => this.bringBack(id) && out.returned++));
          continue;
        }
        // sem rede, a nuvem fora, a pressa: continuam fora do mural, e o pedido vai na próxima conferida
        break;
      }
    }
    out.waiting = this.leaving.size > 0;
    if (out.returned && tell) this.returned.set({ n: out.returned, why: out.why ?? 'A nuvem não deixou tirar.', at: Date.now() });
    return out;
  }

  private forgetLeaving(id: string): void {
    if (this.leaving.delete(id)) this.persist();
  }

  /** A nuvem recusou tirar: ela volta ao mural, no lugar em que estava. */
  private bringBack(id: string): boolean {
    const l = this.leaving.get(id);
    this.forgetLeaving(id);
    this.goneAt.delete(id);
    if (!l || this.entries().has(id)) return false;
    if (l.place && !this.places().has(id)) {
      const places = new Map(this.places());
      places.set(id, l.place);
      this.places.set(places);
    }
    this.put(l.entry);
    return true;
  }

  /** Há edição ou remoção daqui que ainda não subiu? (o Sair da conta pergunta antes de perder) */
  unsent(): boolean {
    return this.leaving.size > 0 || [...this.entries().values()].some((e) => canWrite(e.papel) && (e.local || e.outra));
  }

  /**
   * Escolhe uma das versões de um conflito (ou uma terceira, juntando as duas). Ela vira a anotação e
   * sobe tirando o conflito; se outra pessoa escolheu antes, vale a escolha dela. As duas versões são
   * de quando o conflito aconteceu: o que alguém escreveu depois dele (em outro trecho) continua, porque
   * a escolha entra na anotação de agora como uma edição a partir da versão que ficou valendo (`a`).
   */
  resolve(id: string, chosen: Review): void {
    const e = this.entries().get(id);
    if (!e || !e.conflito || !canWrite(e.papel)) return;
    this.told.add(conflictKey(e));
    const current = e.local ?? e.base;
    const pick = withPersonal(chosen, {}, !!e.grupo);
    const m = mergeNote(e.conflito.a, current, pick, !!e.grupo);
    // o que veio depois mexeu no mesmo trecho que a escolha: vale a escolha
    let next = m.other ?? m.merged;
    // quem não gere só manda a estrutura (quem vê) de agora ou a da versão escolhida (a nuvem recusa outra)
    if (!canManage(e.papel) && structureKey(next) !== structureKey(current) && structureKey(next) !== structureKey(pick)) next = withStructureOf(next, pick);
    this.put({ ...e, local: { ...next, updatedAt: new Date().toISOString() }, outra: null, resolver: true, conflito: null });
    this.schedulePush(0);
  }

  /** Confere agora: baixa o que mudou, junta e sobe o que está esperando. */
  async sync(): Promise<void> {
    if (this.current) {
      this.rerun = true;
      return this.current;
    }
    this.current = this.withLock(() => this.syncOnce());
    try {
      await this.current;
    } finally {
      this.current = null;
      if (this.rerun) {
        this.rerun = false;
        if (this.auto) this.schedule(SECOND);
      }
    }
  }

  // ——— por dentro ———

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.sync().catch(() => undefined), ms);
  }

  private schedulePush(ms = PUSH_DELAY): void {
    if (!this.auto) return;
    clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => void this.sync().catch(() => undefined), ms);
  }

  /** O quadro Kanban aberto agora é de um grupo compartilhado? */
  private watchingKanban(): boolean {
    const k = this.place.kanban();
    return k !== null && [...this.groupNames().values()].some((name) => lookKey(name) === k);
  }

  /** A próxima conferida sozinha: mais seguido com uma compartilhada ou um Kanban compartilhado aberto, e só com a aba à vista. */
  private nextPoll(failed: boolean): void {
    if (!this.auto || !this.active()) return;
    const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    if (hidden) return;
    const open = [...this.watching().keys()].some((id) => this.entries().has(id));
    this.schedule(failed ? 2 * MINUTE : this.watchingKanban() ? POLL_KANBAN : open ? POLL_OPEN : POLL_EVERY);
  }

  private withLock(fn: () => Promise<void>): Promise<void> {
    return oneTabAtATime('meu-mural:compartilhadas', fn);
  }

  private async syncOnce(): Promise<void> {
    clearTimeout(this.pushTimer);
    const account = this.accountId();
    if (!account || !this.active()) return;
    // outra aba pode ter gravado enquanto esta esperava a vez, e o aviso dela pode não ter chegado: sem
    // acompanhar, esta subiria a lista de antes e a gravaria por cima da dela
    try {
      await this.data.catchUp();
    } catch {
      /* sem como conferir: vale o aviso, quando chegar */
    }
    this.loadFor(account, true);
    let failed = false;
    try {
      if (this.leaving.size) await this.sendLeaving();
      await this.pull();
      await this.pushAll();
      await this.releaseOutOfGroup();
    } catch (err) {
      failed = true;
      if (!(err instanceof CloudError)) console.error(err);
    } finally {
      this.nextPoll(failed);
    }
  }

  /** Baixa a lista e as anotações que mudaram. */
  private async pull(): Promise<void> {
    const since = this.removals;
    this.pullStart = new Map([...this.entries()].map(([id, e]) => [id, e.versao]));
    const hadAtStart = this.pullStart;
    const res = await this.account.request<{ notas?: unknown; cortada?: unknown }>('/v1/eu/notas');
    // uma resposta sem a lista (a página de um wi-fi de hotel, com 200) não diz que elas saíram: tirar
    // todas daqui levaria junto o lugar delas, e elas voltariam no grupo de antes
    if (!Array.isArray(res?.notas)) throw new CloudError('A nuvem respondeu de um jeito estranho. Tente de novo.', 'resposta-invalida', 0);
    const index = new Map<string, number>();
    /** O grupo compartilhado de cada uma (a nuvem diz, para as que ainda não estão aqui). */
    const groupOf = new Map<string, string>();
    for (const item of res.notas) {
      const r = item as Record<string, unknown> | null;
      if (typeof r?.['id'] !== 'string' || !Number.isSafeInteger(r['versao'])) continue;
      index.set(r['id'], r['versao'] as number);
      if (typeof r['grupo'] === 'string') groupOf.set(r['id'], r['grupo']);
    }
    // as que estão saindo daqui (a nuvem ainda não confirmou, ou confirmou depois de esta lista sair de lá) não voltam
    // (nem a que voltou a ser comum depois, nesta aba ou noutra: adotá-la de novo engoliria a comum, e ela sumiria)
    const gone = (id: string) => {
      if (this.leaving.has(id) || (this.goneAt.get(id) ?? 0) > since) return true;
      const own = this.entries().has(id) || this.store.sharedIds().has(id) ? undefined : this.store.get(id);
      return !!own && hadAtStart.has(id);
    };
    for (const id of [...index.keys()]) if (gone(id)) index.delete(id);
    // as que saíram: a pessoa saiu (ou foi tirada), ou o dono apagou (a lista cortada no teto da nuvem não diz
    // isso: as que ficaram de fora continuam, com o que já se tinha)
    if (res.cortada !== true) this.dropMany([...this.entries().keys()].filter((id) => !index.has(id)));
    const todo = new Map([...index].filter(([id, v]) => this.entries().get(id)?.versao !== v).map(([id]) => [id, groupOf.get(id) ?? null] as const));
    const before = new Set(this.entries().keys());
    await this.pullDetails(todo, gone);
    this.lastPull = Date.now();
    this.listedAt.set(Date.now());
    // chegou uma anotação de outra pessoa: o aviso "compartilhou com você" já está no correio, sem esperar a conferida dele
    const arrived = [...this.entries().values()].some((e) => !before.has(e.id) && e.papel !== 'dono');
    if (arrived && this.auto) {
      const { Follow } = await import('./follow');
      void this.injector.get(Follow).check();
    }
  }

  /** A chave do grupo em que a anotação aparece aqui (`grupo`: o compartilhado dela, o que a nuvem disse). */
  private groupKey(id: string, grupo: string | null): string {
    const e = this.entries().get(id);
    const shared = e?.grupo ?? grupo;
    const name = shared ? this.groupNames().get(shared) : (e?.pessoal ?? this.places().get(id)?.p)?.category;
    let key = this.keyOf.get(name ?? '');
    if (key === undefined) this.keyOf.set(name ?? '', (key = lookKey(name ?? '')));
    return key;
  }
  /** A chave de cada nome de grupo já visto (uma descida grande pergunta milhares de vezes). */
  private readonly keyOf = new Map<string, string>();

  /** A vez dela: o que se lê agora, o que está no grupo aberto (ou é o canvas aberto), e o resto. */
  private rank(id: string, grupo: string | null): 0 | 1 | 2 {
    if (this.watching().has(id)) return 0;
    const board = this.place.board();
    if (board !== null && id === `cv-${board}`) return 0;
    const group = this.place.group();
    return group !== null && this.groupKey(id, grupo) === group ? 1 : 2;
  }

  /**
   * Baixa as anotações de `todo` (id → o grupo compartilhado), em páginas, algumas ao mesmo tempo, começando pelo que a
   * pessoa tem aberto. A ordem é refeita a cada página: trocar de aba no meio passa a aba nova na frente. Cada página
   * entra no mural de uma vez.
   */
  private async pullDetails(todo: Map<string, string | null>, gone: (id: string) => boolean): Promise<void> {
    if (!todo.size) return;
    const total = todo.size;
    const fresh = new Map([...todo].filter(([id]) => !this.entries().has(id)));
    let done = 0;
    const left = new Set(todo.keys());
    const tell = () => {
      const here = [...todo].filter(([id, g]) => this.rank(id, g) < 2).map(([id]) => id);
      const hereAll = here.length;
      this.incoming.set({ done, total, here: { total: hereAll, done: here.filter((id) => !left.has(id)).length } });
      const groups = new Map<string, number>();
      for (const [id, g] of fresh) {
        if (!left.has(id)) continue;
        const key = this.groupKey(id, g);
        groups.set(key, (groups.get(key) ?? 0) + 1);
      }
      this.arriving.set(groups);
    };
    const waiting = new Map(todo);
    const account = this.loadedFor;
    const next = (): string[] | null => {
      // (a conta mudou no meio: o resto da lista é da outra)
      if (!waiting.size || this.loadedFor !== account) return null;
      const ids = [...waiting]
        .map(([id, g], i) => ({ id, rank: this.rank(id, g), i }))
        .sort((a, b) => a.rank - b.rank || a.i - b.i)
        .slice(0, DETAILS_PAGE)
        .map((x) => x.id);
      for (const id of ids) waiting.delete(id);
      return ids;
    };
    // o que chega entra junto, no máximo a cada meio segundo (e assim que o grupo aberto fica completo): entrando página
    // a página, a parede se refazia várias vezes por segundo debaixo de quem está olhando
    let landing: unknown[] = [];
    let came: string[] = [];
    let landed = 0;
    /** As que a nuvem ainda não mandou (as de `left` ainda não entraram no mural). */
    const coming = new Set(todo.keys());
    const land = () => {
      const list = landing;
      landing = [];
      for (const id of came) left.delete(id);
      done += came.length;
      came = [];
      landed = Date.now();
      if (this.loadedFor === account) this.batch(() => list.forEach((raw) => gone((raw as { id?: string } | null)?.id ?? '') || this.integrateDetail(raw, true)));
    };
    tell();
    try {
      await inPool(PAGES_AT_ONCE, next, async (ids) => {
        const page = await this.account.request<{ notas?: unknown[] }>(`/v1/eu/notas/detalhes?ids=${ids.map(encodeURIComponent).join(',')}`);
        // (a conta mudou enquanto a página vinha: ela é da outra)
        if (this.loadedFor !== account) return;
        landing.push(...(Array.isArray(page?.notas) ? page.notas : []));
        came.push(...ids);
        for (const id of ids) coming.delete(id);
        const mine = ids.some((id) => this.rank(id, todo.get(id) ?? null) < 2);
        const ready = mine && ![...coming].some((id) => this.rank(id, todo.get(id) ?? null) < 2);
        if (ready || Date.now() - landed >= LAND_EVERY) land();
        tell();
      });
    } finally {
      // (uma página que falhou não perde as que já tinham chegado)
      land();
      this.incoming.set(null);
      this.arriving.set(new Map());
    }
  }

  /**
   * Sobe o que está esperando, começando pelo que a pessoa tem aberto. As edições simples (a etiqueta de 150, a pasta
   * nova de 80) vão em lotes; o que sobra (um conflito, quem vê, a que outra pessoa gravou antes) vai uma de cada vez.
   */
  private async pushAll(): Promise<void> {
    const order = () =>
      [...this.entries().values()]
        .filter((e) => (e.local || e.outra) && canWrite(e.papel))
        .map((e, i) => ({ e, rank: this.rank(e.id, e.grupo), i }))
        .sort((a, b) => a.rank - b.rank || a.i - b.i)
        .map((x) => x.e);
    await this.pushSimple(order());
    for (const { id } of order()) {
      for (let attempt = 0; attempt < 4; attempt++) {
        const e = this.entries().get(id);
        if (!e || (!e.local && !e.outra) || !canWrite(e.papel)) break;
        const done = await this.pushOne(e);
        if (done) break;
      }
    }
  }

  /** As edições simples, em lotes. O que a nuvem não pôde levar assim continua esperando (o caminho de uma leva). */
  private async pushSimple(list: readonly SharedEntry[]): Promise<void> {
    const simple = list.filter((e) => e.local && !e.outra && !e.resolver && structureKey(e.local) === structureKey(e.base));
    if (simple.length < 2) return;
    const items = simple.map((e) => ({ e, sent: e.local!, item: { id: e.id, base: e.rev, dados: sentContent(e, e.local!) } }));
    for (const page of pagesOf(items, (x) => JSON.stringify(x.item).length)) {
      if (page.length < 2) continue;
      const account = this.loadedFor;
      let answers: LoteItem[];
      try {
        answers = await this.sendLote(page.map((x) => x.item));
      } catch (err) {
        if (!(err instanceof CloudError)) throw err;
        // sem rede (ou a nuvem fora): nada mais vai agora; o resto (a nuvem de antes do lote) vai uma a uma
        if (err.status === 0 || err.status >= 500) throw err;
        return;
      }
      if (this.loadedFor !== account) return;
      const byId = new Map(answers.map((a) => [a.id, a]));
      this.batch(() => {
        for (const { e, sent } of page) {
          const a = byId.get(e.id);
          const detail = a?.nota ? parseDetail(a.nota) : null;
          if (!detail) continue;
          // outra pessoa gravou antes: as duas se juntam, e a junção sobe pelo caminho de uma
          if (a!.conflito) this.integrateDetail(a!.nota);
          else this.accepted(e, sent, detail);
        }
      });
    }
  }

  /** A nuvem guardou a edição que subiu (`sent`, de `e`): ela vira a base; o que mudou aqui no meio continua esperando. */
  private accepted(e: SharedEntry, sent: Review, detail: SharedDetail): void {
    const now = this.entries().get(e.id);
    if (!now) return;
    // o que mudou aqui enquanto subia continua esperando (já partindo do que subiu)
    // (o conteúdo, e não o objeto: acompanhar outra aba que gravou no meio os refaz, e tudo subiria de novo igual)
    const changedMeanwhile = now.local !== e.local && !(now.local && sameShared(now.local, sent, !!now.grupo));
    this.put({
      ...now,
      ...meta(detail),
      base: detail.dados,
      rev: detail.rev,
      local: changedMeanwhile ? now.local : null,
      outra: changedMeanwhile ? now.outra : null,
      resolver: changedMeanwhile ? now.resolver : false,
      conflito: detail.conflito,
    });
    if (detail.conflito && e.outra) this.announce(this.entries().get(e.id)!);
  }

  /** Sobe a edição daqui; devolve false se precisa tentar de novo (outra pessoa gravou antes e já juntou). */
  private async pushOne(e: SharedEntry): Promise<boolean> {
    const sent = e.local ?? e.base;
    const body = {
      base: e.rev,
      dados: sentContent(e, sent),
      ...(e.outra ? { conflito: { b: sentContent(e, e.outra) } } : e.resolver ? { resolver: true } : {}),
    };
    let res: Response;
    try {
      res = await this.account.requestRaw(`/v1/notas/${encodeURIComponent(e.id)}`, { method: 'PUT', body });
    } catch (err) {
      if (!(err instanceof CloudError)) throw err;
      if (err.status === 409) {
        // outra pessoa gravou antes: a de agora vem junto, e as duas se juntam antes de tentar de novo
        const now = (err.body as { nota?: unknown } | null)?.nota;
        if (now && parseDetail(now)) this.integrateDetail(now);
        else await this.refetch(e.id);
        return false;
      }
      if (err.status === 429) return true; // a próxima conferida sobe
      if (err.status === 404) {
        this.drop(e.id, true);
        return true;
      }
      if (err.status === 403) {
        // não pode mais escrever (virou leitor) ou mudou o que não podia: a edição fica guardada
        this.store.keepVersions([withPersonal(sent, e.pessoal)], 'compartilhada');
        // (saiu dela enquanto o pedido ia: não há mais o que limpar nem baixar)
        const now = this.entries().get(e.id);
        if (!now) return true;
        this.put({ ...now, local: null, outra: null, resolver: false });
        await this.refetch(e.id);
        return true;
      }
      throw err;
    }
    const detail = parseDetail(((await res.json().catch(() => null)) as { nota?: unknown } | null)?.nota);
    if (detail) this.accepted(e, sent, detail);
    return true;
  }

  private async refetch(id: string): Promise<void> {
    const page = await this.account.request<{ notas?: unknown[] }>(`/v1/eu/notas/detalhes?ids=${encodeURIComponent(id)}`);
    const raw = Array.isArray(page?.notas) ? page.notas.find((n) => (n as { id?: unknown } | null)?.id === id) : undefined;
    if (raw) this.integrateDetail(raw);
    else this.drop(id, true);
  }

  /** Uma anotação que veio da nuvem entra aqui, juntando com a edição daqui se houver. */
  private integrateDetail(raw: unknown, fromPull = false): void {
    const d = parseDetail(raw);
    if (!d || this.leaving.has(d.id)) return;
    const e = this.entries().get(d.id);
    if (!e) {
      // (a resposta atrasada de outro pedido não traz de volta a que saiu daqui no meio: só a conferida, que sabe quando começou)
      if (fromPull || !this.goneAt.has(d.id)) this.adopt(d, {});
      return;
    }
    // a página pedida antes não passa por cima do que chegou aqui no meio, mais novo (um papel trocado, o grupo mudado)
    if (fromPull && d.versao < e.versao && e.versao !== this.pullStart.get(d.id)) return;
    let { local, outra, resolver } = e;
    // virou leitor: a edição que esperava não sobe mais (fica guardada)
    if (local && !canWrite(d.papel)) {
      this.store.keepVersions([withPersonal(local, e.pessoal)], 'compartilhada');
      local = null;
      outra = null;
      resolver = false;
    }
    if (d.rev !== e.rev && (local || outra)) {
      if (resolver && !d.conflito) {
        // outra pessoa escolheu antes: vale a escolha dela (a daqui, se era outra, fica guardada)
        if (local && !sameShared(local, d.dados, !!d.grupo)) this.store.keepVersions([withPersonal(local, e.pessoal)], 'compartilhada', false);
        this.notice.set({ tipo: 'escolhido', id: d.id, titulo: d.dados.game.name, por: d.atualizadoPor?.nome ?? 'Outra pessoa', at: Date.now() });
        local = null;
        outra = null;
        resolver = false;
      } else if (outra) {
        // um conflito daqui ainda não tinha subido: as duas versões dele partem agora da de lá
        const mine = local ?? e.base;
        local = mergeNote(e.base, d.dados, mine, !!d.grupo).merged;
        const other = mergeNote(e.base, d.dados, outra, !!d.grupo);
        outra = other.other ?? other.merged;
        resolver = false;
      } else if (local) {
        // a edição daqui partiu de `e.base`; a da nuvem andou: junta as duas, como o git
        const m = mergeNote(e.base, d.dados, local, !!d.grupo);
        local = sameShared(m.merged, d.dados, !!d.grupo) && !m.other ? null : m.merged;
        outra = m.other;
        if (outra) resolver = false;
      }
    }
    // deixou de gerir (virou editor) com mudança de quem vê pendente: limpa só a estrutura para não tomar 403 e perder o texto
    if (!canManage(d.papel) && !resolver) {
      if (outra) outra = withStructureOf(outra, d.dados);
      if (local) {
        const cleaned = withStructureOf(local, d.dados);
        local = !outra && sameShared(cleaned, d.dados, !!d.grupo) ? null : cleaned;
      }
    }
    // a escolha daqui num conflito que ainda não subiu: o conflito continua resolvido aqui
    const conflito = resolver && local ? null : d.conflito;
    this.put({ ...e, ...meta(d), rev: d.rev, base: d.dados, local, outra, resolver, conflito });
    if (local || outra) this.schedulePush(0);
    this.maybeAnnounce(this.entries().get(d.id)!);
  }

  /** Uma anotação nova aqui (acabou de ser compartilhada, daqui ou com a pessoa). */
  private adopt(d: SharedDetail, extra: { pessoal?: Personal; local?: Review | null }): SharedEntry {
    // (a que estava saindo e foi compartilhada de novo: vale a vontade de agora, e o pedido de apagar não vai)
    this.leaving.delete(d.id);
    const pessoal = extra.pessoal ?? this.arrival(d);
    const entry = entryOf({
      ...meta(d),
      id: d.id,
      rev: d.rev,
      base: d.dados,
      local: extra.local ?? null,
      outra: null,
      resolver: false,
      conflito: d.conflito,
      pessoal,
    });
    this.put(entry);
    this.maybeAnnounce(entry);
    return this.entries().get(d.id)!;
  }

  /**
   * Onde a anotação chega neste aparelho: no lugar escolhido em outro aparelho da pessoa, se ele veio
   * antes dela; a de outra pessoa, nova para quem a recebe, sem grupo (ela aparece na aba Compartilhadas
   * do mural; até a build 677 ia para o grupo Compartilhadas, e de lá ela sai); a dele mesmo, no grupo
   * em que estava.
   */
  private arrival(d: SharedDetail): Personal {
    const place = this.places().get(d.id)?.p;
    if (place?.org) {
      const out = d.papel === 'dono' ? null : outOfSharedGroup(place, this.places().get(d.id)!.em);
      if (!out) return place;
      // ninguém escolheu este lugar: o de qualquer outro aparelho vale mais
      this.setPlace(d.id, out, ARRIVAL_AT);
      return out;
    }
    // um lugar de antes do grupo ser de cada um: quem já estava nela continua no grupo de antes
    if (place || d.papel === 'dono') return legacyOrg(place ?? {}, d.orgDados);
    const p = arrivalOrg();
    this.setPlace(d.id, p, ARRIVAL_AT);
    return p;
  }

  /** A nuvem disse que estas saíram: somem juntas, com uma gravação e um aviso só. */
  private dropMany(ids: readonly string[]): void {
    const theirs = ids.map((id) => this.entries().get(id)).filter((e) => e && e.papel !== 'dono');
    this.batch(() => ids.forEach((id) => this.drop(id, true)));
    const last = theirs.at(-1);
    if (last) this.notice.set({ tipo: 'saiu', id: last.id, titulo: last.view.game.name, n: theirs.length, at: Date.now() });
  }

  /** Tira a anotação daqui. `quiet` falso: foi a pessoa que pediu; verdadeiro: a nuvem disse que saiu. */
  private drop(id: string, fromCloud = false): void {
    const e = this.entries().get(id);
    if (!e) return;
    // o dono apagou em outro aparelho com uma edição daqui esperando: ela não some
    if (fromCloud && e.local) this.store.keepVersions([withPersonal(e.local, e.pessoal)], 'compartilhada');
    if (this.places().has(id)) {
      const places = new Map(this.places());
      places.delete(id);
      this.places.set(places);
    }
    const next = this.draft();
    next.delete(id);
    this.keep(next);
    if (fromCloud && e.papel !== 'dono') this.notice.set({ tipo: 'saiu', id, titulo: e.view.game.name, n: 1, at: Date.now() });
  }

  private put(e: Omit<SharedEntry, 'view'> | SharedEntry): void {
    const entry = entryOf(e);
    const before = this.entries().get(entry.id);
    // a mesma anotação de antes no mural: o mesmo objeto (o mural não refaz a ficha)
    const view = before && sameView(before.view, entry.view) ? before.view : entry.view;
    const next = this.draft();
    next.set(entry.id, { ...entry, view });
    this.keep(next);
  }

  private maybeAnnounce(e: SharedEntry): void {
    if (!e.conflito || !canWrite(e.papel)) return;
    this.announce(e);
  }

  private announce(e: SharedEntry): void {
    if (!e.conflito) return;
    const key = conflictKey(e);
    if (this.told.has(key)) return;
    this.told.add(key);
    this.notice.set({ tipo: 'conflito', id: e.id, titulo: e.view.game.name, at: Date.now() });
  }

  /** Lê as compartilhadas da conta (de novo, se `force`, quando outra aba gravou). */
  private loadFor(account: string | null, force = false, all: Stored = this.readAll()): void {
    if (!force && account === this.loadedFor) return;
    const sameAccount = account === this.loadedFor;
    this.loadedFor = account;
    this.leaving = new Map();
    if (!account) {
      if (this.entries().size) this.entries.set(new Map());
      if (this.places().size) this.places.set(new Map());
      return;
    }
    this.places.set(sanitizePlaces(all.lugares[account]));
    this.leaving = readLeaving(all.saindo[account]);
    const list = (all.contas[account] ?? []).map(readEntry).filter((e) => e !== null);
    const before = this.entries();
    const next = new Map<string, SharedEntry>();
    let moved = false;
    for (const { migrated, ...read } of list) {
      // a que está saindo (outra aba gravou a lista de antes): não volta; a edição que a lápide não tem fica guardada
      const going = this.leaving.get(read.id);
      if (going) {
        if (read.local && read.local.updatedAt !== going.entry.local?.updatedAt) this.store.keepVersions([withPersonal(read.local, read.pessoal)], 'compartilhada', false);
        continue;
      }
      let e: SharedEntry = read;
      if (migrated) {
        // o grupo de antes vira o desta pessoa, e vai para os outros aparelhos dela; um lugar com o
        // grupo escolhido depois (uma aba com o site de antes regravou a anotação) continua valendo
        const known = this.places().get(e.id);
        if (known?.p.org && known.em >= migrated) e = entryOf({ ...e, pessoal: known.p });
        else this.setPlace(e.id, e.pessoal, migrated);
      }
      // a recebida que ainda está no grupo Compartilhadas (onde chegava até a build 677) sai dele: ela
      // fica sem grupo, na aba Compartilhadas, e vai assim para os outros aparelhos da pessoa
      const out = e.papel === 'dono' ? null : outOfSharedGroup(e.pessoal, this.places().get(e.id)?.em ?? ARRIVAL_AT);
      if (out) {
        e = entryOf({ ...e, pessoal: out });
        this.setPlace(e.id, out, ARRIVAL_AT);
        moved = true;
      }
      const was = before.get(e.id);
      next.set(e.id, was && sameView(was.view, e.view) ? { ...e, view: was.view } : e);
    }
    // a que outra aba tirou (apagou, voltou a ser comum): a página que esta já tinha pedido não a traz de volta
    if (sameAccount) {
      for (const [id, e] of before) {
        if (next.has(id)) continue;
        this.goneAt.set(id, ++this.removals);
        // (com uma edição daqui que a outra aba não conhecia: ela fica guardada)
        if (e.local && e.local.updatedAt !== this.leaving.get(id)?.entry.local?.updatedAt) this.store.keepVersions([withPersonal(e.local, e.pessoal)], 'compartilhada', false);
      }
    }
    this.entries.set(next);
    if (moved || list.some((e) => e.migrated)) this.persist();
  }

  private readAll(): Stored {
    try {
      return storedFrom(JSON.parse(this.data.getItem(SHARED_KEY) ?? 'null'));
    } catch {
      return { contas: {}, lugares: {}, saindo: {} };
    }
  }

  /**
   * Outra aba gravou. Sem mudança daqui fora do que esta aba viu, vale o gravado; com (uma edição que ela
   * gravou sem ter ouvido a outra), as duas se juntam campo a campo, para a edição ainda não enviada não sumir.
   */
  private fromOtherTab(before: string | null): void {
    const account = this.accountId();
    const theirs = this.data.getItem(SHARED_KEY);
    const joined = account === this.loadedFor && account ? joinWithOtherTab(before, JSON.stringify(this.toStore(account)), theirs) : undefined;
    if (joined === undefined || canonicalJson(joined) === canonicalJson(JSON.parse(theirs!))) {
      this.loadFor(account, true);
      return;
    }
    this.loadFor(account, true, storedFrom(joined));
    this.persist();
  }

  /** O que vai para o armazenamento: as outras contas como estão, e esta como está aqui. */
  private toStore(account: string): Stored {
    const all = this.readAll();
    all.contas[account] = [...this.entries().values()].map(storedEntry);
    if (!all.contas[account].length) delete all.contas[account];
    all.lugares[account] = Object.fromEntries(this.places());
    if (!this.places().size) delete all.lugares[account];
    all.saindo[account] = Object.fromEntries([...this.leaving].map(([id, l]) => [id, { modo: l.modo, em: l.em, nota: storedEntry(l.entry), lugar: l.place }]));
    if (!this.leaving.size) delete all.saindo[account];
    return all;
  }

  private persist(): void {
    if (this.batching) {
      this.batching.unsaved = true;
      return;
    }
    const account = this.loadedFor;
    if (!account) return;
    try {
      void Promise.resolve(this.data.setItem(SHARED_KEY, JSON.stringify(this.toStore(account)), { joinable: true })).catch(() => undefined);
    } catch {
      /* sem espaço: fica na memória até a próxima gravação */
    }
  }
}

/** O guardado, a partir do cru (o gravado, ou a junção com outra aba). */
function storedFrom(value: unknown): Stored {
  const raw = value as Partial<Stored> | null;
  const contas = raw?.contas && typeof raw.contas === 'object' ? raw.contas : {};
  const lugares = raw?.lugares && typeof raw.lugares === 'object' ? raw.lugares : {};
  const saindo = raw?.saindo && typeof raw.saindo === 'object' ? raw.saindo : {};
  return { contas: Object.fromEntries(Object.entries(contas).filter(([, v]) => Array.isArray(v))) as Record<string, unknown[]>, lugares, saindo };
}

/** O guardado como esta build o lê e o regrava (ver `keepsUnknown` em core/local-data.ts). */
function sanitizeStored(value: unknown): Stored {
  const s = storedFrom(value);
  const entry = (raw: unknown) => {
    const read = readEntry(raw);
    if (!read) return null;
    const { migrated: _m, ...e } = read;
    return storedEntry(e);
  };
  return {
    contas: Object.fromEntries(Object.entries(s.contas).map(([acc, list]) => [acc, list.map(entry).filter((x) => x !== null)])),
    lugares: s.lugares,
    saindo: Object.fromEntries(
      Object.entries(s.saindo).map(([acc, raw]) => [
        acc,
        Object.fromEntries([...readLeaving(raw)].map(([id, l]) => [id, { modo: l.modo, em: l.em, nota: storedEntry(l.entry), lugar: l.place }])),
      ]),
    ),
  };
}

/** As que estavam saindo quando a aba fechou (o pedido vai na próxima conferida). */
function readLeaving(raw: unknown): Map<string, Leaving> {
  const out = new Map<string, Leaving>();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw as Record<string, { modo?: unknown; em?: unknown; nota?: unknown; lugar?: unknown } | null>)) {
    const read = readEntry(v?.nota);
    if (!read || read.id !== id || (v?.modo !== 'apagar' && v?.modo !== 'sair')) continue;
    const { migrated: _m, ...entry } = read;
    out.set(id, { modo: v.modo, em: typeof v.em === 'string' ? v.em : new Date(0).toISOString(), entry, place: sanitizePlaces({ [id]: v.lugar }).get(id) ?? null });
  }
  return out;
}

/** O que vem da nuvem e não é o conteúdo: o dono, o papel, as pessoas, quem gravou. */
function meta(d: SharedDetail): Pick<SharedEntry, 'id' | 'dono' | 'papel' | 'membros' | 'versao' | 'atualizadoEm' | 'atualizadoPor' | 'grupo' | 'criadoPor' | 'extras'> {
  return {
    // (sempre junto da `base: d.dados`: a diferença é do conteúdo que veio com ela)
    extras: d.extras,
    id: d.id,
    dono: d.dono,
    papel: d.papel,
    membros: d.membros,
    versao: d.versao,
    atualizadoEm: d.atualizadoEm,
    atualizadoPor: d.atualizadoPor,
    grupo: d.grupo,
    criadoPor: d.criadoPor,
  };
}

/**
 * O lugar de uma anotação de grupo compartilhado que sai dele (parar de compartilhar, tirar do grupo): o
 * grupo `category` e, como estavam no conteúdo do grupo, a pasta e as tags, que fora dele são de cada um (só
 * para a de grupo: é no conteúdo dela que elas moram). Sem isso, a anotação ficava sem pasta e sem tags (PLANO-CONSERTO-GRUPOS.md, 1).
 */
export function outOfGroupPlace(e: Pick<SharedEntry, 'pessoal' | 'local' | 'base'>, category: string): Personal {
  const { folder, tags } = e.local ?? e.base;
  const { category: _c, subject: _s, folder: _f, tags: _t, ...rest } = e.pessoal;
  return {
    ...rest,
    ...(category.trim() ? { category } : {}),
    ...(folder ? { folder } : {}),
    ...(tags?.length ? { tags: [...tags] } : {}),
    org: true,
  };
}

/** A anotação com a estrutura (quem vê) de `from`: o que o editor não muda. */
function withStructureOf(r: Review, from: Review): Review {
  const { private: _p, quiet: _q, publishedAt: _w, ...rest } = r;
  return {
    ...rest,
    ...(from.private ? { private: true as const } : {}),
    ...(from.quiet ? { quiet: true as const } : {}),
    ...(from.publishedAt ? { publishedAt: from.publishedAt } : {}),
  } as Review;
}

/** A estrutura da anotação como a nuvem confere (ver `structureOf` em api/src/domain/shared-note.ts). */
const structureKey = (r: Review) => JSON.stringify([!!r.private, !!r.quiet, r.publishedAt ?? null]);
const sameView = (a: Review, b: Review) => a.updatedAt === b.updatedAt && sameShared(a, b) && samePersonal(personalOf(a), personalOf(b));
const conflictKey = (e: SharedEntry) => `${e.id}@${e.conflito?.em ?? ''}`;

export { parsePerson };
