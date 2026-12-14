import { inNoteSql } from './shared-group';
import { HttpError } from '../errors';
import { Db, Deps, SqlValue, Statement } from '../ports';
import { DAY_MS } from './quota';
import { toBytes } from './bytes';

/**
 * As imagens coladas nas anotações (PLANO-IMAGENS.md). O site encolhe a imagem no aparelho antes de
 * mandar; a nuvem não abre nem encolhe nada (10 ms de CPU no plano grátis), só confere pelos primeiros
 * bytes o tipo e o tamanho de verdade, e guarda. Os bytes vão para o banco `mural-imagens` (`imagesDb`),
 * os dados para `imagens` no banco de sempre, e a conta de quanto cada um usa para `imagens_uso`.
 */

/** O lado maior, em pixels: o site encolhe para isto, e a nuvem recusa o que passar. */
export const MAX_SIDE = 900;
/** O teto de cada imagem: uma de 900 px em WebP fica em 40–120 KB; o JPEG do Safari, um pouco mais. */
export const MAX_IMAGE_BYTES = 200 * 1024;
/** O id que o site sorteia: 16 bytes em base64url. */
export const IMAGE_ID = /^[A-Za-z0-9_-]{22}$/;
/** A conta da nuvem inteira em `imagens_uso`. */
export const ALL = '*';
/** A imagem que ficou no meio do envio (os dados sem os bytes) há mais que isto é conferida pela limpeza. */
export const HALF_SENT_MS = DAY_MS;

/**
 * O arquivo da pixel art (o `.pxmurall`, PLANO-ASEPRITE.md, A10): mora junto das imagens, com o mesmo id e as mesmas
 * regras de quem vê, mas com outro teto. O D1 aceita 2 MB por linha, então ele é guardado em pedaços: o primeiro no
 * próprio id, os outros em `id:1`, `id:2`…
 */
export const PIXEL_TYPE = 'application/x-pxmurall';
export const MAX_PIXEL_BYTES = 6 * 1024 * 1024;
export const MAX_PIXEL_SIDE = 16_384;
export const PART_BYTES = 1_500_000;
const PARTS_MAX = Math.ceil(MAX_PIXEL_BYTES / PART_BYTES);

export type ImageType = 'image/webp' | 'image/jpeg' | 'image/png' | typeof PIXEL_TYPE;

export interface ImageInfo {
  tipo: ImageType;
  largura: number;
  altura: number;
}

const u16be = (b: Uint8Array, i: number) => (b[i]! << 8) | b[i + 1]!;
const u16le = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8);
const u24le = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16);
const u32be = (b: Uint8Array, i: number) => ((b[i]! << 24) >>> 0) + (b[i + 1]! << 16) + (b[i + 2]! << 8) + b[i + 3]!;
const ascii = (b: Uint8Array, i: number, text: string) => [...text].every((ch, k) => b[i + k] === ch.charCodeAt(0));

/**
 * O tipo e o tamanho de uma imagem pelos primeiros bytes (WebP, JPEG ou PNG); null para o resto (SVG,
 * GIF, HEIC, qualquer outra coisa). Só lê o cabeçalho: não decodifica a imagem.
 */
