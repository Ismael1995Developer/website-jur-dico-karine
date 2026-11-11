-- Pipelines (fluxos) por área do Direito no Kanban de Ações.
-- Modelo e regras em docs/painel/pipelines.md.
--
-- Ordem: cria a tabela de pipelines → pipeline GERAL recebe TODAS as etapas
-- existentes (nenhuma ação muda de etapa) → pipelineId vira obrigatório →
-- unicidade da key passa de (tenantId, key) para (pipelineId, key) → semeia
-- os pipelines de área (sugestões editáveis; nenhuma ação entra neles aqui —
-- a distribuição das ações existentes é uma operação do Admin, com prévia).

-- 1. Tabela de pipelines
CREATE TABLE "LegalActionPipeline" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "area" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'JUDICIAL',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "isDefaultForArea" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalActionPipeline_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LegalActionPipeline_key_key" ON "LegalActionPipeline"("key");
CREATE INDEX "LegalActionPipeline_active_sortOrder_idx" ON "LegalActionPipeline"("active", "sortOrder");
CREATE INDEX "LegalActionPipeline_area_idx" ON "LegalActionPipeline"("area");
ALTER TABLE "LegalActionPipeline" ADD CONSTRAINT "LegalActionPipeline_kind_check"
  CHECK ("kind" IN ('GERAL', 'JUDICIAL', 'ADMINISTRATIVO', 'PRE_PROCESSUAL'));
-- No máximo um pipeline padrão (ativo) por área.
CREATE UNIQUE INDEX "LegalActionPipeline_one_default_per_area"
  ON "LegalActionPipeline"("area") WHERE "isDefaultForArea" = true AND "active" = true;

-- 2. Pipeline GERAL com as etapas de hoje
INSERT INTO "LegalActionPipeline" ("key", "name", "area", "kind", "sortOrder", "active", "isDefaultForArea", "updatedAt")
  VALUES ('GERAL', 'Geral', NULL, 'GERAL', 0, true, false, CURRENT_TIMESTAMP);

ALTER TABLE "LegalActionStage" ADD COLUMN "isClosing" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "LegalActionStage" ADD COLUMN "pipelineId" INTEGER;
UPDATE "LegalActionStage"
   SET "pipelineId" = (SELECT id FROM "LegalActionPipeline" WHERE "key" = 'GERAL');
UPDATE "LegalActionStage" SET "isClosing" = true
 WHERE "key" = 'CONCLUIDA'
   AND "pipelineId" = (SELECT id FROM "LegalActionPipeline" WHERE "key" = 'GERAL');
ALTER TABLE "LegalActionStage" ALTER COLUMN "pipelineId" SET NOT NULL;
ALTER TABLE "LegalActionStage" ADD CONSTRAINT "LegalActionStage_pipelineId_fkey"
  FOREIGN KEY ("pipelineId") REFERENCES "LegalActionPipeline"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 3. Unicidade por pipeline (cada pipeline repete NOVA/CONCLUIDA/…)
DROP INDEX "LegalActionStage_tenantId_key_key";
CREATE UNIQUE INDEX "LegalActionStage_pipelineId_key_key" ON "LegalActionStage"("pipelineId", "key");
CREATE INDEX "LegalActionStage_pipelineId_active_sortOrder_idx" ON "LegalActionStage"("pipelineId", "active", "sortOrder");

-- 4. Pipelines de área (seed idempotente). As etapas herdam o tenantId da
-- etapa NOVA do Geral — mesmo escritório das etapas existentes.
INSERT INTO "LegalActionPipeline" ("key", "name", "area", "kind", "sortOrder", "active", "isDefaultForArea", "updatedAt")
  VALUES ('TRABALHISTA_JUDICIAL', 'Trabalhista — Judicial', 'trabalhista', 'JUDICIAL', 10, true, true, CURRENT_TIMESTAMP)
  ON CONFLICT ("key") DO NOTHING;
