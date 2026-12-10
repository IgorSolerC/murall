import { EnvironmentInjector, createEnvironmentInjector, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ACCOUNT_KEY, CloudAccount, SESSION_KEY } from './cloud-account';
import { Cloud } from './cloud-config';
import { LocalData } from './local-data';
import { Review, sanitizeReview, withPin } from './review';
import { ReviewStore } from './review-store';
import { toggleCheck } from './rich-text';
import { Settings } from './settings';
import { SHARED_AUTO, SharedStore } from './shared-store';
import { CloudSync, SYNC_AUTO, SYNC_STORAGE } from './cloud-sync';
import { ProfileStore } from './profile-store';
import { Confirm } from '../ui/confirm';
import { SyncConflicts } from './sync-conflicts';
import { SHARED_GROUP, mergeNote, sharedContent } from './shared-notes';
import { KanbanStore } from './kanban-store';
import { KanbanActions } from './kanban-actions';
import { KanbanDresser } from './kanban-dresser';
import { NoteDone } from './note-done';
import { SharedDone } from './shared-done';
import { WallView } from './wall-view';
import { WallMotion } from './wall-motion';
import { Mural } from './mural';
import { Toasts } from '../ui/toast';
import { isDone, isDoneForAll, withDoneFor } from './review';
import { categoryIcon } from '../ui/category-label';
import { ICON, ICON_CHOICE } from '../ui/icons';
import { BrowserReset } from './browser-reset';
import { checkOtherTabs } from './storage';
import { NoteBulk } from './note-bulk';
import { GROUPS_AUTO, SharedGroupsStore } from './shared-groups-store';
import { parseGroup } from './shared-groups';
import { StudyStore } from './study-store';
import { KanbanDeps } from './kanban-deps';
import { GroupFolders } from './group-folders';
import { ApiReach } from './api-reach';
import { OpenPlace } from './open-place';
import { applyNoteRequest } from './api-requests';
import type { NotaV1 } from '../../../contrato/api-v1/notas';

/**
 * As anotações compartilhadas de ponta a ponta, com pessoas diferentes (cada uma com o seu aparelho) e
 * uma nuvem de mentira com as regras da API (a vez de gravar, os papéis, o conflito guardado).
 */

const API = 'https://api.teste';

interface User {
  id: string;
  codigo: string;
  nome: string;
  token: string;
}

const USERS: Record<string, User> = {
  ana: { id: 'u-ana', codigo: 'AAAA-1111', nome: 'Ana', token: 'a'.repeat(43) },
  bia: { id: 'u-bia', codigo: 'BBBB-2222', nome: 'Bia', token: 'b'.repeat(43) },
  cris: { id: 'u-cris', codigo: 'CCCC-3333', nome: 'Cris', token: 'c'.repeat(43) },
};

type Role = 'gestor' | 'editor' | 'leitor';

interface FakeNote {
  id: string;
  dono: string;
  rev: number;
  versao: number;
  dados: Record<string, unknown>;
  conflito: { a: unknown; b: unknown; autorA: string; autorB: string; em: string } | null;
  por: string;
  em: string;
  membros: Map<string, Role>;
  /** O grupo compartilhado dela (PLANO-COMPARTILHAR.md). */
  grupo?: string;
  /** Quem a escreveu, numa de grupo (o `criado_por` da API). */
  criadoPor?: string;
}

/** A nuvem das anotações compartilhadas, de mentira, com as regras de api/src/routes/notes.ts. */
class FakeNotes {
  readonly notes = new Map<string, FakeNote>();
  /**
   * O dono de cada grupo compartilhado (id do grupo → id do dono). A que alguém sobe num grupo de outra pessoa
   * é do dono do grupo, e quem a escreveu fica em `criadoPor` (como `createInGroup` da API).
   */
  readonly groupOwners = new Map<string, string>();
  /** Quem está em cada grupo compartilhado, além do dono (id do grupo → id da pessoa → papel). */
  readonly groupMembers = new Map<string, Map<string, Role>>();

  /** Um grupo compartilhado na nuvem: o dono e quem está nele (como `grupos` e `grupo_membros` da API). */
  group(id: string, owner: keyof typeof USERS, members: Partial<Record<keyof typeof USERS, Role>> = {}): void {
    this.groupOwners.set(id, USERS[owner].id);
    this.groupMembers.set(id, new Map(Object.entries(members).map(([k, r]) => [USERS[k].id, r as Role])));
  }

  /** O papel de alguém num grupo (o dono do grupo, ou o de quem está nele), como `groupRole` da API. */
  private groupRole(grupo: string, u: User): 'dono' | Role | null {
    if (this.groupOwners.get(grupo) === u.id) return 'dono';
    return this.groupMembers.get(grupo)?.get(u.id) ?? null;
  }
  /** O último envio do mural de cada um: o público, as fichas à mostra e as novas. */
  readonly murals = new Map<string, { publico: { notas: Record<string, unknown>[] }; fichas: string[]; novas: { ref: string }[] }>();
  offline = false;
  /** Os lotes que chegaram: os ids de cada um. */
  readonly lotes: string[][] = [];
  /** A nuvem de antes do lote (404 na rota). */
  noLote = false;
  /** Os pedidos de apagar que chegaram: os ids de cada um. */
  readonly removals: string[][] = [];
  /** A nuvem recusa todo pedido de apagar (400). */
  refuseAll = false;
  puts = 0;
  /** O mural privado de cada um na nuvem (para os aparelhos da mesma pessoa). */
  readonly privados = new Map<string, { rev: number; doc: Uint8Array }>();
  /** Com a regra de 1 s entre duas gravações da mesma pessoa (429 devagar), como a API. */
  strict = false;
  /** Quantas vezes o grupo, o assunto, as tags ou a fixada (que são de cada um) chegaram na anotação. */
  leaks = 0;
  /** A lista das anotações volta como uma página qualquer (um wi-fi de hotel), com 200. */
  brokenList = false;
  /** A lista no teto da nuvem: só as primeiras N, com `cortada` (null: inteira). */
  clipList: number | null = null;

  /** A anotação como a API guarda: sem o que é de cada pessoa nem o "de quem é" (ver `noteData` em api/src/domain/shared-note.ts). */
  private stored(d: Record<string, unknown>, inGroup = false): Record<string, unknown> {
    // numa de grupo compartilhado, a pasta e as tags são do grupo e ficam no conteúdo (como `PERSONAL_IN_GROUP` da API)
    if (inGroup) {
      const { category, subject, noteRank, sharedBy: _b, ...kept } = d;
      if (category !== undefined || subject !== undefined || noteRank !== undefined) this.leaks++;
      return kept;
    }
    const { category, subject, tags, noteRank, sharedBy: _b, folder: _f, ...rest } = d;
    if (category !== undefined || subject !== undefined || tags !== undefined || noteRank !== undefined) this.leaks++;
    return rest;
  }

  private user(init: RequestInit): User | null {
    const auth = ((init.headers ?? {}) as Record<string, string>)['Authorization'] ?? '';
    return Object.values(USERS).find((u) => `Bearer ${u.token}` === auth) ?? null;
  }

  private byCode(code: string): User | undefined {
    return Object.values(USERS).find((u) => u.codigo === code);
  }

  /** O papel na anotação: o de dono, o de quem está nela, ou o do grupo dela (o maior, como `widest` da API). */
  private access(n: FakeNote, u: User): 'dono' | Role | null {
    if (n.dono === u.id) return 'dono';
    const rank = { dono: 4, gestor: 3, editor: 2, leitor: 1 } as const;
    const roles = [n.membros.get(u.id) ?? null, n.grupo ? this.groupRole(n.grupo, u) : null].filter((r): r is 'dono' | Role => r !== null);
    return roles.sort((a, b) => rank[b] - rank[a])[0] ?? null;
  }

  private person(id: string) {
    const u = Object.values(USERS).find((x) => x.id === id)!;
    return { codigo: u.codigo, nome: u.nome };
  }

  detail(n: FakeNote, access: string) {
    const writes = access !== 'leitor';
    return {
      id: n.id,
      dono: this.person(n.dono),
      papel: access,
      rev: n.rev,
      versao: n.versao,
      dados: n.dados,
      membros: [...n.membros].map(([id, papel]) => ({ ...this.person(id), papel, desde: '2026-10-16T00:00:00.000Z' })),
      atualizadoEm: n.em,
      atualizadoPor: this.person(n.por),
      ...(n.grupo ? { grupo: n.grupo } : {}),
      ...(n.grupo || (n.criadoPor && access === 'dono') ? { criadoPor: n.criadoPor ? this.person(n.criadoPor) : null } : {}),
      ...(writes && n.conflito ? { conflito: { ...n.conflito, autorA: this.person(n.conflito.autorA), autorB: this.person(n.conflito.autorB) } } : {}),
    };
  }

  private structure(d: Record<string, unknown>) {
    return JSON.stringify({ p: !!d['private'], q: !!d['quiet'], w: d['publishedAt'] ?? null });
  }

