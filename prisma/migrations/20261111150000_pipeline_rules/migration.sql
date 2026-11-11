-- Regras de automação por pipeline (Fase C): "categoria da publicação →
-- etapa" com modo OBSERVAR | SUGERIR | AUTOMATICO. A Setting global
-- `publicacoes_regras_kanban` ({categoria: stageKey}) vira regras SUGERIR do
-- pipeline Geral — mesmo comportamento de antes. A Setting fica no banco (não
-- é mais lida).
--
-- Parte 1: gerado por `prisma migrate diff`.

-- AlterTable
ALTER TABLE "PublicationSuggestion" ADD COLUMN     "appliedAt" TIMESTAMP(3),
ADD COLUMN     "mode" TEXT NOT NULL DEFAULT 'SUGERIR',
ADD COLUMN     "reason" TEXT,
ADD COLUMN     "revertedAt" TIMESTAMP(3),
ADD COLUMN     "revertedById" INTEGER,
ADD COLUMN     "ruleId" INTEGER;

-- AlterTable
ALTER TABLE "IntegrationSyncRun" ADD COLUMN     "applied" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "PipelineRule" (
    "id" SERIAL NOT NULL,
    "pipelineId" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "targetStageId" INTEGER NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'SUGERIR',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PipelineRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PipelineRule_pipelineId_category_key" ON "PipelineRule"("pipelineId", "category");

-- AddForeignKey
ALTER TABLE "PipelineRule" ADD CONSTRAINT "PipelineRule_pipelineId_fkey" FOREIGN KEY ("pipelineId") REFERENCES "LegalActionPipeline"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineRule" ADD CONSTRAINT "PipelineRule_targetStageId_fkey" FOREIGN KEY ("targetStageId") REFERENCES "LegalActionStage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineRule" ADD CONSTRAINT "PipelineRule_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicationSuggestion" ADD CONSTRAINT "PublicationSuggestion_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "PipelineRule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicationSuggestion" ADD CONSTRAINT "PublicationSuggestion_revertedById_fkey" FOREIGN KEY ("revertedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Parte 2 — SQL MANUAL.

ALTER TABLE "PipelineRule" ADD CONSTRAINT "PipelineRule_mode_check"
  CHECK ("mode" IN ('OBSERVAR', 'SUGERIR', 'AUTOMATICO'));
ALTER TABLE "PublicationSuggestion" ADD CONSTRAINT "PublicationSuggestion_mode_check"
  CHECK ("mode" IN ('OBSERVAR', 'SUGERIR', 'AUTOMATICO'));

-- Status ganham APLICADA (movida pela regra automática), DESFEITA (alguém
-- desfez) e OBSERVADA (modo observação: só registro).
ALTER TABLE "PublicationSuggestion" DROP CONSTRAINT "PublicationSuggestion_status_check";
ALTER TABLE "PublicationSuggestion" ADD CONSTRAINT "PublicationSuggestion_status_check"
  CHECK ("status" IN ('PENDENTE', 'ACEITA', 'RECUSADA', 'OBSOLETA', 'APLICADA', 'DESFEITA', 'OBSERVADA'));

CREATE INDEX "PublicationSuggestion_status_appliedAt_idx" ON "PublicationSuggestion"("status", "appliedAt");

-- Regras antigas (Setting global, por key) → regras SUGERIR do Geral.
INSERT INTO "PipelineRule" ("pipelineId", "category", "targetStageId", "mode", "active", "updatedAt")
SELECT p.id, r.key, s.id, 'SUGERIR', true, CURRENT_TIMESTAMP
  FROM "Setting" st
 CROSS JOIN LATERAL jsonb_each_text(st.value::jsonb) AS r(key, value)
  JOIN "LegalActionPipeline" p ON p."key" = 'GERAL'
  JOIN "LegalActionStage" s ON s."pipelineId" = p.id AND s."key" = r.value AND s.active = true
 WHERE st."key" = 'publicacoes_regras_kanban'
   AND st.value ~ '^\s*\{'
ON CONFLICT ("pipelineId", "category") DO NOTHING;