export function imageInfo(b: Uint8Array): ImageInfo | null {
  // a pixel art: o tamanho no cabeçalho bate com os bytes, o número mágico ("PX") e uma profundidade que existe
  if (b.length >= 144 && ascii(b, 4, 'PX') && u16le(b, 0) + u16le(b, 2) * 0x10000 === b.length && [8, 16, 32].includes(u16le(b, 12)) && u16le(b, 6) > 0) {
    return sized(PIXEL_TYPE, u16le(b, 8), u16le(b, 10));
  }
  if (b.length >= 24 && b[0] === 0x89 && ascii(b, 1, 'PNG\r\n\x1a\n') && ascii(b, 12, 'IHDR')) {
    return sized('image/png', u32be(b, 16), u32be(b, 20));
  }
  if (b.length >= 30 && ascii(b, 0, 'RIFF') && ascii(b, 8, 'WEBP')) {
    if (ascii(b, 12, 'VP8 ') && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) return sized('image/webp', u16le(b, 26) & 0x3fff, u16le(b, 28) & 0x3fff);
    if (ascii(b, 12, 'VP8L') && b[20] === 0x2f) {
      return sized('image/webp', 1 + (((b[22]! & 0x3f) << 8) | b[21]!), 1 + (((b[24]! & 0x0f) << 10) | (b[23]! << 2) | ((b[22]! & 0xc0) >> 6)));
    }
    if (ascii(b, 12, 'VP8X')) return sized('image/webp', 1 + u24le(b, 24), 1 + u24le(b, 27));
    return null;
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1]!;
      if (marker === 0xff) {
        i++; // enchimento entre os marcadores
        continue;
      }
      // SOF0–SOF15 (menos DHT, JPG e DAC): a altura e a largura
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return sized('image/jpeg', u16be(b, i + 7), u16be(b, i + 5));
      }
      // o começo dos dados sem um SOF antes: não é uma imagem que se mostre
      if (marker === 0xda || marker === 0xd9) return null;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2;
        continue;
      }
      i += 2 + u16be(b, i + 2);
    }
    return null;
  }
  return null;
}

function sized(tipo: ImageType, largura: number, altura: number): ImageInfo | null {
  return largura > 0 && altura > 0 ? { tipo, largura, altura } : null;
}

/** Os bytes que vieram, conferidos: o tipo, o teto e o lado maior. */
export function checkImage(bytes: Uint8Array): ImageInfo {
  if (bytes.length === 0) throw new HttpError(400, 'imagem-vazia', 'A imagem veio vazia.');
  const info = imageInfo(bytes);
  if (info?.tipo === PIXEL_TYPE) {
    if (bytes.length > MAX_PIXEL_BYTES || Math.max(info.largura, info.altura) > MAX_PIXEL_SIDE) throw pixelTooBig();
    return info;
  }
  if (bytes.length > MAX_IMAGE_BYTES) throw tooBig();
  if (!info) throw new HttpError(415, 'imagem-tipo', 'Só imagens WebP, JPEG ou PNG.');
  if (Math.max(info.largura, info.altura) > MAX_SIDE) {
    throw new HttpError(413, 'imagem-grande', `A imagem passa de ${MAX_SIDE} px no lado maior.`);
  }
  return info;
}

export function tooBig(): HttpError {
  return new HttpError(413, 'imagem-grande', `A imagem passa de ${MAX_IMAGE_BYTES / 1024} KB.`);
}

export function pixelTooBig(): HttpError {
  return new HttpError(413, 'imagem-grande', `A pixel art passa de ${MAX_PIXEL_BYTES / 1024 / 1024} MB.`);
}

/**
 * Grava os bytes em pedaços: os de trás antes, o primeiro (o do próprio id, que a entrega e a limpeza procuram) por
 * último. O que parar no meio não aparece para ninguém, e `dropBytes` leva os pedaços.
 */
export async function putBytes(imagesDb: Db, id: string, bytes: Uint8Array): Promise<void> {
  for (let i = Math.ceil(bytes.length / PART_BYTES) - 1; i >= 0; i--) {
    const part = bytes.length <= PART_BYTES ? bytes : bytes.slice(i * PART_BYTES, (i + 1) * PART_BYTES);
    await imagesDb.batch([{ sql: 'INSERT OR REPLACE INTO bytes (id, dados) VALUES (?, ?)', params: [i ? `${id}:${i}` : id, part as Uint8Array<ArrayBuffer>] }]);
  }
}

/** Os bytes de volta, inteiros; null, faltam. */
export async function getBytes(imagesDb: Db, id: string, size: number): Promise<Uint8Array | null> {
  const out: Uint8Array[] = [];
  for (let i = 0; i < Math.max(1, Math.ceil(size / PART_BYTES)); i++) {
    const row = await imagesDb.first<{ dados: unknown }>('SELECT dados FROM bytes WHERE id = ?', [i ? `${id}:${i}` : id]);
    if (!row) return null;
    out.push(toBytes(row.dados));
  }
  if (out.length === 1) return out[0]!;
  const whole = new Uint8Array(out.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of out) {
    whole.set(p, at);
    at += p.length;
  }
  return whole;
}

