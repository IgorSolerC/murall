import { stampAfter } from './dates';
import { DEFAULT_MUSIC } from './pomodoro';
import { AudioSource, httpsUrl, parseAudio } from './widgets';

/**
 * As músicas do Pomodoro (a lista salva, PLANO-POMODORO.md, seção 7): cada uma com o link, o título que o site
 * achou (o do vídeo ou da playlist, pelo oEmbed do YouTube) e o nome que a pessoa deu, se renomeou. Moram neste
 * aparelho numa chave à parte do resto do Pomodoro (`meu-mural:pomodoro-musicas`): o turno é gravado a cada troca de
 * fase, e um site mais velho aberto em outra aba, que não conhece a lista, regrava só o turno.
 *
 * Com conta, a lista vai também para o mural privado da nuvem (`pomodoroMusicas`, PLANO-POMODORO-SYNC-VOLUME.md),
 * juntada música a música: vale a mudada por último (`at`), a apagada fica apagada (`removed`) e a ordem é a de
 * entrada (`added`), igual em todo aparelho. Onde cada uma parou (`place`) e a música da rodada (`turn`) ficam só no
 * aparelho: a posição do player e a conta das rodadas são de cada um.
 *
 * Tudo aqui é puro; quem grava e acompanha as outras abas é core/pomodoro-tracks-store.ts.
 */

/** A chave do aparelho (o prefixo é o que a limpeza do logout procura, ver core/browser-reset.ts). */
export const TRACKS_KEY = 'meu-mural:pomodoro-musicas';

/** Quantas músicas a lista guarda (o bastante para qualquer um; o limite só protege o localStorage). */
export const MAX_TRACKS = 200;
/** O nome dado à mão. */
export const MAX_TRACK_NAME = 120;
const MAX_URL = 2000;

/** A música que já vem na lista (a rádio lofi de sempre, pedido do dono). */
export const DEFAULT_TRACK_ID = 'radio-lofi';
/** A música única de antes da lista, que virou o primeiro item dela. */
export const LEGACY_TRACK_ID = 'musica-antiga';

export interface PomodoroTrack {
  id: string;
  url: string;
  /** O nome que a pessoa deu ('' = o título achado). */
  name: string;
  /** O título achado (o do vídeo ou da playlist); '' = ainda não achou. */
  title: string;
  /** Entra no sorteio de cada estudo. */
  on: boolean;
  /** Quando entrou na lista (ISO): a ordem da lista, a mesma em todo aparelho. */
  added: string;
  /** Quando a pessoa a mudou por último (ISO; '' = nunca): a junção dos aparelhos fica com a mais nova. */
  at: string;
  /** Onde parou (o vídeo da playlist e o segundo), para continuar dali quando ela tocar de novo; null: do começo. */
  place: TrackPlace | null;
}

/** Onde a música parou: numa playlist, o vídeo (o id e a posição na lista); e o segundo dentro dele. */
export interface TrackPlace {
  /** O vídeo da playlist em que parou (null: a música não é uma lista). */
  video: string | null;
  index: number;
  t: number;
}

/**
 * De onde a música toca: o som de um link (core/widgets.ts, `parseAudio`) e, no YouTube, a playlist que ele traz.
 * Um link só da playlist (`youtube.com/playlist?list=…`) não tem vídeo: o player começa pelo primeiro dela.
 */
export type MusicSource = Exclude<AudioSource, { kind: 'youtube' }> | { kind: 'youtube'; id: string | null; start: number; list: string | null };

/** A música de uma rodada de estudo: a escolhida à mão ou a sorteada. */
export interface TrackTurn {
  id: string;
  /** A rodada de estudo (o `session` do Pomodoro, ver core/pomodoro.ts). */
  session: number;
}

export interface TracksSave {
  v: 1;
  tracks: PomodoroTrack[];
  /** A música da rodada (null: nenhuma ainda; a primeira da lista toca). */
  turn: TrackTurn | null;
  /** As tiradas da lista: o id e quando saiu (a lápide, para ela não voltar de outro aparelho). */
  removed: Readonly<Record<string, string>>;
}

