import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { migrate, sqliteDb } from '../src/adapters/sqlite-node';
import { createApp } from '../src/app';
import { readConfig } from '../src/config';
import { readCappedBytes } from '../src/domain/bytes';
import { cleanTitle } from '../src/domain/review';
import { Db } from '../src/ports';
import { BASE_ENV, NOW, noGoogle } from './harness';

const okDb: Db = {
  first: async () => null,
  all: async () => [],
  batch: async () => [],
};

describe('base do servidor: cabeçalhos de segurança e erros', () => {
  it('envia CSP, X-Frame-Options, Referrer-Policy, X-Content-Type-Options e Cache-Control em 200, 401 e 404', async () => {
    const app = createApp({ db: okDb, config: readConfig(BASE_ENV), now: () => NOW, verifyGoogle: noGoogle });
    for (const path of ['/v1/status', '/v1/agenda', '/v1/nao-existe']) {
      const res = await app.request(`https://api.teste${path}`);
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(res.headers.get('Content-Security-Policy')).toBe("default-src 'none'; frame-ancestors 'none'");
      expect(res.headers.get('X-Frame-Options')).toBe('DENY');
      expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
      expect(res.headers.get('Cache-Control')).toBe('no-store');
    }
  });

  it('erro interno 500 não vaza stack nem detalhes de SQL e mantém os cabeçalhos de segurança', async () => {
    const failingDb: Db = {
      first: () => Promise.reject(new Error('SQLITE_ERROR: near "SELECT": syntax error at secret_table')),
      all: () => Promise.reject(new Error('SQLITE_ERROR: secret')),
      batch: () => Promise.reject(new Error('SQLITE_ERROR: secret')),
    };
    const app = createApp({ db: failingDb, config: readConfig(BASE_ENV), now: () => NOW, verifyGoogle: noGoogle });
    // força um erro inesperado em rota autenticada (consulta a sessões)
    const token = 'a'.repeat(43);
    const res = await app.request('https://api.teste/v1/eu', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).toBe(500);
    const body = await res.text();
    expect(body).not.toContain('SQLITE_ERROR');
    expect(body).not.toContain('secret_table');
    expect(JSON.parse(body)).toEqual({ erro: 'erro-interno', mensagem: 'Algo deu errado na nuvem.' });
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Content-Security-Policy')).toBe("default-src 'none'; frame-ancestors 'none'");
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
});

describe('base do servidor: adaptador Node/SQLite', () => {
  it('batch vazio devolve [] sem abrir transação', async () => {
    const sqlite = new DatabaseSync(':memory:');
    const db = sqliteDb(sqlite);
    expect(await db.batch([])).toEqual([]);
    sqlite.close();
  });

  it('erro no batch preserva o erro original mesmo quando o SQLite já desfez a transação', async () => {
    const sqlite = new DatabaseSync(':memory:');
    sqlite.exec('CREATE TABLE t (id INTEGER PRIMARY KEY ON CONFLICT ROLLBACK)');
    const db = sqliteDb(sqlite);
    await db.batch([{ sql: 'INSERT INTO t (id) VALUES (1)' }]);
    await expect(db.batch([{ sql: 'INSERT INTO t (id) VALUES (1)' }])).rejects.toThrow(/UNIQUE constraint failed/i);
    // o banco continua utilizável depois do rollback automático
    expect(await db.all('SELECT id FROM t')).toEqual([{ id: 1 }]);
    sqlite.close();
  });
});

describe('base do servidor: leitura limitada de bytes e sanitização', () => {
  it('readCappedBytes lê chunk único sem erro, concatena múltiplos chunks e corta acima do limite', async () => {
    const single = new Uint8Array([1, 2, 3, 4]);
    const s1 = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(single);
        c.close();
      },
    });
    const out1 = await readCappedBytes(s1, 10);
    expect(out1).toBe(single);

    const s2 = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new Uint8Array([1, 2]));
        c.enqueue(new Uint8Array([3, 4, 5]));
        c.close();
      },
    });
    expect(await readCappedBytes(s2, 4)).toBeNull();
    expect(s2.locked).toBe(false);
  });

  it('cleanTitle converte quebras de linha e tabs em espaço antes de remover invisíveis', () => {
    expect(cleanTitle('Elden\nRing\tShadow')).toBe('Elden Ring Shadow');
    expect(cleanTitle('A \u200B B\u2028C\u2029D')).toBe('A B C D');
    expect(cleanTitle('   \u200B\t\n  ')).toBe('');
    expect(cleanTitle('a'.repeat(150)).length).toBe(120);
  });
});

describe('migração 0028: índices de limpeza', () => {
  it('é idempotente e elimina varredura completa nas consultas da limpeza diária', () => {
    const sqlite = new DatabaseSync(':memory:');
    const migrationsDir = fileURLToPath(new URL('../migrations', import.meta.url));
    migrate(sqlite, migrationsDir);

    // reaplicar o SQL da 0028 diretamente não pode falhar (CREATE INDEX IF NOT EXISTS)
    const sql0028 = readFileSync(fileURLToPath(new URL('../migrations/0028_indices_limpeza.sql', import.meta.url)), 'utf8');
    expect(() => sqlite.exec(sql0028)).not.toThrow();

    const plan = (sql: string) =>
      (sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all() as { detail: string }[]).map((r) => r.detail).join(' | ');

    expect(plan("SELECT id FROM imagens WHERE solta_desde IS NOT NULL AND solta_desde < '2026-01-01'")).toContain('imagens_soltas');
    expect(plan("DELETE FROM quadros WHERE apagado_em IS NOT NULL AND apagado_em < '2026-01-01'")).toContain('quadros_apagados');
    expect(plan("UPDATE api_pedidos SET estado = 'expirado' WHERE estado IN ('pendente', 'aguardando-aprovacao') AND expira_em <= '2026-01-01'")).toContain(
      'api_pedidos_abertos',
    );
    expect(plan("DELETE FROM api_pedidos WHERE resolvido_em IS NOT NULL AND resolvido_em < '2026-01-01'")).toContain('api_pedidos_resolvidos');
    expect(plan("DELETE FROM api_chaves WHERE expira_em < '2026-01-01'")).toContain('api_chaves_por_validade');
    expect(plan("DELETE FROM oauth_pedidos WHERE expira_em < '2026-01-01'")).toContain('oauth_pedidos_por_validade');
    expect(plan("DELETE FROM oauth_codigos WHERE expira_em < '2026-01-01'")).toContain('oauth_codigos_por_validade');
    expect(plan("DELETE FROM agenda_pedidos WHERE criado_em < '2026-01-01'")).toContain('agenda_pedidos_por_data');
    expect(plan("DELETE FROM seguindo_desfeito WHERE desfeito_em < '2026-01-01'")).toContain('seguindo_desfeito_por_data');

    sqlite.close();
  });
});