/** Sem o banco das imagens (o binding faltando), elas ficam indisponíveis; o resto da nuvem segue. */
export function imagesDbOf(deps: Deps): Db {
  if (!deps.imagesDb) throw new HttpError(503, 'imagens-indisponiveis', 'As imagens estão fora do ar agora. Elas continuam neste aparelho.');
  return deps.imagesDb;
}

export interface ImageUsage {
  imagens: number;
  bytes: number;
}

/** Quanto a conta (ou a nuvem inteira, `ALL`) guarda. */
export async function usageOf(db: Db, userId: string): Promise<ImageUsage> {
  const row = await db.first<{ imagens: number; bytes: number }>('SELECT imagens, bytes FROM imagens_uso WHERE usuario_id = ?', [userId]);
  return { imagens: row?.imagens ?? 0, bytes: row?.bytes ?? 0 };
}

/** O resumo para o site e para a checagem diária: o que usa, a cota e quanto falta. */
export function room(used: ImageUsage, quota: number): { imagens: number; bytes: number; cota: number; livre: number } {
  return { imagens: used.imagens, bytes: used.bytes, cota: quota, livre: Math.max(0, quota - used.bytes) };
}

/** Os ids das imagens e das pixel arts num texto (`murall://imagem/ID`, `murall://pixel/ID`), sem repetir, até `max`. */
export function imageIdsIn(text: string, max = 1000): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/murall:\/\/(?:imagem|pixel)\/([A-Za-z0-9_-]{22})(?![A-Za-z0-9_-])/g)) {
    out.add(m[1]!);
    if (out.size >= max) break;
  }
  return [...out];
}

/** A pessoa está na anotação (é a dona, está entre as pessoas ou no grupo dela): o pedaço de SQL, com o id da pessoa em `?` três vezes. */
const IN_NOTE = inNoteSql('n');
/** A pessoa está no quadro `q` (a dona, as pessoas dele, o grupo dele ou a anotação `cv-` do canvas): o id dela em `?` sete vezes. */
const IN_BOARD =
  '(q.apagado_em IS NULL AND (q.usuario_id = ? OR EXISTS (SELECT 1 FROM quadro_membros qm WHERE qm.quadro_id = q.id AND qm.usuario_id = ?) ' +
  'OR (q.grupo_id IS NOT NULL AND (EXISTS (SELECT 1 FROM grupo_membros gm WHERE gm.grupo_id = q.grupo_id AND gm.usuario_id = ?) ' +
  'OR EXISTS (SELECT 1 FROM grupos gg WHERE gg.id = q.grupo_id AND gg.dono_id = ?))) ' +
  `OR EXISTS (SELECT 1 FROM notas cn WHERE cn.id = ('cv-' || q.id) AND (cn.dono_id = q.usuario_id OR cn.criado_por = q.usuario_id) AND ${inNoteSql('cn')})))`;

/**
 * A imagem e quem pode vê-la, conferido agora (rodada 4): `publica`, alguém a mostra no mural público e
 * pode mostrar (o dono, ou quem está numa compartilhada que a usa); `membro`, quem pede está numa
 * compartilhada que a usa (com `viewer` null, falso).
 */