  async handle(url: string, init: RequestInit = {}): Promise<Response> {
    if (this.offline) throw new TypeError('Failed to fetch');
    const u = new URL(url);
    const method = init.method ?? 'GET';
    const me = this.user(init);
    if (!me) return json({ erro: 'sessao-invalida', mensagem: 'Sua sessão acabou.' }, 401);
    const body = init.body && typeof init.body === 'string' ? JSON.parse(init.body) : {};
    const path = u.pathname;
    if (path === '/v1/eu' && method === 'GET') return json({ id: me.id, codigo: me.codigo, nome: me.nome });
    // o mural de cada um (o que vai para quem visita, só para conferir)
    if (path === '/v1/eu/mural' && method === 'GET') {
      const mine = this.privados.get(me.id);
      if (!mine) return json({ erro: 'sem-mural', mensagem: 'Ainda não há mural.' }, 404);
      if (u.searchParams.get('rev') === String(mine.rev)) return new Response(null, { status: 204, headers: { 'Mural-Rev': String(mine.rev) } });
      return new Response(mine.doc.slice(), { status: 200, headers: { 'Mural-Rev': String(mine.rev), 'Content-Type': 'application/gzip' } });
    }
    if (path === '/v1/eu/mural' && method === 'PUT') {
      const form = init.body as FormData;
      const rev = this.privados.get(me.id)?.rev ?? 0;
      const base = Number(((init.headers ?? {}) as Record<string, string>)['Mural-Rev-Base']);
      if (base !== rev) return json({ erro: 'conflito', mensagem: 'Outro aparelho gravou antes.', rev }, 409);
      this.privados.set(me.id, { rev: rev + 1, doc: new Uint8Array(await (form.get('privado') as Blob).arrayBuffer()) });
      const stream = (form.get('publico') as Blob).stream().pipeThrough(new DecompressionStream('gzip'));
      this.murals.set(me.id, {
        publico: JSON.parse(await new Response(stream).text()),
        fichas: JSON.parse(String(form.get('fichas'))),
        novas: JSON.parse(String(form.get('novas'))),
      });
      return json({ rev: rev + 1, novas: 0 });
    }
    if (path === '/v1/eu/notas' && method === 'GET') {
      if (this.brokenList) return new Response('<html>Entre na rede</html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
      const out = [...this.notes.values()].filter((n) => this.access(n, me)).map((n) => ({ id: n.id, versao: n.versao, papel: this.access(n, me), ...(n.grupo ? { grupo: n.grupo } : {}) }));
      // a lista no teto da nuvem: vem só um pedaço, dizendo que foi cortada
      if (this.clipList !== null) return json({ notas: out.slice(0, this.clipList), cortada: true });
      return json({ notas: out });
    }
    if (path === '/v1/eu/notas/detalhes') {
      const ids = (u.searchParams.get('ids') ?? '').split(',');
      const out = ids.map((id) => this.notes.get(id)).filter((n): n is FakeNote => !!n && !!this.access(n, me));
      return json({ notas: out.map((n) => this.detail(n, this.access(n, me)!)) });
    }
    if (path === '/v1/notas' && method === 'POST') {
      // já compartilhada (o pedido de antes chegou, ou outra aba pediu): volta como está, como a API
      const existing = this.notes.get(body.id);
      if (existing) {
        const a = this.access(existing, me);
        if (existing.dono === me.id) return json({ nota: this.detail(existing, 'dono') });
        if (body.grupo && existing.grupo === body.grupo && a) return json({ nota: this.detail(existing, a) });
        return json({ erro: 'nota-id-em-uso', mensagem: 'Essa anotação não pode ser compartilhada assim.' }, 409);
      }
      if (body.grupo && this.groupOwners.has(body.grupo)) {
        const role = this.groupRole(body.grupo, me);
        if (!role || role === 'leitor') return json({ erro: 'so-leitura', mensagem: 'Você pode ler este grupo, mas não escrever nele.' }, 403);
      }
      const at = new Date().toISOString();
      const n: FakeNote = { id: body.id, dono: me.id, rev: 1, versao: 1, dados: this.stored(body.dados, !!body.grupo), conflito: null, por: me.id, em: at, membros: new Map(), ...(body.grupo ? { grupo: body.grupo } : {}) };
      for (const m of body.membros ?? []) n.membros.set(this.byCode(m.codigo)!.id, m.papel);
      // num grupo de outra pessoa: a anotação é do dono do grupo, e quem a escreveu fica em `criadoPor`
      const owner = body.grupo ? this.groupOwners.get(body.grupo) : undefined;
      if (owner) {
        n.dono = owner;
        n.criadoPor = me.id;
      }
      this.notes.set(n.id, n);
      return json({ nota: this.detail(n, this.access(n, me)!) }, 201);
    }
    // pôr num grupo compartilhado ou tirar dele (o dono e os gestores; a pasta e as tags só ficam dentro de um grupo)
    const g = /^\/v1\/notas\/([^/]+)\/grupo$/.exec(path);
    if (g && method === 'PUT') {
      const gn = this.notes.get(decodeURIComponent(g[1]));
      const ga = gn ? this.access(gn, me) : null;
      if (!gn || !ga) return json({ erro: 'nota-nao-encontrada', mensagem: 'Essa anotação não está mais compartilhada com você.' }, 404);
      const target: string | null = body.grupo ?? null;
      const known = (gn.grupo && this.groupOwners.has(gn.grupo)) || (target && this.groupOwners.has(target));
      if (!known) {
        // (um grupo que a nuvem de mentira não conhece: o de antes, só o dono e os gestores da anotação)
        if (ga !== 'dono' && ga !== 'gestor') return json({ erro: 'so-gestor', mensagem: 'Só o dono e os gestores.' }, 403);
        if (target) gn.grupo = target;
        else delete gn.grupo;
        gn.dados = this.stored(gn.dados, !!gn.grupo);
        gn.rev++;
        gn.versao++;
        return json({ nota: this.detail(gn, ga) });
      }
      // as regras de PUT /v1/notas/:id/grupo da API
      if ((gn.grupo ?? null) === target) return json({ nota: this.detail(gn, ga) });
      if (gn.grupo) {
        const r = this.groupRole(gn.grupo, me);
        if (r !== 'dono' && r !== 'gestor') return json({ erro: 'so-gestor', mensagem: 'Só o dono e os gestores tiram uma anotação do grupo.' }, 403);
      } else if (gn.dono !== me.id) return json({ erro: 'so-dono', mensagem: 'Só o dono da anotação a põe num grupo.' }, 403);
      let owner = gn.dono;
      if (target) {
        const r = this.groupRole(target, me);
        if (!r || r === 'leitor') return json({ erro: 'so-leitura', mensagem: 'Você pode ler este grupo, mas não escrever nele.' }, 403);
        owner = this.groupOwners.get(target)!;
      }
      gn.criadoPor ??= gn.dono;
      gn.dono = owner;
      if (target) gn.grupo = target;
      else delete gn.grupo;
      gn.dados = this.stored(gn.dados, !!gn.grupo);
      gn.rev++;
      gn.versao++;
      gn.por = me.id;
      const now = this.access(gn, me);
      // quem tirou e não está mais nela não a vê
      if (!now) return json({ ok: true });
      return json({ nota: this.detail(gn, now) });
    }
    // criar e gravar muitas num pedido só (as regras de POST /v1/notas/lote da API)
    if (path === '/v1/notas/lote' && method === 'POST') {
      const itens = body.itens as { id: string; grupo?: string; base?: number; dados: Record<string, unknown>; conflito?: unknown; resolver?: unknown }[];
      this.lotes.push(itens.map((i) => i.id));
      if (this.noLote) return json({ erro: 'nao-encontrado', mensagem: 'Não achei isso aqui.' }, 404);
      const out: unknown[] = [];
      for (const it of itens) {
        const x = this.notes.get(it.id);
        const a = x ? this.access(x, me) : null;
        if (!it.grupo && x && this.structure(x.dados) !== this.structure(it.dados)) {
          out.push({ id: it.id, sozinha: true });
          continue;
        }
        const r = it.grupo
          ? await this.handle(`${API}/v1/notas`, { ...init, method: 'POST', body: JSON.stringify(it) })
          : x && a
            ? await this.handle(`${API}/v1/notas/${it.id}`, { ...init, method: 'PUT', body: JSON.stringify({ base: it.base, dados: it.dados }) })
            : json({ erro: 'nota-nao-encontrada', mensagem: 'Não está mais.' }, 404);
        const b = (await r.json()) as { nota?: unknown; erro?: string; mensagem?: string };
        if (r.ok) out.push({ id: it.id, nota: b.nota });
        else if (r.status === 409 && b.nota) out.push({ id: it.id, conflito: true, nota: b.nota });
        else if (r.status === 429) out.push({ id: it.id, sozinha: true });
        else out.push({ id: it.id, erro: b.erro, mensagem: b.mensagem, status: r.status });
      }
      return json({ itens: out });
    }
    // apagar e sair de muitas num pedido só (as regras de POST /v1/notas/apagar da API)
    if (path === '/v1/notas/apagar' && method === 'POST') {
      this.removals.push([...(body.apagar ?? []), ...(body.sair ?? [])]);
      if (this.refuseAll) return json({ erro: 'nota-invalida', mensagem: 'Essa anotação não existe.' }, 400);
      const feitas: string[] = [];
      const recusadas: { id: string; erro: string; mensagem: string }[] = [];
      for (const id of (body.apagar ?? []) as string[]) {
        const x = this.notes.get(id);
        const a = x ? this.access(x, me) : null;
        const inGroup = x?.grupo ? this.groupRole(x.grupo, me) : null;
        if (!x || !a) feitas.push(id);
        else if (a === 'dono' || inGroup === 'dono' || inGroup === 'gestor' || (inGroup === 'editor' && x.criadoPor === me.id)) {
          this.notes.delete(id);
          feitas.push(id);
        } else recusadas.push({ id, erro: 'so-dono', mensagem: 'Só o dono apaga a anotação para todos.' });
      }
      for (const id of (body.sair ?? []) as string[]) {
        const x = this.notes.get(id);
        if (x && x.dono === me.id) recusadas.push({ id, erro: 'e-o-dono', mensagem: 'Você é o dono.' });
        else {
          if (x?.membros.delete(me.id)) x.versao++;
          feitas.push(id);
        }
      }
      return json({ feitas, recusadas });
    }
    const m = /^\/v1\/notas\/([^/]+)(?:\/membros\/([^/]+))?$/.exec(path);
    const n = m ? this.notes.get(decodeURIComponent(m[1])) : undefined;
    const access = n ? this.access(n, me) : null;
    if (!n || !access) return json({ erro: 'nota-nao-encontrada', mensagem: 'Essa anotação não está mais compartilhada com você.' }, 404);
    if (m![2]) {
      const target = m![2] === 'eu' ? me : this.byCode(decodeURIComponent(m![2]))!;
      if (method === 'DELETE') {
        if (target.id !== me.id && access !== 'dono' && access !== 'gestor') return json({ erro: 'so-gestor', mensagem: 'Só o dono e os gestores.' }, 403);
        n.membros.delete(target.id);
        n.versao++;
        return json(target.id === me.id ? { ok: true } : { nota: this.detail(n, access) });
      }
      if (access !== 'dono' && access !== 'gestor') return json({ erro: 'so-gestor', mensagem: 'Só o dono e os gestores.' }, 403);
      n.membros.set(target.id, body.papel);
      n.versao++;
      return json({ nota: this.detail(n, access) });
    }
    if (method === 'DELETE') {
      if (access !== 'dono') return json({ erro: 'so-dono', mensagem: 'Só o dono.' }, 403);
      this.notes.delete(n.id);
      return json({ ok: true });
    }
    // PUT: gravar o conteúdo
    if (access === 'leitor') return json({ erro: 'so-leitura', mensagem: 'Só leitura.' }, 403);
    if (body.base !== n.rev) return json({ erro: 'conflito', mensagem: 'Outra pessoa gravou antes.', nota: this.detail(n, access) }, 409);
    if (this.strict && n.por === me.id && Date.now() - Date.parse(n.em) < 1000) return json({ erro: 'devagar', mensagem: 'Muitas gravações seguidas.' }, 429);
    if (access === 'editor') {
      const allowed = new Set([this.structure(n.dados)]);
      if (body.resolver && n.conflito) for (const v of [n.conflito.a, n.conflito.b]) allowed.add(this.structure(v as Record<string, unknown>));
      if (!allowed.has(this.structure(body.dados))) return json({ erro: 'so-gestor', mensagem: 'Só o dono e os gestores mudam a estrutura.' }, 403);
    }
    const at = new Date().toISOString();
    if (body.conflito) n.conflito = { a: this.stored(body.dados, !!n.grupo), b: this.stored(body.conflito.b, !!n.grupo), autorA: n.por, autorB: me.id, em: at };
    else if (body.resolver) n.conflito = null;
    n.dados = this.stored(body.dados, !!n.grupo);
    n.rev++;
    n.versao++;
    n.por = me.id;
    n.em = at;
    this.puts++;
    return json({ nota: this.detail(n, access) });
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

class MemoryData {
  readonly map = new Map<string, string>();
  readonly where = 'local';
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  /** Quem ouve as outras abas, e quantas vezes esta conferiu o que elas gravaram. */
  readonly listeners: ((key: string, before: string | null) => void)[] = [];
  caughtUp = 0;
  onExternalChange(listener: (key: string, before: string | null) => void): void {
    this.listeners.push(listener);
  }
  async catchUp(): Promise<void> {
    this.caughtUp++;
  }
  takeForeign(): null {
    return null;
  }
}

function note(id: string, text: string, extra: Record<string, unknown> = {}): Review {
  return sanitizeReview({
    id,
    kind: 'anotacoes',
    game: { name: 'Lista do mercado', coverUrl: null, source: 'manual' },
    text,
    completedAt: '2026-10-16',
    createdAt: '2026-10-16T10:00:00.000Z',
    updatedAt: '2026-10-16T10:00:00.000Z',
    stock: 'amarelo',
    ...extra,
  })!;
}

/** O estado da sincronização do mural, um por aparelho. */
function kv() {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
}

interface Person {
  account: CloudAccount;
  mural: CloudSync;
  store: ReviewStore;
  shared: SharedStore;
  groups: SharedGroupsStore;
  kanban: KanbanStore;
  actions: KanbanActions;
  toasts: Toasts;
  settings: Settings;
  bulk(): NoteBulk;
  reach: ApiReach;
  place: OpenPlace;
  done: SharedDone;
  noteDone: NoteDone;
  data: MemoryData;
  edit(id: string, change: Partial<Review>): void;
  text(id: string): string | undefined;
}

describe('anotações compartilhadas (ponta a ponta)', () => {
  // vários aparelhos na mesma página dividem o localStorage: um não é a outra aba do outro
  beforeEach(() => checkOtherTabs(false));
  afterEach(() => checkOtherTabs(true));
  let cloud: FakeNotes;
  let parent: EnvironmentInjector;
  const injectors: { destroy(): void }[] = [];
  let clock = Date.parse('2026-10-16T12:00:00.000Z');
  /** A resposta da pergunta de escolher ("Para você" é a principal) e quantas vezes ela veio. */
  let choice: 'confirm' | 'secondary' | null = 'confirm';
  let asked = 0;
  /** O texto da última pergunta. */
  let askedText = '';

  beforeEach(() => {
    localStorage.clear();
    choice = 'confirm';
    asked = 0;
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    parent = TestBed.inject(EnvironmentInjector);
    cloud = new FakeNotes();
    spyOn(window, 'fetch').and.callFake((url: RequestInfo | URL, init?: RequestInit) => cloud.handle(String(url), init));
    // cada edição um pouco depois da outra (a junção olha quem mexeu por último)
    clock = Date.parse('2026-10-16T12:00:00.000Z');
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(clock));
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    for (const i of injectors.splice(0)) i.destroy();
    localStorage.clear();
  });

  const later = () => {
    clock += 60_000;
    jasmine.clock().mockDate(new Date(clock));
  };

  /** Um aparelho logado na conta de `who`. */
  function person(who: keyof typeof USERS, data = new MemoryData()): Person {
    const u = USERS[who];
    localStorage.setItem(SESSION_KEY, u.token);
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ id: u.id, codigo: u.codigo, nome: u.nome }));
    const injector = createEnvironmentInjector(
      [
        { provide: LocalData, useValue: data },
        ReviewStore,
        Settings,
        CloudAccount,
        SharedStore,
        { provide: SHARED_AUTO, useValue: false },
        { provide: GROUPS_AUTO, useValue: false },
        NoteBulk,
        StudyStore,
        KanbanDeps,
        SharedGroupsStore,
        GroupFolders,
        ApiReach,
        OpenPlace,
        ProfileStore,
        Mural,
        WallView,
        WallMotion,
        Toasts,
        NoteDone,
        SharedDone,
        KanbanStore,
        KanbanDresser,
        KanbanActions,
        CloudSync,
        SyncConflicts,
        { provide: SYNC_AUTO, useValue: false },
        { provide: BrowserReset, useValue: { pending: null, request: () => undefined } },
        { provide: SYNC_STORAGE, useValue: kv() },
        { provide: Confirm, useValue: { choose: async (o: { text: string }) => (asked++, (askedText = o.text), choice), ask: async () => true } },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: () => ({ api: API, googleClientId: 'x.apps.googleusercontent.com' }) } },
      ],
      parent,
    );
    injectors.push(injector);
    const store = injector.get(ReviewStore);
    const shared = injector.get(SharedStore);
    TestBed.tick();
    return {
      account: injector.get(CloudAccount),
      mural: injector.get(CloudSync),
      store,
      shared,
      groups: injector.get(SharedGroupsStore),
      kanban: injector.get(KanbanStore),
      actions: injector.get(KanbanActions),
      toasts: injector.get(Toasts),
      settings: injector.get(Settings),
      bulk: () => injector.get(NoteBulk),
      reach: injector.get(ApiReach),
      place: injector.get(OpenPlace),
      done: injector.get(SharedDone),
      noteDone: injector.get(NoteDone),
      data,
      edit: (id, change) => {
        later();
        const r = store.get(id)!;
        store.update({ ...r, ...change, updatedAt: new Date().toISOString() });
        TestBed.tick();
      },
      text: (id) => store.get(id)?.text,
    };
  }

  async function sync(...people: Person[]): Promise<void> {
    for (let round = 0; round < 3; round++) {
      for (const p of people) {
        await p.shared.sync();
        TestBed.tick();
      }
    }
  }

  /** Ana compartilha "n1" com Bia (editora) e Cris (leitora). */
  async function sharedNote(text = 'arroz\nfeijão', extra: Record<string, unknown> = {}) {
    const ana = person('ana');
    const bia = person('bia');
    const cris = person('cris');
    ana.store.add(note('nota-1', text, extra));
    TestBed.tick();
    await ana.shared.share(ana.store.get('nota-1')!, [
      { codigo: USERS['bia'].codigo, papel: 'editor' },
      { codigo: USERS['cris'].codigo, papel: 'leitor' },
    ]);
    TestBed.tick();
    await sync(bia, cris);
    return { ana, bia, cris };
  }

  describe('finalizar para mim (PLANO-FINALIZAR-PARA-MIM.md)', () => {
    /** `p` finaliza (ou abre de novo) só para si. */
    const finishMine = (p: Person, who: keyof typeof USERS, done = true) => {
      later();
      const r = p.store.get('nota-1')!;
      p.store.update(withDoneFor(r, USERS[who].codigo, done, new Date().toISOString()));
      TestBed.tick();
    };

    it('a editora finaliza para si: sai do mural dela, e para a dona continua aberta, com a marca dela', async () => {
      const { ana, bia, cris } = await sharedNote();
      finishMine(bia, 'bia');
      expect(isDone(bia.store.get('nota-1')!)).toBeTrue();
      expect(isDoneForAll(bia.store.get('nota-1')!)).toBeFalse();
      await sync(bia, ana, cris);
      const seen = ana.store.get('nota-1')!;
      expect(isDone(seen)).toBeFalse();
      expect(seen.doneBy).toEqual({ [USERS['bia'].codigo]: jasmine.any(String) });
      expect(isDone(cris.store.get('nota-1')!)).toBeFalse();
      // a marca não vira "finalizada para mim" de outra pessoa, nem depois de uma edição da dona
      ana.edit('nota-1', { text: 'arroz\nfeijão\nmacarrão' });
      await sync(ana, bia);
      expect(isDone(ana.store.get('nota-1')!)).toBeFalse();
      expect(isDone(bia.store.get('nota-1')!)).toBeTrue();
      expect(bia.text('nota-1')).toBe('arroz\nfeijão\nmacarrão');
    });

    it('a leitora não conta: com a dona e a editora finalizadas para si, fica finalizada para todos', async () => {
      const { ana, bia, cris } = await sharedNote();
      expect(ana.done.writers('nota-1')).toEqual([USERS['ana'].codigo, USERS['bia'].codigo]);
      expect(ana.done.asks('nota-1')).toBeTrue();
      expect(cris.done.asks('nota-1')).toBeFalse();
      finishMine(bia, 'bia');
      await sync(bia, ana);
      finishMine(ana, 'ana');
      await sync(ana, bia, cris);
      for (const p of [ana, bia, cris]) expect(isDoneForAll(p.store.get('nota-1')!)).withContext('todos').toBeTrue();
    });

    it('as duas finalizam para si ao mesmo tempo, sem se ver: depois de sincronizar, finalizada para todos, sem conflito', async () => {
      const { ana, bia, cris } = await sharedNote();
      finishMine(ana, 'ana');
      finishMine(bia, 'bia');
      await sync(ana, bia, cris);
      await sync(ana, bia, cris);
      const a = ana.store.get('nota-1')!;
      const b = bia.store.get('nota-1')!;
      expect(isDoneForAll(a)).toBeTrue();
      expect(b.doneAt).toBe(a.doneAt);
      expect(isDoneForAll(cris.store.get('nota-1')!)).toBeTrue();
      expect(ana.shared.get('nota-1')!.conflito).toBeNull();
      expect(ana.shared.get('nota-1')!.local).toBeNull();
      expect(bia.shared.get('nota-1')!.local).toBeNull();
    });

    /** `p` clica no check (da ficha, do menu): a pergunta, se vier, responde `choice`. */
    const check = async (p: Person, done = true) => {
      later();
      p.noteDone.finishAsking('nota-1', done);
      for (let i = 0; i < 5; i++) await Promise.resolve();
      TestBed.tick();
    };

    it('o check pergunta para quem; "Para você" finaliza só para ela, e o bilhete diz quantos faltam', async () => {
      const { ana, bia, cris } = await sharedNote();
      await check(bia);
      expect(asked).toBe(1);
      expect(askedText).toContain('a outra pessoa que ainda não finalizou continua vendo aberta');
      expect(isDone(bia.store.get('nota-1')!)).toBeTrue();
      expect(isDoneForAll(bia.store.get('nota-1')!)).toBeFalse();
      expect(bia.toasts.current()?.text).toBe('“Lista do mercado” finalizada para você. Falta 1. Ela fica em Mostrar finalizadas.');
      await sync(bia, ana, cris);
      // a última que faltava não é perguntada: finalizar para si já é finalizar para todos
      await check(ana);
      expect(asked).toBe(1);
      expect(ana.toasts.current()?.text).toContain('Todos finalizaram “Lista do mercado”.');
      await sync(ana, bia, cris);
      for (const p of [ana, bia, cris]) expect(isDoneForAll(p.store.get('nota-1')!)).toBeTrue();
    });

    it('"Para todos" finaliza para todos e guarda as marcas; Cancelar não muda nada', async () => {
      const { ana, bia } = await sharedNote();
      choice = null;
      await check(bia);
      expect(isDone(bia.store.get('nota-1')!)).toBeFalse();
      choice = 'secondary';
      await check(bia);
      expect(bia.toasts.current()?.text).toContain('finalizada para todos.');
      await sync(bia, ana);
      expect(isDoneForAll(ana.store.get('nota-1')!)).toBeTrue();
    });

    it('a leitora não é perguntada e não finaliza', async () => {
      const { cris } = await sharedNote();
      await check(cris);
      expect(asked).toBe(0);
      expect(isDone(cris.store.get('nota-1')!)).toBeFalse();
    });

    it('finalizada para todos, abrir de novo só para si: para a dona continua finalizada, e o Desfazer volta tudo', async () => {
      const { ana, bia } = await sharedNote();
      choice = 'secondary';
      await check(ana);
      await sync(ana, bia);
      choice = 'confirm';
      await check(bia, false);
      expect(isDone(bia.store.get('nota-1')!)).toBeFalse();
      expect(bia.toasts.current()?.text).toBe('“Lista do mercado” aberta de novo para você.');
      await sync(bia, ana);
      const seen = ana.store.get('nota-1')!;
      expect(isDone(seen)).toBeTrue();
      expect(isDoneForAll(seen)).toBeFalse();
      expect(Object.keys(seen.doneBy ?? {})).toEqual([USERS['ana'].codigo]);
      // o Desfazer: finalizada para todos de novo, no dia de antes
      later();
      bia.toasts.current()!.action!.run();
      TestBed.tick();
      await sync(bia, ana);
      expect(isDoneForAll(ana.store.get('nota-1')!)).toBeTrue();
      expect(isDoneForAll(bia.store.get('nota-1')!)).toBeTrue();
    });

    it('o Desfazer de "finalizar para todos" não apaga a marca de quem já tinha finalizado para si', async () => {
      const { ana, bia } = await sharedNote();
      await check(bia);
      await sync(bia, ana);
      choice = 'secondary';
      await check(ana);
      ana.toasts.current()!.action!.run();
      TestBed.tick();
      await sync(ana, bia);
      expect(isDoneForAll(ana.store.get('nota-1')!)).toBeFalse();
      expect(Object.keys(ana.store.get('nota-1')!.doneBy ?? {})).toEqual([USERS['bia'].codigo]);
      expect(isDone(bia.store.get('nota-1')!)).toBeTrue();
    });

    it('abrir de novo a finalizada só para si não pergunta e não mexe na marca das outras', async () => {
      const { ana, bia } = await sharedNote();
      await check(ana);
      await check(bia);
      await sync(ana, bia);
      // as duas: finalizada para todos; abre só para a Bia
      await check(bia, false);
      await sync(bia, ana);
      expect(isDone(ana.store.get('nota-1')!)).toBeTrue();
      expect(isDone(bia.store.get('nota-1')!)).toBeFalse();
    });

    it('abrir de novo "para todos" (o lote) a finalizada só para si tira só a própria marca', async () => {
      const { bia } = await sharedNote();
      finishMine(bia, 'bia');
      later();
      const r = bia.store.get('nota-1')!;
      // (a marca de mais alguém que finalizou para si)
      bia.store.update({ ...r, doneBy: { ...r.doneBy, 'DDDD-4444': '2026-10-16T12:00:00.000Z' }, updatedAt: new Date().toISOString() });
      TestBed.tick();
      later();
      expect(bia.noteDone.set('nota-1', false, { quiet: true, scope: 'todos' })).not.toBeNull();
      TestBed.tick();
      expect(isDone(bia.store.get('nota-1')!)).toBeFalse();
      expect(bia.store.get('nota-1')!.doneBy).toEqual({ 'DDDD-4444': '2026-10-16T12:00:00.000Z' });
    });

    it('abrir de novo para si tira só a própria marca', async () => {
      const { ana, bia } = await sharedNote();
      finishMine(bia, 'bia');
      await sync(bia, ana);
      finishMine(bia, 'bia', false);
      await sync(bia, ana);
      expect(isDone(bia.store.get('nota-1')!)).toBeFalse();
      expect(ana.store.get('nota-1')!.doneBy).toBeUndefined();
    });
  });

  describe('grupos compartilhados de ponta a ponta: nada se copia, some ou volta (17/nov)', () => {
    type Who = keyof typeof USERS;
    const NOMES: Record<string, string> = { gJapones0001: 'Japones', gEstudos0001: 'Estudos' };
    const pessoa = (id: string) => {
      const u = Object.values(USERS).find((x) => x.id === id)!;
      return { codigo: u.codigo, nome: u.nome, foto: null };
    };
    /** Os grupos em que `me` está, como a conferida dos grupos os traz da nuvem para o aparelho `p`. */
    const seeGroups = (p: Person, me: Who) => {
      // (os grupos guardados do aparelho são lidos no primeiro tick do serviço, e passariam por cima)
      TestBed.tick();
      const id = USERS[me].id;
      const list = [...cloud.groupOwners]
        .filter(([g, owner]) => owner === id || cloud.groupMembers.get(g)?.has(id))
        .map(([g, owner]) =>
          parseGroup({
            id: g,
            dono: pessoa(owner),
            papel: owner === id ? 'dono' : cloud.groupMembers.get(g)!.get(id),
            rev: 1,
            versao: 1,
            dados: { nome: NOMES[g] },
            publico: false,
            notas: 0,
            membros: [...cloud.groupMembers.get(g)!].map(([uid, papel]) => ({ ...pessoa(uid), papel, desde: '2026-10-16T00:00:00.000Z' })),
            atualizadoEm: '2026-10-16T00:00:00.000Z',
          })!,
        );
      p.groups.entries.set(new Map(list.map((g) => [g.id, g])));
      TestBed.tick();
    };
    /** Algumas voltas de cada aparelho: os grupos da nuvem, a conferida das anotações, e o que vai para os grupos. */
    const rounds = async (people: [Person, Who][], times = 3) => {
      for (let i = 0; i < times; i++) {
        for (const [p, me] of people) {
          seeGroups(p, me);
          await p.shared.sync();
          TestBed.tick();
          await p.groups.adopt();
          TestBed.tick();
        }
      }
    };
    /** As anotações de `p` com este texto (os ids): uma só, sempre. */
    const copies = (p: Person, text: string) => p.store.reviews().filter((r) => r.text === text).map((r) => r.id);
    const now = () => ({ updatedAt: new Date().toISOString() });

    it('a editora cria no grupo da dona: uma anotação só, em todo lugar, por muitas conferidas (o laço de 17/nov)', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      const ana = person('ana');
      const bia = person('bia');
      await rounds([[ana, 'ana'], [bia, 'bia']], 1);
      bia.store.add(note('nota-g', '何 + の', { category: 'Japones', ...now() }));
      TestBed.tick();
      await rounds([[ana, 'ana'], [bia, 'bia']], 6);
      expect(cloud.notes.size).toBe(1);
      expect(cloud.notes.get('nota-g')).toEqual(jasmine.objectContaining({ dono: USERS['ana'].id, grupo: 'gJapones0001', criadoPor: USERS['bia'].id }));
      expect(copies(bia, '何 + の')).toEqual(['nota-g']);
      expect(copies(ana, '何 + の')).toEqual(['nota-g']);
      expect(ana.store.get('nota-g')!.category).toBe('Japones');
      expect(bia.store.get('nota-g')!.category).toBe('Japones');
    });

    it('duas janelas da editora levam a mesma anotação ao mesmo tempo: uma só na nuvem e em cada janela', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      const ana = person('ana');
      const janela1 = person('bia');
      seeGroups(janela1, 'bia');
      janela1.store.add(note('nota-g', 'nas duas janelas', { category: 'Japones', ...now() }));
      TestBed.tick();
      // a segunda janela abre com o que a primeira gravou
      const janela2 = person('bia', janela1.data);
      seeGroups(janela2, 'bia');
      await Promise.all([janela1.groups.adopt(), janela2.groups.adopt()]);
      TestBed.tick();
      await rounds([[janela1, 'bia'], [janela2, 'bia'], [ana, 'ana']], 4);
      expect(cloud.notes.size).toBe(1);
      expect(copies(janela1, 'nas duas janelas')).toEqual(['nota-g']);
      expect(copies(janela2, 'nas duas janelas')).toEqual(['nota-g']);
      expect(copies(ana, 'nas duas janelas')).toEqual(['nota-g']);
    });

    it('a dona e a editora escrevem na mesma anotação do grupo ao mesmo tempo: as duas edições ficam, numa anotação só', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      const ana = person('ana');
      const bia = person('bia');
      await rounds([[ana, 'ana'], [bia, 'bia']], 1);
      ana.store.add(note('nota-j', 'linha 1\nlinha 2\nlinha 3', { category: 'Japones', ...now() }));
      TestBed.tick();
      await rounds([[ana, 'ana'], [bia, 'bia']]);
      ana.edit('nota-j', { text: 'linha 1 da Ana\nlinha 2\nlinha 3' });
      bia.edit('nota-j', { text: 'linha 1\nlinha 2\nlinha 3 da Bia' });
      await rounds([[ana, 'ana'], [bia, 'bia']], 4);
      expect(cloud.notes.size).toBe(1);
      expect(ana.text('nota-j')).toBe('linha 1 da Ana\nlinha 2\nlinha 3 da Bia');
      expect(bia.text('nota-j')).toBe('linha 1 da Ana\nlinha 2\nlinha 3 da Bia');
      expect(ana.store.reviews().filter((r) => r.text.includes('linha 2')).length).toBe(1);
      expect(bia.store.reviews().filter((r) => r.text.includes('linha 2')).length).toBe(1);
    });

    it('duas pessoas criam no mesmo grupo ao mesmo tempo: as duas anotações, uma vez cada, para todos', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor', cris: 'editor' });
      const ana = person('ana');
      const bia = person('bia');
      const cris = person('cris');
      await rounds([[ana, 'ana'], [bia, 'bia'], [cris, 'cris']], 1);
      bia.store.add(note('nota-b', 'da Bia', { category: 'Japones', ...now() }));
      cris.store.add(note('nota-c', 'da Cris', { category: 'Japones', ...now() }));
      TestBed.tick();
      await rounds([[bia, 'bia'], [cris, 'cris'], [ana, 'ana']], 4);
      expect(cloud.notes.size).toBe(2);
      for (const p of [ana, bia, cris]) {
        expect(copies(p, 'da Bia')).toEqual(['nota-b']);
        expect(copies(p, 'da Cris')).toEqual(['nota-c']);
      }
    });

    it('a anotação passa por grupos de donos diferentes e sai: sem cópia, e quem sai de cada grupo deixa de vê-la', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      cloud.group('gEstudos0001', 'cris', { ana: 'editor' });
      const ana = person('ana');
      const bia = person('bia');
      const cris = person('cris');
      const all: [Person, Who][] = [[ana, 'ana'], [bia, 'bia'], [cris, 'cris']];
      await rounds(all, 1);
      ana.store.add(note('nota-a', 'passa pelos grupos', { category: 'Japones', ...now() }));
      TestBed.tick();
      await rounds(all);
      expect(copies(bia, 'passa pelos grupos')).toEqual(['nota-a']);
      // a dona do Japones a leva para o Estudos, da Cris (em que ela escreve): passa a ser da Cris
      await ana.groups.moveNote('nota-a', 'Estudos');
      await rounds(all, 4);
      expect(cloud.notes.get('nota-a')).toEqual(jasmine.objectContaining({ dono: USERS['cris'].id, grupo: 'gEstudos0001' }));
      expect(copies(ana, 'passa pelos grupos')).toEqual(['nota-a']);
      expect(ana.store.get('nota-a')!.category).toBe('Estudos');
      expect(copies(cris, 'passa pelos grupos')).toEqual(['nota-a']);
      expect(copies(bia, 'passa pelos grupos')).toEqual([]);
      // a Cris, dona do Estudos, a tira do grupo: volta a ser uma anotação comum só dela
      await cris.groups.moveNote('nota-a', 'Pessoal');
      await rounds(all, 4);
      expect(cloud.notes.size).toBe(0);
      expect(copies(cris, 'passa pelos grupos')).toEqual(['nota-a']);
      expect(cris.shared.get('nota-a')).toBeUndefined();
      expect(cris.store.get('nota-a')!.category).toBe('Pessoal');
      expect(copies(ana, 'passa pelos grupos')).toEqual([]);
      expect(copies(bia, 'passa pelos grupos')).toEqual([]);
    });

    it('criada sozinha, compartilhada com quem não está no grupo, e depois posta no grupo: a mesma anotação para os três', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      const ana = person('ana');
      const bia = person('bia');
      const cris = person('cris');
      const all: [Person, Who][] = [[ana, 'ana'], [bia, 'bia'], [cris, 'cris']];
      await rounds(all, 1);
      bia.store.add(note('nota-b', 'da Bia, com a Cris', now()));
      TestBed.tick();
      await bia.shared.share(bia.store.get('nota-b')!, [{ codigo: USERS['cris'].codigo, papel: 'editor' }]);
      await rounds(all);
      expect(copies(cris, 'da Bia, com a Cris')).toEqual(['nota-b']);
      // a Bia a põe no Japones, da Ana
      bia.edit('nota-b', { category: 'Japones' });
      await rounds(all, 4);
      expect(cloud.notes.size).toBe(1);
      expect(cloud.notes.get('nota-b')).toEqual(jasmine.objectContaining({ dono: USERS['ana'].id, grupo: 'gJapones0001', criadoPor: USERS['bia'].id }));
      for (const p of [ana, bia, cris]) expect(copies(p, 'da Bia, com a Cris')).toEqual(['nota-b']);
      expect(bia.store.get('nota-b')!.category).toBe('Japones');
      expect(ana.store.get('nota-b')!.category).toBe('Japones');
    });

    it('a de três (com quem estava nela antes do grupo) sai do grupo e vai para outro: continua com quem estava, e vai', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      cloud.group('gEstudos0001', 'ana', {});
      const ana = person('ana');
      const bia = person('bia');
      const cris = person('cris');
      const all: [Person, Who][] = [[ana, 'ana'], [bia, 'bia'], [cris, 'cris']];
      await rounds(all, 1);
      bia.store.add(note('nota-b', 'de três', now()));
      TestBed.tick();
      await bia.shared.share(bia.store.get('nota-b')!, [{ codigo: USERS['cris'].codigo, papel: 'editor' }]);
      TestBed.tick();
      bia.edit('nota-b', { category: 'Japones' });
      await rounds(all, 3);
      expect(cloud.notes.get('nota-b')?.grupo).toBe('gJapones0001');
      // a Ana a tira do Japones: a Cris continua nela (estava antes do grupo), e ela fica solta, da Ana
      await ana.groups.moveNote('nota-b', 'Pessoal');
      await rounds(all, 3);
      expect(cloud.notes.get('nota-b')?.grupo).toBeUndefined();
      expect(copies(cris, 'de três')).toEqual(['nota-b']);
      // e a põe no Estudos, outro grupo dela: vai
      ana.edit('nota-b', { category: 'Estudos' });
      await rounds(all, 3);
      expect(cloud.notes.get('nota-b')?.grupo).toBe('gEstudos0001');
      expect(cloud.notes.size).toBe(1);
      for (const p of [ana, cris]) expect(copies(p, 'de três')).toEqual(['nota-b']);
      expect(copies(bia, 'de três')).toEqual([]);
    });

    it('o "· Dona" que aparece (uma sua de mesmo nome chega de outro aparelho): a que ia para o grupo vai junto, e as suas ficam', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      const ana = person('ana');
      const bia = person('bia');
      await rounds([[ana, 'ana'], [bia, 'bia']], 1);
      expect(bia.groups.names().get('gJapones0001')).toBe('Japones');
      cloud.offline = true;
      bia.store.add(note('nota-g', 'ia para o grupo', { category: 'Japones', ...now() }));
      TestBed.tick();
      await bia.groups.adopt();
      // uma sua de antes, do grupo seu Japones, chega de outro aparelho (a sincronização do mural)
      bia.store.add(note('nota-s', 'minha de antes', { category: 'Japones', updatedAt: '2026-10-01T10:00:00.000Z' }));
      TestBed.tick();
      expect(bia.groups.names().get('gJapones0001')).toBe('Japones · Ana');
      expect(bia.store.get('nota-g')!.category).toBe('Japones · Ana');
      expect(bia.store.get('nota-s')!.category).toBe('Japones');
      cloud.offline = false;
      await rounds([[bia, 'bia'], [ana, 'ana']], 3);
      expect(cloud.notes.size).toBe(1);
      expect(copies(ana, 'ia para o grupo')).toEqual(['nota-g']);
      expect(copies(ana, 'minha de antes')).toEqual([]);
      expect(copies(bia, 'minha de antes')).toEqual(['nota-s']);
    });

    it('quem perdeu o poder de escrever não leva a anotação: ela fica sua, num grupo seu, sem cópia; e vai quando ela a põe no grupo', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      const ana = person('ana');
      const bia = person('bia');
      await rounds([[ana, 'ana'], [bia, 'bia']], 1);
      // a Ana a fez leitora; o aparelho da Bia ainda não sabe
      cloud.group('gJapones0001', 'ana', { bia: 'leitor' });
      bia.store.add(note('nota-b', 'da leitora', { category: 'Japones', ...now() }));
      TestBed.tick();
      await bia.groups.adopt();
      expect(cloud.notes.size).toBe(0);
      expect(bia.groups.error()).not.toBeNull();
      await rounds([[bia, 'bia'], [ana, 'ana']], 3);
      expect(cloud.notes.size).toBe(0);
      expect(copies(bia, 'da leitora')).toEqual(['nota-b']);
      // a que ela não pôde levar ficou dela: o grupo seu Japones, e o da Ana "Japones · Ana" (D8)
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      await rounds([[bia, 'bia'], [ana, 'ana']], 3);
      expect(cloud.notes.size).toBe(0);
      expect(bia.groups.names().get('gJapones0001')).toBe('Japones · Ana');
      expect(bia.store.get('nota-b')!.category).toBe('Japones');
      // de volta a editora, ela a põe no grupo da Ana: vai, uma vez
      bia.edit('nota-b', { category: 'Japones · Ana' });
      await rounds([[bia, 'bia'], [ana, 'ana']], 3);
      expect(cloud.notes.size).toBe(1);
      expect(copies(bia, 'da leitora')).toEqual(['nota-b']);
      expect(copies(ana, 'da leitora')).toEqual(['nota-b']);
    });

    it('a dona tira do grupo enquanto a editora escrevia: a edição dela fica guardada, e nada volta para o grupo', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      const ana = person('ana');
      const bia = person('bia');
      await rounds([[ana, 'ana'], [bia, 'bia']], 1);
      bia.store.add(note('nota-b', 'antes', { category: 'Japones', ...now() }));
      TestBed.tick();
      await rounds([[bia, 'bia'], [ana, 'ana']]);
      bia.edit('nota-b', { text: 'a edição da Bia' });
      await ana.groups.moveNote('nota-b', 'Pessoal');
      await rounds([[bia, 'bia'], [ana, 'ana']], 4);
      expect(cloud.notes.size).toBe(0);
      expect(copies(ana, 'antes')).toEqual(['nota-b']);
      expect(bia.store.get('nota-b')).toBeUndefined();
      expect(bia.store.versions().some((v) => v.ficha.text === 'a edição da Bia')).toBeTrue();
    });

    it('tirada do grupo num aparelho da dona sem ter voltado a comum: o outro aparelho não a põe de volta no grupo', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      const ana = person('ana');
      const bia = person('bia');
      await rounds([[ana, 'ana'], [bia, 'bia']], 1);
      bia.store.add(note('nota-b', 'tirada', { category: 'Japones', ...now() }));
      TestBed.tick();
      await rounds([[bia, 'bia'], [ana, 'ana']]);
      // outro aparelho da Ana a tirou do grupo (PUT /grupo) e a aba fechou antes de ela voltar a comum
      const fake = cloud.notes.get('nota-b')!;
      fake.criadoPor ??= fake.dono;
      delete fake.grupo;
      fake.versao++;
      fake.rev++;
      await rounds([[ana, 'ana'], [bia, 'bia']], 4);
      // o lugar dela neste aparelho ainda dizia Japones: ela volta a comum sem grupo, e não entra no grupo de novo
      expect(cloud.notes.size).toBe(0);
      expect(copies(ana, 'tirada')).toEqual(['nota-b']);
      expect(ana.store.get('nota-b')!.category ?? '').toBe('');
      expect(copies(bia, 'tirada')).toEqual([]);
    });

    it('a dona renomeia o grupo enquanto a anotação da editora espera a rede: ela segue o nome novo e vai, uma vez', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      const ana = person('ana');
      const bia = person('bia');
      await rounds([[ana, 'ana'], [bia, 'bia']], 1);
      cloud.offline = true;
      bia.store.add(note('nota-b', 'esperando a rede', { category: 'Japones', ...now() }));
      TestBed.tick();
      await bia.groups.adopt();
      expect(cloud.notes.size).toBe(0);
      cloud.offline = false;
      NOMES['gJapones0001'] = 'Nihongo';
      try {
        await rounds([[bia, 'bia'], [ana, 'ana']], 4);
      } finally {
        NOMES['gJapones0001'] = 'Japones';
      }
      expect(cloud.notes.size).toBe(1);
      expect(bia.store.get('nota-b')!.category).toBe('Nihongo');
      expect(copies(bia, 'esperando a rede')).toEqual(['nota-b']);
      expect(copies(ana, 'esperando a rede')).toEqual(['nota-b']);
    });

    it('a dona para de compartilhar o grupo (em outro aparelho): as anotações dele voltam a ser só dela, comuns; quem estava nele as perde', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      const ana = person('ana');
      const bia = person('bia');
      await rounds([[ana, 'ana'], [bia, 'bia']], 1);
      bia.store.add(note('nota-b', 'da Bia no grupo', { category: 'Japones', ...now() }));
      ana.store.add(note('nota-a', 'da Ana no grupo', { category: 'Japones', ...now() }));
      TestBed.tick();
      await rounds([[bia, 'bia'], [ana, 'ana']]);
      expect(cloud.notes.size).toBe(2);
      // como DELETE /v1/grupos/:id da API: as anotações ficam da dona, sem grupo, e quem estava nele sai
      cloud.groupOwners.delete('gJapones0001');
      cloud.groupMembers.delete('gJapones0001');
      for (const n of cloud.notes.values()) {
        delete n.grupo;
        n.versao++;
      }
      await rounds([[ana, 'ana'], [bia, 'bia']], 4);
      expect(cloud.notes.size).toBe(0);
      expect(copies(ana, 'da Bia no grupo')).toEqual(['nota-b']);
      expect(copies(ana, 'da Ana no grupo')).toEqual(['nota-a']);
      expect(ana.shared.get('nota-b')).toBeUndefined();
      expect(copies(bia, 'da Bia no grupo')).toEqual([]);
      expect(copies(bia, 'da Ana no grupo')).toEqual([]);
    });

    it('quem sai do grupo perde as anotações dele, sem cópia no seu mural; elas ficam no grupo para a dona', async () => {
      cloud.group('gJapones0001', 'ana', { bia: 'editor' });
      const ana = person('ana');
      const bia = person('bia');
      await rounds([[ana, 'ana'], [bia, 'bia']], 1);
      bia.store.add(note('nota-b', 'fica no grupo', { category: 'Japones', ...now() }));
      TestBed.tick();
      await rounds([[bia, 'bia'], [ana, 'ana']]);
      cloud.group('gJapones0001', 'ana', {});
      await rounds([[bia, 'bia'], [ana, 'ana']], 4);
      expect(copies(bia, 'fica no grupo')).toEqual([]);
      expect(copies(ana, 'fica no grupo')).toEqual(['nota-b']);
      expect(cloud.notes.size).toBe(1);
    });
    describe('a API das AIs nas anotações do grupo (todas as que a dona ou a gestora editam no site)', () => {
      /** Um pedido das Anotações aplicado no aparelho de `p`, com o alcance dele (como `ApiRequests.applyOpen`). */
      const api = (p: Person, op: string, alvo: string, dados: unknown, stamps: Map<string, string | null> = new Map()) => {
        const out = applyNoteRequest(p.store, { op, alvo, dados }, {
          now: new Date().toISOString(),
          today: '2026-10-16',
          stamps,
          v1: (r) => ({ id: r.id, titulo: r.game.name, texto: r.text, versao: r.updatedAt }) as unknown as NotaV1,
          hidden: p.reach.hidden(),
          closes: (g) => p.reach.closes(g),
          done: (r, done, scope, at) => p.noteDone.nextFor(r, done, scope, at),
        });
        if (out.carimbo) stamps.set(`${alvo}@${out.carimbo}`, out.desde ?? null);
        return out as typeof out & { resultado: { nota?: { texto: string; versao: string }; erro?: string } };
      };

      it('a dona alcança as que a editora escreveu no grupo dela (também a privada), e o pedido muda para todos, devolvendo a nota já mudada', async () => {
        cloud.group('gJapones0001', 'ana', { bia: 'editor' });
        const ana = person('ana');
        const bia = person('bia');
        await rounds([[ana, 'ana'], [bia, 'bia']], 1);
        bia.store.add(note('nota-b', 'da Bia', { category: 'Japones', ...now() }));
        bia.store.add(note('nota-p', 'privada da Bia', { category: 'Japones', private: true, ...now() }));
        TestBed.tick();
        await rounds([[bia, 'bia'], [ana, 'ana']]);
        expect([...ana.reach.managed()].sort()).toEqual(['nota-b', 'nota-p']);
        later();
        const out = api(ana, 'nota.acrescentar', 'nota-b', { texto: 'da Ana' });
        expect(out.estado).toBe('aplicado');
        // o resultado é a nota de agora (antes, a de antes do pedido: a AI achava que nada tinha mudado)
        expect(out.resultado.nota!.texto).toBe('da Bia\nda Ana');
        expect(out.carimbo).toBe(ana.store.get('nota-b')!.updatedAt);
        expect(out.carimbo).not.toBe(out.desde!);
        later();
        expect(api(ana, 'nota.acrescentar', 'nota-p', { texto: 'vista pela Ana' }).estado).toBe('aplicado');
        TestBed.tick();
        await rounds([[ana, 'ana'], [bia, 'bia']]);
        expect(bia.text('nota-b')).toBe('da Bia\nda Ana');
        expect(bia.text('nota-p')).toBe('privada da Bia\nvista pela Ana');
        expect(cloud.notes.size).toBe(2);
        expect(copies(ana, 'da Bia\nda Ana')).toEqual(['nota-b']);
        expect(copies(bia, 'da Bia\nda Ana')).toEqual(['nota-b']);
      });

      it('a gestora alcança as que a dona e a editora escreveram (também a privada); dois pedidos seguidos na mesma rodada ficam os dois, sem conflito', async () => {
        cloud.group('gEstudos0001', 'cris', { ana: 'gestor', bia: 'editor' });
        const ana = person('ana');
        const bia = person('bia');
        const cris = person('cris');
        await rounds([[ana, 'ana'], [bia, 'bia'], [cris, 'cris']], 1);
        cris.store.add(note('nota-c', 'da Cris', { category: 'Estudos', private: true, ...now() }));
        bia.store.add(note('nota-b', 'da Bia', { category: 'Estudos', ...now() }));
        TestBed.tick();
        await rounds([[cris, 'cris'], [bia, 'bia'], [ana, 'ana']]);
        expect([...ana.reach.managed()].sort()).toEqual(['nota-b', 'nota-c']);
        expect(ana.reach.closes('Estudos')).toBeFalse();
        const leu = ana.store.get('nota-c')!.updatedAt;
        const stamps = new Map<string, string | null>();
        later();
        expect(api(ana, 'nota.acrescentar', 'nota-c', { texto: '- [ ] revisar' }, stamps).estado).toBe('aplicado');
        later();
        // o segundo parte do primeiro (a mesma rodada, antes de a nuvem responder), e a versão que a AI leu ainda vale
        const out = api(ana, 'nota.editar', 'nota-c', { versao: leu, titulo: 'Revisão' }, stamps);
        expect(out.estado).toBe('aplicado');
        expect(out.resultado.nota!.texto).toBe('da Cris\n- [ ] revisar');
        TestBed.tick();
        await rounds([[ana, 'ana'], [cris, 'cris'], [bia, 'bia']]);
        expect(cris.text('nota-c')).toBe('da Cris\n- [ ] revisar');
        expect(cris.store.get('nota-c')!.game.name).toBe('Revisão');
        expect(cris.store.get('nota-c')!.private).toBeTrue();
        later();
        expect(api(ana, 'nota.acrescentar', 'nota-b', { texto: 'da gestora' }).estado).toBe('aplicado');
        TestBed.tick();
        await rounds([[ana, 'ana'], [bia, 'bia']]);
        expect(bia.text('nota-b')).toBe('da Bia\nda gestora');
      });

      it('fixar a do grupo é só da dona (a versão não muda, sem carimbo): o editar seguinte da rodada, com a versão lida, não vira conflito', async () => {
        cloud.group('gJapones0001', 'ana', { bia: 'editor' });
        const ana = person('ana');
        const bia = person('bia');
        await rounds([[ana, 'ana'], [bia, 'bia']], 1);
        bia.store.add(note('nota-b', 'da Bia', { category: 'Japones', ...now() }));
        TestBed.tick();
        await rounds([[bia, 'bia'], [ana, 'ana']]);
        const leu = ana.store.get('nota-b')!.updatedAt;
        const stamps = new Map<string, string | null>();
        later();
        expect(api(ana, 'nota.acrescentar', 'nota-b', { texto: 'um' }, stamps).estado).toBe('aplicado');
        later();
        const pin = api(ana, 'nota.fixar', 'nota-b', {}, stamps);
        expect(pin.estado).toBe('aplicado');
        expect(ana.store.get('nota-b')!.noteRank).toBe('fixada');
        expect(pin.carimbo).toBeUndefined();
        later();
        expect(api(ana, 'nota.editar', 'nota-b', { versao: leu, titulo: 'Fixada' }, stamps).estado).toBe('aplicado');
        TestBed.tick();
        await rounds([[ana, 'ana'], [bia, 'bia']]);
        expect(bia.store.get('nota-b')!.game.name).toBe('Fixada');
        expect(bia.text('nota-b')).toBe('da Bia\num');
        expect(bia.store.get('nota-b')!.noteRank).toBeUndefined();
      });

      it('finalizar e reabrir com para: mim (PLANO-FINALIZAR-PARA-MIM.md, Feature 5): vale só para a dona, como o check da tela', async () => {
        cloud.group('gJapones0001', 'ana', { bia: 'editor', cris: 'editor' });
        const ana = person('ana');
        const bia = person('bia');
        const cris = person('cris');
        const all: [Person, Who][] = [[ana, 'ana'], [bia, 'bia'], [cris, 'cris']];
        await rounds(all, 1);
        bia.store.add(note('nota-b', 'da Bia', { category: 'Japones', ...now() }));
        bia.store.add(note('nota-s', 'sem para', { category: 'Japones', ...now() }));
        TestBed.tick();
        // (os grupos aqui vêm à mão, por `seeGroups`; no app, o `pull` marca que chegaram)
        for (const p of [ana, bia, cris]) p.groups.synced.set(true);
        await rounds([[bia, 'bia'], [ana, 'ana'], [cris, 'cris']]);
        expect(ana.done.asks('nota-b')).toBeTrue();
        const isMine = (p: Person) => [isDone(p.store.get('nota-b')!), isDoneForAll(p.store.get('nota-b')!)];
        const check = async (p: Person, done: boolean) => {
          later();
          p.noteDone.finishAsking('nota-b', done);
          for (let i = 0; i < 5; i++) await Promise.resolve();
          TestBed.tick();
        };

        // a dona finaliza só para si pelo pedido; de novo, nada muda; sem o para, o de sempre (para todos)
        later();
        expect(api(ana, 'nota.finalizar', 'nota-b', { para: 'mim' }).estado).toBe('aplicado');
        expect(isMine(ana)).withContext('só para a dona').toEqual([true, false]);
        later();
        expect(api(ana, 'nota.finalizar', 'nota-b', { para: 'mim' }).antes).withContext('de novo: nada muda').toBeNull();
        later();
        expect(api(ana, 'nota.finalizar', 'nota-s', {}).estado).toBe('aplicado');
        TestBed.tick();
        await rounds(all);
        expect(isMine(bia)).withContext('para a editora, aberta').toEqual([false, false]);
        expect(isDoneForAll(bia.store.get('nota-s')!)).toBeTrue();

        // a editora finaliza para si pelo check; a dona abre de novo sem dizer o para: a finalizada só para ela abre
        // só para ela, e a marca da editora fica
        await check(bia, true);
        expect(asked).toBe(1);
        // (a dona já finalizou para si: só a Cris continua vendo aberta)
        expect(askedText).toContain('a outra pessoa que ainda não finalizou continua vendo aberta');
        await rounds([[bia, 'bia'], [ana, 'ana']]);
        later();
        expect(api(ana, 'nota.reabrir', 'nota-b', {}).estado).toBe('aplicado');
        expect(isMine(ana)).toEqual([false, false]);
        TestBed.tick();
        await rounds([[ana, 'ana'], [bia, 'bia']]);
        expect(isMine(bia)).withContext('a marca da editora ficou').toEqual([true, false]);
        expect(Object.keys(bia.store.get('nota-b')!.doneBy ?? {})).toEqual([USERS['bia'].codigo]);

        // a dona de novo para si, e a última que faltava pelo check (sem pergunta): finalizada para todos
        later();
        api(ana, 'nota.finalizar', 'nota-b', { para: 'mim' });
        TestBed.tick();
        await rounds([[ana, 'ana'], [cris, 'cris']]);
        await check(cris, true);
        expect(asked).withContext('a última não é perguntada').toBe(1);
        await rounds([[cris, 'cris'], [ana, 'ana'], [bia, 'bia']]);
        for (const p of [ana, bia, cris]) expect(isMine(p)).withContext('para todos').toEqual([true, true]);

        // abrir de novo só para a dona: para quem mais edita continua finalizada
        later();
        expect(api(ana, 'nota.reabrir', 'nota-b', { para: 'mim' }).estado).toBe('aplicado');
        expect(isMine(ana)).toEqual([false, false]);
        TestBed.tick();
        await rounds(all);
        for (const p of [bia, cris]) expect(isMine(p)).toEqual([true, false]);
      });

      it('a editora não alcança as do grupo, nem as que ela mesma escreveu: o grupo fica fechado para a chave dela', async () => {
        cloud.group('gJapones0001', 'ana', { bia: 'editor', cris: 'leitor' });
        const ana = person('ana');
        const bia = person('bia');
        const cris = person('cris');
        await rounds([[ana, 'ana'], [bia, 'bia'], [cris, 'cris']], 1);
        ana.store.add(note('nota-a', 'da Ana', { category: 'Japones', ...now() }));
        bia.store.add(note('nota-b', 'da Bia', { category: 'Japones', ...now() }));
        TestBed.tick();
        await rounds([[ana, 'ana'], [bia, 'bia'], [cris, 'cris']]);
        for (const p of [bia, cris]) {
          expect(p.reach.managed().size).toBe(0);
          expect(p.reach.closes('Japones')).toBeTrue();
          expect(api(p, 'nota.acrescentar', 'nota-a', { texto: 'não' }).estado).toBe('falhou');
          expect(api(p, 'nota.acrescentar', 'nota-b', { texto: 'não' }).estado).toBe('falhou');
        }
        TestBed.tick();
        await rounds([[bia, 'bia'], [ana, 'ana']]);
        expect(ana.text('nota-a')).toBe('da Ana');
        expect(ana.text('nota-b')).toBe('da Bia');
      });
    });
  });

  describe('compartilhar e receber', () => {
    it('quem edita numa build velha não apaga o campo que outra pessoa pôs numa build nova (PLANO-ABA-VELHA.md)', async () => {
      const { bia } = await sharedNote();
      const fake = cloud.notes.get('nota-1')!;
      fake.dados = { ...fake.dados, campoNovo: { por: 'ana' } };
      fake.rev++;
      fake.versao++;
      await sync(bia);
      bia.edit('nota-1', { text: 'arroz\nfeijão\nsal' });
      await sync(bia);
      expect(fake.dados['text']).toBe('arroz\nfeijão\nsal');
      expect(fake.dados['campoNovo']).toEqual({ por: 'ana' });
      // e continua depois de a página abrir de novo (a base guardada leva o campo)
      const again = person('bia', bia.data);
      again.edit('nota-1', { text: 'arroz' });
      await sync(again);
      expect(fake.dados['text']).toBe('arroz');
      expect(fake.dados['campoNovo']).toEqual({ por: 'ana' });
    });

    it('a de um grupo compartilhado aparece no grupo, com o nome dele aqui, e nunca vai no mural público de cada um', async () => {
      const { bia } = await sharedNote('arroz', { private: false });
      const fake = cloud.notes.get('nota-1')!;
      fake.grupo = 'gTrabalho001';
      fake.versao++;
      bia.shared.groupNames.set(new Map([['gTrabalho001', 'Trabalho · Ana']]));
      await sync(bia);
      expect(bia.shared.get('nota-1')?.grupo).toBe('gTrabalho001');
      expect(bia.store.get('nota-1')?.category).toBe('Trabalho · Ana');
      // o público do grupo vem da nuvem (rodada 5): a anotação dele não vai no mural público de quem está nele
      expect(bia.shared.publicShared().map((x) => x.note.id)).toEqual([]);
    });

    it('a anotação aparece no mural de quem entrou, igual à da dona', async () => {
      const { ana, bia, cris } = await sharedNote();
      expect(bia.store.get('nota-1')?.text).toBe('arroz\nfeijão');
      expect(cris.store.get('nota-1')?.game.name).toBe('Lista do mercado');
      expect(bia.shared.role('nota-1')).toBe('editor');
      expect(cris.shared.readOnly('nota-1')).toBeTrue();
      expect(ana.shared.role('nota-1')).toBe('dono');
    });

    it('sai do mural da nuvem da dona (fica na nuvem à parte), mas vai no arquivo de backup dela', async () => {
      const { ana, bia } = await sharedNote();
      expect(ana.store.snapshot().notas).toEqual([]);
      // marcada como apagada no mural: os outros aparelhos da dona tiram a cópia solta
      expect(ana.store.snapshot().deleted.reviews['nota-1']).toBeDefined();
      expect(ana.store.snapshot('', ana.shared.owned()).notas?.length).toBe(1);
      // a de outra pessoa não vai no backup de quem entrou
      expect(bia.store.snapshot('', bia.shared.owned()).notas).toEqual([]);
      expect(bia.store.hasContent()).toBeFalse();
    });

    it('não grava a compartilhada no armazenamento do mural (só no dela)', async () => {
      const { bia } = await sharedNote();
      expect(bia.data.map.get('mural-de-jogos:anotacoes:v1') ?? '[]').not.toContain('nota-1');
      expect(bia.data.map.get('meu-mural:compartilhadas:v1')).toContain('nota-1');
    });

    it('a mesma aberta em duas folhas (duas leituras lado a lado) só deixa de ser olhada quando as duas saem', async () => {
      const { bia } = await sharedNote();
      const watching = () => (bia.shared as unknown as { watching(): ReadonlyMap<string, number> }).watching();
      bia.shared.watch('nota-1', true);
      bia.shared.watch('nota-1', true);
      bia.shared.watch('nota-1', false);
      expect(watching().has('nota-1')).toBeTrue();
      bia.shared.watch('nota-1', false);
      expect(watching().has('nota-1')).toBeFalse();
      // fechar de novo o que não estava aberto não conta para baixo de zero
      bia.shared.watch('nota-1', false);
      bia.shared.watch('nota-1', true);
      expect(watching().get('nota-1')).toBe(1);
      // a que não é compartilhada não entra
      bia.shared.watch('outra', true);
      expect(watching().has('outra')).toBeFalse();
    });

    it('abre de novo (outro dia, sem rede) com as compartilhadas guardadas', async () => {
      const { bia } = await sharedNote();
      cloud.offline = true;
      const again = person('bia', bia.data);
      expect(again.store.get('nota-1')?.text).toBe('arroz\nfeijão');
    });
  });

  describe('editar junto', () => {
    describe('com outra aba aberta', () => {
      const KEY = 'meu-mural:compartilhadas:v1';
      const stored = (p: Person) => JSON.parse(p.data.getItem(KEY)!) as { contas: Record<string, { id: string; local?: { text: string } }[]> };

      it('a edição daqui, ainda não enviada, não some quando a outra aba grava sem ter ouvido', async () => {
        const { bia } = await sharedNote();
        const before = bia.data.getItem(KEY);
        bia.edit('nota-1', { text: 'arroz\nfeijão\nleite' });
        // a outra aba gravou a partir de antes da edição (uma outra conta deste navegador, por exemplo)
        const theirs = JSON.parse(before!) as { contas: Record<string, unknown[]> };
        theirs.contas['outra-conta'] = [];
        bia.data.map.set(KEY, JSON.stringify(theirs));
        for (const l of bia.data.listeners) l(KEY, before);
        TestBed.tick();
        expect(bia.text('nota-1')).toBe('arroz\nfeijão\nleite');
        expect(stored(bia).contas['outra-conta']).toEqual([]);
        expect(JSON.stringify(stored(bia))).toContain('leite');
      });

      it('sem nada daqui por gravar, vale o gravado, e nada é regravado', async () => {
        const { bia } = await sharedNote();
        const before = bia.data.getItem(KEY)!;
        const theirs = before.replace('feijão', 'feijão preto');
        bia.data.map.set(KEY, theirs);
        for (const l of bia.data.listeners) l(KEY, before);
        TestBed.tick();
        expect(bia.text('nota-1')).toContain('feijão preto');
        expect(bia.data.getItem(KEY)).toBe(theirs);
      });

      it('a rodada confere o que a outra aba gravou antes de começar', async () => {
        const { bia } = await sharedNote();
        const before = bia.data.caughtUp;
        await bia.shared.sync();
        expect(bia.data.caughtUp).toBe(before + 1);
      });
    });

    it('a edição de uma pessoa chega na outra', async () => {
      const { ana, bia } = await sharedNote();
      bia.edit('nota-1', { text: 'arroz\nfeijão\nleite' });
      await sync(bia, ana);
      expect(ana.text('nota-1')).toBe('arroz\nfeijão\nleite');
    });

    it('as duas acrescentam ao mesmo tempo: ficam as duas linhas, nos dois murais', async () => {
      const { ana, bia } = await sharedNote();
      ana.edit('nota-1', { text: 'arroz\nfeijão\nleite' });
      bia.edit('nota-1', { text: 'arroz\nfeijão\novos' });
      await sync(ana, bia, ana);
      expect(ana.text('nota-1')).toBe('arroz\nfeijão\nleite\novos');
      expect(bia.text('nota-1')).toBe('arroz\nfeijão\nleite\novos');
      expect(ana.shared.conflicts()).toEqual([]);
    });

    it('cada uma mexe numa linha: as duas mudanças ficam', async () => {
      const { ana, bia } = await sharedNote('um\ndois\ntrês');
      ana.edit('nota-1', { text: 'UM\ndois\ntrês' });
      bia.edit('nota-1', { text: 'um\ndois\nTRÊS' });
      await sync(ana, bia, ana);
      expect(ana.text('nota-1')).toBe('UM\ndois\nTRÊS');
      expect(bia.text('nota-1')).toBe('UM\ndois\nTRÊS');
    });

    describe('marcar tarefas', () => {
      const LIST = '- [ ] Pão\n- [ ] Leite\n- [ ] Café';
      /** Marca (ou desmarca) a tarefa da linha, como a ficha e a leitura fazem. */
      const tick = (p: Person, line: number) => p.edit('nota-1', { text: toggleCheck(p.text('nota-1')!, line) });
      const ticked = (p: Person) => p.text('nota-1')!.split('\n').map((l) => l.startsWith('- [x]'));

      it('as duas marcam tarefas vizinhas ao mesmo tempo: as duas ficam marcadas, sem conflito', async () => {
        const { ana, bia, cris } = await sharedNote(LIST);
        tick(ana, 0);
        tick(bia, 1);
        await sync(ana, bia, ana, cris);
        for (const p of [ana, bia, cris]) expect(ticked(p)).toEqual([true, true, false]);
        expect(ana.shared.conflicts()).toEqual([]);
        expect(bia.shared.conflicts()).toEqual([]);
      });

      it('marcadas e desmarcadas várias vezes, cada uma sincronizando numa ordem: fica como ficou por último', async () => {
        const { ana, bia, cris } = await sharedNote(LIST);
        const steps: [Person, number][] = [
          [ana, 0],
          [bia, 0],
          [bia, 2],
          [ana, 1],
          [ana, 0],
          [bia, 1],
        ];
        for (const [i, [p, line]] of steps.entries()) {
          tick(p, line);
          await (i % 2 ? sync(bia, ana) : sync(ana, bia));
        }
        await sync(cris);
        for (const p of [ana, bia, cris]) expect(ticked(p)).toEqual([true, false, true]);
      });

      it('uma marca enquanto a outra mexe nas tags dela: a marca chega, e as tags de cada uma ficam como cada uma deixou', async () => {
        const { ana, bia } = await sharedNote(LIST, { tags: ['Feira'] });
        bia.edit('nota-1', { tags: ['Mercado'] });
        tick(ana, 2);
        ana.edit('nota-1', { tags: ['Feira', 'Semana'] });
        await sync(ana, bia, ana);
        for (const p of [ana, bia]) expect(ticked(p)).toEqual([false, false, true]);
        expect(ana.store.get('nota-1')!.tags).toEqual(['Feira', 'Semana']);
        expect(bia.store.get('nota-1')!.tags).toEqual(['Mercado']);
        // e mais rodadas não desfazem nada
        await sync(bia, ana, bia);
        expect(ticked(bia)).toEqual([false, false, true]);
        expect(ana.store.get('nota-1')!.tags).toEqual(['Feira', 'Semana']);
        expect(bia.store.get('nota-1')!.tags).toEqual(['Mercado']);
      });
    });

    it('uma apaga uma linha e a outra mexe em outra: as duas ficam', async () => {
      const { ana, bia } = await sharedNote('a\nb\nc');
      ana.edit('nota-1', { text: 'a\nc' });
      bia.edit('nota-1', { text: 'a\nb\nC' });
      await sync(ana, bia, ana);
      expect(bia.text('nota-1')).toBe('a\nC');
    });

    it('a mesma linha mudada diferente: conflito, para quem escreve; quem lê continua lendo', async () => {
      const { ana, bia, cris } = await sharedNote('O gato preto.');
      ana.edit('nota-1', { text: 'O gato branco.' });
      bia.edit('nota-1', { text: 'O gato cinza.' });
      await sync(ana, bia, ana, cris);
      const [c] = ana.shared.conflicts();
      expect(c.id).toBe('nota-1');
      expect(c.conflito!.a.text).toBe('O gato branco.');
      expect(c.conflito!.b.text).toBe('O gato cinza.');
      expect(c.conflito!.autorA?.nome).toBe('Ana');
      expect(c.conflito!.autorB?.nome).toBe('Bia');
      expect(bia.shared.conflicts().length).toBe(1);
      expect(cris.shared.conflicts()).toEqual([]);
      expect(cris.text('nota-1')).toBe('O gato branco.');
    });

    it('escolher uma versão tira o conflito de todos', async () => {
      const { ana, bia } = await sharedNote('O gato preto.');
      ana.edit('nota-1', { text: 'O gato branco.' });
      bia.edit('nota-1', { text: 'O gato cinza.' });
      await sync(ana, bia, ana);
      later();
      ana.shared.resolve('nota-1', ana.shared.conflicts()[0].conflito!.b);
      TestBed.tick();
      await sync(ana, bia);
      expect(ana.shared.conflicts()).toEqual([]);
      expect(bia.shared.conflicts()).toEqual([]);
      expect(bia.text('nota-1')).toBe('O gato cinza.');
      expect(ana.text('nota-1')).toBe('O gato cinza.');
    });

    it('duas escolhas ao mesmo tempo: vale a primeira, e a outra pessoa fica sabendo', async () => {
      const { ana, bia } = await sharedNote('O gato preto.');
      ana.edit('nota-1', { text: 'O gato branco.' });
      bia.edit('nota-1', { text: 'O gato cinza.' });
      await sync(ana, bia, ana);
      later();
      ana.shared.resolve('nota-1', ana.shared.conflicts()[0].conflito!.a);
      bia.shared.resolve('nota-1', bia.shared.conflicts()[0].conflito!.b);
      TestBed.tick();
      await sync(ana, bia, ana);
      expect(ana.text('nota-1')).toBe('O gato branco.');
      expect(bia.text('nota-1')).toBe('O gato branco.');
      expect(bia.shared.notice()?.tipo).toBe('escolhido');
      // a escolha que perdeu não some: fica guardada
      expect(bia.store.versions().some((v) => v.ficha.text === 'O gato cinza.')).toBeTrue();
    });

    it('editar com o editor aberto numa versão velha junta com a que chegou por baixo', async () => {
      const { ana, bia } = await sharedNote('um\ndois');
      const opened = bia.store.get('nota-1')!;
      ana.edit('nota-1', { text: 'UM\ndois' });
      await sync(ana, bia);
      later();
      bia.store.update({ ...opened, text: 'um\ndois\ntrês', updatedAt: new Date().toISOString() }, opened);
      TestBed.tick();
      expect(bia.text('nota-1')).toBe('UM\ndois\ntrês');
      await sync(bia, ana);
      expect(ana.text('nota-1')).toBe('UM\ndois\ntrês');
    });

    it('sem rede, a edição espera e sobe quando a conexão volta', async () => {
      const { ana, bia } = await sharedNote();
      cloud.offline = true;
      bia.edit('nota-1', { text: 'sem rede' });
      await sync(bia);
      expect(bia.text('nota-1')).toBe('sem rede');
      cloud.offline = false;
      await sync(bia, ana);
      expect(ana.text('nota-1')).toBe('sem rede');
    });
  });

  describe('os papéis', () => {
    it('quem lê não muda o texto (nada sobe), mas fixa no próprio mural', async () => {
      const { ana, cris } = await sharedNote();
      const before = cloud.puts;
      cris.edit('nota-1', { text: 'mudei' });
      expect(cris.text('nota-1')).toBe('arroz\nfeijão');
      later();
      cris.store.update(withPin(cris.store.get('nota-1')!, true, new Date().toISOString()));
      TestBed.tick();
      await sync(cris, ana);
      expect(cloud.puts).toBe(before);
      expect(cris.store.get('nota-1')?.noteRank).toBe('fixada');
      expect(ana.store.get('nota-1')?.noteRank).toBeUndefined();
    });

    it('fixar é de cada um: não sobe para a nuvem nem fixa no mural dos outros', async () => {
      const { ana, bia } = await sharedNote();
      const before = cloud.puts;
      later();
      bia.store.update(withPin(bia.store.get('nota-1')!, true, new Date().toISOString()));
      TestBed.tick();
      await sync(bia, ana);
      expect(cloud.puts).toBe(before);
      expect(ana.store.get('nota-1')?.noteRank).toBeUndefined();
      expect(bia.store.get('nota-1')?.noteRank).toBe('fixada');
    });

    it('a editora escreve e organiza do jeito dela; quem vê fica como está, e o grupo e as tags da dona também', async () => {
      const { ana, bia } = await sharedNote('a', { category: 'Casa', tags: ['mercado'] });
      bia.edit('nota-1', { text: 'b', category: 'Trabalho', tags: ['outra'], private: true });
      await sync(bia, ana);
      const r = ana.store.get('nota-1')!;
      expect(r.text).toBe('b');
      expect(r.category).toBe('Casa');
      expect(r.tags).toEqual(['mercado']);
      expect(r.private).toBeUndefined();
      const mine = bia.store.get('nota-1')!;
      expect(mine.category).toBe('Trabalho');
      expect(mine.tags).toEqual(['outra']);
      expect(mine.private).toBeUndefined();
    });

    it('a dona muda as tags e o grupo: só no mural dela', async () => {
      const { ana, bia } = await sharedNote('a', { tags: ['mercado'] });
      ana.edit('nota-1', { tags: ['mercado', 'semana'], category: 'Casa' });
      await sync(ana, bia);
      expect(ana.store.get('nota-1')?.tags).toEqual(['mercado', 'semana']);
      expect(bia.store.get('nota-1')?.tags).toBeUndefined();
      expect(bia.store.get('nota-1')?.category).toBeUndefined();
    });

    it('virou leitora com uma edição esperando: a edição fica guardada, a anotação segue a da nuvem', async () => {
      const { ana, bia } = await sharedNote();
      cloud.offline = true;
      bia.edit('nota-1', { text: 'escrevi offline' });
      cloud.offline = false;
      await ana.shared.setRole('nota-1', USERS['bia'].codigo, 'leitor');
      await sync(bia);
      expect(bia.shared.role('nota-1')).toBe('leitor');
      expect(bia.text('nota-1')).toBe('arroz\nfeijão');
      expect(bia.store.versions().some((v) => v.ficha.text === 'escrevi offline')).toBeTrue();
    });
  });

  describe('subir em lotes (PLANO-GRANDES-VOLUMES.md)', () => {
    /** Dez anotações da Ana com a Bia (editora), nos dois aparelhos. */
    async function ten() {
      const ana = person('ana');
      for (let i = 0; i < 10; i++) ana.store.add(note(`nota-${i}`, `um ${i}\ndois\ntrês`));
      TestBed.tick();
      for (let i = 0; i < 10; i++) await ana.shared.share(ana.store.get(`nota-${i}`)!, [{ codigo: USERS['bia'].codigo, papel: 'editor' }]);
      const bia = person('bia');
      await sync(bia);
      cloud.lotes.length = 0;
      return { ana, bia };
    }

    it('as edições simples vão num pedido só, e ficam em dia dos dois lados', async () => {
      const { ana, bia } = await ten();
      for (let i = 0; i < 10; i++) ana.edit(`nota-${i}`, { text: `um ${i} da Ana\ndois\ntrês` });
      await ana.shared.sync();
      expect(cloud.lotes.map((x) => x.length)).toEqual([10]);
      expect(ana.shared.unsent()).toBeFalse();
      await sync(bia);
      for (let i = 0; i < 10; i++) expect(bia.text(`nota-${i}`)).toBe(`um ${i} da Ana\ndois\ntrês`);
    });

    it('no meio do lote, a que outra pessoa gravou antes se junta e sobe; a que muda quem vê vai sozinha', async () => {
      const { ana, bia } = await ten();
      bia.edit('nota-3', { text: 'um 3\ndois\ntrês da Bia' });
      await bia.shared.sync();
      const real = ana.shared as unknown as { pull(): Promise<void> };
      for (let i = 0; i < 5; i++) ana.edit(`nota-${i}`, { text: `um ${i} da Ana\ndois\ntrês` });
      ana.edit('nota-7', { private: true } as Partial<Review>);
      // (a conferida não chega a saber da edição da Bia: a subida é que descobre)
      const pull = spyOn(real, 'pull').and.resolveTo();
      await ana.shared.sync();
      pull.and.callThrough();
      expect(cloud.lotes[0].sort()).toEqual(['nota-0', 'nota-1', 'nota-2', 'nota-3', 'nota-4']);
      await sync(ana, bia);
      expect(bia.text('nota-3')).toBe('um 3 da Ana\ndois\ntrês da Bia');
      expect(ana.text('nota-3')).toBe('um 3 da Ana\ndois\ntrês da Bia');
      expect(cloud.notes.get('nota-7')!.dados['private']).toBeTrue();
      expect(ana.shared.unsent()).toBeFalse();
    });

    it('o que mudou aqui enquanto o lote subia continua esperando, e sobe depois', async () => {
      const { ana, bia } = await ten();
      ana.edit('nota-0', { text: 'primeira' });
      ana.edit('nota-1', { text: 'outra' });
      const real = cloud.handle.bind(cloud);
      let once = false;
      spyOn(cloud, 'handle').and.callFake(async (url: string, init?: RequestInit) => {
        const res = await real(url, init);
        if (url.endsWith('/lote') && !once) {
          once = true;
          ana.edit('nota-0', { text: 'segunda' });
        }
        return res;
      });
      await sync(ana, bia);
      expect(bia.text('nota-0')).toBe('segunda');
      expect(bia.text('nota-1')).toBe('outra');
    });

    it('a nuvem de antes do lote: tudo vai uma a uma; sem rede, nada se perde', async () => {
      const { ana, bia } = await ten();
      cloud.noLote = true;
      for (let i = 0; i < 4; i++) ana.edit(`nota-${i}`, { text: `t${i}` });
      await ana.shared.sync();
      expect(cloud.notes.get('nota-3')!.dados['text']).toBe('t3');
      cloud.noLote = false;
      cloud.offline = true;
      for (let i = 0; i < 4; i++) ana.edit(`nota-${i}`, { text: `x${i}` });
      await ana.shared.sync();
      expect(ana.shared.unsent()).toBeTrue();
      cloud.offline = false;
      await sync(ana, bia);
      expect(bia.text('nota-2')).toBe('x2');
    });

    it('levar muitas para um grupo: um pedido para todas; a que a nuvem recusa diz por quê, e as outras vão', async () => {
      cloud.group('gCasa000001', 'ana', { bia: 'editor' });
      const bia = person('bia');
      TestBed.tick();
      for (let i = 0; i < 50; i++) bia.store.add(note(`nova-${i}`, `t ${i}`));
      TestBed.tick();
      // o id de uma que já é de outra pessoa
      cloud.notes.set('nova-7', { id: 'nova-7', dono: USERS['cris'].id, rev: 1, versao: 1, dados: {}, conflito: null, por: USERS['cris'].id, em: new Date().toISOString(), membros: new Map() });
      const out = await bia.shared.shareMany(Array.from({ length: 50 }, (_, i) => ({ note: bia.store.get(`nova-${i}`)!, grupo: 'gCasa000001' })));
      expect(cloud.lotes.map((x) => x.length)).toEqual([40, 10]);
      expect([...out].filter(([, e]) => e !== null).map(([id, e]) => [id, (e as { code: string }).code])).toEqual([['nova-7', 'nota-id-em-uso']]);
      expect([...cloud.notes.values()].filter((n) => n.grupo === 'gCasa000001').length).toBe(49);
      TestBed.tick();
      expect(bia.store.reviews().length).toBe(50);
      expect(bia.shared.get('nova-0')?.grupo).toBe('gCasa000001');
    });

    it('as que saem (o Desfazer) enquanto o primeiro lote sobe nem vão no segundo, e as do primeiro saem da nuvem', async () => {
      cloud.group('gCasa000001', 'bia');
      const bia = person('bia');
      TestBed.tick();
      for (let i = 0; i < 60; i++) bia.store.add(note(`nova-${i}`, `t ${i}`));
      TestBed.tick();
      const all = Array.from({ length: 60 }, (_, i) => `nova-${i}`);
      const going = bia.shared.shareMany(all.map((id) => ({ note: bia.store.get(id)!, grupo: 'gCasa000001' })));
      bia.store.removeMany(all);
      const out = await going;
      expect([...out.values()].every((v) => v === null)).toBeTrue();
      await sync(bia);
      expect(cloud.lotes.map((x) => x.length)).toEqual([40]);
      expect(bia.store.reviews()).toEqual([]);
      expect(cloud.notes.size).toBe(0);
    });

    it('apagada daqui enquanto o lote subia: não volta, e sai de lá também', async () => {
      cloud.group('gCasa000001', 'bia');
      const bia = person('bia');
      TestBed.tick();
      for (let i = 0; i < 3; i++) bia.store.add(note(`nova-${i}`, `t ${i}`));
      TestBed.tick();
      const going = bia.shared.shareMany([0, 1, 2].map((i) => ({ note: bia.store.get(`nova-${i}`)!, grupo: 'gCasa000001' })));
      bia.store.remove('nova-1');
      await going;
      await sync(bia);
      expect(bia.store.reviews().map((r) => r.id).sort()).toEqual(['nova-0', 'nova-2']);
      expect([...cloud.notes.keys()].sort()).toEqual(['nova-0', 'nova-2']);
    });
  });

  describe('a aba aberta primeiro (PLANO-GRANDES-VOLUMES.md)', () => {
    /** Um aparelho da Ana, e na nuvem: 60 de Estudos e, no fim da lista, 3 de Casa. */
    function many() {
      cloud.group('gCasa000001', 'ana');
      cloud.group('gEstudos0001', 'ana');
      const put = (id: string, grupo: string) =>
        cloud.notes.set(id, { id, dono: USERS['ana'].id, rev: 1, versao: 1, dados: { ...note(id, `texto de ${id}`) } as unknown as Record<string, unknown>, conflito: null, por: USERS['ana'].id, em: new Date().toISOString(), membros: new Map(), grupo });
      for (let i = 0; i < 60; i++) put(`estudo-${i}`, 'gEstudos0001');
      for (let i = 0; i < 3; i++) put(`casa-${i}`, 'gCasa000001');
      const ana = person('ana');
      // (os grupos e a aba do mural dizem os deles no primeiro tick, e passariam por cima)
      TestBed.tick();
      ana.shared.groupNames.set(new Map([['gCasa000001', 'Casa'], ['gEstudos0001', 'Estudos']]));
      const pages: string[][] = [];
      /** Cada página pedida passa por aqui (o teste troca de aba no meio, ou a derruba). */
      const on: { page?: (n: number) => Response | void } = {};
      const real = cloud.handle.bind(cloud);
      spyOn(cloud, 'handle').and.callFake(async (url: string, init?: RequestInit) => {
        if (url.includes('/detalhes')) {
          pages.push(new URL(url).searchParams.get('ids')!.split(','));
          const other = on.page?.(pages.length);
          if (other) return other;
        }
        return real(url, init);
      });
      return { ana, pages, on, place: ana.place };
    }

    it('as do grupo aberto vêm na primeira página, mesmo no fim da lista da nuvem', async () => {
      const { ana, pages, place } = many();
      place.wall.set('casa');
      await ana.shared.sync();
      TestBed.tick();
      expect(pages[0].slice(0, 3)).toEqual(['casa-0', 'casa-1', 'casa-2']);
      expect(pages.flat().length).toBe(63);
      expect(ana.store.reviews().length).toBe(63);
    });

    it('trocar de aba no meio passa a nova na frente', async () => {
      const { ana, pages, on, place } = many();
      place.wall.set('estudos');
      const put = (i: number) =>
        cloud.notes.set(`mais-${i}`, { ...cloud.notes.get('estudo-0')!, id: `mais-${i}`, dados: { ...note(`mais-${i}`, 'mais') } as unknown as Record<string, unknown>, membros: new Map() });
      for (let i = 0; i < 60; i++) put(i);
      on.page = (n) => void (n === 1 && place.wall.set('casa'));
      await ana.shared.sync();
      TestBed.tick();
      expect(pages[0][0]).toBe('estudo-0');
      // três páginas já tinham saído quando a pessoa trocou; a seguinte começa pelas de Casa
      expect(pages.findIndex((p) => p.includes('casa-0'))).toBeLessThanOrEqual(3);
      expect(ana.store.reviews().length).toBe(123);
    });

    it('a que está aberta na leitura vem antes de todas', async () => {
      const { ana, pages, place } = many();
      await ana.shared.sync();
      TestBed.tick();
      pages.length = 0;
      for (const id of ['estudo-7', 'casa-0', 'estudo-50']) cloud.notes.get(id)!.versao++;
      place.wall.set('casa');
      ana.shared.watch('estudo-50', true);
      await ana.shared.sync();
      TestBed.tick();
      expect(pages[0]).toEqual(['estudo-50', 'casa-0', 'estudo-7']);
      ana.shared.watch('estudo-50', false);
    });

    it('enquanto chegam, diz quantas faltam do que está aberto e quantas de cada grupo; no fim, nada', async () => {
      const { ana, place } = many();
      place.wall.set('casa');
      const seen: string[] = [];
      const integrate = ana.shared as unknown as { integrateDetail(raw: unknown, p: boolean): void };
      const real = integrate.integrateDetail.bind(integrate);
      spyOn(integrate, 'integrateDetail').and.callFake((raw, p) => {
        const i = ana.shared.incoming()!;
        seen.push(`${i.here.done}/${i.here.total} ${i.done}/${i.total} casa ${ana.shared.arriving().get('casa') ?? 0}`);
        real(raw, p);
      });
      await ana.shared.sync();
      TestBed.tick();
      // (a página do grupo aberto entra assim que chega, antes das outras)
      expect(seen[0]).toContain('0/3');
      // (a conta anda quando elas entram no mural, e não quando a nuvem responde: o grupo não se diz vazio no meio)
      expect(seen.every((s) => /^[03]\/3 /.test(s))).toBeTrue();
      expect(ana.shared.incoming()).toBeNull();
      expect(ana.shared.arriving().size).toBe(0);
    });

    it('cada página que chega avisa e grava uma vez só', async () => {
      const { ana } = many();
      const write = spyOn(ana.data, 'setItem').and.callThrough();
      await ana.shared.sync();
      TestBed.tick();
      expect(write.calls.count()).toBeLessThanOrEqual(6);
    });

    it('uma página que falha não perde as outras, e a próxima conferida traz o resto', async () => {
      const { ana, on } = many();
      on.page = (n) => (n === 1 ? json({ erro: 'erro', mensagem: 'caiu' }, 500) : undefined);
      await ana.shared.sync();
      TestBed.tick();
      const got = ana.store.reviews().length;
      expect(got).toBeGreaterThan(0);
      expect(got).toBeLessThan(63);
      expect(ana.shared.incoming()).toBeNull();
      await ana.shared.sync();
      TestBed.tick();
      expect(ana.store.reviews().length).toBe(63);
    });
  });

  describe('sair e apagar', () => {
    it('sair tira a anotação do seu mural; quem ficou vê a lista nova', async () => {
      const { ana, bia } = await sharedNote();
      await bia.shared.leave('nota-1');
      TestBed.tick();
      expect(bia.store.get('nota-1')).toBeUndefined();
      await sync(ana);
      expect(ana.shared.get('nota-1')?.membros.map((m) => m.nome)).toEqual(['Cris']);
    });

    it('a dona apaga para todos: some do mural de todo mundo, e quem estava nela fica sabendo', async () => {
      const { ana, bia } = await sharedNote();
      await ana.shared.deleteForAll('nota-1');
      TestBed.tick();
      expect(ana.store.get('nota-1')).toBeUndefined();
      await sync(bia);
      expect(bia.store.get('nota-1')).toBeUndefined();
      expect(bia.shared.notice()?.tipo).toBe('saiu');
    });

    it('apagada com uma edição daqui esperando: a edição fica guardada', async () => {
      const { ana, bia } = await sharedNote();
      cloud.offline = true;
      bia.edit('nota-1', { text: 'quase perdi' });
      cloud.offline = false;
      await ana.shared.deleteForAll('nota-1');
      await sync(bia);
      expect(bia.store.get('nota-1')).toBeUndefined();
      expect(bia.store.versions().some((v) => v.ficha.text === 'quase perdi')).toBeTrue();
    });

    it('apagar muitas: somem daqui na hora, e a nuvem recebe um pedido só', async () => {
      const ana = person('ana');
      for (let i = 0; i < 30; i++) ana.store.add(note(`nota-${i}`, `texto ${i}`));
      TestBed.tick();
      for (let i = 0; i < 30; i++) await ana.shared.share(ana.store.get(`nota-${i}`)!, [{ codigo: USERS['bia'].codigo, papel: 'editor' }]);
      const bia = person('bia');
      await sync(bia);
      expect(bia.store.reviews().length).toBe(30);
      const done = ana.bulk().removeNow({ own: [], forAll: Array.from({ length: 29 }, (_, i) => `nota-${i}`), leave: [], held: [] });
      // antes de a nuvem responder
      expect(done.cloud).toBe(29);
      expect(ana.store.reviews().map((r) => r.id)).toEqual(['nota-29']);
      expect(await done.sent).toEqual({ returned: 0, why: null, waiting: false });
      expect(cloud.removals.map((x) => x.length)).toEqual([29]);
      expect([...cloud.notes.keys()]).toEqual(['nota-29']);
      await sync(ana, bia);
      expect(ana.store.reviews().map((r) => r.id)).toEqual(['nota-29']);
      expect(bia.store.reviews().map((r) => r.id)).toEqual(['nota-29']);
    });

    it('sair de uma que ainda não chegou a este aparelho (pelo Correio) sai de verdade, e ela não chega depois', async () => {
      const ana = person('ana');
      ana.store.add(note('nota-1', 'oi'));
      TestBed.tick();
      await ana.shared.share(ana.store.get('nota-1')!, [{ codigo: USERS['bia'].codigo, papel: 'editor' }]);
      const bia = person('bia');
      await bia.shared.leave('nota-1');
      expect(cloud.notes.get('nota-1')!.membros.size).toBe(0);
      await sync(bia);
      expect(bia.store.get('nota-1')).toBeUndefined();
      // chamada de novo, ela chega
      await ana.shared.sync();
      await ana.shared.setRole('nota-1', USERS['bia'].codigo, 'leitor');
      await sync(bia);
      expect(bia.store.get('nota-1')?.text).toBe('oi');
    });

    it('sem rede: elas continuam fora do mural, nem a conferida as traz, e o pedido vai quando a rede volta', async () => {
      const { ana, bia } = await sharedNote();
      cloud.offline = true;
      const { sent } = ana.shared.remove({ apagar: ['nota-1'] });
      expect(ana.store.get('nota-1')).toBeUndefined();
      expect((await sent).waiting).toBeTrue();
      expect(ana.shared.unsent()).toBeTrue();
      // a aba fecha e abre de novo, ainda sem rede: continua fora
      const again = person('ana', ana.data);
      TestBed.tick();
      expect(again.store.get('nota-1')).toBeUndefined();
      cloud.offline = false;
      // a nuvem ainda a tem: a conferida manda o pedido antes de ler a lista
      await sync(again);
      expect(cloud.notes.has('nota-1')).toBeFalse();
      expect(again.store.get('nota-1')).toBeUndefined();
      expect(again.shared.unsent()).toBeFalse();
      await sync(bia);
      expect(bia.store.get('nota-1')).toBeUndefined();
    });

    it('o que a nuvem recusa volta, com o grupo e as tags que tinha, e o aviso diz por quê; o resto sai', async () => {
      const { ana, bia } = await sharedNote();
      ana.store.add(note('nota-2', 'outra'));
      TestBed.tick();
      await ana.shared.share(ana.store.get('nota-2')!, [{ codigo: USERS['bia'].codigo, papel: 'gestor' }]);
      await sync(bia);
      bia.edit('nota-2', { category: 'Casa', tags: ['x'] });
      await sync(bia);
      // (o botão ofereceu apagar, e o papel mudou no meio)
      const { n, sent } = bia.shared.remove({ apagar: ['nota-2'], sair: ['nota-1'] });
      expect([n, bia.store.reviews().length]).toEqual([2, 0]);
      expect(await sent).toEqual({ returned: 1, why: 'Só o dono apaga a anotação para todos.', waiting: false });
      TestBed.tick();
      expect(bia.store.reviews().map((r) => [r.id, r.category, r.tags])).toEqual([['nota-2', 'Casa', ['x']]]);
      expect(bia.shared.returned()).toEqual(jasmine.objectContaining({ n: 1, why: 'Só o dono apaga a anotação para todos.' }));
      await sync(bia, ana);
      expect(bia.store.reviews().map((r) => [r.id, r.category])).toEqual([['nota-2', 'Casa']]);
      expect(ana.shared.get('nota-1')?.membros.map((m) => m.nome)).toEqual(['Cris']);
    });

    it('o pedido que a nuvem nunca vai aceitar não deixa a anotação sumida daqui para sempre', async () => {
      const { ana } = await sharedNote();
      cloud.refuseAll = true;
      expect((await ana.shared.remove({ apagar: ['nota-1'] }).sent).returned).toBe(1);
      TestBed.tick();
      expect(ana.store.get('nota-1')).toBeDefined();
    });

    it('a conferida que já tinha pedido a lista não traz de volta a que saiu no meio', async () => {
      const { ana } = await sharedNote();
      ana.store.add(note('nota-2', 'outra'));
      TestBed.tick();
      await ana.shared.share(ana.store.get('nota-2')!, []);
      // outro aparelho da Ana mexeu na nota-1: a conferida vai baixá-la
      cloud.notes.get('nota-1')!.versao++;
      const real = cloud.handle.bind(cloud);
      let sent: Promise<unknown> | null = null;
      const spy = spyOn(cloud, 'handle').and.callFake(async (url: string, init?: RequestInit) => {
        const res = await real(url, init);
        // a página com a nota-1 já saiu da nuvem; a pessoa a apaga, e a nuvem confirma, antes de a página chegar
        if (url.includes('/detalhes') && !sent) {
          sent = ana.shared.remove({ apagar: ['nota-1'] }).sent;
          await sent;
        }
        return res;
      });
      await ana.shared.sync();
      expect(sent).not.toBeNull();
      spy.and.callFake(real);
      TestBed.tick();
      expect(ana.store.get('nota-1')).toBeUndefined();
      expect(ana.shared.get('nota-1')).toBeUndefined();
    });

    it('duas abas: a outra acompanha a saída, e não a regrava nem a traz de volta', async () => {
      const { ana } = await sharedNote();
      const outra = person('ana', ana.data);
      TestBed.tick();
      expect(outra.store.get('nota-1')).toBeDefined();
      cloud.offline = true;
      const before = ana.data.map.get('meu-mural:compartilhadas:v1') ?? null;
      await ana.shared.remove({ apagar: ['nota-1'] }).sent;
      for (const l of outra.data.listeners) l('meu-mural:compartilhadas:v1', before);
      TestBed.tick();
      expect(outra.store.get('nota-1')).toBeUndefined();
      cloud.offline = false;
      await sync(outra);
      expect(cloud.notes.has('nota-1')).toBeFalse();
      // a primeira, que também a guardava como saindo, pede de novo, e a nuvem diz que já foi
      await sync(ana);
      expect(ana.shared.unsent()).toBeFalse();
      expect(ana.store.get('nota-1')).toBeUndefined();
    });

    describe('duas abas e várias pessoas ao mesmo tempo', () => {
      const KEY = 'meu-mural:compartilhadas:v1';
      /** A outra aba ouve o que a primeira gravou (o aviso do navegador). */
      const hear = (tab: Person, before: string | null) => tab.data.listeners.forEach((l) => l(KEY, before));

      it('apagar numa aba com a outra no meio da descida: a página que chega depois não a traz de volta', async () => {
        const { ana } = await sharedNote();
        const outra = person('ana', ana.data);
        TestBed.tick();
        cloud.notes.get('nota-1')!.versao++;
        const real = cloud.handle.bind(cloud);
        let done = false;
        spyOn(cloud, 'handle').and.callFake(async (url: string, init?: RequestInit) => {
          const res = await real(url, init);
          if (url.includes('/detalhes') && !done) {
            done = true;
            const before = ana.data.map.get(KEY) ?? null;
            await ana.shared.remove({ apagar: ['nota-1'] }).sent;
            // a nuvem já confirmou: não há mais lápide, só a falta dela
            hear(outra, before);
          }
          return res;
        });
        await outra.shared.sync();
        TestBed.tick();
        expect(done).toBeTrue();
        expect(outra.shared.get('nota-1')).toBeUndefined();
        expect(outra.store.get('nota-1')).toBeUndefined();
      });

      it('a edição que a outra aba fez na que esta acabou de apagar fica guardada', async () => {
        const { ana } = await sharedNote();
        const outra = person('ana', ana.data);
        TestBed.tick();
        cloud.offline = true;
        const before = ana.data.map.get(KEY) ?? null;
        await ana.shared.remove({ apagar: ['nota-1'] }).sent;
        const gone = ana.data.map.get(KEY)!;
        // a outra aba escreve sem ter ouvido (a gravação dela vem por cima, e a junção das duas chega aqui)
        outra.edit('nota-1', { text: 'escrito na outra aba' });
        ana.data.map.set(KEY, gone);
        hear(outra, before);
        TestBed.tick();
        expect(outra.store.get('nota-1')).toBeUndefined();
        expect(outra.store.versions().some((v) => v.ficha.text === 'escrito na outra aba')).toBeTrue();
      });

      it('trocar o papel de alguém no meio da descida: a página de antes não desfaz', async () => {
        const { ana } = await sharedNote();
        const real = cloud.handle.bind(cloud);
        cloud.notes.get('nota-1')!.versao++;
        let done = false;
        spyOn(cloud, 'handle').and.callFake(async (url: string, init?: RequestInit) => {
          const res = await real(url, init);
          if (url.includes('/detalhes') && !done) {
            done = true;
            await ana.shared.removeMember('nota-1', USERS['bia'].codigo);
          }
          return res;
        });
        await ana.shared.sync();
        expect(ana.shared.get('nota-1')!.membros.map((m) => m.nome)).toEqual(['Cris']);
      });

      it('apagada sem rede, restaurada e compartilhada de novo: a remoção de antes não a leva', async () => {
        const { ana } = await sharedNote();
        const kept = ana.store.get('nota-1')!;
        cloud.offline = true;
        await ana.shared.remove({ apagar: ['nota-1'] }).sent;
        TestBed.tick();
        ana.store.restore(kept);
        TestBed.tick();
        cloud.offline = false;
        await ana.shared.share(ana.store.get('nota-1')!, []);
        await sync(ana);
        expect(cloud.notes.has('nota-1')).toBeTrue();
        expect(ana.store.get('nota-1')).toBeDefined();
        expect(ana.shared.unsent()).toBeFalse();
      });

      it('outra pessoa apaga muitas: somem juntas, com uma gravação e um aviso só; a edição que não subiu fica guardada', async () => {
        const ana = person('ana');
        for (let i = 0; i < 20; i++) ana.store.add(note(`nota-${i}`, `t ${i}`));
        TestBed.tick();
        for (let i = 0; i < 20; i++) await ana.shared.share(ana.store.get(`nota-${i}`)!, [{ codigo: USERS['bia'].codigo, papel: 'editor' }]);
        const bia = person('bia');
        await sync(bia);
        bia.edit('nota-3', { text: 'quase perdi' });
        await ana.shared.remove({ apagar: Array.from({ length: 19 }, (_, i) => `nota-${i}`) }).sent;
        const write = spyOn(bia.data, 'setItem').and.callThrough();
        await bia.shared.sync();
        expect(write.calls.all().filter((c) => c.args[0] === KEY).length).toBeLessThanOrEqual(2);
        TestBed.tick();
        expect(bia.store.reviews().map((r) => r.id)).toEqual(['nota-19']);
        expect(bia.shared.notice()).toEqual(jasmine.objectContaining({ tipo: 'saiu', n: 19 }));
        expect(bia.store.versions().some((v) => v.ficha.text === 'quase perdi')).toBeTrue();
      });

      it('outra aba grava enquanto um lote sobe: as edições não sobem de novo iguais', async () => {
        const { ana } = await sharedNote();
        ana.store.add(note('nota-2', 'outra'));
        TestBed.tick();
        await ana.shared.share(ana.store.get('nota-2')!, []);
        ana.edit('nota-1', { text: 'um' });
        ana.edit('nota-2', { text: 'dois' });
        const real = cloud.handle.bind(cloud);
        spyOn(cloud, 'handle').and.callFake(async (url: string, init?: RequestInit) => {
          const res = await real(url, init);
          if (url.endsWith('/lote')) hear(ana, ana.data.map.get(KEY) ?? null);
          return res;
        });
        cloud.puts = 0;
        await sync(ana);
        expect(cloud.puts).toBe(2);
        expect(ana.shared.unsent()).toBeFalse();
      });

      it('duas pessoas apagam e editam em massa ao mesmo tempo: quem apagou leva, e a edição da outra fica guardada', async () => {
        const ana = person('ana');
        for (let i = 0; i < 6; i++) ana.store.add(note(`nota-${i}`, `t ${i}`));
        TestBed.tick();
        for (let i = 0; i < 6; i++) await ana.shared.share(ana.store.get(`nota-${i}`)!, [{ codigo: USERS['bia'].codigo, papel: 'editor' }]);
        const bia = person('bia');
        await sync(bia);
        for (let i = 0; i < 6; i++) bia.edit(`nota-${i}`, { text: `da Bia ${i}` });
        await Promise.all([bia.shared.sync(), ana.shared.remove({ apagar: ['nota-0', 'nota-1', 'nota-2'] }).sent]);
        await sync(ana, bia);
        expect([...cloud.notes.keys()].sort()).toEqual(['nota-3', 'nota-4', 'nota-5']);
        for (const p of [ana, bia]) {
          expect(p.store.reviews().map((r) => r.id).sort()).toEqual(['nota-3', 'nota-4', 'nota-5']);
          for (const i of [3, 4, 5]) expect(p.text(`nota-${i}`)).toBe(`da Bia ${i}`);
        }
        expect(ana.shared.unsent() || bia.shared.unsent()).toBeFalse();
      });
    });

    it('apagada daqui enquanto subia para a nuvem: não volta, e sai de lá também', async () => {
      const ana = person('ana');
      ana.store.add(note('nota-9', 'subindo'));
      TestBed.tick();
      const going = ana.shared.share(ana.store.get('nota-9')!, []);
      ana.store.remove('nota-9');
      await going;
      TestBed.tick();
      await sync(ana);
      expect(ana.store.get('nota-9')).toBeUndefined();
      expect(cloud.notes.has('nota-9')).toBeFalse();
    });

    it('a resposta atrasada de uma edição não traz de volta a que foi apagada no meio', async () => {
      const { ana, bia } = await sharedNote();
      bia.edit('nota-1', { text: 'da Bia' });
      await sync(bia);
      ana.edit('nota-1', { text: 'da Ana' });
      const real = cloud.handle.bind(cloud);
      spyOn(cloud, 'handle').and.callFake(async (url: string, init?: RequestInit) => {
        const res = await real(url, init);
        if (init?.method === 'PUT' && res.status === 409) await ana.shared.remove({ apagar: ['nota-1'] }).sent;
        return res;
      });
      // (a conferida não sabe da edição da Bia: a subida é que descobre)
      const list = spyOn(ana.shared as unknown as { pull(): Promise<void> }, 'pull').and.resolveTo();
      await ana.shared.sync();
      expect(list).toHaveBeenCalled();
      TestBed.tick();
      expect(ana.store.get('nota-1')).toBeUndefined();
      expect(ana.shared.get('nota-1')).toBeUndefined();
    });

    it('a volta a comum com uma conferida no meio não engole a anotação (nem noutra aba)', async () => {
      const ana = person('ana');
      ana.store.add(note('nota-5', 'minha'));
      TestBed.tick();
      await ana.shared.share(ana.store.get('nota-5')!, []);
      TestBed.tick();
      cloud.notes.get('nota-5')!.versao++;
      const real = cloud.handle.bind(cloud);
      let done = false;
      spyOn(cloud, 'handle').and.callFake(async (url: string, init?: RequestInit) => {
        const res = await real(url, init);
        if (url.includes('/detalhes') && !done) {
          done = true;
          await ana.shared.unshareMany(['nota-5']);
        }
        return res;
      });
      await ana.shared.sync();
      TestBed.tick();
      await sync(ana);
      expect(ana.store.get('nota-5')?.text).toBe('minha');
      expect(ana.store.sharedIds().has('nota-5')).toBeFalse();
      expect(cloud.notes.has('nota-5')).toBeFalse();
      expect(cloud.removals).toEqual([['nota-5']]);
    });

    it('várias mudanças num `batch` avisam e gravam uma vez só', async () => {
      const { ana } = await sharedNote();
      const write = spyOn(ana.data, 'setItem').and.callThrough();
      ana.shared.batch(() => {
        for (let i = 0; i < 5; i++) ana.shared.save({ ...ana.store.get('nota-1')!, text: `versão ${i}`, updatedAt: new Date(Date.now() + i).toISOString() });
        expect(ana.shared.get('nota-1')?.local?.text).toBe('versão 4');
      });
      expect(write.calls.count()).toBe(1);
      TestBed.tick();
      expect(ana.text('nota-1')).toBe('versão 4');
    });

    it('o remover do mural não apaga uma compartilhada (sai pela nuvem)', async () => {
      const { bia } = await sharedNote();
      expect(bia.store.remove('nota-1')).toBeUndefined();
      expect(bia.store.get('nota-1')).toBeDefined();
    });
  });

  describe('com o mural de sempre', () => {
    it('outro aparelho da dona com a cópia solta: passa a ser a compartilhada (a mais nova e diferente fica guardada)', async () => {
      const { ana } = await sharedNote('original');
      // o celular da dona ainda tinha a anotação solta, mexida depois sem rede
      const phone = person('ana');
      later();
      phone.store.add(note('nota-1', 'mexida no celular', { updatedAt: new Date().toISOString() }));
      TestBed.tick();
      await sync(phone);
      expect(phone.shared.role('nota-1')).toBe('dono');
      expect(phone.text('nota-1')).toBe('original');
      expect(phone.store.snapshot().notas).toEqual([]);
      expect(phone.store.versions().some((v) => v.ficha.text === 'mexida no celular')).toBeTrue();
      void ana;
    });

    it('uma anotação daqui com o id de uma compartilhada de outra pessoa ganha outro id (as duas ficam)', async () => {
      const { bia } = await sharedNote('da Ana');
      const outra = person('bia');
      outra.store.add(note('nota-1', 'da Bia, de um backup antigo'));
      TestBed.tick();
      await sync(outra);
      expect(outra.text('nota-1')).toBe('da Ana');
      expect(outra.store.reviews().some((r) => r.id !== 'nota-1' && r.text === 'da Bia, de um backup antigo')).toBeTrue();
      void bia;
    });

    it('a daqui igual à compartilhada de outra pessoa é a mesma anotação: entra no lugar dela, sem uma cópia', async () => {
      await sharedNote('da Ana');
      const outra = person('bia');
      outra.store.add(note('nota-1', 'da Ana'));
      TestBed.tick();
      await sync(outra);
      expect(outra.store.reviews().filter((r) => r.text === 'da Ana').map((r) => r.id)).toEqual(['nota-1']);
    });

    it('a anotação que a editora sobe no grupo de outra pessoa continua uma só (não ganha outro id nem sobe de novo, sem fim)', async () => {
      // o caso de 17/nov: a Bruna (editora) pôs uma anotação no grupo do dono, e ela se copiava sem parar no mural dele
      cloud.group('gJapones001', 'ana', { bia: 'editor' });
      const bia = person('bia');
      bia.shared.groupNames.set(new Map([['gJapones001', 'Japones']]));
      bia.store.add(note('nota-g', '何 + の', { category: 'Japones' }));
      TestBed.tick();
      await bia.shared.share(bia.store.get('nota-g')!, [], 'gJapones001');
      TestBed.tick();
      await sync(bia);
      expect(cloud.notes.get('nota-g')?.dono).toBe(USERS['ana'].id);
      expect(bia.shared.role('nota-g')).toBe('editor');
      // a daqui é a mesma da nuvem: nenhuma cópia com outro id
      expect(bia.store.reviews().filter((r) => r.text === '何 + の').map((r) => r.id)).toEqual(['nota-g']);
      expect(cloud.notes.size).toBe(1);
    });

    it('a que saiu do grupo e ficou sem ninguém volta a ser uma anotação comum da dona na conferida (a volta que falhou na hora)', async () => {
      cloud.group('gJapones001', 'ana', { bia: 'editor' });
      const ana = person('ana');
      ana.shared.groupNames.set(new Map([['gJapones001', 'Japones']]));
      const bia = person('bia');
      bia.shared.groupNames.set(new Map([['gJapones001', 'Japones']]));
      bia.store.add(note('nota-g', 'da Bia', { category: 'Japones' }));
      TestBed.tick();
      await bia.shared.share(bia.store.get('nota-g')!, [], 'gJapones001');
      await sync(ana);
      expect(ana.shared.get('nota-g')?.grupo).toBe('gJapones001');
      // a dona a tirou do grupo em outro aparelho, e a volta a comum não chegou à nuvem (sem rede, a aba fechou)
      const fake = cloud.notes.get('nota-g')!;
      delete fake.grupo;
      fake.membros.clear();
      fake.versao++;
      await sync(ana);
      expect(ana.shared.get('nota-g')).toBeUndefined();
      expect(ana.store.get('nota-g')?.text).toBe('da Bia');
      expect(cloud.notes.has('nota-g')).toBeFalse();
    });

    it('juntar um backup não troca nem apaga a compartilhada (uma versão diferente e mais nova fica guardada)', async () => {
      const { bia } = await sharedNote('compartilhada');
      later();
      const backup = {
        app: 'meu-mural',
        version: 2,
        reviews: [],
        notas: [sharedContent(note('nota-1', 'do backup', { updatedAt: new Date().toISOString() }))],
        drafts: [],
        wishes: [],
        deleted: { reviews: { 'nota-1': new Date().toISOString() }, drafts: {}, wishes: {} },
      };
      bia.store.importJson(JSON.stringify(backup), 'merge');
      TestBed.tick();
      expect(bia.text('nota-1')).toBe('compartilhada');
      expect(bia.store.versions().some((v) => v.ficha.text === 'do backup')).toBeTrue();
      bia.store.importJson(JSON.stringify(backup), 'replace');
      TestBed.tick();
      expect(bia.text('nota-1')).toBe('compartilhada');
    });

    it('sair da conta esconde as compartilhadas (elas ficam guardadas para quando voltar)', async () => {
      const { bia } = await sharedNote();
      bia.account.forget();
      TestBed.tick();
      expect(bia.store.get('nota-1')).toBeUndefined();
      expect(bia.data.map.get('meu-mural:compartilhadas:v1')).toContain('nota-1');
    });
  });

  describe('o mural que os outros veem', () => {
    it('a privada não vai no mural público de ninguém (nem o título, nem a lista das fichas à mostra)', async () => {
      const { ana, bia } = await sharedNote('a', { private: true });
      await ana.mural.syncNow();
      await bia.mural.syncNow();
      for (const id of [USERS['ana'].id, USERS['bia'].id]) {
        const m = cloud.murals.get(id)!;
        expect(m.publico.notas).toEqual([]);
        expect(m.fichas).not.toContain('nota-1');
      }
    });

    it('a pública aparece no mural de todos que estão nela; no dos outros, dizendo de quem é, e só a dona avisa quem segue', async () => {
      const { ana, bia } = await sharedNote('a', { private: undefined, publishedAt: undefined });
      later();
      await ana.mural.syncNow();
      await bia.mural.syncNow();
      const delas = cloud.murals.get(USERS['ana'].id)!;
      const dela = cloud.murals.get(USERS['bia'].id)!;
      expect(delas.publico.notas.map((n) => n['id'])).toEqual(['nota-1']);
      expect(delas.publico.notas[0]['sharedBy']).toBeUndefined();
      expect(dela.publico.notas[0]['sharedBy']).toEqual({ codigo: USERS['ana'].codigo, nome: 'Ana' });
      expect(dela.fichas).toContain('nota-1');
      expect(delas.novas.map((n) => n.ref)).toContain('nota-1');
      expect(dela.novas.map((n) => n.ref)).not.toContain('nota-1');
    });

    it('um "de quem é" (sharedBy) dentro do conteúdo da nuvem não faz a da dona parecer de outra pessoa no mural público dela', async () => {
      const { ana, bia } = await sharedNote('a', { private: undefined, publishedAt: undefined });
      // uma gravação com o campo, guardada na nuvem antes de ela o tirar (ou por um site que o manda)
      later();
      const n = cloud.notes.get('nota-1')!;
      n.dados = { ...n.dados, text: 'b', updatedAt: new Date().toISOString(), sharedBy: { codigo: USERS['cris'].codigo, nome: 'Cris' } };
      n.rev++;
      n.versao++;
      // logo depois de chegar (antes de outra conferida reler o que ficou guardado)
      for (const p of [ana, bia]) {
        await p.shared.sync();
        TestBed.tick();
        expect(p.store.get('nota-1')!.sharedBy).toBeUndefined();
        await p.mural.syncNow();
      }
      expect(cloud.murals.get(USERS['ana'].id)!.publico.notas[0]['sharedBy']).toBeUndefined();
      expect(cloud.murals.get(USERS['bia'].id)!.publico.notas[0]['sharedBy']).toEqual({ codigo: USERS['ana'].codigo, nome: 'Ana' });
    });

    it('tornar privada pede um envio novo do mural, e ela sai do público', async () => {
      const { ana } = await sharedNote('a', { private: undefined });
      await ana.mural.syncNow();
      expect(cloud.murals.get(USERS['ana'].id)!.publico.notas.length).toBe(1);
      ana.edit('nota-1', { private: true });
      await ana.mural.syncNow();
      expect(cloud.murals.get(USERS['ana'].id)!.publico.notas).toEqual([]);
    });
  });

  describe('mais cenários de sincronização', () => {
    it('a mesma pessoa em dois aparelhos: o celular sem rede e o computador mexem em linhas diferentes, e tudo junta', async () => {
      const { ana, bia } = await sharedNote('um\ndois\ntrês');
      const phone = person('bia');
      await sync(phone);
      expect(phone.text('nota-1')).toBe('um\ndois\ntrês');
      cloud.offline = true;
      phone.edit('nota-1', { text: 'UM\ndois\ntrês' });
      await sync(phone);
      cloud.offline = false;
      bia.edit('nota-1', { text: 'um\ndois\nTRÊS' });
      await sync(bia);
      await sync(phone, bia, ana);
      for (const p of [ana, bia, phone]) expect(p.text('nota-1')).toBe('UM\ndois\nTRÊS');
      expect(bia.shared.conflicts()).toEqual([]);
    });

    it('três pessoas escrevendo ao mesmo tempo em linhas diferentes: as três mudanças ficam para todas', async () => {
      const { ana, bia, cris } = await sharedNote('um\ndois\ntrês');
      await ana.shared.setRole('nota-1', USERS['cris'].codigo, 'editor');
      await sync(cris);
      ana.edit('nota-1', { text: 'UM\ndois\ntrês' });
      bia.edit('nota-1', { text: 'um\nDOIS\ntrês' });
      cris.edit('nota-1', { text: 'um\ndois\nTRÊS\nquatro' });
      await sync(cris, bia, ana);
      for (const p of [ana, bia, cris]) {
        expect(p.text('nota-1')).toBe('UM\nDOIS\nTRÊS\nquatro');
        expect(p.shared.conflicts()).toEqual([]);
      }
    });

    it('sem rede, a mesma linha mudada pelas duas: ao voltar, conflito; a escolha da Bia vale para todas', async () => {
      const { ana, bia } = await sharedNote('O gato preto.');
      cloud.offline = true;
      bia.edit('nota-1', { text: 'O gato cinza.' });
      await sync(bia);
      cloud.offline = false;
      ana.edit('nota-1', { text: 'O gato branco.' });
      await sync(ana);
      await sync(bia, ana);
      expect(bia.shared.conflicts().length).toBe(1);
      later();
      bia.shared.resolve('nota-1', bia.shared.conflicts()[0].conflito!.b);
      TestBed.tick();
      await sync(bia, ana);
      for (const p of [ana, bia]) {
        expect(p.text('nota-1')).toBe('O gato cinza.');
        expect(p.shared.conflicts()).toEqual([]);
      }
    });

    it('escolher uma versão do conflito não desfaz o que alguém escreveu depois dele', async () => {
      const { ana, bia, cris } = await sharedNote('O gato preto.\n\nlista:');
      await ana.shared.setRole('nota-1', USERS['cris'].codigo, 'editor');
      await sync(cris);
      ana.edit('nota-1', { text: 'O gato branco.\n\nlista:' });
      bia.edit('nota-1', { text: 'O gato cinza.\n\nlista:' });
      await sync(ana, bia, ana, cris);
      expect(cris.shared.conflicts().length).toBe(1);
      // depois do conflito, a Cris acrescenta uma linha (sem escolher nada)
      cris.edit('nota-1', { text: `${cris.text('nota-1')}\n- leite` });
      await sync(cris, ana);
      expect(ana.shared.conflicts().length).toBe(1);
      later();
      ana.shared.resolve('nota-1', ana.shared.conflicts()[0].conflito!.b);
      TestBed.tick();
      await sync(ana, bia, cris);
      for (const p of [ana, bia, cris]) {
        expect(p.text('nota-1')).toBe('O gato cinza.\n\nlista:\n- leite');
        expect(p.shared.conflicts()).toEqual([]);
      }
    });

    it('escolher a versão que já estava valendo também guarda o que veio depois', async () => {
      const { ana, bia } = await sharedNote('O gato preto.\nfim');
      ana.edit('nota-1', { text: 'O gato branco.\nfim' });
      bia.edit('nota-1', { text: 'O gato cinza.\nfim' });
      await sync(ana, bia, ana);
      bia.edit('nota-1', { text: 'O gato branco.\nFIM' });
      await sync(bia, ana);
      later();
      ana.shared.resolve('nota-1', ana.shared.conflicts()[0].conflito!.a);
      TestBed.tick();
      await sync(ana, bia);
      for (const p of [ana, bia]) expect(p.text('nota-1')).toBe('O gato branco.\nFIM');
    });

    it('escolher sem rede enquanto a outra escreve em outra linha: ao voltar, a escolha e a linha nova ficam', async () => {
      const { ana, bia } = await sharedNote('O gato preto.\nfim');
      ana.edit('nota-1', { text: 'O gato branco.\nfim' });
      bia.edit('nota-1', { text: 'O gato cinza.\nfim' });
      await sync(ana, bia, ana);
      cloud.offline = true;
      later();
      bia.shared.resolve('nota-1', bia.shared.conflicts()[0].conflito!.b);
      TestBed.tick();
      await sync(bia);
      cloud.offline = false;
      ana.edit('nota-1', { text: 'O gato branco.\nfim\nnovo' });
      await sync(ana);
      await sync(bia, ana);
      for (const p of [ana, bia]) {
        expect(p.text('nota-1')).toBe('O gato cinza.\nfim\nnovo');
        expect(p.shared.conflicts()).toEqual([]);
      }
    });

    it('a editora escolhe a versão da gestora (privada) depois de a dona mudar o título: a escolha entra sem a nuvem recusar', async () => {
      const { ana, bia, cris } = await sharedNote('O gato preto.', { category: 'Casa' });
      await ana.shared.setRole('nota-1', USERS['cris'].codigo, 'gestor');
      await sync(cris);
      ana.edit('nota-1', { text: 'O gato branco.', quiet: true });
      cris.edit('nota-1', { text: 'O gato cinza.', private: true });
      await sync(ana, cris, ana, bia);
      expect(bia.shared.conflicts().length).toBe(1);
      ana.edit('nota-1', { game: { ...ana.store.get('nota-1')!.game, name: 'Bichos' } });
      await sync(ana, bia);
      later();
      const c = bia.shared.conflicts()[0].conflito!;
      bia.shared.resolve('nota-1', c.b.private ? c.b : c.a);
      TestBed.tick();
      await sync(bia, ana, cris);
      for (const p of [ana, bia, cris]) {
        expect(p.shared.conflicts()).toEqual([]);
        expect(p.text('nota-1')).toBe('O gato cinza.');
        expect(p.store.get('nota-1')!.private).toBeTrue();
        expect(p.store.get('nota-1')!.game.name).toBe('Bichos');
      }
      // e cada uma continua no próprio grupo
      expect(ana.store.get('nota-1')!.category).toBe('Casa');
      expect(bia.store.get('nota-1')!.category).toBeUndefined();
      expect(bia.store.versions().length).toBe(0);
    });

    it('sair com uma edição que ainda não subiu: a edição fica guardada', async () => {
      const { ana, bia } = await sharedNote();
      cloud.offline = true;
      bia.edit('nota-1', { text: 'ia mandar depois' });
      cloud.offline = false;
      await bia.shared.leave('nota-1');
      TestBed.tick();
      expect(bia.store.get('nota-1')).toBeUndefined();
      expect(bia.store.versions().some((v) => v.ficha.text === 'ia mandar depois')).toBeTrue();
      await sync(ana);
      expect(ana.text('nota-1')).toBe('arroz\nfeijão');
    });

    it('tirada pela dona enquanto escrevia sem rede: a edição fica guardada e ela fica sabendo', async () => {
      const { ana, bia } = await sharedNote();
      cloud.offline = true;
      bia.edit('nota-1', { text: 'escrevendo no avião' });
      cloud.offline = false;
      await ana.shared.removeMember('nota-1', USERS['bia'].codigo);
      await sync(bia);
      expect(bia.store.get('nota-1')).toBeUndefined();
      expect(bia.shared.notice()?.tipo).toBe('saiu');
      expect(bia.store.versions().some((v) => v.ficha.text === 'escrevendo no avião')).toBeTrue();
    });

    it('saiu e foi posta de novo: a anotação volta como está agora', async () => {
      const { ana, bia } = await sharedNote();
      await bia.shared.leave('nota-1');
      ana.edit('nota-1', { text: 'mudou enquanto ela estava fora' });
      await sync(ana);
      await ana.shared.setRole('nota-1', USERS['bia'].codigo, 'editor');
      await sync(bia);
      expect(bia.text('nota-1')).toBe('mudou enquanto ela estava fora');
      expect(bia.shared.role('nota-1')).toBe('editor');
    });

    it('a dona muda o grupo enquanto a editora escreve: o texto junta, e o grupo de cada uma fica o dela', async () => {
      const { ana, bia } = await sharedNote('um', { category: 'Casa' });
      ana.edit('nota-1', { category: 'Mercado' });
      bia.edit('nota-1', { text: 'um\ndois' });
      await sync(ana, bia, ana);
      for (const p of [ana, bia]) expect(p.text('nota-1')).toBe('um\ndois');
      expect(ana.store.get('nota-1')!.category).toBe('Mercado');
      expect(bia.store.get('nota-1')!.category).toBeUndefined();
      bia.edit('nota-1', { text: 'um\ndois\ntrês', category: 'Casa' });
      await sync(bia, ana);
      expect(ana.store.get('nota-1')!.category).toBe('Mercado');
      expect(bia.store.get('nota-1')!.category).toBe('Casa');
      expect(ana.text('nota-1')).toBe('um\ndois\ntrês');
    });

    it('a dona e a gestora mexem nas tags ao mesmo tempo: cada uma fica com as suas, e nada brigou', async () => {
      const { ana, bia } = await sharedNote('a', { tags: ['mercado', 'semana'] });
      await ana.shared.setRole('nota-1', USERS['bia'].codigo, 'gestor');
      await sync(bia);
      ana.edit('nota-1', { tags: ['mercado', 'semana', 'urgente'] });
      bia.edit('nota-1', { tags: ['mercado', 'feira'] });
      await sync(ana, bia, ana);
      expect(ana.store.get('nota-1')!.tags).toEqual(['mercado', 'semana', 'urgente']);
      expect(bia.store.get('nota-1')!.tags).toEqual(['mercado', 'feira']);
      expect(ana.shared.conflicts()).toEqual([]);
      expect(bia.shared.conflicts()).toEqual([]);
    });

    it('duas gravações seguidas da mesma pessoa (a nuvem pede para esperar 1 s): nada se perde, e sobe depois', async () => {
      const { ana, bia } = await sharedNote('um');
      cloud.strict = true;
      bia.edit('nota-1', { text: 'um\ndois' });
      await sync(bia);
      // logo em seguida (no mesmo segundo), outra edição
      const r = bia.store.get('nota-1')!;
      bia.store.update({ ...r, text: 'um\ndois\ntrês', updatedAt: new Date(Date.now() + 1).toISOString() });
      TestBed.tick();
      await bia.shared.sync();
      expect(bia.text('nota-1')).toBe('um\ndois\ntrês');
      later();
      await sync(bia, ana);
      expect(ana.text('nota-1')).toBe('um\ndois\ntrês');
    });

    it('fixar uma compartilhada num aparelho fixa nos outros aparelhos da mesma pessoa (e só nos dela)', async () => {
      const { ana, bia } = await sharedNote();
      await bia.mural.syncNow();
      const phone = person('bia');
      later();
      bia.store.update(withPin(bia.store.get('nota-1')!, true, new Date().toISOString()));
      TestBed.tick();
      await bia.mural.syncNow();
      // no celular, a anotação chega depois do mural (ou antes): fica fixada do mesmo jeito
      await phone.mural.syncNow();
      await sync(phone);
      expect(phone.store.get('nota-1')?.noteRank).toBe('fixada');
      expect(ana.store.get('nota-1')?.noteRank).toBeUndefined();
      // soltar no celular solta no computador
      later();
      phone.store.update(withPin(phone.store.get('nota-1')!, false, new Date().toISOString()));
      TestBed.tick();
      await phone.mural.syncNow();
      await bia.mural.syncNow();
      TestBed.tick();
      expect(bia.store.get('nota-1')?.noteRank).toBeUndefined();
      // nada disso foi para a anotação na nuvem
      expect(cloud.notes.get('nota-1')!.dados['noteRank']).toBeUndefined();
    });

    it('o lugar escolhido em outro aparelho vale para a compartilhada que chega depois', async () => {
      const { bia } = await sharedNote();
      later();
      bia.store.update(withPin(bia.store.get('nota-1')!, true, new Date().toISOString()));
      TestBed.tick();
      await bia.mural.syncNow();
      const phone = person('bia');
      await phone.mural.syncNow();
      expect(phone.store.get('nota-1')).toBeUndefined();
      await sync(phone);
      expect(phone.store.get('nota-1')?.noteRank).toBe('fixada');
      // o celular manda uma vez (a compartilhada pública passa a ir no mural público dele); depois, nada
      await phone.mural.syncNow();
      await bia.mural.syncNow();
      const before = [...cloud.privados.values()].map((x) => x.rev).join();
      await phone.mural.syncNow();
      await bia.mural.syncNow();
      expect([...cloud.privados.values()].map((x) => x.rev).join()).toBe(before);
    });

    it('a dona apaga para todos com a leitora tendo fixado: some, e ela fica sabendo', async () => {
      const { ana, cris } = await sharedNote();
      later();
      cris.store.update(withPin(cris.store.get('nota-1')!, true, new Date().toISOString()));
      TestBed.tick();
      await ana.shared.deleteForAll('nota-1');
      await sync(cris);
      expect(cris.store.get('nota-1')).toBeUndefined();
      expect(cris.shared.notice()?.tipo).toBe('saiu');
    });

    describe('no Kanban', () => {
      it('a editora leva a compartilhada para Feito: ela finaliza para todas', async () => {
        const { ana, bia } = await sharedNote('a', { category: 'Casa' });
        // a recebida chega sem grupo (e sem quadro): a editora a põe num grupo dela
        bia.edit('nota-1', { category: 'Mercado' });
        TestBed.tick();
        const board = bia.kanban.boardFor('Mercado');
        bia.actions.move(board.id, 'nota-1', board.columns[2].id);
        TestBed.tick();
        expect(isDone(bia.store.get('nota-1')!)).toBeTrue();
        await sync(bia, ana);
        expect(isDone(ana.store.get('nota-1')!)).toBeTrue();
      });

      it('a leitora leva a compartilhada para Feito: o quadro é dela, mas a anotação não finaliza (e o bilhete não diz que finalizou)', async () => {
        const { ana, cris } = await sharedNote('a', { category: 'Casa' });
        cris.edit('nota-1', { category: 'Mercado' });
        TestBed.tick();
        const board = cris.kanban.boardFor('Mercado');
        spyOn(cris.toasts, 'show').and.callThrough();
        cris.actions.move(board.id, 'nota-1', board.columns[2].id);
        TestBed.tick();
        expect(cris.kanban.boardFor('Mercado').cards.map((c) => c.note)).toEqual(['nota-1']);
        expect(isDone(cris.store.get('nota-1')!)).toBeFalse();
        expect(cris.toasts.show).not.toHaveBeenCalled();
        await sync(cris, ana);
        expect(isDone(ana.store.get('nota-1')!)).toBeFalse();
      });

      it('a dona muda o grupo: a anotação continua no quadro da leitora', async () => {
        const { ana, cris } = await sharedNote('a', { category: 'Casa' });
        cris.edit('nota-1', { category: 'Mercado' });
        TestBed.tick();
        const board = cris.kanban.boardFor('Mercado');
        cris.actions.move(board.id, 'nota-1', board.columns[0].id);
        ana.edit('nota-1', { category: 'Trabalho' });
        await sync(ana, cris);
        expect(cris.kanban.live(cris.kanban.boardFor('Mercado')).map((c) => c.note)).toEqual(['nota-1']);
        expect(cris.store.get('nota-1')!.category).toBe('Mercado');
      });

      it('a leitora leva a compartilhada para o próprio grupo: ela vai para o quadro dele, e nada sobe', async () => {
        const { ana, cris } = await sharedNote('a', { category: 'Casa' });
        cris.edit('nota-1', { category: 'Mercado', subject: 'Feira', tags: ['sábado'] });
        await sync(cris, ana);
        expect(cris.store.get('nota-1')).toEqual(jasmine.objectContaining({ category: 'Mercado', subject: 'Feira', tags: ['sábado'] }));
        expect(ana.store.get('nota-1')!.category).toBe('Casa');
        expect(cloud.notes.get('nota-1')!.rev).toBe(1);
        const board = cris.kanban.boardFor('Mercado');
        cris.actions.move(board.id, 'nota-1', board.columns[0].id);
        TestBed.tick();
        expect(cris.kanban.live(cris.kanban.boardFor('Mercado')).map((c) => c.note)).toEqual(['nota-1']);
      });
    });
  });

  describe('a pasta num grupo compartilhado (PLANO-CONSERTO-GRUPOS.md, rodada 1)', () => {
    const GRUPO = 'gEstudos00001';
    /** Ana compartilha o grupo Estudos com Bia (gestora): a anotação dela, na pasta e com uma tag, sobe para ele. */
    async function groupNote(extra: Record<string, unknown> = {}) {
      const ana = person('ana');
      const bia = person('bia');
      ana.shared.groupNames.set(new Map([[GRUPO, 'Estudos']]));
      ana.store.add(note('nota-1', 'あ', { category: 'Estudos', folder: 'a1simbolos01', tags: ['Kana'], ...extra }));
      TestBed.tick();
      await ana.shared.share(ana.store.get('nota-1')!, [], GRUPO);
      TestBed.tick();
      // a Bia entra pelo grupo (aqui, pela própria anotação: a nuvem de mentira não tem grupos)
      const fake = cloud.notes.get('nota-1')!;
      fake.membros.set(USERS['bia'].id, 'gestor');
      fake.versao++;
      bia.shared.groupNames.set(new Map([[GRUPO, 'Estudos · Ana']]));
      await sync(ana, bia);
      return { ana, bia, fake };
    }

    it('a anotação continua na pasta depois de ir para o grupo, no mural da dona e no de quem está nele', async () => {
      const { ana, bia, fake } = await groupNote();
      expect(ana.store.get('nota-1')?.folder).toBe('a1simbolos01');
      expect(ana.store.get('nota-1')?.category).toBe('Estudos');
      expect(bia.store.get('nota-1')?.folder).toBe('a1simbolos01');
      expect(fake.dados['folder']).toBe('a1simbolos01');
      expect(fake.dados['tags']).toEqual(['Kana']);
    });

    it('pôr uma tag (gravando a anotação como o mural a mostra) não tira a pasta, nem aqui nem na nuvem', async () => {
      const { ana, bia, fake } = await groupNote();
      ana.edit('nota-1', { tags: ['Kana', 'Estudo'] });
      await sync(ana, bia);
      expect(fake.dados['folder']).toBe('a1simbolos01');
      expect(fake.dados['tags']).toEqual(['Kana', 'Estudo']);
      expect(bia.store.get('nota-1')?.folder).toBe('a1simbolos01');
      expect(bia.store.get('nota-1')?.tags).toEqual(['Kana', 'Estudo']);
    });

    it('quem está no grupo escreve e a pasta fica para todos (o que a Bruna gravava tirava a pasta)', async () => {
      const { ana, bia, fake } = await groupNote();
      bia.edit('nota-1', { text: 'あ (a)' });
      await sync(bia, ana);
      expect(fake.dados['text']).toBe('あ (a)');
      expect(fake.dados['folder']).toBe('a1simbolos01');
      expect(ana.store.get('nota-1')?.folder).toBe('a1simbolos01');
      // e ninguém ganhou conflito com isso
      expect(fake.conflito).toBeNull();
    });

    it('guardar na pasta (ou tirar dela) numa de grupo vale e chega para todos', async () => {
      const { ana, bia, fake } = await groupNote();
      ana.edit('nota-1', { folder: 'a1termos0001' });
      await sync(ana, bia);
      expect(ana.store.get('nota-1')?.folder).toBe('a1termos0001');
      expect(fake.dados['folder']).toBe('a1termos0001');
      expect(bia.store.get('nota-1')?.folder).toBe('a1termos0001');
    });

    it('sair do grupo (parar de compartilhar) mantém o grupo, a pasta e as tags no mural da dona', async () => {
      const { ana, fake } = await groupNote();
      ana.shared.placeInGroup(['nota-1'], 'Estudos');
      // como a nuvem faz (DELETE /v1/grupos/:id): só o grupo sai; o conteúdo continua com a pasta e as tags
      delete fake.grupo;
      fake.versao++;
      await sync(ana);
      const r = ana.store.get('nota-1')!;
      expect(ana.shared.get('nota-1')?.grupo).toBeNull();
      expect([r.category, r.folder, r.tags]).toEqual(['Estudos', 'a1simbolos01', ['Kana']]);
    });

    it('a compartilhada solta que entra no grupo leva a pasta e as tags dela para o grupo', async () => {
      const ana = person('ana');
      ana.shared.groupNames.set(new Map([[GRUPO, 'Estudos']]));
      ana.store.add(note('nota-2', 'い', { category: 'Estudos', folder: 'a1simbolos01', tags: ['Kana'] }));
      TestBed.tick();
      await ana.shared.share(ana.store.get('nota-2')!, []);
      TestBed.tick();
      await ana.shared.moveToGroup('nota-2', GRUPO);
      TestBed.tick();
      await sync(ana);
      const fake = cloud.notes.get('nota-2')!;
      expect([fake.dados['folder'], fake.dados['tags']]).toEqual(['a1simbolos01', ['Kana']]);
      expect(ana.store.get('nota-2')?.folder).toBe('a1simbolos01');
    });

    it('tirar do grupo recusado pela nuvem não mexe no lugar da anotação', async () => {
      const { ana } = await groupNote();
      const before = ana.shared.places().get('nota-1');
      cloud.offline = true;
      await expectAsync(ana.shared.moveToGroup('nota-1', null)).toBeRejected();
      cloud.offline = false;
      expect(ana.shared.places().get('nota-1')).toEqual(before);
      expect(ana.shared.get('nota-1')?.grupo).toBe(GRUPO);
    });

    it('parar de compartilhar: a que ficou só com a dona volta a ser uma anotação comum dela, com grupo, pasta e tags', async () => {
      const { ana, bia, fake } = await groupNote();
      fake.membros.clear();
      ana.shared.placeInGroup(['nota-1'], 'Estudos');
      delete fake.grupo;
      fake.versao++;
      await sync(ana);
      expect(await ana.shared.unshare('nota-1')).toBeTrue();
      TestBed.tick();
      expect(cloud.notes.has('nota-1')).toBeFalse();
      expect(ana.shared.get('nota-1')).toBeUndefined();
      expect(ana.store.sharedIds().has('nota-1')).toBeFalse();
      const r = ana.store.get('nota-1')!;
      expect([r.category, r.folder, r.tags, r.text]).toEqual(['Estudos', 'a1simbolos01', ['Kana'], 'あ']);
      // e ela se apaga como qualquer outra, com o Desfazer
      expect(ana.store.remove('nota-1')).toBeDefined();
      await sync(bia);
      expect(bia.store.get('nota-1')).toBeUndefined();
    });

    it('sem rede, a que volta para o mural continua lá, e na próxima conferida não some nada', async () => {
      const { ana, fake } = await groupNote();
      fake.membros.clear();
      ana.shared.placeInGroup(['nota-1'], 'Estudos');
      delete fake.grupo;
      fake.versao++;
      await sync(ana);
      cloud.offline = true;
      expect(await ana.shared.unshare('nota-1')).toBeFalse();
      cloud.offline = false;
      TestBed.tick();
      await sync(ana);
      // a nuvem ainda tinha: ela volta a ser a compartilhada, com o mesmo texto e o mesmo lugar (o grupo também)
      const back = ana.store.get('nota-1')!;
      expect([back.text, back.category, back.folder, back.tags]).toEqual(['あ', 'Estudos', 'a1simbolos01', ['Kana']]);
    });

    it('outro aparelho da dona: a que voltou a ser comum chega antes de ela sair da lista das compartilhadas, e não some', async () => {
      const { ana, fake } = await groupNote();
      const phone = person('ana');
      phone.shared.groupNames.set(new Map([[GRUPO, 'Estudos']]));
      await sync(phone);
      expect(phone.shared.get('nota-1')?.grupo).toBe(GRUPO);
      // no computador: parou de compartilhar, ela voltou a ser comum (a nuvem a tirou)
      const own = { ...ana.store.get('nota-1')!, updatedAt: '2026-11-15T12:00:00.000Z' };
      cloud.notes.delete('nota-1');
      void fake;
      // o celular baixa o mural (com ela comum) antes da lista das compartilhadas: ela fica esperando
      phone.store.importJson(JSON.stringify({ app: 'meu-mural', version: 2, reviews: [], notas: [own] }), 'merge');
      TestBed.tick();
      expect(phone.shared.get('nota-1')).toBeDefined();
      await sync(phone);
      TestBed.tick();
      const r = phone.store.get('nota-1')!;
      expect(phone.store.sharedIds().has('nota-1')).toBeFalse();
      expect([r.text, r.category, r.folder]).toEqual(['あ', 'Estudos', 'a1simbolos01']);
      // e vai no mural deste aparelho (não some na próxima gravação)
      expect((phone.store.snapshot().notas ?? []).map((n) => (n as { id: string }).id)).toContain('nota-1');
    });

    it('apagar em massa leva também as compartilhadas: as suas saem para todos, e das dos outros você sai', async () => {
      const { ana, bia } = await groupNote();
      ana.store.add(note('nota-2', 'só minha'));
      bia.store.add(note('nota-3', 'da Bia'));
      TestBed.tick();
      await bia.shared.share(bia.store.get('nota-3')!, [{ codigo: USERS['ana'].codigo, papel: 'editor' }]);
      TestBed.tick();
      await sync(ana);
      expect(ana.bulk().plan(['nota-1', 'nota-2', 'nota-3'])).toEqual({ own: ['nota-2'], forAll: ['nota-1'], leave: ['nota-3'], held: [] });
      await ana.bulk().act(['nota-1', 'nota-2', 'nota-3'], 'apagar');
      TestBed.tick();
      expect(['nota-1', 'nota-2', 'nota-3'].map((id) => !!ana.store.get(id))).toEqual([false, false, false]);
      expect(cloud.notes.has('nota-1')).toBeFalse();
      // a da Bia continua com ela
      expect(cloud.notes.get('nota-3')?.membros.has(USERS['ana'].id)).toBeFalse();
      await sync(bia);
      expect(bia.store.get('nota-3')?.text).toBe('da Bia');
      expect(bia.store.get('nota-1')).toBeUndefined();
    });

    it('escolher uma versão num conflito vale o check dela: a aberta não fica finalizada (e some do mural) por causa da outra', async () => {
      const { ana, bia, fake } = await groupNote();
      fake.conflito = {
        a: { ...fake.dados, text: 'versão da Ana', doneAt: '2026-11-14' },
        b: { ...fake.dados, text: 'versão da Bia' },
        autorA: USERS['ana'].id,
        autorB: USERS['bia'].id,
        em: new Date().toISOString(),
      };
      fake.dados = { ...fake.dados, text: 'versão da Ana', doneAt: '2026-11-14' };
      fake.versao++;
      fake.rev++;
      await sync(bia);
      const c = bia.shared.get('nota-1')!.conflito!;
      bia.shared.resolve('nota-1', c.b);
      TestBed.tick();
      await sync(bia, ana);
      expect(fake.dados['text']).toBe('versão da Bia');
      expect(fake.dados['doneAt']).toBeUndefined();
      expect(ana.store.get('nota-1')?.doneAt).toBeUndefined();
      expect(ana.store.get('nota-1')?.folder).toBe('a1simbolos01');
    });

    it('tirar do grupo pela nuvem (moveToGroup null) leva a pasta e as tags para o lugar de quem tirou', async () => {
      const { ana } = await groupNote();
      await ana.shared.moveToGroup('nota-1', null);
      TestBed.tick();
      const r = ana.store.get('nota-1')!;
      expect([r.category, r.folder, r.tags]).toEqual(['Estudos', 'a1simbolos01', ['Kana']]);
    });
  });

  describe('o grupo, o assunto e as tags são de cada um', () => {
    it('quem recebe acha a anotação sem grupo (ela aparece na aba Compartilhadas do mural); a dona, no grupo dela', async () => {
      const { ana, bia, cris } = await sharedNote('a', { category: 'Casa', subject: 'Feira', tags: ['mercado'] });
      expect(ana.store.get('nota-1')).toEqual(jasmine.objectContaining({ category: 'Casa', subject: 'Feira', tags: ['mercado'] }));
      for (const p of [bia, cris]) {
        const r = p.store.get('nota-1')!;
        expect(r.category).toBeUndefined();
        expect(r.subject).toBeUndefined();
        expect(r.tags).toBeUndefined();
      }
      // nada vai para os ajustes (o grupo Compartilhadas de antes continua com o desenho de duas pessoas)
      expect(categoryIcon(SHARED_GROUP)).toBe(ICON.pessoas);
      for (const p of [ana, bia, cris]) expect(p.settings.categoryLooksAt()).toBe('');
    });

    it('o desenho que a pessoa já escolheu para Compartilhadas fica', async () => {
      const ana = person('ana');
      const bia = person('bia');
      bia.settings.setCategoryLook(SHARED_GROUP, { icon: 'coracao', color: 'rosa' });
      ana.store.add(note('nota-1', 'a'));
      TestBed.tick();
      await ana.shared.share(ana.store.get('nota-1')!, [{ codigo: USERS['bia'].codigo, papel: 'editor' }]);
      await sync(bia);
      expect(bia.store.get('nota-1')!.category).toBeUndefined();
      expect(bia.settings.categoryLook(SHARED_GROUP)).toEqual({ icon: 'coracao', color: 'rosa' });
      expect(categoryIcon(SHARED_GROUP, bia.settings.categoryLook(SHARED_GROUP))).toBe(ICON_CHOICE['coracao']);
    });

    it('o grupo, o assunto, as tags e a fixada nunca vão para a anotação na nuvem', async () => {
      const { ana, bia, cris } = await sharedNote('a', { category: 'Casa', subject: 'Feira', tags: ['mercado'] });
      bia.edit('nota-1', { text: 'b', category: 'Trabalho', tags: ['x'] });
      ana.edit('nota-1', { text: 'c', tags: ['y'], noteRank: 'fixada' });
      cris.edit('nota-1', { category: 'Leitura' });
      await sync(ana, bia, cris, ana);
      expect(cloud.leaks).toBe(0);
      expect(cloud.notes.get('nota-1')!.dados['text']).toBeDefined();
    });

    it('o grupo escolhido num aparelho vai para os outros aparelhos da mesma pessoa (e só para os dela)', async () => {
      const { ana, bia } = await sharedNote('a', { category: 'Casa' });
      await bia.mural.syncNow();
      const phone = person('bia');
      await phone.mural.syncNow();
      await sync(phone);
      expect(phone.store.get('nota-1')!.category).toBeUndefined();
      bia.edit('nota-1', { category: 'Trabalho', subject: 'Reunião', tags: ['daily'] });
      await bia.mural.syncNow();
      await phone.mural.syncNow();
      TestBed.tick();
      expect(phone.store.get('nota-1')).toEqual(jasmine.objectContaining({ category: 'Trabalho', subject: 'Reunião', tags: ['daily'] }));
      expect(ana.store.get('nota-1')!.category).toBe('Casa');
      // fixar no celular não desfaz o grupo
      later();
      phone.store.update(withPin(phone.store.get('nota-1')!, true, new Date().toISOString()));
      TestBed.tick();
      await phone.mural.syncNow();
      await bia.mural.syncNow();
      TestBed.tick();
      expect(bia.store.get('nota-1')).toEqual(jasmine.objectContaining({ category: 'Trabalho', noteRank: 'fixada' }));
    });

    it('a anotação guardada antes (com o grupo no conteúdo) fica onde estava, e o lugar vai para os outros aparelhos', async () => {
      const { bia } = await sharedNote('a', { category: 'Casa' });
      // como um aparelho de antes guardava: o grupo e as tags no conteúdo, e o lugar só com a fixada
      const raw = JSON.parse(bia.data.getItem('meu-mural:compartilhadas:v1')!);
      const [entry] = raw.contas['u-bia'];
      entry.base = { ...entry.base, category: 'Mercado', subject: 'Feira', tags: ['sábado'] };
      entry.pessoal = { noteRank: 'fixada' };
      raw.lugares = {};
      const data = new MemoryData();
      data.setItem('meu-mural:compartilhadas:v1', JSON.stringify(raw));
      const old = person('bia', data);
      expect(old.store.get('nota-1')).toEqual(jasmine.objectContaining({ category: 'Mercado', subject: 'Feira', tags: ['sábado'], noteRank: 'fixada' }));
      expect(old.shared.places().get('nota-1')?.p).toEqual(jasmine.objectContaining({ category: 'Mercado', org: true }));
      // e o conteúdo guardado de novo já vem sem eles
      const again = JSON.parse(data.getItem('meu-mural:compartilhadas:v1')!).contas['u-bia'][0];
      expect(again.base.category).toBeUndefined();
      expect(again.pessoal.org).toBeTrue();
    });

    it('um lugar de um site de antes (só a fixada) não tira a anotação do grupo', async () => {
      const { bia } = await sharedNote('a');
      bia.edit('nota-1', { category: 'Trabalho' });
      later();
      bia.shared.mergePlaces(new Map([['nota-1', { p: { noteRank: 'fixada' }, em: new Date().toISOString() }]]));
      TestBed.tick();
      expect(bia.store.get('nota-1')).toEqual(jasmine.objectContaining({ category: 'Trabalho', noteRank: 'fixada' }));
    });

    /** Como um aparelho de antes guardava a anotação: o grupo no conteúdo, e o lugar só com a fixada. */
    function oldDevice(from: MemoryData, account: string, category: string, keepPlaces = false): MemoryData {
      const raw = JSON.parse(from.getItem('meu-mural:compartilhadas:v1')!);
      const [entry] = raw.contas[account];
      entry.base = { ...entry.base, category };
      entry.pessoal = {};
      if (!keepPlaces) raw.lugares = {};
      const data = new MemoryData();
      data.setItem('meu-mural:compartilhadas:v1', JSON.stringify(raw));
      return data;
    }

    it('o aparelho fechado desde antes do grupo ser de cada um não desfaz, ao abrir, o grupo escolhido depois em outro', async () => {
      const ana = person('ana');
      ana.store.add(note('nota-1', 'a', { category: 'Pessoal' }));
      TestBed.tick();
      await ana.shared.share(ana.store.get('nota-1')!, [{ codigo: USERS['bia'].codigo, papel: 'editor' }]);
      TestBed.tick();
      // o celular parou aqui, com o site de antes: a anotação no grupo Pessoal
      const phoneData = oldDevice(ana.data, 'u-ana', 'Pessoal');
      // no computador, ela vai para Compras
      ana.edit('nota-1', { category: 'Compras' });
      await ana.mural.syncNow();
      // dias depois, o celular abre com o site novo
      later();
      const phone = person('ana', phoneData);
      await phone.mural.syncNow();
      TestBed.tick();
      expect(phone.store.get('nota-1')!.category).toBe('Compras');
      await ana.mural.syncNow();
      TestBed.tick();
      expect(ana.store.get('nota-1')!.category).toBe('Compras');
    });

    it('a anotação guardada antes não passa por cima do lugar mais novo guardado no mesmo aparelho', async () => {
      const { bia } = await sharedNote('a');
      bia.edit('nota-1', { category: 'Trabalho' });
      // uma aba com o site de antes, ainda aberta, gravou a anotação como gravava (com o grupo de antes)
      const again = person('bia', oldDevice(bia.data, 'u-bia', 'Casa', true));
      expect(again.store.get('nota-1')!.category).toBe('Trabalho');
      expect(again.shared.places().get('nota-1')!.p.category).toBe('Trabalho');
    });

    it('no aparelho novo de quem recebeu, a anotação que chega antes do mural fica sem grupo até o grupo escolhido chegar', async () => {
      const { bia } = await sharedNote('a', { category: 'Casa' });
      bia.edit('nota-1', { category: 'Trabalho' });
      await bia.mural.syncNow();
      later();
      const phone = person('bia');
      // as compartilhadas baixam antes do mural privado (onde está o grupo escolhido no computador)
      await sync(phone);
      expect(phone.store.get('nota-1')!.category).toBeUndefined();
      await phone.mural.syncNow();
      TestBed.tick();
      expect(phone.store.get('nota-1')!.category).toBe('Trabalho');
      await bia.mural.syncNow();
      TestBed.tick();
      expect(bia.store.get('nota-1')!.category).toBe('Trabalho');
    });

    it('a recebida que estava no grupo Compartilhadas (de antes da build 677) sai dele, e a dona continua no grupo dela', async () => {
      const { ana, bia } = await sharedNote('a', { category: 'Casa' });
      later();
      // um aparelho com o site de antes pôs a anotação em Compartilhadas (antes da build 677)
      bia.shared.mergePlaces(new Map([['nota-1', { p: { category: SHARED_GROUP, subject: 'Velho', org: true }, em: '2026-10-20T12:00:00.000Z' }]]));
      TestBed.tick();
      expect(bia.store.get('nota-1')!.category).toBeUndefined();
      expect(bia.store.get('nota-1')!.subject).toBeUndefined();
      expect(bia.shared.places().get('nota-1')!.p.category).toBeUndefined();
      // a dona que pôs a própria anotação num grupo chamado Compartilhadas fica nele
      ana.edit('nota-1', { category: SHARED_GROUP });
      await sync(ana);
      expect(ana.store.get('nota-1')!.category).toBe(SHARED_GROUP);
      // e quem a recebeu e a pôs nele depois da build 677 (escolheu) também
      bia.shared.mergePlaces(new Map([['nota-1', { p: { category: SHARED_GROUP, org: true }, em: '2026-11-02T12:00:00.000Z' }]]));
      TestBed.tick();
      expect(bia.store.get('nota-1')!.category).toBe(SHARED_GROUP);
    });

    it('o lugar de um site de antes (só a fixada) fica com o grupo guardado, e um aparelho novo acha a anotação nele', async () => {
      const { bia } = await sharedNote('a');
      bia.edit('nota-1', { category: 'Trabalho' });
      later();
      bia.shared.mergePlaces(new Map([['nota-1', { p: { noteRank: 'fixada' }, em: new Date().toISOString() }]]));
      TestBed.tick();
      expect(bia.shared.places().get('nota-1')!.p).toEqual(jasmine.objectContaining({ category: 'Trabalho', noteRank: 'fixada', org: true }));
      await bia.mural.syncNow();
      const phone = person('bia');
      await phone.mural.syncNow();
      await sync(phone);
      expect(phone.store.get('nota-1')).toEqual(jasmine.objectContaining({ category: 'Trabalho', noteRank: 'fixada' }));
    });

    it('as tags que a conversão dos quadros de antes põe numa compartilhada não desfazem o grupo escolhido depois em outro aparelho', async () => {
      const { bia } = await sharedNote('a');
      bia.edit('nota-1', { category: 'Casa' });
      await bia.mural.syncNow();
      later();
      // o celular parou aqui: a anotação em Casa
      const phoneData = new MemoryData();
      for (const [k, v] of bia.data.map) phoneData.setItem(k, v);
      bia.edit('nota-1', { category: 'Trabalho' });
      await bia.mural.syncNow();
      later();
      // e tinha um quadro de antes com ela
      localStorage.setItem(
        'meu-mural:kanban:v1',
        JSON.stringify({
          boards: [
            {
              id: 'qvelho',
              name: 'Meu quadro',
              at: '2026-10-10T12:00:00.000Z',
              columns: [{ id: 'qvelho-a', name: 'A fazer', icon: 'circulo', color: 'cinza', finishes: false }],
              traits: [{ id: 't1', name: 'Urgente', color: 'preta' }],
              cards: [{ note: 'nota-1', column: 'qvelho-a', traits: ['t1'] }],
            },
          ],
        }),
      );
      const phone = person('bia', phoneData);
      TestBed.tick();
      expect(phone.store.get('nota-1')!.tags).toEqual(['Urgente']);
      await phone.mural.syncNow();
      TestBed.tick();
      expect(phone.store.get('nota-1')!.category).toBe('Trabalho');
      await bia.mural.syncNow();
      TestBed.tick();
      expect(bia.store.get('nota-1')!.category).toBe('Trabalho');
    });

    it('no aparelho novo, a anotação que chega antes do mural não apaga o desenho e a cor que a pessoa deu aos grupos', async () => {
      const { bia } = await sharedNote('a');
      bia.settings.setCategoryLook('Trabalho', { icon: 'maleta', color: 'azul' });
      await bia.mural.syncNow();
      later();
      const phone = person('bia');
      await sync(phone);
      await phone.mural.syncNow();
      TestBed.tick();
      expect(phone.settings.categoryLook('Trabalho')).toEqual({ icon: 'maleta', color: 'azul' });
      await bia.mural.syncNow();
      TestBed.tick();
      expect(bia.settings.categoryLook('Trabalho')).toEqual({ icon: 'maleta', color: 'azul' });
    });

    it('uma resposta estranha da lista (um wi-fi que devolve uma página) não tira as compartilhadas nem o lugar delas', async () => {
      const { ana, bia } = await sharedNote('a', { category: 'Casa' });
      bia.edit('nota-1', { category: 'Trabalho' });
      cloud.brokenList = true;
      await sync(ana, bia);
      cloud.brokenList = false;
      expect(ana.store.get('nota-1')!.category).toBe('Casa');
      expect(bia.store.get('nota-1')!.category).toBe('Trabalho');
      expect(bia.shared.places().get('nota-1')!.p.category).toBe('Trabalho');
      await sync(ana, bia);
      expect(bia.store.get('nota-1')!.category).toBe('Trabalho');
    });

    it('a lista cortada no teto da nuvem não tira as que ficaram de fora (PLANO-COMPARTILHAR.md: grupos grandes)', async () => {
      const { bia } = await sharedNote('a');
      expect(bia.shared.get('nota-1')).toBeTruthy();
      cloud.clipList = 0;
      await sync(bia);
      cloud.clipList = null;
      expect(bia.shared.get('nota-1')).toBeTruthy();
      expect(bia.store.get('nota-1')).toBeTruthy();
    });

    it('quem já estava numa anotação e abre num aparelho novo (o lugar de antes, sem o grupo) fica no grupo de antes', async () => {
      const { ana } = await sharedNote('a');
      // a nota gravada antes, com o grupo da dona no conteúdo
      cloud.notes.get('nota-1')!.dados['category'] = 'Casa';
      cloud.notes.get('nota-1')!.versao++;
      const phone = person('bia');
      phone.shared.mergePlaces(new Map([['nota-1', { p: { noteRank: 'fixada' }, em: new Date().toISOString() }]]));
      await sync(phone);
      expect(phone.store.get('nota-1')).toEqual(jasmine.objectContaining({ category: 'Casa', noteRank: 'fixada' }));
      void ana;
    });
  });

  describe('mergeNote (os campos da anotação)', () => {
    const base = note('nota-x', 'texto', { category: 'Casa', tags: ['a', 'b'] });

    it('o título e a capa: muda o que um mexeu; os dois mexendo diferente, conflito', () => {
      const a = { ...base, game: { ...base.game, name: 'Novo título' } };
      const b = { ...base, game: { ...base.game, coverUrl: 'https://capa.teste/x.jpg' } };
      const m = mergeNote(base, a, b);
      expect(m.other).toBeNull();
      expect(m.merged.game.name).toBe('Novo título');
      expect(m.merged.game.coverUrl).toBe('https://capa.teste/x.jpg');
      const c = { ...base, game: { ...base.game, name: 'Outro título' } };
      const k = mergeNote(base, a, c);
      expect(k.parts).toEqual(['titulo']);
      expect(k.merged.game.name).toBe('Novo título');
      expect(k.other!.game.name).toBe('Outro título');
    });

    it('o grupo, o assunto e as tags nunca entram na junção: são de cada um', () => {
      const m = mergeNote(base, { ...base, category: 'X', tags: ['a'] }, { ...base, category: 'Y', subject: 'Z', tags: ['d'] });
      expect(m.parts).toEqual([]);
      expect(m.merged.category).toBeUndefined();
      expect(m.merged.subject).toBeUndefined();
      expect(m.merged.tags).toBeUndefined();
      expect(Object.keys(sharedContent(base))).not.toContain('category');
      expect(Object.keys(sharedContent(base))).not.toContain('tags');
    });

    it('finalizar: os dois finalizaram, fica a primeira data; um abriu de novo, vale o que mudou', () => {
      const a = { ...base, doneAt: '2026-10-16T13:00:00.000Z' };
      const b = { ...base, doneAt: '2026-10-16T12:00:00.000Z' };
      expect(mergeNote(base, a, b).merged.doneAt).toBe('2026-10-16T12:00:00.000Z');
      const done = { ...base, doneAt: '2026-10-16T12:00:00.000Z' };
      const { doneAt: _x, ...open } = done;
      expect(mergeNote(done, open as Review, { ...done, text: 'mais' }).merged.doneAt).toBeUndefined();
    });

    it('a aparência: cores e papéis diferentes juntam; a mesma coisa mudada diferente, conflito', () => {
      const a = { ...base, stock: 'azul' as const };
      const b = { ...base, paper: 'canson' as Review['paper'] };
      const m = mergeNote(base, a, b);
      expect(m.merged.stock).toBe('azul');
      expect(m.merged.paper).toBe(b.paper);
      expect(mergeNote(base, a, { ...base, stock: 'rosa' }).parts).toEqual(['aparencia']);
    });

    it('quem vê: atômico', () => {
      expect(mergeNote(base, { ...base, private: true }, { ...base, quiet: true }).parts).toEqual(['publico']);
      expect(mergeNote(base, { ...base, private: true }, base).merged.private).toBeTrue();
    });

    it('o lugar no mural (fixada) nunca entra na junção', () => {
      const m = mergeNote(base, { ...base, noteRank: 'fixada' }, base);
      expect(m.merged.noteRank).toBeUndefined();
    });

    it('a mais nova das duas dá a hora da junção', () => {
      const a = { ...base, text: 'x\ntexto', updatedAt: '2026-10-16T15:00:00.000Z' };
      const b = { ...base, text: 'texto\ny', updatedAt: '2026-10-16T14:00:00.000Z' };
      expect(mergeNote(base, a, b).merged.updatedAt).toBe('2026-10-16T15:00:00.000Z');
    });
  });

  describe('rebaixamento de papel e proteção contra polling excessivo', () => {
    it('gestora rebaixada a editora com mudança de privacidade e texto pendentes: limpa a privacidade e sobe o texto sem tomar 403', async () => {
      const { ana, bia } = await sharedNote();
      await ana.shared.setRole('nota-1', USERS['bia'].codigo, 'gestor');
      await sync(bia);
      expect(bia.shared.role('nota-1')).toBe('gestor');

      // Bia (offline) muda privacidade e texto ao mesmo tempo
      cloud.offline = true;
      bia.edit('nota-1', { text: 'arroz\nfeijão\ncafé', private: true });
      cloud.offline = false;

      // Ana rebaixa Bia para editora antes de Bia subir
      await ana.shared.setRole('nota-1', USERS['bia'].codigo, 'editor');
      await sync(bia);
      await sync(ana);

      // O texto de Bia subiu, e a privacidade continuou como a dona deixou (pública)
      expect(ana.store.get('nota-1')?.text).toBe('arroz\nfeijão\ncafé');
      expect(ana.store.get('nota-1')?.private).toBeUndefined();
      expect(bia.store.get('nota-1')?.text).toBe('arroz\nfeijão\ncafé');
      expect(bia.store.get('nota-1')?.private).toBeUndefined();
      expect(bia.shared.get('nota-1')?.local).toBeNull();
    });

    it('abrir outra compartilhada logo depois de uma conferida não dispara novo pedido imediato', async () => {
      const { ana } = await sharedNote();
      await ana.shared.sync();
      const s = ana.shared as unknown as { auto: boolean; schedule: (ms: number) => void; nextPoll: (failed: boolean) => void };
      const prevAuto = s.auto;
      s.auto = true;
      const sched = spyOn(s, 'schedule');
      const poll = spyOn(s, 'nextPoll');
      try {
        ana.shared.watch('nota-1', true);
        expect(sched).not.toHaveBeenCalled();
        expect(poll).toHaveBeenCalledWith(false);
        ana.shared.watch('nota-1', false);
      } finally {
        s.auto = prevAuto;
      }
    });
  });
});
