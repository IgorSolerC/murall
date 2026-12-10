-- Índices para evitar varreduras completas na limpeza diária (reduz rows read no D1).
-- Índices parciais onde só linhas marcadas/pendentes entram: zero linhas gravadas extras nas operações normais.

-- Imagens marcadas como soltas (domain/image.ts: dropLoose).
CREATE INDEX IF NOT EXISTS imagens_soltas ON imagens (solta_desde) WHERE solta_desde IS NOT NULL;

-- Lápides de quadros apagados (domain/cleanup.ts: housekeeping).
CREATE INDEX IF NOT EXISTS quadros_apagados ON quadros (apagado_em) WHERE apagado_em IS NOT NULL;

-- Pedidos da API das AIs abertos (expiração) e resolvidos (expurgo após 30 dias).
CREATE INDEX IF NOT EXISTS api_pedidos_abertos ON api_pedidos (expira_em) WHERE estado IN ('pendente', 'aguardando-aprovacao');
CREATE INDEX IF NOT EXISTS api_pedidos_resolvidos ON api_pedidos (resolvido_em) WHERE resolvido_em IS NOT NULL;

-- Chaves de API por validade (subqueries de espelho e expurgo de chaves vencidas).
CREATE INDEX IF NOT EXISTS api_chaves_por_validade ON api_chaves (expira_em);

-- Tabelas temporárias de baixa escrita limpas diariamente.
CREATE INDEX IF NOT EXISTS oauth_pedidos_por_validade ON oauth_pedidos (expira_em);
CREATE INDEX IF NOT EXISTS oauth_codigos_por_validade ON oauth_codigos (expira_em);
CREATE INDEX IF NOT EXISTS agenda_pedidos_por_data ON agenda_pedidos (criado_em);
CREATE INDEX IF NOT EXISTS seguindo_desfeito_por_data ON seguindo_desfeito (desfeito_em);