/** Uma música como vai para a nuvem: sem onde parou (a posição do player é de cada aparelho). */
export type SyncedTrack = Omit<PomodoroTrack, 'place'>;
/** A lista como vai para a nuvem (`pomodoroMusicas`): as músicas e as lápides; nada da rodada. */
export interface SyncedTracks {
  tracks: SyncedTrack[];
  removed: Record<string, string>;
}

/** A entrada das listas de antes de `added`: o instante zero mais a posição, que guarda a ordem delas. */
const legacyAdded = (index: number): string => new Date(index).toISOString();

export const DEFAULT_TRACK: PomodoroTrack = { id: DEFAULT_TRACK_ID, url: DEFAULT_MUSIC, name: '', title: 'Rádio lofi de sempre', on: true, added: legacyAdded(0), at: '', place: null };

/**
 * Quantas lápides a lista guarda (as mais novas): o bastante para os aparelhos se encontrarem. Um aparelho parado desde
 * mais de 500 tiradas pode trazer de volta uma das mais antigas (é só tirar de novo).
 */
const MAX_REMOVED = 500;

const isId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);
/** Um instante guardado, sempre no mesmo formato (a junção compara pelo texto): null se não é um instante. */
const stampOf = (v: unknown): string | null => (typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null);
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Um link que o site sabe tocar, do jeito que fica guardado ('' = não toca). */
export function trackUrl(raw: string): string {
  const v = raw.trim().slice(0, MAX_URL);
  return v && musicOf(v) ? v : '';
}

const YOUTUBE_HOSTS = new Set(['youtube.com', 'youtube-nocookie.com']);

/** De onde a música toca (null: não é um som que o site saiba tocar). */
export function musicOf(raw: string): MusicSource | null {
  const src = parseAudio(raw);
  if (src && src.kind !== 'youtube') return src;
  const list = listOf(raw);
  // o player da série (embed/videoseries) tem o tamanho de um id de vídeo, mas não é um
  if (src && src.id !== 'videoseries') return { kind: 'youtube', id: src.id, start: src.start, list };
  // a playlist sem vídeo: a página dela, o watch só com a lista, ou o player da série
  const href = httpsUrl(raw);
  if (!href || !list) return null;
  const u = new URL(href);
  const path = u.pathname.split('/').filter(Boolean);
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  const ok = YOUTUBE_HOSTS.has(host) && (['playlist', 'watch'].includes(path[0]) || (path[0] === 'embed' && path[1] === 'videoseries'));
  // as rádios (RD…) só existem a partir de um vídeo
  return ok && !list.startsWith('RD') ? { kind: 'youtube', id: null, start: 0, list } : null;
}

/** Uma playlist de verdade (não a rádio de um vídeo, `RD…`, que não acaba nem tem página). */
export function isPlaylist(src: MusicSource | null): boolean {
  return src?.kind === 'youtube' && !!src.list && !src.list.startsWith('RD');
}

function readPlace(raw: unknown): TrackPlace | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Record<keyof TrackPlace, unknown>>;
  const t = typeof r.t === 'number' && Number.isFinite(r.t) && r.t >= 0 ? Math.min(Math.floor(r.t), 86_400 * 7) : 0;
  const video = typeof r.video === 'string' && /^[\w-]{11}$/.test(r.video) ? r.video : null;
  const index = typeof r.index === 'number' && Number.isInteger(r.index) && r.index >= 0 && r.index < 10_000 ? r.index : 0;
  return t > 0 || video ? { video, index: video ? index : 0, t } : null;
}

/**
 * O id da música única de antes da lista: com o link dentro (dois aparelhos com músicas de antes diferentes não
 * juntam uma por cima da outra, que teriam o mesmo id).
 */
function legacyId(url: string): string {
  return `${LEGACY_TRACK_ID}-${(hash(trackKey(url)) >>> 0).toString(36)}`;
}

function readTrack(raw: unknown, index: number): PomodoroTrack | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Record<keyof PomodoroTrack, unknown>>;
  const url = typeof r.url === 'string' ? trackUrl(r.url) : '';
  if (!isId(r.id) || !url) return null;
  return {
    id: r.id === LEGACY_TRACK_ID ? legacyId(url) : r.id,
    url,
    name: text(r.name, MAX_TRACK_NAME),
    title: text(r.title, MAX_TRACK_NAME),
    on: r.on !== false,
    added: stampOf(r.added) ?? legacyAdded(index),
    at: stampOf(r.at) ?? '',
    place: readPlace(r.place),
  };
}