INSERT INTO "LegalActionStage" ("tenantId", "key", "name", "color", "sortOrder", "active", "pipelineId", "isClosing", "createdAt", "updatedAt")
SELECT (SELECT "tenantId" FROM "LegalActionStage" WHERE "pipelineId" = (SELECT id FROM "LegalActionPipeline" WHERE "key" = 'GERAL') AND "key" = 'NOVA' LIMIT 1),
       s.key, s.name, s.color, s.ord, true, p.id, s.closing, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "LegalActionPipeline" p
CROSS JOIN (VALUES
  ('NOVA', 'Atendimento e análise', 'slate', 10, false),
  ('PROTOCOLAR_INICIAL', 'Preparação da inicial', 'amber', 20, false),
  ('PROTOCOLADA', 'Ajuizamento', 'blue', 30, false),
  ('CONHECIMENTO', 'Conhecimento', 'indigo', 40, false),
  ('SENTENCA', 'Sentença', 'violet', 50, false),
  ('RECURSOS', 'Recursos', 'orange', 60, false),
  ('LIQUIDACAO_EXECUCAO', 'Liquidação e execução', 'cyan', 70, false),
  ('CONCLUIDA', 'Encerrado', 'green', 80, true),
  ('CANCELADA', 'Cancelada', 'gray', 90, false)
) AS s(key, name, color, ord, closing)
WHERE p."key" = 'TRABALHISTA_JUDICIAL'
ON CONFLICT ("pipelineId", "key") DO NOTHING;

INSERT INTO "LegalActionPipeline" ("key", "name", "area", "kind", "sortOrder", "active", "isDefaultForArea", "updatedAt")
  VALUES ('TRABALHISTA_PRE', 'Trabalhista — Pré-processual', 'trabalhista', 'PRE_PROCESSUAL', 20, true, false, CURRENT_TIMESTAMP)
  ON CONFLICT ("key") DO NOTHING;
INSERT INTO "LegalActionStage" ("tenantId", "key", "name", "color", "sortOrder", "active", "pipelineId", "isClosing", "createdAt", "updatedAt")
SELECT (SELECT "tenantId" FROM "LegalActionStage" WHERE "pipelineId" = (SELECT id FROM "LegalActionPipeline" WHERE "key" = 'GERAL') AND "key" = 'NOVA' LIMIT 1),
       s.key, s.name, s.color, s.ord, true, p.id, s.closing, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "LegalActionPipeline" p
CROSS JOIN (VALUES
  ('NOVA', 'Atendimento e análise', 'slate', 10, false),
  ('DOCUMENTOS', 'Documentos', 'amber', 20, false),
  ('NEGOCIACAO', 'Negociação extrajudicial', 'indigo', 30, false),
  ('CONCLUIDA', 'Encerrado', 'green', 40, true),
  ('CANCELADA', 'Cancelada', 'gray', 50, false)
) AS s(key, name, color, ord, closing)
WHERE p."key" = 'TRABALHISTA_PRE'
ON CONFLICT ("pipelineId", "key") DO NOTHING;

INSERT INTO "LegalActionPipeline" ("key", "name", "area", "kind", "sortOrder", "active", "isDefaultForArea", "updatedAt")
  VALUES ('PREVIDENCIARIO_ADMINISTRATIVO', 'Previdenciário — Administrativo', 'previdenciario', 'ADMINISTRATIVO', 30, true, true, CURRENT_TIMESTAMP)
  ON CONFLICT ("key") DO NOTHING;
INSERT INTO "LegalActionStage" ("tenantId", "key", "name", "color", "sortOrder", "active", "pipelineId", "isClosing", "createdAt", "updatedAt")
SELECT (SELECT "tenantId" FROM "LegalActionStage" WHERE "pipelineId" = (SELECT id FROM "LegalActionPipeline" WHERE "key" = 'GERAL') AND "key" = 'NOVA' LIMIT 1),
       s.key, s.name, s.color, s.ord, true, p.id, s.closing, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "LegalActionPipeline" p