export async function imageAccess(
  db: Db,
  id: string,
  viewer: string | null,
): Promise<{ dono_id: string; tipo: string; bytes: number; pronta: number; publica: number; membro: number } | null> {
  const v = viewer ?? '';
  return db.first(
    'SELECT i.dono_id, i.tipo, i.bytes, i.pronta, ' +
      'EXISTS (SELECT 1 FROM imagem_publica p WHERE p.imagem_id = i.id AND (p.usuario_id = i.dono_id OR EXISTS (' +
      'SELECT 1 FROM nota_imagens ni JOIN notas n ON n.id = ni.nota_id WHERE ni.imagem_id = i.id AND ' +
      "n.grupo_id IS NULL AND (NOT json_valid(n.dados) OR COALESCE(json_extract(n.dados, '$.private'), 0) = 0) AND " +
      '(n.dono_id = p.usuario_id OR EXISTS (SELECT 1 FROM nota_membros m WHERE m.nota_id = n.id AND m.usuario_id = p.usuario_id))))) OR ' +
      // a imagem de uma anotação de um grupo público (PLANO-COMPARTILHAR.md, 4.6)
      'EXISTS (SELECT 1 FROM nota_imagens ni JOIN notas n ON n.id = ni.nota_id JOIN grupos g ON g.id = n.grupo_id WHERE ni.imagem_id = i.id AND g.publico = 1) OR ' +
      // a imagem de um quadro público do dono (PLANO-QUADRO-LIVRE.md, 4.8)
      'EXISTS (SELECT 1 FROM quadro_imagens qi JOIN quadros q ON q.id = qi.quadro_id WHERE qi.imagem_id = i.id AND q.usuario_id = i.dono_id ' +
      'AND q.publico = 1 AND q.apagado_em IS NULL) OR ' +
      // a imagem de um quadro de um grupo público (PLANO-COMPARTILHAR.md, rodada 6; também pela anotação `cv-` do canvas)
      'EXISTS (SELECT 1 FROM quadro_imagens qi JOIN quadros q ON q.id = qi.quadro_id JOIN grupos g ON g.id = q.grupo_id ' +
      'WHERE qi.imagem_id = i.id AND g.publico = 1 AND q.apagado_em IS NULL) OR ' +
      "EXISTS (SELECT 1 FROM quadro_imagens qi JOIN quadros q ON q.id = qi.quadro_id JOIN notas cn ON cn.id = ('cv-' || q.id) JOIN grupos g ON g.id = cn.grupo_id " +
      'WHERE qi.imagem_id = i.id AND g.publico = 1 AND q.apagado_em IS NULL AND (cn.dono_id = q.usuario_id OR cn.criado_por = q.usuario_id)) AS publica, ' +
      `(EXISTS (SELECT 1 FROM nota_imagens ni JOIN notas n ON n.id = ni.nota_id WHERE ni.imagem_id = i.id AND ${IN_NOTE}) OR ` +
      // quem está num quadro compartilhado (pelo quadro, pelo grupo dele ou pela anotação do canvas) vê as imagens dele
      `EXISTS (SELECT 1 FROM quadro_imagens qi JOIN quadros q ON q.id = qi.quadro_id WHERE qi.imagem_id = i.id AND ${IN_BOARD})) AS membro ` +
      'FROM imagens i WHERE i.id = ?',
    [v, v, v, v, v, v, v, v, v, v, id],
  );
}

/**
 * As imagens que a pessoa mostra no mural público passam a ser estas (a parte `imagens` do envio do
 * mural): sai o que não está na lista, entra o que falta. Só grava o que mudou. `guard`: a condição de
 * a gravação do mural ter valido (a marca dele). Quem pode mostrar é conferido na entrega.
 */
export function publishStatements(userId: string, ids: readonly string[], guard: { sql: string; params: SqlValue[] }): Statement[] {
  const list = JSON.stringify(ids);
  return [
    {
      sql: `DELETE FROM imagem_publica WHERE usuario_id = ? AND imagem_id NOT IN (SELECT value FROM json_each(?)) AND EXISTS (${guard.sql})`,
      params: [userId, list, ...guard.params],
    },
    {
      sql: `INSERT OR IGNORE INTO imagem_publica (imagem_id, usuario_id) SELECT value, ? FROM json_each(?) WHERE EXISTS (${guard.sql})`,
      params: [userId, list, ...guard.params],
    },
  ];
}

/**
 * A parte `imagens` do envio do mural: `{ "publicas": [ids], "usadas": [ids] }` (as do mural público, e
 * todas as que o mural usa). Cada lista que não veio (ou não serve) é null: aquilo não muda.
 */
