-- Índices para a limpeza diária (`src/domain/cleanup.ts`): sem eles, cada execução fazia varredura
-- completa em desafios, carências, eventos (90 dias), freios e freio de senha. Todos idempotentes.

CREATE INDEX IF NOT EXISTS cofre_desafios_expira ON cofre_desafios (expira_em);
CREATE INDEX IF NOT EXISTS cofre_carencias_expira ON cofre_carencias (expira_em);
CREATE INDEX IF NOT EXISTS cofre_eventos_em ON cofre_eventos (em);
CREATE INDEX IF NOT EXISTS freios_criado_em ON freios (criado_em);
CREATE INDEX IF NOT EXISTS cofre_freio_senha_espera ON cofre_freio_senha (espera_ate) WHERE espera_ate IS NOT NULL;
CREATE INDEX IF NOT EXISTS cofre_sessoes_ociosas ON cofre_sessoes (usada_em) WHERE tipo = 'cofre';