/** A ordem da lista: a de entrada e, no mesmo instante, o id (todo aparelho chega à mesma). */
function byEntry(a: SyncedTrack, b: SyncedTrack): number {
  if (a.added !== b.added) return a.added < b.added ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** A música está viva: não tem lápide, ou mudou depois de sair (o Desfazer, ou outro aparelho). */
const alive = (t: SyncedTrack, removed: Readonly<Record<string, string>>): boolean => removed[t.id] === undefined || t.at > removed[t.id];

function readRemoved(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [id, at] of Object.entries(raw as Record<string, unknown>)) {
    const v = stampOf(at);
    if (isId(id) && v) out[id] = v;
  }
  return pruneRemoved(out);
}

/** As lápides em ordem de id (a mesma impressão em todo aparelho), só as mais novas. */
function pruneRemoved(removed: Readonly<Record<string, string>>): Record<string, string> {
  let list = Object.entries(removed);
  if (list.length > MAX_REMOVED) list = list.sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0)).slice(0, MAX_REMOVED);
  return Object.fromEntries(list.sort((a, b) => (a[0] < b[0] ? -1 : 1)));
}

/** As músicas de uma lista guardada (daqui ou da nuvem), conferidas item a item, vivas e na ordem. */
function readList(raw: { tracks: unknown[]; removed?: unknown }): { tracks: PomodoroTrack[]; removed: Record<string, string> } {
  const removed = readRemoved(raw.removed);
  // a lista de antes das lápides sem a rádio de sempre: a pessoa a tirou, e ela não volta de outro aparelho
  if (raw.removed === undefined && !raw.tracks.some((t) => (t as { id?: unknown } | null)?.id === DEFAULT_TRACK_ID)) removed[DEFAULT_TRACK_ID] = legacyAdded(0);
  const seen = new Set<string>();
  const tracks: PomodoroTrack[] = [];
  raw.tracks.forEach((item, i) => {
    const t = readTrack(item, i);
    if (!t || seen.has(t.id) || !alive(t, removed)) return;
    seen.add(t.id);
    tracks.push(t);
  });
  return { tracks: tracks.sort(byEntry).slice(0, MAX_TRACKS), removed: pruneRemoved(removed) };
}

/**
 * A lista guardada, conferida item a item (o que não toca, ou repete um id, sai). Sem nada guardado, a lista
 * começa com a música de antes da lista (`legacyUrl`, o link único que o Pomodoro guardava) ou, sem ela, com a
 * rádio de sempre: nada do que a pessoa tinha se perde, e quem nunca escolheu vê o que toca.
 */
export function readTracks(raw: unknown, legacyUrl = ''): TracksSave {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { tracks?: unknown }).tracks)) {
    const url = trackUrl(legacyUrl);
    const first: PomodoroTrack = url ? { id: legacyId(url), url, name: '', title: '', on: true, added: legacyAdded(0), at: '', place: null } : { ...DEFAULT_TRACK };
    return { v: 1, tracks: [first], turn: null, removed: {} };
  }
  const r = raw as { tracks: unknown[]; turn?: unknown; removed?: unknown };
  const { tracks, removed } = readList(r);
  const turn = r.turn as Partial<TrackTurn> | null | undefined;
  // a rodada da música de antes da lista segue com ela, que ganhou o link no id
  const rawId = turn && typeof turn === 'object' && isId(turn.id) ? turn.id : undefined;
  const id = rawId === LEGACY_TRACK_ID ? tracks.find((t) => t.id.startsWith(`${LEGACY_TRACK_ID}-`))?.id : rawId;
  const session = turn?.session;
  const okTurn = !!id && tracks.some((t) => t.id === id) && typeof session === 'number' && Number.isInteger(session) && session >= 0;
  return { v: 1, tracks, turn: okTurn ? { id: id!, session: session! } : null, removed };
}