export function parseImagesPart(raw: unknown): { publicas: string[] | null; usadas: string[] | null } {
  const none = { publicas: null, usadas: null };
  if (typeof raw !== 'string' || raw.length > 400_000) return none;
  try {
    const data = JSON.parse(raw) as { publicas?: unknown; usadas?: unknown } | null;
    const ids = (list: unknown, max: number) =>
      Array.isArray(list) ? [...new Set(list.filter((x): x is string => typeof x === 'string' && IMAGE_ID.test(x)))].slice(0, max) : null;
    return { publicas: ids(data?.publicas, 1000), usadas: ids(data?.usadas, 12_000) };
  } catch {
    return none;
  }
}

/** Uma imagem que nenhuma anotação usa há mais que isto sai (a limpeza diária), com os bytes. */
export const LOOSE_DAYS = 30;
/** A imagem subida há menos que isto nunca é marcada solta (o texto que a usa pode ainda estar chegando). */
export const LOOSE_GRACE_MS = DAY_MS;

/**
 * As imagens do dono que o mural não usa mais (nem uma compartilhada) ficam marcadas soltas desde agora;
 * as que voltaram a ser usadas perdem a marca. Só as do dono, e só as subidas há mais de um dia.
 * `guard`: a condição de a gravação do mural ter valido.
 */
export function looseStatements(userId: string, used: readonly string[], now: Date, guard: { sql: string; params: SqlValue[] }): Statement[] {
  const list = JSON.stringify(used);
  return [
    {
      sql:
        'UPDATE imagens SET solta_desde = ? WHERE dono_id = ? AND solta_desde IS NULL AND criada_em < ? ' +
        'AND id NOT IN (SELECT value FROM json_each(?)) AND id NOT IN (SELECT imagem_id FROM nota_imagens) ' +
        // a que só um quadro do Quadro livre usa nunca fica solta (PLANO-QUADRO-LIVRE.md, 7.6)
        'AND id NOT IN (SELECT imagem_id FROM quadro_imagens) ' +
        `AND EXISTS (${guard.sql})`,
      params: [now.toISOString(), userId, new Date(now.getTime() - LOOSE_GRACE_MS).toISOString(), list, ...guard.params],
    },
    {
      sql:
        'UPDATE imagens SET solta_desde = NULL WHERE dono_id = ? AND solta_desde IS NOT NULL ' +
        `AND (id IN (SELECT value FROM json_each(?)) OR id IN (SELECT imagem_id FROM nota_imagens) OR id IN (SELECT imagem_id FROM quadro_imagens)) AND EXISTS (${guard.sql})`,
      params: [userId, list, ...guard.params],
    },
  ];
}

/** Quantas imagens do dono `looseStatements` muda (para contar na cota só o que muda). */
export async function looseChanges(db: Db, userId: string, used: readonly string[], now: Date): Promise<number> {
  const rows = await db.all<{ id: string; solta_desde: string | null; criada_em: string; na_nota: number }>(
    'SELECT id, solta_desde, criada_em, (EXISTS (SELECT 1 FROM nota_imagens ni WHERE ni.imagem_id = imagens.id) OR ' +
      'EXISTS (SELECT 1 FROM quadro_imagens qi WHERE qi.imagem_id = imagens.id)) AS na_nota FROM imagens WHERE dono_id = ?',
    [userId],
  );
  const set = new Set(used);
  const grace = now.getTime() - LOOSE_GRACE_MS;
  return rows.filter((r) => {
    const inUse = set.has(r.id) || !!r.na_nota;
    return r.solta_desde === null ? !inUse && Date.parse(r.criada_em) < grace : inUse;
  }).length;
}

/** Das imagens que o mural usa, as que não estão na nuvem (o site que ainda as tem manda de novo). */
export async function missingOf(db: Db, used: readonly string[]): Promise<string[]> {
  if (used.length === 0) return [];
  const rows = await db.all<{ id: string }>('SELECT value AS id FROM json_each(?) WHERE value NOT IN (SELECT id FROM imagens)', [JSON.stringify(used)]);
  return rows.map((r) => r.id);
}