CROSS JOIN (VALUES
  ('NOVA', 'Atendimento e análise', 'slate', 10, false),
  ('DOCUMENTOS', 'Documentos', 'amber', 20, false),
  ('REQUERIMENTO', 'Requerimento no INSS', 'blue', 30, false),
  ('EM_ANALISE', 'Em análise no INSS', 'indigo', 40, false),
  ('DECISAO', 'Decisão', 'violet', 50, false),
  ('RECURSO_ADMINISTRATIVO', 'Recurso administrativo', 'orange', 60, false),
  ('CONCLUIDA', 'Encerrado', 'green', 70, true),
  ('CANCELADA', 'Cancelada', 'gray', 80, false)
) AS s(key, name, color, ord, closing)
WHERE p."key" = 'PREVIDENCIARIO_ADMINISTRATIVO'
ON CONFLICT ("pipelineId", "key") DO NOTHING;

INSERT INTO "LegalActionPipeline" ("key", "name", "area", "kind", "sortOrder", "active", "isDefaultForArea", "updatedAt")
  VALUES ('PREVIDENCIARIO_JUDICIAL', 'Previdenciário — Judicial', 'previdenciario', 'JUDICIAL', 40, true, false, CURRENT_TIMESTAMP)
  ON CONFLICT ("key") DO NOTHING;
INSERT INTO "LegalActionStage" ("tenantId", "key", "name", "color", "sortOrder", "active", "pipelineId", "isClosing", "createdAt", "updatedAt")
SELECT (SELECT "tenantId" FROM "LegalActionStage" WHERE "pipelineId" = (SELECT id FROM "LegalActionPipeline" WHERE "key" = 'GERAL') AND "key" = 'NOVA' LIMIT 1),
       s.key, s.name, s.color, s.ord, true, p.id, s.closing, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "LegalActionPipeline" p
CROSS JOIN (VALUES
  ('NOVA', 'Atendimento e análise', 'slate', 10, false),
  ('PROTOCOLAR_INICIAL', 'Preparação da inicial', 'amber', 20, false),
  ('PROTOCOLADA', 'Ajuizamento', 'blue', 30, false),
  ('CONHECIMENTO', 'Instrução', 'indigo', 40, false),
  ('SENTENCA', 'Sentença', 'violet', 50, false),
  ('RECURSOS', 'Recursos', 'orange', 60, false),
  ('CUMPRIMENTO', 'Cumprimento de sentença', 'cyan', 70, false),
  ('CONCLUIDA', 'Encerrado', 'green', 80, true),
  ('CANCELADA', 'Cancelada', 'gray', 90, false)
) AS s(key, name, color, ord, closing)
WHERE p."key" = 'PREVIDENCIARIO_JUDICIAL'
ON CONFLICT ("pipelineId", "key") DO NOTHING;

INSERT INTO "LegalActionPipeline" ("key", "name", "area", "kind", "sortOrder", "active", "isDefaultForArea", "updatedAt")
  VALUES ('FAMILIA_JUDICIAL', 'Família — Judicial', 'familia', 'JUDICIAL', 50, true, true, CURRENT_TIMESTAMP)
  ON CONFLICT ("key") DO NOTHING;
INSERT INTO "LegalActionStage" ("tenantId", "key", "name", "color", "sortOrder", "active", "pipelineId", "isClosing", "createdAt", "updatedAt")
SELECT (SELECT "tenantId" FROM "LegalActionStage" WHERE "pipelineId" = (SELECT id FROM "LegalActionPipeline" WHERE "key" = 'GERAL') AND "key" = 'NOVA' LIMIT 1),
       s.key, s.name, s.color, s.ord, true, p.id, s.closing, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "LegalActionPipeline" p
CROSS JOIN (VALUES
  ('NOVA', 'Atendimento e análise', 'slate', 10, false),
  ('PROTOCOLAR_INICIAL', 'Preparação da inicial', 'amber', 20, false),
  ('PROTOCOLADA', 'Ajuizamento', 'blue', 30, false),
  ('CONCILIACAO', 'Conciliação / mediação', 'indigo', 40, false),
  ('INSTRUCAO', 'Instrução', 'violet', 50, false),
  ('SENTENCA', 'Sentença', 'orange', 60, false),
  ('CUMPRIMENTO', 'Cumprimento', 'cyan', 70, false),
  ('CONCLUIDA', 'Encerrado', 'green', 80, true),
  ('CANCELADA', 'Cancelada', 'gray', 90, false)
) AS s(key, name, color, ord, closing)
WHERE p."key" = 'FAMILIA_JUDICIAL'
ON CONFLICT ("pipelineId", "key") DO NOTHING;

