-- Integração SIJ (publicações judiciais) — caixa de publicações, sugestões
-- de etapa do Kanban e histórico de sincronização. Contrato real da API em
-- docs/integrations/sij.md.
--
-- Parte 1: gerado por `prisma migrate diff` a partir do schema.prisma.
-- Parte 2 (fim do arquivo): CHECKs e índice parcial que o DSL do Prisma não
-- expressa (Prisma não faz diff de CHECK/índice parcial, então não gera drift).

-- CreateTable
CREATE TABLE "CourtPublication" (
    "id" SERIAL NOT NULL,
    "provider" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "processNumber" TEXT,
    "processId" INTEGER,
    "availableAt" TIMESTAMP(3) NOT NULL,
    "tribunal" TEXT,
    "orgao" TEXT,
    "classe" TEXT,
    "tipoComunicacao" TEXT,
    "tipoDocumento" TEXT,
    "link" TEXT,
    "text" TEXT NOT NULL,
    "textHash" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "remoteViewed" BOOLEAN,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NOVA',
    "handledById" INTEGER,
    "handledAt" TIMESTAMP(3),
    "handleNote" TEXT,
    "judicialEventId" INTEGER,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourtPublication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicationSuggestion" (
    "id" SERIAL NOT NULL,
    "publicationId" INTEGER NOT NULL,
    "actionId" INTEGER NOT NULL,
    "fromStageId" INTEGER NOT NULL,
    "toStageId" INTEGER NOT NULL,
    "ruleKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDENTE',
    "decidedById" INTEGER,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicationSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationSyncRun" (
    "id" SERIAL NOT NULL,
    "provider" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "windowFrom" TEXT,
    "windowTo" TEXT,
    "fetched" INTEGER NOT NULL DEFAULT 0,
    "created" INTEGER NOT NULL DEFAULT 0,
    "updated" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "linked" INTEGER NOT NULL DEFAULT 0,
    "suggested" INTEGER NOT NULL DEFAULT 0,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "triggeredById" INTEGER,

    CONSTRAINT "IntegrationSyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CourtPublication_judicialEventId_key" ON "CourtPublication"("judicialEventId");

-- CreateIndex
CREATE INDEX "CourtPublication_status_availableAt_idx" ON "CourtPublication"("status", "availableAt");

-- CreateIndex
CREATE INDEX "CourtPublication_processId_idx" ON "CourtPublication"("processId");

-- CreateIndex
CREATE INDEX "CourtPublication_processNumber_idx" ON "CourtPublication"("processNumber");

-- CreateIndex
CREATE UNIQUE INDEX "CourtPublication_provider_externalId_key" ON "CourtPublication"("provider", "externalId");

-- CreateIndex
CREATE INDEX "PublicationSuggestion_actionId_status_idx" ON "PublicationSuggestion"("actionId", "status");

-- CreateIndex
CREATE INDEX "PublicationSuggestion_status_idx" ON "PublicationSuggestion"("status");

-- CreateIndex
CREATE UNIQUE INDEX "PublicationSuggestion_publicationId_actionId_key" ON "PublicationSuggestion"("publicationId", "actionId");

-- CreateIndex
CREATE INDEX "IntegrationSyncRun_provider_startedAt_idx" ON "IntegrationSyncRun"("provider", "startedAt");

-- AddForeignKey
ALTER TABLE "CourtPublication" ADD CONSTRAINT "CourtPublication_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourtPublication" ADD CONSTRAINT "CourtPublication_handledById_fkey" FOREIGN KEY ("handledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourtPublication" ADD CONSTRAINT "CourtPublication_judicialEventId_fkey" FOREIGN KEY ("judicialEventId") REFERENCES "JudicialEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicationSuggestion" ADD CONSTRAINT "PublicationSuggestion_publicationId_fkey" FOREIGN KEY ("publicationId") REFERENCES "CourtPublication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicationSuggestion" ADD CONSTRAINT "PublicationSuggestion_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "LegalAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicationSuggestion" ADD CONSTRAINT "PublicationSuggestion_fromStageId_fkey" FOREIGN KEY ("fromStageId") REFERENCES "LegalActionStage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicationSuggestion" ADD CONSTRAINT "PublicationSuggestion_toStageId_fkey" FOREIGN KEY ("toStageId") REFERENCES "LegalActionStage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicationSuggestion" ADD CONSTRAINT "PublicationSuggestion_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationSyncRun" ADD CONSTRAINT "IntegrationSyncRun_triggeredById_fkey" FOREIGN KEY ("triggeredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Parte 2 — SQL MANUAL. Tabelas novas e vazias: nenhum CHECK pode falhar.

ALTER TABLE "CourtPublication" ADD CONSTRAINT "CourtPublication_provider_check"
  CHECK ("provider" IN ('SIJ'));
ALTER TABLE "CourtPublication" ADD CONSTRAINT "CourtPublication_status_check"
  CHECK ("status" IN ('NOVA', 'VINCULADA', 'TRATADA', 'DESCARTADA'));
-- VINCULADA exige processo; NOVA nunca tem processo.
ALTER TABLE "CourtPublication" ADD CONSTRAINT "CourtPublication_status_process_check"
  CHECK (("status" <> 'VINCULADA' OR "processId" IS NOT NULL)
     AND ("status" <> 'NOVA' OR "processId" IS NULL));
ALTER TABLE "CourtPublication" ADD CONSTRAINT "CourtPublication_process_number_check"
  CHECK ("processNumber" IS NULL OR "processNumber" ~ '^[0-9]{20}$');

ALTER TABLE "PublicationSuggestion" ADD CONSTRAINT "PublicationSuggestion_status_check"
  CHECK ("status" IN ('PENDENTE', 'ACEITA', 'RECUSADA', 'OBSOLETA'));
ALTER TABLE "PublicationSuggestion" ADD CONSTRAINT "PublicationSuggestion_stages_check"
  CHECK ("fromStageId" <> "toStageId");

ALTER TABLE "IntegrationSyncRun" ADD CONSTRAINT "IntegrationSyncRun_provider_check"
  CHECK ("provider" IN ('SIJ'));
ALTER TABLE "IntegrationSyncRun" ADD CONSTRAINT "IntegrationSyncRun_trigger_check"
  CHECK ("trigger" IN ('CRON', 'MANUAL'));
ALTER TABLE "IntegrationSyncRun" ADD CONSTRAINT "IntegrationSyncRun_status_check"
  CHECK ("status" IN ('RUNNING', 'OK', 'PARTIAL', 'FAILED'));

-- No máximo UMA execução em andamento por provedor: cron e botão "Sincronizar
-- agora" disputam este índice — o segundo recebe violação de unicidade.
CREATE UNIQUE INDEX "IntegrationSyncRun_one_running_per_provider"
  ON "IntegrationSyncRun"("provider") WHERE "status" = 'RUNNING';