/** A música como vai para a nuvem, sempre com os campos na mesma ordem (a impressão não muda à toa). */
function syncedTrack(t: SyncedTrack): SyncedTrack {
  return { id: t.id, url: t.url, name: t.name, title: t.title, on: t.on, added: t.added, at: t.at };
}

/**
 * O que vai para a nuvem: null com a lista como todo aparelho começa (só a rádio de sempre, nunca mexida). Assim a
 * lista intocada não conta como mural de ninguém, e o mural de antes das músicas fica com a mesma impressão.
 */
export function tracksToSync(s: TracksSave): SyncedTracks | null {
  const pristine = !Object.keys(s.removed).length && s.tracks.length === 1 && s.tracks[0].id === DEFAULT_TRACK_ID && s.tracks[0].at === '';
  return pristine ? null : { tracks: s.tracks.map(syncedTrack), removed: pruneRemoved(s.removed) };
}

/** A lista que veio da nuvem, conferida (null: não veio lista). */
export function readSyncedTracks(raw: unknown): SyncedTracks | null {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { tracks?: unknown }).tracks)) return null;
  const r = raw as { tracks: unknown[]; removed?: unknown };
  const { tracks, removed } = readList({ tracks: r.tracks, removed: r.removed ?? {} });
  return { tracks: tracks.map(syncedTrack), removed };
}

/** Das duas versões de uma música, a que fica: a mudada por último; no mesmo instante, a maior pelo texto (sem o título achado). */
function newerTrack(a: SyncedTrack, b: SyncedTrack): SyncedTrack {
  if (a.at !== b.at) return a.at > b.at ? a : b;
  const key = (t: SyncedTrack) => JSON.stringify({ ...syncedTrack(t), title: '' });
  return key(b) > key(a) ? b : a;
}

/**
 * A lista daqui junta com a de outro aparelho (a da nuvem), música a música: vale a mudada por último, a apagada fica
 * apagada, o título achado de um lado completa o outro, e o mesmo link posto nos dois (com ids diferentes) vira uma
 * só, a que entrou antes. Dá o mesmo dos dois lados, e juntar de novo não muda nada. Onde cada música parou e a da
 * rodada são as daqui.
 */
export function mergeTracks(here: TracksSave, there: SyncedTracks): TracksSave {
  const removed: Record<string, string> = { ...here.removed };
  for (const [id, at] of Object.entries(there.removed)) if (removed[id] === undefined || at > removed[id]) removed[id] = at;
  const byId = new Map<string, SyncedTrack>();
  for (const t of [...here.tracks, ...there.tracks]) {
    const was = byId.get(t.id);
    if (!was) {
      byId.set(t.id, syncedTrack(t));
      continue;
    }
    const win = newerTrack(was, t);
    const lose = win === was ? t : was;
    byId.set(t.id, syncedTrack({ ...win, title: win.title || lose.title }));
  }
  const kept = new Map<string, SyncedTrack>();
  for (const t of [...byId.values()].filter((x) => alive(x, removed)).sort(byEntry)) {
    const key = trackKey(t.url);
    // o mesmo link com outro id: fica o que entrou antes, e o outro sai como lápide (igual nos dois aparelhos)
    if (kept.has(key)) {
      const stamp = t.at > t.added ? t.at : t.added;
      if (removed[t.id] === undefined || stamp > removed[t.id]) removed[t.id] = stamp;
    } else kept.set(key, t);
  }
  const places = new Map(here.tracks.map((t) => [t.id, t.place]));
  const tracks = [...kept.values()].slice(0, MAX_TRACKS).map((t) => ({ ...t, place: places.get(t.id) ?? null }));
  const turn = here.turn && tracks.some((t) => t.id === here.turn!.id) ? here.turn : null;
  return { v: 1, tracks, turn, removed: pruneRemoved(removed) };
}

/** Um id novo, que não repete os da lista. */
export function newTrackId(taken: readonly PomodoroTrack[]): string {
  for (;;) {
    const rand =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().replace(/-/g, '').slice(0, 10) : Math.random().toString(36).slice(2, 12);
    const id = `m${rand}`;
    if (!taken.some((t) => t.id === id)) return id;
  }
}