/**
 * Apaga as imagens soltas há mais de `LOOSE_DAYS` dias que nenhuma compartilhada usa (a limpeza diária):
 * os bytes antes, os dados depois. Até 500 por dia.
 */
export async function dropLoose(deps: Deps, now: Date): Promise<number> {
  const old = await deps.db.all<{ id: string; dono_id: string; bytes: number }>(
    'SELECT id, dono_id, bytes FROM imagens WHERE solta_desde IS NOT NULL AND solta_desde < ? AND id NOT IN (SELECT imagem_id FROM nota_imagens) ' +
      'AND id NOT IN (SELECT imagem_id FROM quadro_imagens) LIMIT 500',
    [new Date(now.getTime() - LOOSE_DAYS * DAY_MS).toISOString()],
  );
  if (old.length === 0) return 0;
  await dropBytes(deps, old);
  await deps.db.batch(dropStatements(old));
  return old.length;
}

/**
 * As imagens que a anotação compartilhada usa passam a ser as do texto dela (e da versão em conflito):
 * sai o que não está, entra o que falta. `guard`: a condição de a gravação da anotação ter valido.
 */
export function noteImageStatements(noteId: string, texts: readonly string[], guard?: { sql: string; params: SqlValue[] }): Statement[] {
  const list = JSON.stringify([...new Set(texts.flatMap((t) => imageIdsIn(t, 200)))]);
  const when = guard ? ` AND EXISTS (${guard.sql})` : '';
  const extra = guard?.params ?? [];
  return [
    { sql: `DELETE FROM nota_imagens WHERE nota_id = ? AND imagem_id NOT IN (SELECT value FROM json_each(?))${when}`, params: [noteId, list, ...extra] },
    { sql: `INSERT OR IGNORE INTO nota_imagens (nota_id, imagem_id) SELECT ?, value FROM json_each(?) WHERE 1${when}`, params: [noteId, list, ...extra] },
  ];
}

/**
 * Tirar imagens (os dados e a conta delas). Os bytes saem antes, do outro banco (`dropBytes`), para nunca
 * sobrar byte sem dono. A conta só desce pelo que ainda existe em `imagens` (dois apagares ao mesmo tempo
 * descontam uma vez só): em lote via `json_each`, mantendo 6 statements mesmo para centenas de imagens.
 */
export function dropStatements(images: readonly { id: string; dono_id: string; bytes: number }[]): Statement[] {
  if (images.length === 0) return [];
  const ids = JSON.stringify([...new Set(images.map((img) => img.id))]);
  return [
    {
      sql:
        'UPDATE imagens_uso SET ' +
        'imagens = imagens - (SELECT COUNT(*) FROM imagens WHERE dono_id = imagens_uso.usuario_id AND id IN (SELECT value FROM json_each(?))), ' +
        'bytes = bytes - (SELECT COALESCE(SUM(bytes), 0) FROM imagens WHERE dono_id = imagens_uso.usuario_id AND id IN (SELECT value FROM json_each(?))) ' +
        'WHERE usuario_id IN (SELECT DISTINCT dono_id FROM imagens WHERE id IN (SELECT value FROM json_each(?)))',
      params: [ids, ids, ids],
    },
    {
      sql:
        'UPDATE imagens_uso SET ' +
        'imagens = imagens - (SELECT COUNT(*) FROM imagens WHERE id IN (SELECT value FROM json_each(?))), ' +
        'bytes = bytes - (SELECT COALESCE(SUM(bytes), 0) FROM imagens WHERE id IN (SELECT value FROM json_each(?))) ' +
        'WHERE usuario_id = ?',
      params: [ids, ids, ALL],
    },
    { sql: 'DELETE FROM imagens WHERE id IN (SELECT value FROM json_each(?))', params: [ids] },
    // quem a mostrava e as anotações/quadros que a usavam
    { sql: 'DELETE FROM imagem_publica WHERE imagem_id IN (SELECT value FROM json_each(?))', params: [ids] },
    { sql: 'DELETE FROM nota_imagens WHERE imagem_id IN (SELECT value FROM json_each(?))', params: [ids] },
    { sql: 'DELETE FROM quadro_imagens WHERE imagem_id IN (SELECT value FROM json_each(?))', params: [ids] },
  ];
}

