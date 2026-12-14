import { Context, Hono } from 'hono';
import { brakeStatement, usedToday } from '../domain/brake';
import { formatCode, normalizeCode } from '../domain/code';
import { photoOut } from '../domain/photo';
import { write } from '../domain/quota';
import {
  Access,
  MAX_MEMBERS,
  MAX_NOTES_PER_USER,
  MAX_NOTE_BODY_CHARS,
  Role,
  canManage,
  canWrite,
  isPrivateNote,
  isRole,
  noteData,
  noteId,
  structureOf,
  titleOf,
} from '../domain/shared-note';
import { REF_RE } from '../domain/review';
import { Who, markStatements } from '../domain/shared-public';
import { HttpError } from '../errors';
import { Deps, Statement } from '../ports';
import { readJson, sessionOf } from './http';
import { imageIdsIn, noteImageStatements } from '../domain/image';
import { MAX_GROUP_NOTES, asRole, groupId, widest } from '../domain/shared-group';

/**
 * As anotações compartilhadas (ver `domain/shared-note.ts` e a migração 0011).
 *
 * - `GET /v1/eu/notas`: as anotações em que a pessoa está (dela e com ela), só o id, a `versao` e o
 *   papel: o site baixa de novo só as que mudaram, com `GET /v1/eu/notas/detalhes?ids=…`.
 * - `POST /v1/notas`: o dono compartilha uma anotação dele (o conteúdo e, se quiser, já as pessoas).
 * - `PUT /v1/notas/:id`: grava o conteúdo, dizendo em qual `rev` se baseou. Se outra pessoa gravou
 *   antes, responde 409 com a anotação de agora, e o site junta as duas e tenta de novo. Um conflito
 *   (os dois mexeram no mesmo trecho de jeitos diferentes) vai junto (`conflito.b`) e fica guardado até
 *   alguém que escreve escolher (`resolver`).
 * - `PUT`/`DELETE /v1/notas/:id/membros/:codigo`: o dono e os gestores põem, trocam o papel e tiram
 *   pessoas; qualquer um sai sozinho (`/membros/eu`).
 * - `DELETE /v1/notas/:id`: só o dono apaga, para todos.
 * - Em lote (PLANO-GRANDES-VOLUMES.md): `POST /v1/notas/apagar` apaga (ou sai de) muitas de uma vez, e
 *   `POST /v1/notas/lote` cria e grava muitas. As regras são as de uma só, e cada anotação tem a resposta dela.
 *
 * Quem entra recebe o aviso "compartilhou uma nota com você" no correio (atividade 'compartilhou'),
 * que some quando a pessoa sai.
 */

/** Quantas pessoas novas uma conta põe em anotações por dia (cada uma recebe um aviso). */
export const MAX_SHARES_PER_DAY = 100;
/** Quantas anotações o pedido de detalhes devolve de uma vez. */
export const MAX_DETAILS = 25;
/** Quantas anotações um pedido de apagar (ou de sair) leva. */
export const MAX_BULK_REMOVE = 500;
/** Quantas anotações um lote de criar e gravar leva. */
export const MAX_BULK_ITEMS = 40;
/**
 * O maior lote de criar e gravar, em letras: ele vai ao banco como um parâmetro só, que o D1 aceita até 2 MB (uma
 * letra japonesa são 3 bytes, e as aspas do conteúdo ganham uma barra). A anotação maior que isto vai sozinha.
 */
export const MAX_BULK_CHARS = 500_000;
/** O intervalo mínimo entre duas gravações da mesma pessoa na mesma anotação. */
export const MIN_EDIT_MS = 1_000;

interface NoteRow {
  id: string;
  dono_id: string;
  /** O grupo compartilhado da anotação (migração 0025); null: a compartilhada solta. */
  grupo_id: string | null;
  /** Quem a escreveu (só nas de grupo: o dono dela é o dono do grupo). */
  criado_por: string | null;
  rev: number;
  versao: number;
  dados: string;
  conflito: string | null;
  criado_em: string;
  atualizado_em: string;
  atualizado_por: string;
}

/** A anotação com o papel de quem pede: o dela, o do grupo dela e o que vale. */
interface Seen<N = NoteRow> {
  n: N;
  access: Access | null;
  /** O papel pela própria anotação (quem foi posto nela), e o do grupo dela. */
  own: Access | null;
  inGroup: Access | null;
}

/** O que basta de uma anotação para decidir quem a apaga (sem o conteúdo, que pode ser grande). */
type LightRow = Pick<NoteRow, 'id' | 'dono_id' | 'grupo_id' | 'criado_por'>;

interface Person {
  id: string;
  codigo: string;
  nome: string;
  foto: string | null;
}

interface StoredConflict {
  a: unknown;
  b: unknown;
  autorA: string;
  autorB: string;
  em: string;
}