/** O mesmo link, escrito de outro jeito (o https, o www, a ordem dos parâmetros): para não salvar duas vezes. */
export function sameTrack(a: string, b: string): boolean {
  return trackKey(a) === trackKey(b);
}

function trackKey(url: string): string {
  const src = musicOf(url);
  if (!src) return url.trim();
  if (src.kind === 'file') return src.url;
  if (src.kind === 'vimeo') return `vimeo:${src.id}`;
  // a mesma playlist, aberta em qualquer vídeo dela, é a mesma música
  if (isPlaylist(src)) return `playlist:${src.list}`;
  return `youtube:${src.id}:${src.list ?? ''}`;
}

/** A lista do YouTube que o link traz (`list=`), se tiver. */
export function listOf(url: string): string | null {
  const href = httpsUrl(url);
  if (!href) return null;
  const list = new URL(href).searchParams.get('list');
  return list && /^[\w-]{2,64}$/.test(list) ? list : null;
}

/** O nome de uma música: o que a pessoa deu, o título achado ou, sem nenhum, de onde ela vem. */
export function trackName(t: PomodoroTrack): string {
  return t.name || t.title || fallbackName(t.url);
}

/** De onde vem a música, numa frase curta ("Vídeo do YouTube", "Arquivo .mp3"). */
export function trackOrigin(url: string): string {
  const src = musicOf(url);
  if (!src) return '';
  if (isPlaylist(src)) return 'Playlist do YouTube';
  if (src.kind === 'youtube') return src.list ? 'Rádio do YouTube' : 'Vídeo do YouTube';
  if (src.kind === 'vimeo') return 'Vídeo do Vimeo';
  const ext = /\.([a-z0-9]+)$/i.exec(new URL(src.url).pathname)?.[1]?.toLowerCase();
  return ext ? `Arquivo .${ext}` : 'Arquivo de som';
}

/** O nome de quem ainda não tem título: o do arquivo, sem a extensão, ou de onde ela vem. */
function fallbackName(url: string): string {
  const src = musicOf(url);
  if (src?.kind === 'file') {
    const last = new URL(src.url).pathname.split('/').filter(Boolean).pop() ?? '';
    let base = last;
    try {
      base = decodeURIComponent(last);
    } catch {
      /* fica como veio */
    }
    const name = base.replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ').trim();
    if (name) return name.slice(0, MAX_TRACK_NAME);
  }
  return trackOrigin(url) || 'Música';
}

export type AddResult = { save: TracksSave; track: PomodoroTrack; existed: boolean } | { save: TracksSave; full: true } | { save: TracksSave; invalid: true };

/** Põe um link na lista (no fim). Já estava: a lista fica como está, e volta a que já estava. Cheia, ou um link que não toca, não entra. */
export function addTrack(s: TracksSave, url: string, id: string, title = ''): AddResult {
  const ok = trackUrl(url);
  if (!ok) return { save: s, invalid: true };
  const found = s.tracks.find((t) => sameTrack(t.url, ok));
  if (found) return { save: s, track: found, existed: true };
  if (s.tracks.length >= MAX_TRACKS) return { save: s, full: true };
  // no fim: depois da última que entrou (mesmo com o relógio do aparelho atrasado)
  const added = stampAfter(s.tracks.reduce((m, t) => (t.added > m ? t.added : m), '') || undefined);
  const track: PomodoroTrack = { id, url: ok, name: '', title: text(title, MAX_TRACK_NAME), on: true, added, at: added, place: null };
  return { save: { ...s, tracks: [...s.tracks, track] }, track, existed: false };
}

/** Renomeia ('' volta ao título achado). */
export function renameTrack(s: TracksSave, id: string, name: string): TracksSave {
  const n = text(name, MAX_TRACK_NAME);
  // o nome que já está à mostra não vira um dado à mão (o "Vídeo do YouTube" esconderia o título que chega)
  return patch(s, id, (t) => (n === trackName(t) || n === t.title ? { ...t, name: n === t.title ? '' : t.name } : { ...t, name: n }), true);
}