/** Até 100 parâmetros por consulta no D1: os ids vão em lotes. */
const CHUNK = 90;
/** Quantos statements no máximo por chamada a `imagesDb.batch` (evita estourar limites em contas grandes). */
const MAX_BATCH_STATEMENTS = 50;

export function chunks<T>(list: readonly T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/**
 * Tira os bytes destes ids do banco das imagens (sem ele, não há o que tirar).
 * Quando o tamanho (`bytes`) é informado, só gera chaves de pedaços extras (`id:1`, `id:2`…) se passar de `PART_BYTES`.
 */
export async function dropBytes(deps: Deps, items: readonly (string | { id: string; bytes?: number })[]): Promise<void> {
  if (!deps.imagesDb || items.length === 0) return;
  const all = items.flatMap((item) => {
    const id = typeof item === 'string' ? item : item.id;
    const size = typeof item === 'string' ? undefined : item.bytes;
    const parts = size === undefined ? PARTS_MAX : Math.max(1, Math.min(PARTS_MAX, Math.ceil(size / PART_BYTES)));
    return Array.from({ length: parts }, (_, i) => (i ? `${id}:${i}` : id));
  });
  const statements = chunks(all).map((part) => ({ sql: `DELETE FROM bytes WHERE id IN (${part.map(() => '?').join(', ')})`, params: [...part] }));
  for (const batch of chunks(statements, MAX_BATCH_STATEMENTS)) {
    await deps.imagesDb.batch(batch);
  }
}

/**
 * A recontagem de `imagens_uso` a partir de `imagens` (a limpeza diária): se um lote falhou no meio ou
 * algo se perdeu, a conta volta a bater com o que está guardado. Lê uma linha por imagem; grava uma por
 * conta com imagens.
 */
export function recountStatements(): Statement[] {
  return [
    { sql: 'DELETE FROM imagens_uso' },
    { sql: 'INSERT INTO imagens_uso (usuario_id, imagens, bytes) SELECT dono_id, COUNT(*), SUM(bytes) FROM imagens GROUP BY dono_id' },
    { sql: 'INSERT INTO imagens_uso (usuario_id, imagens, bytes) SELECT ?, COUNT(*), COALESCE(SUM(bytes), 0) FROM imagens', params: [ALL] },
  ];
}

/**
 * As imagens que ficaram no meio do envio (os dados gravados, os bytes talvez não) há mais de um dia:
 * as que têm bytes ficam prontas; as outras saem (e a conta desce). Roda na limpeza diária, fora da cota.
 */
export async function finishHalfSent(deps: Deps, now: Date): Promise<void> {
  if (!deps.imagesDb) return;
  const stale = await deps.db.all<{ id: string; dono_id: string; bytes: number }>(
    'SELECT id, dono_id, bytes FROM imagens WHERE pronta = 0 AND criada_em < ? LIMIT 500',
    [new Date(now.getTime() - HALF_SENT_MS).toISOString()],
  );
  if (stale.length === 0) return;
  const there = new Set<string>();
  for (const part of chunks(stale.map((s) => s.id))) {
    const rows = await deps.imagesDb.all<{ id: string }>(`SELECT id FROM bytes WHERE id IN (${part.map(() => '?').join(', ')})`, part);
    for (const r of rows) there.add(r.id);
  }
  // (a pixel art que parou no meio deixa pedaços sem o primeiro: saem junto)
  const missing = stale.filter((x) => !there.has(x.id));
  await dropBytes(deps, missing);
  const ready = stale.filter((s) => there.has(s.id));
  await deps.db.batch([
    ...chunks(ready.map((s) => s.id)).map((part) => ({ sql: `UPDATE imagens SET pronta = 1 WHERE id IN (${part.map(() => '?').join(', ')})`, params: [...part] })),
    ...dropStatements(missing),
  ]);
}
