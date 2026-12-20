-- Quem o admin liberou para usar a API das AIs (as chaves, os conectores e o MCP), pelo Uso das APIs. Soma-se
-- a API_CODIGOS do wrangler.toml, que fica para o dono. Presa ao id da conta, nunca ao código: o código é
-- público e dá para trocar, e quem pegasse o antigo herdaria a permissão (como em ADMIN_USUARIOS).
CREATE TABLE api_liberadas (
  usuario_id TEXT PRIMARY KEY,
  -- o id do admin que liberou
  liberada_por TEXT NOT NULL,
  liberada_em TEXT NOT NULL
);

-- A 9TY3-KRMA, liberada antes pelo wrangler.toml (a977bfde), passa para cá: assim o admin também pode tirá-la.
INSERT OR IGNORE INTO api_liberadas (usuario_id, liberada_por, liberada_em)
  SELECT id, '1e4a3307-852a-45c4-8110-ed336dda8e63', '2026-12-20T20:01:00.000Z' FROM usuarios WHERE codigo = '9TY3KRMA';