/** O título achado chegou (o nome dado à mão continua valendo). Não conta como mudança da pessoa: cada aparelho o acha. */
export function setTrackTitle(s: TracksSave, id: string, title: string): TracksSave {
  const v = text(title, MAX_TRACK_NAME);
  return v ? patch(s, id, (t) => ({ ...t, title: v })) : s;
}

/** Onde a música parou (para continuar dali); null volta ao começo. */
export function setTrackPlace(s: TracksSave, id: string, place: TrackPlace | null): TracksSave {
  const p = place ? readPlace(place) : null;
  return patch(s, id, (t) => (samePlace(t.place, p) ? t : { ...t, place: p }));
}

function samePlace(a: TrackPlace | null, b: TrackPlace | null): boolean {
  return a === b || (!!a && !!b && a.video === b.video && a.index === b.index && a.t === b.t);
}

/** Tira da lista; a lápide fica, para ela não voltar de outro aparelho. */
export function removeTrack(s: TracksSave, id: string): TracksSave {
  const t = s.tracks.find((x) => x.id === id);
  if (!t) return s;
  const removed = pruneRemoved({ ...s.removed, [id]: stampAfter(t.at || undefined) });
  return { ...s, tracks: s.tracks.filter((x) => x.id !== id), turn: s.turn?.id === id ? null : s.turn, removed };
}

/**
 * O Desfazer do apagar: a música volta para o lugar dela (a ordem é a de entrada), mais nova que a lápide (que sai), e
 * para a rodada, se era a dela.
 */
export function restoreTrack(s: TracksSave, track: PomodoroTrack, turn: TrackTurn | null): TracksSave {
  if (s.tracks.length >= MAX_TRACKS || s.tracks.some((t) => t.id === track.id || sameTrack(t.url, track.url))) return s;
  const gone = s.removed[track.id];
  const back: PomodoroTrack = { ...track, at: stampAfter((gone && gone > track.at ? gone : track.at) || undefined) };
  const removed = { ...s.removed };
  delete removed[track.id];
  const tracks = [...s.tracks, back].sort(byEntry);
  return { ...s, tracks, turn: turn?.id === track.id && !s.turn ? turn : s.turn, removed };
}

/** A música desta rodada, escolhida à mão. */
export function chooseTrack(s: TracksSave, id: string, session: number): TracksSave {
  if (!s.tracks.some((t) => t.id === id)) return s;
  if (s.turn?.id === id && s.turn.session === session) return s;
  return { ...s, turn: { id, session } };
}

/** Muda uma música; `byPerson`: uma mudança da pessoa (o nome, o sorteio), que a junção dos aparelhos leva. */
function patch(s: TracksSave, id: string, fn: (t: PomodoroTrack) => PomodoroTrack, byPerson = false): TracksSave {
  const i = s.tracks.findIndex((t) => t.id === id);
  if (i < 0) return s;
  const t = s.tracks[i];
  const next = fn(t);
  if (next.name === t.name && next.title === t.title && next.on === t.on && next.place === t.place) return s;
  const tracks = [...s.tracks];
  tracks[i] = byPerson ? { ...next, at: stampAfter(t.at || undefined) } : next;
  return { ...s, tracks };
}

/** Liga ou desliga a música no sorteio. */
export function setTrackOn(s: TracksSave, id: string, on: boolean): TracksSave {
  return patch(s, id, (t) => ({ ...t, on }), true);
}

/** Um número de 0 a 1 que só depende da semente (mulberry32): todas as abas sorteiam o mesmo. */
function seeded(seed: number): number {
  let a = (seed | 0) + 0x6d2b79f5;
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h | 0;
}

/**
 * O sorteio da música de uma rodada, entre as marcadas, sem repetir a da rodada de antes (quando há outra).
 * Só depende da lista e da rodada: as abas abertas sorteiam a mesma, e a página mostra a que vai tocar antes de o
 * relógio do canto gravar. Nenhuma marcada: null (toca a rádio de sempre).
 */