INSERT INTO "LegalActionPipeline" ("key", "name", "area", "kind", "sortOrder", "active", "isDefaultForArea", "updatedAt")
  VALUES ('CIVEL_JUDICIAL', 'Cível — Judicial', 'civil', 'JUDICIAL', 60, true, true, CURRENT_TIMESTAMP)
  ON CONFLICT ("key") DO NOTHING;
INSERT INTO "LegalActionStage" ("tenantId", "key", "name", "color", "sortOrder", "active", "pipelineId", "isClosing", "createdAt", "updatedAt")
SELECT (SELECT "tenantId" FROM "LegalActionStage" WHERE "pipelineId" = (SELECT id FROM "LegalActionPipeline" WHERE "key" = 'GERAL') AND "key" = 'NOVA' LIMIT 1),
       s.key, s.name, s.color, s.ord, true, p.id, s.closing, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "LegalActionPipeline" p
CROSS JOIN (VALUES
  ('NOVA', 'Atendimento e análise', 'slate', 10, false),
  ('PROTOCOLAR_INICIAL', 'Preparação da inicial', 'amber', 20, false),
  ('PROTOCOLADA', 'Ajuizamento', 'blue', 30, false),
  ('CONHECIMENTO', 'Conhecimento', 'indigo', 40, false),
  ('SENTENCA', 'Sentença', 'violet', 50, false),
  ('RECURSOS', 'Recursos', 'orange', 60, false),
  ('CUMPRIMENTO', 'Cumprimento de sentença', 'cyan', 70, false),
  ('CONCLUIDA', 'Encerrado', 'green', 80, true),
  ('CANCELADA', 'Cancelada', 'gray', 90, false)
) AS s(key, name, color, ord, closing)
WHERE p."key" = 'CIVEL_JUDICIAL'
ON CONFLICT ("pipelineId", "key") DO NOTHING;

INSERT INTO "LegalActionPipeline" ("key", "name", "area", "kind", "sortOrder", "active", "isDefaultForArea", "updatedAt")
  VALUES ('CRIMINAL', 'Criminal', 'criminal', 'JUDICIAL', 70, true, true, CURRENT_TIMESTAMP)
  ON CONFLICT ("key") DO NOTHING;
INSERT INTO "LegalActionStage" ("tenantId", "key", "name", "color", "sortOrder", "active", "pipelineId", "isClosing", "createdAt", "updatedAt")
SELECT (SELECT "tenantId" FROM "LegalActionStage" WHERE "pipelineId" = (SELECT id FROM "LegalActionPipeline" WHERE "key" = 'GERAL') AND "key" = 'NOVA' LIMIT 1),
       s.key, s.name, s.color, s.ord, true, p.id, s.closing, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "LegalActionPipeline" p
CROSS JOIN (VALUES
  ('NOVA', 'Atendimento e análise', 'slate', 10, false),
  ('DEFESA_PREVIA', 'Inquérito / defesa prévia', 'amber', 20, false),
  ('INSTRUCAO', 'Instrução', 'indigo', 30, false),
  ('SENTENCA', 'Sentença', 'violet', 40, false),
  ('RECURSOS', 'Recursos', 'orange', 50, false),
  ('EXECUCAO_PENAL', 'Execução penal', 'cyan', 60, false),
  ('CONCLUIDA', 'Encerrado', 'green', 70, true),
  ('CANCELADA', 'Cancelada', 'gray', 80, false)
) AS s(key, name, color, ord, closing)
WHERE p."key" = 'CRIMINAL'
ON CONFLICT ("pipelineId", "key") DO NOTHING;

