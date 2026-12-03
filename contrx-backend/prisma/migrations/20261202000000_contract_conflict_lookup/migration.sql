-- Acelera a verificacao transacional de disponibilidade do bem antes da criacao.
CREATE INDEX IF NOT EXISTS "contratos_empresa_imovel_status_periodo_idx"
  ON "contratos" ("empresa_id", "imovel_id", "status", "data_inicio", "data_fim");