export function noteRoutes(app: Hono, deps: Deps): void {
  const session = (c: Context) => sessionOf(deps, c);

  const notFound = () => new HttpError(404, 'nota-nao-encontrada', 'Essa anotação não está mais compartilhada com você.');

  async function note(id: string): Promise<NoteRow | null> {
    return deps.db.first<NoteRow>('SELECT * FROM notas WHERE id = ?', [id]);
  }

  /**
   * O papel de `userId` na anotação (null: não está nela): o da própria anotação ou o do grupo dela, o mais
   * aberto (PLANO-COMPARTILHAR.md, 3.4). O dono do grupo é o dono das anotações dele.
   */
  async function accessOf(n: NoteRow, userId: string): Promise<Access | null> {
    if (n.dono_id === userId) return 'dono';
    const m = await deps.db.first<{ papel: string }>('SELECT papel FROM nota_membros WHERE nota_id = ? AND usuario_id = ?', [n.id, userId]);
    const own = m && isRole(m.papel) ? m.papel : null;
    if (!n.grupo_id) return own;
    return widest(own, await groupRole(n.grupo_id, userId));
  }

  /**
   * As anotações pedidas com o papel de `userId` em cada uma, numa consulta só (a lista vai como um JSON: um
   * parâmetro para qualquer quantidade). As que não existem não vêm. As mesmas regras de `accessOf`.
   */
  async function seen<N extends LightRow = NoteRow>(ids: readonly string[], userId: string, columns = 'n.*'): Promise<Map<string, Seen<N>>> {
    const rows = await deps.db.all<N & { papel_nota: string | null; grupo_dono: string | null; papel_grupo: string | null }>(
      `SELECT ${columns}, m.papel AS papel_nota, g.dono_id AS grupo_dono, gm.papel AS papel_grupo FROM notas n ` +
        'LEFT JOIN nota_membros m ON m.nota_id = n.id AND m.usuario_id = ? ' +
        'LEFT JOIN grupos g ON g.id = n.grupo_id ' +
        'LEFT JOIN grupo_membros gm ON gm.grupo_id = n.grupo_id AND gm.usuario_id = ? ' +
        'WHERE n.id IN (SELECT value FROM json_each(?))',
      [userId, userId, JSON.stringify(ids)],
    );
    const out = new Map<string, Seen<N>>();
    for (const { papel_nota, grupo_dono, papel_grupo, ...rest } of rows) {
      const n = rest as unknown as N;
      const own = isRole(papel_nota) ? papel_nota : null;
      const inGroup: Access | null = !n.grupo_id || grupo_dono === null ? null : grupo_dono === userId ? 'dono' : asRole(papel_grupo);
      out.set(n.id, { n, own, inGroup, access: n.dono_id === userId ? 'dono' : n.grupo_id ? widest(own, inGroup) : own });
    }
    return out;
  }

  /** Quem pede apaga a anotação para todos? O dono; numa de grupo, também os gestores, e o editor a que ele escreveu (resposta P3). */
  const mayDelete = ({ n, access, inGroup }: Seen<LightRow>, userId: string): boolean =>
    access === 'dono' || canManage(inGroup) || (canWrite(inGroup) && n.criado_por === userId);

  const cannotDelete = (n: LightRow): HttpError =>
    n.grupo_id
      ? new HttpError(403, 'so-quem-escreveu', 'Num grupo, o editor apaga só as anotações que escreveu. As outras, o dono e os gestores.')
      : new HttpError(403, 'so-dono', 'Só o dono apaga a anotação para todos. Você pode sair dela.');

  /** O papel de `userId` num grupo compartilhado (null: não está nele, ou o grupo não existe). */
  async function groupRole(grupoId: string, userId: string): Promise<Access | null> {
    const g = await deps.db.first<{ dono_id: string; papel: string | null }>(
      'SELECT g.dono_id, m.papel FROM grupos g LEFT JOIN grupo_membros m ON m.grupo_id = g.id AND m.usuario_id = ? WHERE g.id = ?',
      [userId, grupoId],
    );
    if (!g) return null;
    return g.dono_id === userId ? 'dono' : asRole(g.papel);
  }

  /** O grupo e o papel de quem pede, ou 404. */
  async function groupFor(id: string, userId: string): Promise<{ dono_id: string; access: Access }> {
    const g = await deps.db.first<{ dono_id: string }>('SELECT dono_id FROM grupos WHERE id = ?', [id]);
    const access = g ? await groupRole(id, userId) : null;
    if (!g || !access) throw new HttpError(404, 'grupo-nao-encontrado', 'Esse grupo não está mais compartilhado com você.');
    return { dono_id: g.dono_id, access };
  }

  /** Quantas anotações o grupo já tem. */
  async function groupCount(grupoId: string): Promise<number> {
    return (await deps.db.first<{ n: number }>('SELECT COUNT(*) AS n FROM notas WHERE grupo_id = ?', [grupoId]))?.n ?? 0;
  }

  const groupFull = () => new HttpError(429, 'grupo-cheio', `O grupo já tem ${MAX_GROUP_NOTES} anotações, o máximo.`);

  /**
   * O id é o de uma ficha à mostra no mural de outra pessoa: só pode ser cópia (o id nasce sorteado em
   * cada mural). Compartilhada com a dona do id, a ficha dela ganharia um id novo (as duas não cabem no
   * mesmo mural) e perderia os comentários, as reações e os links; e ninguém toma de antemão o id de uma
   * ficha que ela ainda vai compartilhar.
   */
  async function idFree(id: string, userId: string): Promise<void> {
    if (await deps.db.first('SELECT 1 AS x FROM usuarios WHERE id <> ? AND fichas_publicas IS NOT NULL AND instr(fichas_publicas, ?) > 0 LIMIT 1', [userId, JSON.stringify(id)])) {
      throw idInUse();
    }
  }

  /** Uma anotação nova num grupo compartilhado, escrita por `userId` (que escreve no grupo). */
  async function createInGroup(userId: string, id: string, grupoId: string, dados: string) {
    const g = await groupFor(grupoId, userId);
    if (!canWrite(g.access)) throw new HttpError(403, 'so-leitura', 'Você pode ler este grupo, mas não escrever nele.');
    if ((await groupCount(grupoId)) >= MAX_GROUP_NOTES) throw groupFull();
    await idFree(id, userId);
    const at = deps.now().toISOString();
    const row: NoteRow = { id, dono_id: g.dono_id, grupo_id: grupoId, criado_por: userId, rev: 1, versao: 1, dados, conflito: null, criado_em: at, atualizado_em: at, atualizado_por: userId };
    try {
      await write(
        deps,
        [
          {
            sql: 'INSERT INTO notas (id, dono_id, grupo_id, criado_por, rev, versao, dados, criado_em, atualizado_em, atualizado_por) VALUES (?, ?, ?, ?, 1, 1, ?, ?, ?, ?)',
            params: [id, g.dono_id, grupoId, userId, dados, at, at, userId],
          },
          ...noteImageStatements(id, [dados]),
          ...boardsFollow(id, groupWho(grupoId)),
        ],
        2 + 2 * imageIdsIn(dados, 200).length + (id.startsWith('cv-') ? MAX_MEMBERS : 0),
      );
    } catch (error) {
      // dois pedidos iguais ao mesmo tempo: o outro criou; devolve a de agora
      const now2 = await note(id);
      if (error instanceof HttpError || !now2 || now2.grupo_id !== grupoId) throw error;
      return detail(now2, g.access);
    }
    return detail(row, g.access);
  }

  /** A anotação e o papel de quem pede, ou 404 (para quem não está nela, ela não existe). */
  async function mine(id: string, userId: string): Promise<{ n: NoteRow; access: Access }> {
    const n = await note(id);
    const access = n ? await accessOf(n, userId) : null;
    if (!n || !access) throw notFound();
    return { n, access };
  }

  async function byCode(input: unknown): Promise<Person> {
    const code = typeof input === 'string' ? normalizeCode(input) : null;
    if (!code) throw new HttpError(400, 'codigo-invalido', 'Esse código não existe. Confira: ele tem 8 letras e números.');
    const p = await deps.db.first<Person>('SELECT id, codigo, nome, foto FROM usuarios WHERE codigo = ?', [code]);
    if (!p) throw new HttpError(404, 'pessoa-nao-encontrada', `Não achei ninguém com o código ${formatCode(code)}.`);
    return p;
  }

  /** O dono e todo mundo que está na anotação (para marcar o mural público de cada um). */
  const everyone = (id: string): Who => ({ sql: 'SELECT dono_id FROM notas WHERE id = ? UNION SELECT usuario_id FROM nota_membros WHERE nota_id = ?', params: [id, id] });

  /** Quem está num grupo compartilhado (o dono e as pessoas). */
  const groupWho = (grupoId: string): Who => ({ sql: 'SELECT dono_id FROM grupos WHERE id = ? UNION SELECT usuario_id FROM grupo_membros WHERE grupo_id = ?', params: [grupoId, grupoId] });

  /**
   * O quadro de um canvas segue a anotação dele (PLANO-CANVAS.md, 6; o acesso em routes/boards.ts): quem entra, sai
   * ou muda de papel na anotação `cv-` pede a lista dos quadros de novo (o quadro aparece, some ou muda de papel).
   * Nas outras anotações, nada.
   */
  const boardsFollow = (id: string, ...who: Who[]): Statement[] =>
    id.startsWith('cv-') ? who.map((w) => ({ sql: `UPDATE usuarios SET quadros_versao = quadros_versao + 1 WHERE id IN (${w.sql})`, params: w.params })) : [];

  const idInUse = () => new HttpError(409, 'nota-id-em-uso', 'Essa anotação não pode ser compartilhada assim. Faça uma cópia dela e tente de novo.');

  /** Recusa pôr `p` em mais uma anotação se ela já está no máximo. */
  async function roomFor(p: Person): Promise<void> {
    if ((await countFor(p.id)) >= MAX_NOTES_PER_USER) {
      throw new HttpError(429, 'notas-demais', `${p.nome} já está em ${MAX_NOTES_PER_USER} anotações compartilhadas, o máximo.`);
    }
  }

  const personOut = (p: Pick<Person, 'codigo' | 'nome' | 'foto'>) => {
    const foto = photoOut(p.foto);
    return { codigo: formatCode(p.codigo), nome: p.nome, ...(foto ? { foto } : {}) };
  };

  /** A anotação inteira, como o site recebe: o conteúdo, as pessoas, quem gravou por último e (para quem escreve) o conflito. */
  async function detail(n: NoteRow, access: Access) {
    return (await details([{ n, access }]))[0]!;
  }

  /** Várias anotações inteiras (ver `detail`), na ordem pedida, com as pessoas de todas em duas consultas. */
  async function details(list: readonly { n: NoteRow; access: Access }[]) {
    if (!list.length) return [];
    const members = await deps.db.all<Person & { nota_id: string; papel: string; criado_em: string }>(
      'SELECT m.nota_id, u.id, u.codigo, u.nome, u.foto, m.papel, m.criado_em FROM nota_membros m JOIN usuarios u ON u.id = m.usuario_id ' +
        'WHERE m.nota_id IN (SELECT value FROM json_each(?)) ORDER BY m.criado_em, u.codigo',
      [JSON.stringify(list.map((x) => x.n.id))],
    );
    const membersOf = new Map<string, typeof members>();
    for (const m of members) membersOf.set(m.nota_id, [...(membersOf.get(m.nota_id) ?? []), m]);
    const read = list.map(({ n, access }) => ({ n, access, conflict: canWrite(access) ? parseConflict(n.conflito) : null }));
    const ids = [...new Set(read.flatMap(({ n, conflict }) => [n.dono_id, n.atualizado_por, ...(n.criado_por ? [n.criado_por] : []), ...(conflict ? [conflict.autorA, conflict.autorB] : [])]))];
    const people = await deps.db.all<Person>('SELECT id, codigo, nome, foto FROM usuarios WHERE id IN (SELECT value FROM json_each(?))', [JSON.stringify(ids)]);
    const byId = new Map(people.map((p) => [p.id, personOut(p)]));
    const who = (id: string) => byId.get(id) ?? null;
    return read.map(({ n, access, conflict }) => {
      let dados: unknown = null;
      try {
        dados = JSON.parse(n.dados);
      } catch {
        dados = null;
      }
      return {
        id: n.id,
        dono: who(n.dono_id),
        papel: access,
        rev: n.rev,
        versao: n.versao,
        dados,
        membros: (membersOf.get(n.id) ?? []).filter((m) => isRole(m.papel)).map((m) => ({ ...personOut(m), papel: m.papel, desde: m.criado_em })),
        criadoEm: n.criado_em,
        atualizadoEm: n.atualizado_em,
        atualizadoPor: who(n.atualizado_por),
        // a de um grupo compartilhado: o grupo e quem a escreveu (o dono dela é o dono do grupo); quem a escreveu
        // fica também na que saiu do grupo (é como o site do dono sabe que ela veio de um e volta a ser só dele)
        ...(n.grupo_id ? { grupo: n.grupo_id } : {}),
        // (na solta, só para o dono: quem está nela por ele não esteve no grupo, e não vê quem a escreveu lá)
        ...(n.grupo_id || (n.criado_por && access === 'dono') ? { criadoPor: n.criado_por ? who(n.criado_por) : null } : {}),
        ...(conflict ? { conflito: { a: conflict.a, b: conflict.b, autorA: who(conflict.autorA), autorB: who(conflict.autorB), em: conflict.em } } : {}),
      };
    });
  }

  /** Quantas anotações compartilhadas a pessoa já tem (dela e com ela). */
  async function countFor(userId: string): Promise<number> {
    const row = await deps.db.first<{ n: number }>(
      // as de grupo têm o limite do grupo (MAX_GROUP_NOTES), não o da pessoa
      'SELECT (SELECT COUNT(*) FROM notas WHERE dono_id = ? AND grupo_id IS NULL) + (SELECT COUNT(*) FROM nota_membros WHERE usuario_id = ?) AS n',
      [userId, userId],
    );
    return row?.n ?? 0;
  }

  /** O freio de pôr gente nova: conta cada pessoa, mesmo as tiradas depois. */
  async function shareBrake(userId: string, now: Date, adding: number): Promise<void> {
    if (adding && (await usedToday(deps, userId, 'compartilhar', now)) + adding > MAX_SHARES_PER_DAY) {
      throw new HttpError(429, 'compartilhar-devagar', 'Você compartilhou com muita gente hoje. Tente de novo amanhã.');
    }
  }

  /** As gravações que põem `p` na anotação (ou trocam o papel dela), com o aviso se ela é nova ali. */
  function memberStatements(n: Pick<NoteRow, 'id' | 'dados'>, p: Person, role: Role, by: string, isNew: boolean, at: string, now: Date): Statement[] {
    if (!isNew) return [{ sql: 'UPDATE nota_membros SET papel = ? WHERE nota_id = ? AND usuario_id = ?', params: [role, n.id, p.id] }];
    return [
      {
        sql: 'INSERT INTO nota_membros (nota_id, usuario_id, papel, convidado_por, criado_em) VALUES (?, ?, ?, ?, ?)',
        params: [n.id, p.id, role, by, at],
      },
      // o aviso: um por pessoa e anotação (sair e entrar de novo avisa de novo)
      { sql: "DELETE FROM atividades WHERE tipo = 'compartilhou' AND alvo_id = ? AND ref = ?", params: [p.id, n.id] },
      {
        sql: "INSERT INTO atividades (tipo, autor_id, alvo_id, ref, resumo, criado_em) VALUES ('compartilhou', ?, ?, ?, ?, ?)",
        params: [by, p.id, n.id, JSON.stringify({ titulo: titleOf(n.dados), mural: 'anotacoes' }), at],
      },
      brakeStatement(by, 'compartilhar', now),
    ];
  }

  // As anotações em que a pessoa está: só o que muda (a versão) e o papel.
  // (com as dos grupos compartilhados em que ela está; numa que vem pelos dois caminhos, vale o papel mais aberto)
  app.get('/v1/eu/notas', async (c) => {
    const s = await session(c);
    const limit = MAX_NOTES_PER_USER * 2 + MAX_GROUP_NOTES * 4;
    const rows = await deps.db.all<{ id: string; versao: number; papel: string; grupo_id: string | null }>(
      "SELECT id, versao, 'dono' AS papel, grupo_id FROM notas WHERE dono_id = ? " +
        'UNION ALL SELECT n.id, n.versao, m.papel, n.grupo_id FROM nota_membros m JOIN notas n ON n.id = m.nota_id WHERE m.usuario_id = ? ' +
        'UNION ALL SELECT n.id, n.versao, g.papel, n.grupo_id FROM grupo_membros g JOIN notas n ON n.grupo_id = g.grupo_id WHERE g.usuario_id = ? ' +
        'LIMIT ?',
      [s.userId, s.userId, s.userId, limit],
    );
    const byId = new Map<string, { id: string; versao: number; papel: Access; grupo?: string }>();
    for (const r of rows) {
      const papel = r.papel === 'dono' ? 'dono' : asRole(r.papel);
      if (!papel) continue;
      // (o grupo, para o site baixar primeiro as do grupo que está aberto)
      byId.set(r.id, { id: r.id, versao: r.versao, papel: widest(byId.get(r.id)?.papel ?? null, papel)!, ...(r.grupo_id ? { grupo: r.grupo_id } : {}) });
    }
    // (no teto, a lista não está inteira: as que ficaram de fora não saíram, e o site não as tira)
    return c.json({ notas: [...byId.values()], ...(rows.length >= limit ? { cortada: true } : {}) });
  });

  // As anotações pedidas, inteiras (só as em que a pessoa está; as outras não vêm).
  app.get('/v1/eu/notas/detalhes', async (c) => {
    const s = await session(c);
    const ids = [...new Set((c.req.query('ids') ?? '').split(',').filter(Boolean))].slice(0, MAX_DETAILS);
    const found = await seen(ids.filter((id) => REF_RE.test(id)), s.userId);
    const out = await details(
      ids.flatMap((id) => {
        const x = found.get(id);
        return x?.access ? [{ n: x.n, access: x.access }] : [];
      }),
    );
    return c.json({ notas: out });
  });

  // Compartilhar uma anotação: ela passa a morar aqui, com o dono e as pessoas que vierem junto.
  //
  // Com `grupo`, a anotação nasce num grupo compartilhado (quem escreve nele: o dono, os gestores e os
  // editores): ela é do dono do grupo, e quem a escreveu fica em `criado_por`. Sem pessoas a mais.
  app.post('/v1/notas', async (c) => {
    const s = await session(c);
    const body = await readJson(c, MAX_NOTE_BODY_CHARS);
    const id = noteId(body['id']);
    const grupoId = body['grupo'] === undefined || body['grupo'] === null ? null : groupId(body['grupo']);
    const dados = noteData(body['dados'], id, !!grupoId);
    const existing = await note(id);
    if (existing) {
      // já compartilhada (o pedido de antes chegou e a resposta se perdeu): devolve como está
      if (existing.dono_id === s.userId) return c.json({ nota: await detail(existing, 'dono') }, 200);
      const access = grupoId && existing.grupo_id === grupoId ? await accessOf(existing, s.userId) : null;
      if (access) return c.json({ nota: await detail(existing, access) }, 200);
      throw idInUse();
    }
    // a anotação de um canvas é de quem tem o quadro (o id é `cv-` e o do quadro, PLANO-CANVAS.md D7): o id de um
    // quadro de outra conta (o público, visto na visita) não se toma de antemão
    if (id.startsWith('cv-')) {
      const board = await deps.db.first<{ usuario_id: string }>('SELECT usuario_id FROM quadros WHERE id = ?', [id.slice(3)]);
      if (board && board.usuario_id !== s.userId) throw idInUse();
    }
    if (grupoId) return c.json({ nota: await createInGroup(s.userId, id, grupoId, dados) }, 201);
    if ((await countFor(s.userId)) >= MAX_NOTES_PER_USER) {
      throw new HttpError(429, 'notas-demais', `Você já tem ${MAX_NOTES_PER_USER} anotações compartilhadas, o máximo.`);
    }
    await idFree(id, s.userId);
    const wanted = Array.isArray(body['membros']) ? body['membros'].slice(0, MAX_MEMBERS + 1) : [];
    const people = new Map<string, { p: Person; role: Role }>();
    for (const item of wanted) {
      const m = item as Record<string, unknown> | null;
      const role = m?.['papel'];
      if (!isRole(role)) throw new HttpError(400, 'papel-invalido', 'Escolha entre gestor, editor e leitor.');
      const p = await byCode(m?.['codigo']);
      if (p.id !== s.userId) people.set(p.id, { p, role });
    }
    if (people.size > MAX_MEMBERS) throw new HttpError(400, 'gente-demais', `Uma anotação tem até ${MAX_MEMBERS} pessoas além de você.`);
    // o limite de cada pessoa vale também para quem entra junto (como ao pôr alguém depois)
    for (const { p } of people.values()) await roomFor(p);
    const now = deps.now();
    await shareBrake(s.userId, now, people.size);
    const at = now.toISOString();
    const row: NoteRow = { id, dono_id: s.userId, grupo_id: null, criado_por: null, rev: 1, versao: 1, dados, conflito: null, criado_em: at, atualizado_em: at, atualizado_por: s.userId };
    try {
      await write(
        deps,
        [
          {
            sql: 'INSERT INTO notas (id, dono_id, rev, versao, dados, criado_em, atualizado_em, atualizado_por) VALUES (?, ?, 1, 1, ?, ?, ?, ?)',
            params: [id, s.userId, dados, at, at, s.userId],
          },
          ...[...people.values()].flatMap(({ p, role }) => memberStatements(row, p, role, s.userId, true, at, now)),
          // as imagens coladas nela: quem está na anotação passa a vê-las (ver domain/image.ts)
          ...noteImageStatements(id, [dados]),
          ...boardsFollow(id, everyone(id)),
        ],
        3 + 10 * people.size + 2 * imageIdsIn(dados, 200).length,
      );
    } catch (error) {
      // dois pedidos iguais ao mesmo tempo: o outro criou; devolve a de agora
      const now2 = await note(id);
      if (error instanceof HttpError || !now2) throw error;
      if (now2.dono_id !== s.userId) throw new HttpError(409, 'nota-id-em-uso', 'Essa anotação não pode ser compartilhada assim.');
      return c.json({ nota: await detail(now2, 'dono') }, 200);
    }
    return c.json({ nota: await detail(row, 'dono') }, 201);
  });

  // Gravar o conteúdo, a partir da `rev` que o site tinha.
  app.put('/v1/notas/:id', async (c) => {
    const s = await session(c);
    const id = noteId(c.req.param('id'));
    const { n, access } = await mine(id, s.userId);
    if (!canWrite(access)) throw new HttpError(403, 'so-leitura', 'Você pode ler esta anotação, mas não editar.');
    const body = await readJson(c, MAX_NOTE_BODY_CHARS);
    const base = body['base'];
    if (typeof base !== 'number' || !Number.isSafeInteger(base) || base < 1) {
      throw new HttpError(400, 'sem-rev', 'Faltou dizer em qual versão da anotação a edição se baseia.');
    }
    if (base !== n.rev) return c.json({ erro: 'conflito', mensagem: 'Outra pessoa gravou antes. Juntando as duas edições.', nota: await detail(n, access) }, 409);
    const dados = noteData(body['dados'], id, !!n.grupo_id);
    const raw = body['conflito'] as Record<string, unknown> | undefined;
    const other = raw && typeof raw === 'object' && !Array.isArray(raw) ? noteData(raw['b'], id, !!n.grupo_id) : null;
    const pending = parseConflict(n.conflito);
    // O editor escreve, mas não muda a estrutura (o site nem mostra; aqui é a garantia). Escolhendo num
    // conflito, vale a estrutura de uma das duas versões (a outra pode ter vindo de um gestor).
    if (!canManage(access)) {
      const allowed = new Set([structureOf(n.dados)]);
      if (body['resolver'] === true && other === null && pending) for (const v of [pending.a, pending.b]) allowed.add(structureOf(JSON.stringify(v)));
      if (!allowed.has(structureOf(dados)) || (other !== null && structureOf(other) !== structureOf(n.dados))) {
        throw new HttpError(403, 'so-gestor', 'Só o dono e os gestores mudam quem vê esta anotação.');
      }
    }
    const now = deps.now();
    if (n.atualizado_por === s.userId && now.getTime() - Date.parse(n.atualizado_em) < MIN_EDIT_MS) {
      throw new HttpError(429, 'devagar', 'Muitas gravações seguidas. A próxima vai daqui a pouco.');
    }
    const at = now.toISOString();
    // o conflito: o de antes fica (até alguém escolher), um novo toma o lugar dele, `resolver` tira
    let conflict = n.conflito;
    if (other !== null) {
      conflict = JSON.stringify({ a: JSON.parse(dados), b: JSON.parse(other), autorA: n.atualizado_por, autorB: s.userId, em: at } satisfies StoredConflict);
    } else if (body['resolver'] === true) {
      conflict = null;
    }
    // virou privada: some do mural público de todos que estão nela (a cópia de cada um só muda quando o
    // site dele abre; ver domain/shared-public.ts), se a gravação entrou mesmo
    const hiding = !isPrivateNote(n.dados) && isPrivateNote(dados);
    const people = hiding ? ((await deps.db.first<{ n: number }>('SELECT COUNT(*) AS n FROM nota_membros WHERE nota_id = ?', [id]))?.n ?? 0) + 1 : 0;
    const [result] = await write(
      deps,
      [
        {
          sql:
            'UPDATE notas SET rev = rev + 1, versao = versao + 1, dados = ?, conflito = ?, atualizado_em = ?, atualizado_por = ? ' +
            'WHERE id = ? AND rev = ?',
          params: [dados, conflict, at, s.userId, id, base],
        },
        ...(hiding
          ? [
              ...markStatements(everyone(id), now, id, {
                sql: 'SELECT 1 FROM notas WHERE id = ? AND rev = ? AND atualizado_em = ? AND atualizado_por = ?',
                params: [id, base + 1, at, s.userId],
              }),
              // canvas que virou privado (ex.: por um gestor): o quadro deixa de ser público na hora, sem esperar o dono abrir o site
              ...(id.startsWith('cv-')
                ? [
                    {
                      sql: 'UPDATE quadros SET publico = 0 WHERE id = ? AND publico = 1 AND EXISTS (SELECT 1 FROM notas WHERE id = ? AND rev = ? AND atualizado_em = ? AND atualizado_por = ?)',
                      params: [id.slice(3), id, base + 1, at, s.userId],
                    },
                  ]
                : []),
            ]
          : []),
        // as imagens coladas nela (e na versão em conflito), se a gravação entrou
        ...noteImageStatements(id, [dados, ...(conflict ? [conflict] : [])], {
          sql: 'SELECT 1 FROM notas WHERE id = ? AND rev = ? AND atualizado_em = ? AND atualizado_por = ?',
          params: [id, base + 1, at, s.userId],
        }),
      ],
      2 + 2 * people + 2 * imageIdsIn(dados + (conflict ?? ''), 200).length,
    );
    if (!result || result.changes === 0) {
      // outra gravação entrou entre a leitura e esta: a de agora volta para juntar (reconfere o papel, que pode ter mudado)
      const current = await note(id);
      const nowAccess = current ? await accessOf(current, s.userId) : null;
      if (!current || !nowAccess) throw notFound();
      return c.json({ erro: 'conflito', mensagem: 'Outra pessoa gravou antes. Juntando as duas edições.', nota: await detail(current, nowAccess) }, 409);
    }
    const saved = await note(id);
    return c.json({ nota: await detail(saved!, access) });
  });

  // Pôr alguém na anotação, ou trocar o papel de quem já está.
  app.put('/v1/notas/:id/membros/:codigo', async (c) => {
    const s = await session(c);
    const id = noteId(c.req.param('id'));
    const { n, access } = await mine(id, s.userId);
    if (!canManage(access)) throw new HttpError(403, 'so-gestor', 'Só o dono e os gestores escolhem quem está nesta anotação.');
    const body = await readJson(c);
    const role = body['papel'];
    if (!isRole(role)) throw new HttpError(400, 'papel-invalido', 'Escolha entre gestor, editor e leitor.');
    const p = await byCode(c.req.param('codigo'));
    if (p.id === n.dono_id) throw new HttpError(400, 'e-o-dono', `${p.id === s.userId ? 'Você é' : `${p.nome} é`} o dono desta anotação.`);
    if (p.id === s.userId) throw new HttpError(400, 'e-voce', 'Esse é você. Para mudar o seu papel, peça ao dono.');
    const current = await deps.db.first<{ papel: string }>('SELECT papel FROM nota_membros WHERE nota_id = ? AND usuario_id = ?', [id, p.id]);
    if (current?.papel === role) return c.json({ nota: await detail(n, access) });
    const now = deps.now();
    if (!current) {
      const members = await deps.db.first<{ n: number }>('SELECT COUNT(*) AS n FROM nota_membros WHERE nota_id = ?', [id]);
      if ((members?.n ?? 0) >= MAX_MEMBERS) throw new HttpError(400, 'gente-demais', `Uma anotação tem até ${MAX_MEMBERS} pessoas além do dono.`);
      await roomFor(p);
      await shareBrake(s.userId, now, 1);
    }
    const at = now.toISOString();
    try {
      await write(
        deps,
        [
          ...memberStatements(n, p, role, s.userId, !current, at, now),
          { sql: 'UPDATE notas SET versao = versao + 1 WHERE id = ?', params: [id] },
          ...boardsFollow(id, { sql: 'SELECT ?', params: [p.id] }),
        ],
        current ? 4 : 13,
      );
    } catch (error) {
      // dois pedidos para pôr a mesma pessoa ao mesmo tempo: o outro já a pôs (a chave da tabela
      // recusou este); devolve a anotação como ficou, em vez de um erro
      if (error instanceof HttpError || current) throw error;
      const now2 = await note(id);
      const joined = now2 ? await deps.db.first('SELECT 1 AS x FROM nota_membros WHERE nota_id = ? AND usuario_id = ?', [id, p.id]) : null;
      if (!now2 || !joined) throw error;
      return c.json({ nota: await detail(now2, access) }, 200);
    }
    const saved = await note(id);
    if (!saved) throw notFound();
    return c.json({ nota: await detail(saved, access) }, current ? 200 : 201);
  });

  // Tirar alguém (o dono e os gestores), ou sair (`eu`, qualquer um menos o dono).
  app.delete('/v1/notas/:id/membros/:codigo', async (c) => {
    const s = await session(c);
    const id = noteId(c.req.param('id'));
    const { n, access } = await mine(id, s.userId);
    const param = c.req.param('codigo');
    const target = param === 'eu' ? s.userId : (await byCode(param)).id;
    if (target === n.dono_id) {
      throw new HttpError(400, 'e-o-dono', target === s.userId ? 'Você é o dono: para tirar a anotação de todos, apague-a.' : 'Ninguém tira o dono da anotação.');
    }
    if (target !== s.userId && !canManage(access)) throw new HttpError(403, 'so-gestor', 'Só o dono e os gestores tiram alguém desta anotação.');
    const isMember = !!(await deps.db.first('SELECT 1 AS x FROM nota_membros WHERE nota_id = ? AND usuario_id = ?', [id, target]));
    // quem só está pelo grupo não sai de uma anotação dele por aqui (sai do grupo)
    if (target === s.userId && !isMember) {
      throw new HttpError(403, 'pelo-grupo', 'Você está nesta anotação pelo grupo: para sair dela, saia do grupo.');
    }
    // quem já não está (tirado por outro gestor, o mesmo pedido de novo): nada a gravar, e a versão de
    // todos não sobe à toa (cada um baixaria a anotação inteira de novo)
    if (target !== s.userId && !isMember) {
      return c.json({ nota: await detail(n, access) });
    }
    await write(
      deps,
      [
        { sql: 'DELETE FROM nota_membros WHERE nota_id = ? AND usuario_id = ?', params: [id, target] },
        { sql: "DELETE FROM atividades WHERE tipo = 'compartilhou' AND alvo_id = ? AND ref = ?", params: [target, id] },
        { sql: 'UPDATE notas SET versao = versao + 1 WHERE id = ?', params: [id] },
        // a anotação sai do mural público de quem saiu (ver domain/shared-public.ts)
        ...markStatements({ sql: 'SELECT ?', params: [target] }, deps.now(), id),
        ...boardsFollow(id, { sql: 'SELECT ?', params: [target] }),
      ],
      11,
    );
    if (target === s.userId) return c.json({ ok: true });
    const saved = await note(id);
    if (!saved) throw notFound();
    return c.json({ nota: await detail(saved, access) });
  });

  // Pôr a anotação num grupo compartilhado, ou tirar dela. Pôr: quem é dono da anotação e escreve no grupo
  // (ela passa a ser do dono do grupo, resposta P4). Tirar: o dono e os gestores do grupo (ela fica com o
  // dono do grupo, sem grupo). Trocar de um grupo para outro: as duas coisas.
  app.put('/v1/notas/:id/grupo', async (c) => {
    const s = await session(c);
    const id = noteId(c.req.param('id'));
    const { n, access } = await mine(id, s.userId);
    const body = await readJson(c);
    const target = body['grupo'] === null ? null : groupId(body['grupo']);
    if (target === n.grupo_id) return c.json({ nota: await detail(n, access) });
    if (n.grupo_id && !canManage(await groupRole(n.grupo_id, s.userId))) {
      throw new HttpError(403, 'so-gestor', 'Só o dono e os gestores tiram uma anotação do grupo.');
    }
    if (!n.grupo_id && n.dono_id !== s.userId) throw new HttpError(403, 'so-dono', 'Só o dono da anotação a põe num grupo.');
    let owner = n.dono_id;
    if (target) {
      const g = await groupFor(target, s.userId);
      if (!canWrite(g.access)) throw new HttpError(403, 'so-leitura', 'Você pode ler este grupo, mas não escrever nele.');
      if ((await groupCount(target)) >= MAX_GROUP_NOTES) throw groupFull();
      owner = g.dono_id;
    }
    // o conteúdo guardado como o do lugar novo: a pasta e as tags ficam só dentro de um grupo
    let stored: unknown = null;
    try {
      stored = JSON.parse(n.dados);
    } catch {
      stored = null;
    }
    const dados = noteData(stored, id, !!target);
    const at = deps.now().toISOString();
    // entrando num grupo compartilhado: a nota deixa de ir no mural público individual de quem estava nela
    const enteringGroup = !n.grupo_id && !!target;
    const membersCount = enteringGroup ? ((await deps.db.first<{ n: number }>('SELECT COUNT(*) AS n FROM nota_membros WHERE nota_id = ?', [id]))?.n ?? 0) + 1 : 0;
    const [result] = await write(
      deps,
      [
        {
          sql:
            'UPDATE notas SET grupo_id = ?, dono_id = ?, criado_por = COALESCE(criado_por, ?), dados = ?, rev = rev + 1, versao = versao + 1, ' +
            'atualizado_em = ?, atualizado_por = ? WHERE id = ? AND rev = ?',
          params: [target, owner, n.dono_id, dados, at, s.userId, id, n.rev],
        },
        // mudou de dono (foi para o grupo de outra pessoa): a conversa, as reações e os comentários fechados
        // vão junto, porque moram no mural do dono (pelo código dele), se a mudança entrou
        ...(owner === n.dono_id
          ? []
          : ['comentarios', 'reacoes', 'comentarios_fechados'].map((table) => ({
              sql: `UPDATE ${table} SET dono_id = ? WHERE dono_id = ? AND ref = ? AND EXISTS (SELECT 1 FROM notas WHERE id = ? AND rev = ? AND dono_id = ?)`,
              params: [owner, n.dono_id, id, id, n.rev + 1, owner],
            }))),
        ...(enteringGroup
          ? [
              ...markStatements(everyone(id), deps.now(), id, {
                sql: 'SELECT 1 FROM notas WHERE id = ? AND rev = ?',
                params: [id, n.rev + 1],
              }),
              // canvas entrando num grupo: o público passa a seguir o grupo (PUBLIC_BOARD), não o `quadros.publico` solto
              ...(id.startsWith('cv-')
                ? [
                    {
                      sql: 'UPDATE quadros SET publico = 0 WHERE id = ? AND publico = 1 AND EXISTS (SELECT 1 FROM notas WHERE id = ? AND rev = ?)',
                      params: [id.slice(3), id, n.rev + 1],
                    },
                  ]
                : []),
            ]
          : []),
        // o canvas: quem estava e quem passa a estar (as pessoas dela e as dos dois grupos)
        ...boardsFollow(id, everyone(id), ...[n.grupo_id, target].flatMap((g) => (g ? [groupWho(g)] : []))),
      ],
      (owner === n.dono_id ? 1 : 4) + 2 * membersCount + (id.startsWith('cv-') ? 3 * MAX_MEMBERS : 0),
    );
    const saved = await note(id);
    if (!saved) throw notFound();
    const now = await accessOf(saved, s.userId);
    if (!result || result.changes === 0) {
      if (!now) throw notFound();
      return c.json({ erro: 'conflito', mensagem: 'Outra pessoa gravou antes. Tente de novo.', nota: await detail(saved, now) }, 409);
    }
    // quem tirou e não está mais nela (a dona de antes, que a pôs num grupo de outra pessoa e saiu dele) não a vê
    if (!now) return c.json({ ok: true });
    return c.json({ nota: await detail(saved, now) });
  });

  // Apagar para todos: o dono; numa de grupo, também os gestores, e o editor a que ele escreveu (resposta P3).
  app.delete('/v1/notas/:id', async (c) => {
    const s = await session(c);
    const id = noteId(c.req.param('id'));
    const { n, access } = await mine(id, s.userId);
    const inGroup = n.grupo_id ? await groupRole(n.grupo_id, s.userId) : null;
    if (!mayDelete({ n, access, own: null, inGroup }, s.userId)) throw cannotDelete(n);
    const members = await deps.db.first<{ n: number }>('SELECT COUNT(*) AS n FROM nota_membros WHERE nota_id = ?', [id]);
    await write(
      deps,
      [
        // antes de as pessoas saírem: a anotação sai do mural público de cada uma (e do da dona)
        ...markStatements(everyone(id), deps.now(), id),
        // o canvas: o quadro deixa de ser de quem estava nela (o do dono fica com ele) e deixa de ser público na hora
        ...boardsFollow(id, everyone(id), ...(n.grupo_id ? [groupWho(n.grupo_id)] : [])),
        ...(id.startsWith('cv-') ? [{ sql: 'UPDATE quadros SET publico = 0 WHERE id = ? AND publico = 1', params: [id.slice(3)] }] : []),
        { sql: 'DELETE FROM nota_membros WHERE nota_id = ?', params: [id] },
        { sql: "DELETE FROM atividades WHERE tipo = 'compartilhou' AND ref = ?", params: [id] },
        { sql: 'DELETE FROM nota_imagens WHERE nota_id = ?', params: [id] },
        { sql: 'DELETE FROM notas WHERE id = ?', params: [id] },
      ],
      6 + 9 * (members?.n ?? 0),
    );
    return c.json({ ok: true });
  });

  // Apagar muitas de uma vez (`apagar`: para todos, pelas regras de apagar uma) e sair de muitas (`sair`, as soltas de
  // outras pessoas), tudo numa transação só. Cada uma tem a resposta dela: a que já não existe para quem pede conta
  // como feita (o pedido de antes chegou e a resposta se perdeu); a que ela não pode, volta em `recusadas` e fica.
  app.post('/v1/notas/apagar', async (c) => {
    const s = await session(c);
    const body = await readJson(c, 80 * MAX_BULK_REMOVE + 4_096);
    const list = (raw: unknown): string[] => [...new Set((Array.isArray(raw) ? raw : []).map((x) => noteId(x)))];
    const toDelete = list(body['apagar']);
    const toLeave = list(body['sair']).filter((id) => !toDelete.includes(id));
    const all = [...toDelete, ...toLeave];
    if (all.length > MAX_BULK_REMOVE) throw new HttpError(400, 'notas-demais', `Mande até ${MAX_BULK_REMOVE} anotações por vez.`);
    const found = await seen<LightRow>(all, s.userId, 'n.id, n.dono_id, n.grupo_id, n.criado_por');
    const done: string[] = [];
    const refused: { id: string; erro: string; mensagem: string }[] = [];
    const refuse = (id: string, e: HttpError) => refused.push({ id, erro: e.code, mensagem: e.message });
    const del: string[] = [];
    const leave: string[] = [];
    for (const id of toDelete) {
      const x = found.get(id);
      if (!x?.access) done.push(id);
      else if (mayDelete(x, s.userId)) del.push(id);
      else refuse(id, cannotDelete(x.n));
    }
    for (const id of toLeave) {
      const x = found.get(id);
      if (!x?.access) done.push(id);
      else if (x.n.dono_id === s.userId) refuse(id, new HttpError(400, 'e-o-dono', 'Você é o dono: para tirar a anotação de todos, apague-a.'));
      else if (x.own) leave.push(id);
      else refuse(id, new HttpError(403, 'pelo-grupo', 'Você está nesta anotação pelo grupo: para sair dela, saia do grupo.'));
    }
    if (del.length || leave.length) {
      const now = deps.now();
      const ids = JSON.stringify(del);
      const left = JSON.stringify(leave);
      const of = 'SELECT value FROM json_each(?)';
      const members = (await deps.db.first<{ n: number }>(`SELECT COUNT(*) AS n FROM nota_membros WHERE nota_id IN (${of})`, [ids]))?.n ?? 0;
      // (os canvas: o quadro de quem estava neles, por eles ou pelo grupo, pede a lista de novo)
      const cv = JSON.stringify(del.filter((id) => id.startsWith('cv-')));
      const cvGroups = `SELECT grupo_id FROM notas WHERE id IN (${of}) AND grupo_id IS NOT NULL`;
      const boards: Statement[] =
        cv === '[]'
          ? []
          : [
              {
                sql:
                  'UPDATE usuarios SET quadros_versao = quadros_versao + 1 WHERE id IN (' +
                  `SELECT dono_id FROM notas WHERE id IN (${of}) UNION SELECT usuario_id FROM nota_membros WHERE nota_id IN (${of}) ` +
                  `UNION SELECT dono_id FROM grupos WHERE id IN (${cvGroups}) UNION SELECT usuario_id FROM grupo_membros WHERE grupo_id IN (${cvGroups}))`,
                params: [cv, cv, cv, cv],
              },
            ];
      const who: Who = { sql: `SELECT dono_id FROM notas WHERE id IN (${of}) UNION SELECT usuario_id FROM nota_membros WHERE nota_id IN (${of})`, params: [ids, ids] };
      await write(
        deps,
        [
          ...(del.length
            ? [
                // antes de as pessoas saírem: elas saem do mural público de cada uma (e do da dona)
                ...markStatements(who, now, del),
                ...boards,
                ...(cv === '[]'
                  ? []
                  : [{ sql: `UPDATE quadros SET publico = 0 WHERE ('cv-' || id) IN (${of}) AND publico = 1`, params: [cv] }]),
                { sql: `DELETE FROM nota_membros WHERE nota_id IN (${of})`, params: [ids] },
                { sql: `DELETE FROM atividades WHERE tipo = 'compartilhou' AND ref IN (${of})`, params: [ids] },
                { sql: `DELETE FROM nota_imagens WHERE nota_id IN (${of})`, params: [ids] },
                { sql: `DELETE FROM notas WHERE id IN (${of})`, params: [ids] },
              ]
            : []),
          ...(leave.length
            ? [
                { sql: `DELETE FROM nota_membros WHERE usuario_id = ? AND nota_id IN (${of})`, params: [s.userId, left] },
                { sql: `DELETE FROM atividades WHERE tipo = 'compartilhou' AND alvo_id = ? AND ref IN (${of})`, params: [s.userId, left] },
                { sql: `UPDATE notas SET versao = versao + 1 WHERE id IN (${of})`, params: [left] },
                ...markStatements({ sql: 'SELECT ?', params: [s.userId] }, now, leave),
                ...(leave.some((id) => id.startsWith('cv-')) ? [{ sql: 'UPDATE usuarios SET quadros_versao = quadros_versao + 1 WHERE id = ?', params: [s.userId] }] : []),
              ]
            : []),
        ],
        // (as fichas à mostra de cada pessoa mudam uma vez só, e não uma por anotação)
        6 * del.length + 5 * members + 7 * leave.length + 4,
      );
      done.push(...del, ...leave);
    }
    return c.json({ feitas: done, recusadas: refused });
  });

  // Criar (num grupo compartilhado, com `grupo`) e gravar (com `base`) muitas de uma vez: um pedido, uma transação, e a
  // resposta de cada uma na ordem em que vieram: `nota` (entrou), `conflito` com a `nota` de agora (outra pessoa
  // gravou antes: o site junta e tenta de novo), `erro` (não pode), ou `sozinha`: o que pede mais que o simples (um
  // conflito escolhido, mudar quem vê, um canvas, a mesma anotação gravada há um instante) vai pelo caminho de uma só.
  app.post('/v1/notas/lote', async (c) => {
    const s = await session(c);
    const body = await readJson(c, MAX_BULK_CHARS);
    const raw = Array.isArray(body['itens']) ? (body['itens'] as Record<string, unknown>[]) : [];
    if (!raw.length || raw.length > MAX_BULK_ITEMS) throw new HttpError(400, 'notas-demais', `Mande de 1 a ${MAX_BULK_ITEMS} anotações por vez.`);
    const now = deps.now();
    const at = now.toISOString();
    const out = new Map<string, { id: string; nota?: unknown; conflito?: true; sozinha?: true; erro?: string; mensagem?: string; status?: number }>();
    const items = new Map(raw.map((it) => [noteId(it?.['id']), it]));
    const ids = [...items.keys()];
    const found = await seen(ids, s.userId);
    /** As que são respondidas inteiras, como ficaram. */
    const answer = new Set<string>();
    const fail = (id: string, e: HttpError) => out.set(id, { id, erro: e.code, mensagem: e.message, status: e.status });
    const creates: { id: string; dono: string; grupo: string; dados: string }[] = [];
    const edits: { id: string; base: number; dados: string; conflito: string | null }[] = [];
    // (cada grupo é consultado uma vez, também o que recusa)
    const groups = new Map<string, Promise<{ dono_id: string; access: Access; room: number }>>();
    const groupOf = (id: string) => {
      const known = groups.get(id);
      if (known) return known;
      const g = groupFor(id, s.userId).then(async (x) => ({ ...x, room: MAX_GROUP_NOTES - (await groupCount(id)) }));
      groups.set(id, g);
      return g;
    };
    // o id de uma ficha à mostra no mural de outra pessoa não se usa (ver `idFree`), numa consulta só
    const fresh = ids.filter((id) => !found.has(id) && items.get(id)!['grupo'] !== undefined);
    const taken = new Set(
      (fresh.length
        ? await deps.db.all<{ id: string }>(
            'SELECT j.value AS id FROM json_each(?) j WHERE EXISTS (SELECT 1 FROM usuarios WHERE id <> ? AND fichas_publicas IS NOT NULL AND instr(fichas_publicas, json_quote(j.value)) > 0)',
            [JSON.stringify(fresh), s.userId],
          )
        : []
      ).map((r) => r.id),
    );
    for (const [id, it] of items) {
      const x = found.get(id);
      try {
        if (it['grupo'] !== undefined && it['grupo'] !== null) {
          const grupo = groupId(it['grupo']);
          if (x) {
            // já compartilhada (o pedido de antes chegou e a resposta se perdeu): devolve como está
            if (x.n.dono_id !== s.userId && !(x.n.grupo_id === grupo && x.access)) throw idInUse();
            answer.add(id);
          } else if (id.startsWith('cv-')) out.set(id, { id, sozinha: true });
          else {
            const g = await groupOf(grupo);
            if (!canWrite(g.access)) throw new HttpError(403, 'so-leitura', 'Você pode ler este grupo, mas não escrever nele.');
            if (taken.has(id)) throw idInUse();
            if (g.room <= 0) throw groupFull();
            creates.push({ id, dono: g.dono_id, grupo, dados: noteData(it['dados'], id, true) });
            g.room--;
          }
          continue;
        }
        const base = it['base'];
        if (typeof base !== 'number' || !Number.isSafeInteger(base) || base < 1) throw new HttpError(400, 'sem-rev', 'Faltou dizer em qual versão da anotação a edição se baseia.');
        if (!x?.access) throw notFound();
        if (!canWrite(x.access)) throw new HttpError(403, 'so-leitura', 'Você pode ler esta anotação, mas não editar.');
        if (base !== x.n.rev) {
          out.set(id, { id, conflito: true });
          answer.add(id);
          continue;
        }
        const dados = noteData(it['dados'], id, !!x.n.grupo_id);
        const alone =
          it['conflito'] !== undefined ||
          it['resolver'] !== undefined ||
          structureOf(dados) !== structureOf(x.n.dados) ||
          (x.n.atualizado_por === s.userId && now.getTime() - Date.parse(x.n.atualizado_em) < MIN_EDIT_MS);
        if (alone) out.set(id, { id, sozinha: true });
        else edits.push({ id, base, dados, conflito: x.n.conflito });
      } catch (error) {
        if (!(error instanceof HttpError)) throw error;
        fail(id, error);
      }
    }
    const writing = [...creates.map((x) => ({ id: x.id, text: x.dados })), ...edits.map((x) => ({ id: x.id, text: x.dados + (x.conflito ?? '') }))];
    if (writing.length) {
      const pairs = writing.flatMap(({ id, text }) => imageIdsIn(text, 200).map((img) => [id, img]));
      const images = JSON.stringify(pairs);
      // (só das que entraram nesta gravação: a que perdeu a vez fica com as imagens dela)
      const ours = 'n.atualizado_em = ? AND n.atualizado_por = ?';
      const statements: Statement[] = [];
      if (creates.length) {
        statements.push({
          sql:
            'INSERT INTO notas (id, dono_id, grupo_id, criado_por, rev, versao, dados, criado_em, atualizado_em, atualizado_por) ' +
            "SELECT json_extract(j.value, '$.id'), json_extract(j.value, '$.dono'), json_extract(j.value, '$.grupo'), ?, 1, 1, json_extract(j.value, '$.dados'), ?, ?, ? " +
            'FROM json_each(?) j WHERE 1 ON CONFLICT (id) DO NOTHING',
          params: [s.userId, at, at, s.userId, JSON.stringify(creates)],
        });
      }
      if (edits.length) {
        statements.push(
          {
            sql:
              'UPDATE notas SET rev = rev + 1, versao = versao + 1, dados = x.dados, atualizado_em = ?, atualizado_por = ? ' +
              "FROM (SELECT json_extract(value, '$.id') AS id, json_extract(value, '$.base') AS base, json_extract(value, '$.dados') AS dados FROM json_each(?)) AS x " +
              'WHERE notas.id = x.id AND notas.rev = x.base',
            params: [at, s.userId, JSON.stringify(edits.map(({ id, base, dados }) => ({ id, base, dados })))],
          },
          // as imagens que saíram do texto de cada uma
          {
            sql:
              `DELETE FROM nota_imagens WHERE nota_id IN (SELECT n.id FROM json_each(?) j JOIN notas n ON n.id = j.value WHERE ${ours}) ` +
              "AND NOT EXISTS (SELECT 1 FROM json_each(?) p WHERE json_extract(p.value, '$[0]') = nota_imagens.nota_id AND json_extract(p.value, '$[1]') = nota_imagens.imagem_id)",
            params: [JSON.stringify(edits.map((x) => x.id)), at, s.userId, images],
          },
        );
      }
      if (pairs.length) {
        statements.push({
          sql:
            "INSERT OR IGNORE INTO nota_imagens (nota_id, imagem_id) SELECT json_extract(p.value, '$[0]'), json_extract(p.value, '$[1]') FROM json_each(?) p " +
            `WHERE EXISTS (SELECT 1 FROM notas n WHERE n.id = json_extract(p.value, '$[0]') AND ${ours})`,
          params: [images, at, s.userId],
        });
      }
      await write(deps, statements, 2 * writing.length + 2 * pairs.length + 2);
      for (const x of writing) answer.add(x.id);
    }
    const after = writing.length ? await seen([...answer], s.userId) : found;
    const full = new Map(
      (
        await details(
          [...answer].flatMap((id) => {
            const x = after.get(id);
            return x?.access ? [{ n: x.n, access: x.access }] : [];
          }),
        )
      ).map((d) => [d.id, d]),
    );
    const made = new Map(creates.map((x) => [x.id, x]));
    const edited = new Map(edits.map((x) => [x.id, x]));
    for (const id of answer) {
      const row = after.get(id);
      const nota = full.get(id);
      const born = made.get(id);
      const e = edited.get(id);
      if (!row || !nota) fail(id, notFound());
      // dois pedidos com o mesmo id ao mesmo tempo, e a que entrou não é esta
      else if (born && row.n.grupo_id !== born.grupo) fail(id, idInUse());
      else if (out.get(id)?.conflito || (e && !(row.n.rev === e.base + 1 && row.n.atualizado_por === s.userId && row.n.atualizado_em === at))) out.set(id, { id, conflito: true, nota });
      else out.set(id, { id, nota });
    }
    return c.json({ itens: ids.map((id) => out.get(id)) });
  });
}

function parseConflict(raw: string | null): StoredConflict | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as StoredConflict;
    return c && typeof c === 'object' && typeof c.autorA === 'string' && typeof c.autorB === 'string' ? c : null;
  } catch {
    return null;
  }
}