export function drawTrack(s: TracksSave, session: number): PomodoroTrack | null {
  const marked = s.tracks.filter((t) => t.on);
  if (marked.length <= 1) return marked[0] ?? null;
  const before = s.turn && s.turn.session !== session ? s.turn.id : null;
  const pool = marked.length > 1 && before ? marked.filter((t) => t.id !== before) : marked;
  const at = Math.floor(seeded(session ^ hash(pool.map((t) => t.id).join(' '))) * pool.length);
  return pool[Math.min(at, pool.length - 1)];
}

/** A música de uma rodada: a dela (escolhida à mão ou já sorteada), senão a que o sorteio dá. */
export function sessionTrack(s: TracksSave, session: number): PomodoroTrack | null {
  const own = s.turn?.session === session ? s.tracks.find((t) => t.id === s.turn!.id) : undefined;
  return own ?? drawTrack(s, session);
}

/** A música da rodada fica gravada nela (desmarcar no meio do estudo não troca o que toca). */
export function settleTurn(s: TracksSave, session: number): TracksSave {
  if (s.turn?.session === session && s.tracks.some((t) => t.id === s.turn!.id)) return s;
  const t = drawTrack(s, session);
  return t ? { ...s, turn: { id: t.id, session } } : s;
}

/** Por que a música não tocou (o recado e a lista dizem com as palavras de `troubleText`; quem descobre é ui/pomodoro-music.ts). */
export type MusicTroubleKind = 'fora-do-youtube' | 'fora-do-ar' | 'link' | 'player' | 'sem-resposta' | 'playlist' | 'arquivo';
export interface MusicTrouble {
  kind: MusicTroubleKind;
  /** O código de erro do player, quando ele disse (o do YouTube). */
  code?: number;
}

/**
 * O erro do YouTube, no que a pessoa entende (2 link, 5 player, 100 fora do ar, 101 e 150 não deixa tocar fora dele; o
 * 150 vem também para um vídeo que não existe mais, como se viu no laboratório).
 */
export function troubleOf(code: number | undefined): MusicTrouble {
  const kind: MusicTroubleKind = code === 100 ? 'fora-do-ar' : code === 101 || code === 150 ? 'fora-do-youtube' : code === 2 ? 'link' : 'player';
  return code === undefined ? { kind } : { kind, code };
}

/** O motivo, numa frase que segue "não tocou: ". */
export function troubleText(t: MusicTrouble): string {
  switch (t.kind) {
    case 'fora-do-youtube':
      return 'o YouTube não deixa tocar este vídeo fora do site (o dono não permite, ou ele saiu do ar)';
    case 'fora-do-ar':
      return 'o vídeo saiu do ar ou ficou privado';
    case 'link':
      return 'o YouTube não reconheceu o link';
    case 'sem-resposta':
      return 'o player não respondeu (a internet caiu?)';
    case 'playlist':
      return 'vários vídeos seguidos da playlist não tocaram';
    case 'arquivo':
      return 'o arquivo não abriu';
    default:
      return 'o player deu erro, mesmo abrindo de novo';
  }
}

/** Quanto o título espera o oEmbed responder. */
const TITLE_WAIT_MS = 8000;

/**
 * O endereço do oEmbed do YouTube para o título (gratuito, sem chave e aberto a outros sites): o da playlist,
 * quando o link traz uma lista de verdade (as rádios, `RD…`, não têm página própria), senão o do vídeo.
 * Só o YouTube: do Vimeo e dos arquivos, o nome vem do próprio link.
 */
export function titleLookupUrl(url: string): string | null {
  const src = musicOf(url);
  if (src?.kind !== 'youtube') return null;
  const page = isPlaylist(src) || !src.id ? `https://www.youtube.com/playlist?list=${src.list}` : `https://www.youtube.com/watch?v=${src.id}`;
  return `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(page)}`;
}

/** O título do vídeo ou da playlist ('' quando não achou: sem internet, o vídeo privado, outro site). */
export async function fetchTrackTitle(url: string, fetcher: typeof fetch = fetch): Promise<string> {
  const at = titleLookupUrl(url);
  if (!at) return '';
  try {
    const res = await fetcher(at, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(TITLE_WAIT_MS) });
    if (!res.ok) return '';
    const body = (await res.json()) as { title?: unknown };
    return text(body?.title, MAX_TRACK_NAME);
  } catch {
    return '';
  }
}
