-- Motor de Workflow Jurídico — Rodada 1 (fundação de domínio e banco).
--
-- Migration SOMENTE ADITIVA: nenhum DROP, nenhuma troca de tipo, nenhum
-- UPDATE/DELETE de dados. Colunas novas em tabelas existentes são NULL ou têm
-- DEFAULT (PostgreSQL 11+ grava o default como metadado — sem reescrever a
-- tabela). Nenhum model novo tem tenantId (de propósito).
--
-- Parte 1 (até "SQL MANUAL"): gerada por `prisma migrate diff` a partir do
-- schema.prisma, sem edição. Parte 2: CHECKs + 1 trigger que o DSL do Prisma
-- não expressa (Prisma não faz diff de CHECK/trigger, então não gera drift).

-- AlterTable
ALTER TABLE "Contract" ADD COLUMN     "requestKey" TEXT,
ADD COLUMN     "signatureMethod" TEXT;

-- AlterTable
ALTER TABLE "Deadline" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "canceledAt" TIMESTAMP(3),
ADD COLUMN     "canceledById" INTEGER,
ADD COLUMN     "countDays" INTEGER,
ADD COLUMN     "countingRule" TEXT,
ADD COLUMN     "fatalConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "fatalConfirmedById" INTEGER,
ADD COLUMN     "internalTargetDate" TIMESTAMP(3),
ADD COLUMN     "intimationAt" TIMESTAMP(3),
ADD COLUMN     "isFatal" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "kind" TEXT,
ADD COLUMN     "origin" TEXT NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "suggestedDueDate" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Hearing" ADD COLUMN     "origin" TEXT NOT NULL DEFAULT 'MANUAL';

-- AlterTable
ALTER TABLE "LegalAction" ADD COLUMN     "workflowInstanceId" INTEGER;

-- AlterTable
ALTER TABLE "LegalActionChecklistItem" ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "completedById" INTEGER,
ADD COLUMN     "removedAt" TIMESTAMP(3),
ADD COLUMN     "removedById" INTEGER,
ADD COLUMN     "required" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "oabNumber" TEXT,
ADD COLUMN     "oabState" TEXT;

-- CreateTable
CREATE TABLE "WorkflowDefinition" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "definition" JSONB NOT NULL,
    "checksum" TEXT,
    "engineVersion" INTEGER NOT NULL DEFAULT 1,
    "publishedAt" TIMESTAMP(3),
    "publishedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowInstance" (
    "id" SERIAL NOT NULL,
    "definitionId" INTEGER NOT NULL,
    "clientId" INTEGER NOT NULL,
    "attendanceId" INTEGER,
    "processId" INTEGER,
    "rootProcessId" INTEGER,
    "parentInstanceId" INTEGER,
    "subflowKey" TEXT,
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "currentNodeKey" TEXT NOT NULL,
    "boardColumn" TEXT NOT NULL,
    "nodeEnteredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nodeVisit" INTEGER NOT NULL DEFAULT 1,
    "context" JSONB NOT NULL DEFAULT '{}',
    "lockVersion" INTEGER NOT NULL DEFAULT 0,
    "startedVia" TEXT NOT NULL,
    "closedAt" TIMESTAMP(3),
    "closedById" INTEGER,
    "closeReason" TEXT,
    "closeNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowInstance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowTransition" (
    "id" SERIAL NOT NULL,
    "instanceId" INTEGER NOT NULL,
    "signalType" TEXT NOT NULL,
    "signalKey" TEXT NOT NULL,
    "fromNodeKey" TEXT,
    "toNodeKey" TEXT NOT NULL,
    "optionKey" TEXT,
    "otherText" TEXT,
    "note" TEXT,
    "payload" JSONB,
    "judicialEventId" INTEGER,
    "actorId" INTEGER,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkflowTransition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowEffect" (
    "id" SERIAL NOT NULL,
    "instanceId" INTEGER NOT NULL,
    "transitionId" INTEGER NOT NULL,
    "effectKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "targetType" TEXT,
    "targetId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkflowEffect_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JudicialEvent" (
    "id" SERIAL NOT NULL,
    "processId" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "provider" TEXT,
    "externalId" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "intimationAt" TIMESTAMP(3),
    "payload" JSONB,
    "rawText" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewNote" TEXT,
    "appliedInstanceId" INTEGER,
    "appliedAt" TIMESTAMP(3),
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JudicialEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaseAssignment" (
    "id" SERIAL NOT NULL,
    "workflowInstanceId" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "userId" INTEGER,
    "lawyerId" INTEGER,
    "activeSlot" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "reason" TEXT,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CaseAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkflowDefinition_status_idx" ON "WorkflowDefinition"("status");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowDefinition_key_version_key" ON "WorkflowDefinition"("key", "version");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowInstance_rootProcessId_key" ON "WorkflowInstance"("rootProcessId");

-- CreateIndex
CREATE INDEX "WorkflowInstance_clientId_idx" ON "WorkflowInstance"("clientId");

-- CreateIndex
CREATE INDEX "WorkflowInstance_attendanceId_idx" ON "WorkflowInstance"("attendanceId");

-- CreateIndex
CREATE INDEX "WorkflowInstance_processId_idx" ON "WorkflowInstance"("processId");

-- CreateIndex
CREATE INDEX "WorkflowInstance_definitionId_idx" ON "WorkflowInstance"("definitionId");

-- CreateIndex
CREATE INDEX "WorkflowInstance_status_boardColumn_idx" ON "WorkflowInstance"("status", "boardColumn");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowInstance_parentInstanceId_subflowKey_sequence_key" ON "WorkflowInstance"("parentInstanceId", "subflowKey", "sequence");

-- CreateIndex
CREATE INDEX "WorkflowTransition_instanceId_createdAt_idx" ON "WorkflowTransition"("instanceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowTransition_instanceId_signalKey_key" ON "WorkflowTransition"("instanceId", "signalKey");

-- CreateIndex
CREATE INDEX "WorkflowEffect_transitionId_idx" ON "WorkflowEffect"("transitionId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowEffect_instanceId_effectKey_key" ON "WorkflowEffect"("instanceId", "effectKey");

-- CreateIndex
CREATE INDEX "JudicialEvent_processId_occurredAt_idx" ON "JudicialEvent"("processId", "occurredAt");

-- CreateIndex
CREATE INDEX "JudicialEvent_status_idx" ON "JudicialEvent"("status");

-- CreateIndex
CREATE UNIQUE INDEX "JudicialEvent_processId_dedupeKey_key" ON "JudicialEvent"("processId", "dedupeKey");

-- CreateIndex
CREATE UNIQUE INDEX "CaseAssignment_activeSlot_key" ON "CaseAssignment"("activeSlot");

-- CreateIndex
CREATE INDEX "CaseAssignment_workflowInstanceId_role_idx" ON "CaseAssignment"("workflowInstanceId", "role");

-- CreateIndex
CREATE INDEX "CaseAssignment_userId_idx" ON "CaseAssignment"("userId");

-- CreateIndex
CREATE INDEX "CaseAssignment_lawyerId_idx" ON "CaseAssignment"("lawyerId");

-- CreateIndex
CREATE UNIQUE INDEX "Contract_requestKey_key" ON "Contract"("requestKey");

-- CreateIndex
CREATE INDEX "LegalAction_workflowInstanceId_idx" ON "LegalAction"("workflowInstanceId");

-- AddForeignKey
ALTER TABLE "Deadline" ADD CONSTRAINT "Deadline_fatalConfirmedById_fkey" FOREIGN KEY ("fatalConfirmedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deadline" ADD CONSTRAINT "Deadline_canceledById_fkey" FOREIGN KEY ("canceledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAction" ADD CONSTRAINT "LegalAction_workflowInstanceId_fkey" FOREIGN KEY ("workflowInstanceId") REFERENCES "WorkflowInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalActionChecklistItem" ADD CONSTRAINT "LegalActionChecklistItem_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalActionChecklistItem" ADD CONSTRAINT "LegalActionChecklistItem_removedById_fkey" FOREIGN KEY ("removedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowDefinition" ADD CONSTRAINT "WorkflowDefinition_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "WorkflowDefinition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "Attendance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_parentInstanceId_fkey" FOREIGN KEY ("parentInstanceId") REFERENCES "WorkflowInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTransition" ADD CONSTRAINT "WorkflowTransition_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "WorkflowInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTransition" ADD CONSTRAINT "WorkflowTransition_judicialEventId_fkey" FOREIGN KEY ("judicialEventId") REFERENCES "JudicialEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTransition" ADD CONSTRAINT "WorkflowTransition_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowEffect" ADD CONSTRAINT "WorkflowEffect_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "WorkflowInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowEffect" ADD CONSTRAINT "WorkflowEffect_transitionId_fkey" FOREIGN KEY ("transitionId") REFERENCES "WorkflowTransition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JudicialEvent" ADD CONSTRAINT "JudicialEvent_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JudicialEvent" ADD CONSTRAINT "JudicialEvent_appliedInstanceId_fkey" FOREIGN KEY ("appliedInstanceId") REFERENCES "WorkflowInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JudicialEvent" ADD CONSTRAINT "JudicialEvent_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseAssignment" ADD CONSTRAINT "CaseAssignment_workflowInstanceId_fkey" FOREIGN KEY ("workflowInstanceId") REFERENCES "WorkflowInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseAssignment" ADD CONSTRAINT "CaseAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseAssignment" ADD CONSTRAINT "CaseAssignment_lawyerId_fkey" FOREIGN KEY ("lawyerId") REFERENCES "Lawyer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseAssignment" ADD CONSTRAINT "CaseAssignment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================================================
-- SQL MANUAL — revisar à mão. Nenhum CHECK abaixo pode falhar contra dados
-- existentes: incidem sobre tabelas NOVAS (vazias) ou, no caso de Deadline,
-- apenas sobre colunas criadas nesta mesma migration (em toda linha legada:
-- isFatal = false pelo DEFAULT e confirmação NULL — estado aceito).
-- ============================================================================

-- WorkflowDefinition: vocabulário de status; fora de DRAFT exige a
-- publicação registrada (data + checksum do conteúdo).
ALTER TABLE "WorkflowDefinition" ADD CONSTRAINT "WorkflowDefinition_status_check"
  CHECK (
    "status" IN ('DRAFT', 'PUBLISHED', 'RETIRED')
    AND ("status" = 'DRAFT' OR ("publishedAt" IS NOT NULL AND "checksum" IS NOT NULL))
  );

-- WorkflowInstance: caso raiz <=> sem pai <=> sem subflowKey.
ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_subflow_check"
  CHECK (("parentInstanceId" IS NULL) = ("subflowKey" IS NULL));

-- WorkflowInstance: rootProcessId é exatamente o processId no caso raiz e
-- NULL em subfluxo. Junto com o UNIQUE de rootProcessId, garante "no máximo
-- um caso raiz por Process" sem índice parcial, e subfluxos (perícia/recurso)
-- nunca colidem com essa regra.
ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_root_process_check"
  CHECK (
    "rootProcessId" IS NOT DISTINCT FROM
      (CASE WHEN "parentInstanceId" IS NULL THEN "processId" END)
  );

-- CaseAssignment: só os 3 papéis operacionais (parceiro financeiro NÃO é
-- papel desta tabela — continua em ProcessPartnerLawyer).
ALTER TABLE "CaseAssignment" ADD CONSTRAINT "CaseAssignment_role_check"
  CHECK ("role" IN ('TITULAR', 'PROCESSUAL', 'EXECUTOR'));

-- CaseAssignment: aponta para exatamente UMA pessoa — User interno OU Lawyer
-- externo (não são equivalentes; nunca os dois, nunca nenhum).
ALTER TABLE "CaseAssignment" ADD CONSTRAINT "CaseAssignment_person_check"
  CHECK (num_nonnulls("userId", "lawyerId") = 1);

-- CaseAssignment: vigente <=> endedAt NULL <=> activeSlot no formato
-- "<workflowInstanceId>:<role>". Com o UNIQUE de activeSlot, impede dois
-- vínculos ativos do mesmo papel no mesmo caso; encerrado sempre libera o slot.
ALTER TABLE "CaseAssignment" ADD CONSTRAINT "CaseAssignment_active_slot_check"
  CHECK (
    ("endedAt" IS NULL AND "activeSlot" = ("workflowInstanceId"::text || ':' || "role"))
    OR ("endedAt" IS NOT NULL AND "activeSlot" IS NULL)
  );

-- Deadline: prazo fatal só existe CONFIRMADO por humano. "dueDate" continua
-- sendo a única data definitiva; "isFatal" diz se ela é fatal/preclusiva.
-- isFatal = true  => fatalConfirmedAt e fatalConfirmedById preenchidos;
-- isFatal = false => ambos NULL (inclusive todo prazo legado).
-- "suggestedDueDate" (sugestão do sistema) não entra nesta regra.
ALTER TABLE "Deadline" ADD CONSTRAINT "Deadline_fatal_confirmation_check"
  CHECK (
    ("isFatal" = false AND "fatalConfirmedAt" IS NULL AND "fatalConfirmedById" IS NULL)
    OR ("isFatal" = true AND "fatalConfirmedAt" IS NOT NULL AND "fatalConfirmedById" IS NOT NULL)
  );

-- WorkflowDefinition: versão fora de DRAFT é imutável. Permitido apenas:
-- mudar status entre PUBLISHED/RETIRED (nunca voltar a DRAFT), publishedById
-- (o FK ON DELETE SET NULL precisa conseguir limpar) e updatedAt (Prisma
-- @updatedAt). Apagar versão fora de DRAFT é bloqueado — instâncias guardam o
-- definitionId com que nasceram.
CREATE FUNCTION "workflow_definition_immutable"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" <> 'DRAFT' THEN
      RAISE EXCEPTION 'WorkflowDefinition % (% v%) está % e não pode ser apagada',
        OLD."id", OLD."key", OLD."version", OLD."status"
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD."status" <> 'DRAFT' AND (
       NEW."status" = 'DRAFT'
    OR NEW."key" IS DISTINCT FROM OLD."key"
    OR NEW."area" IS DISTINCT FROM OLD."area"
    OR NEW."name" IS DISTINCT FROM OLD."name"
    OR NEW."version" IS DISTINCT FROM OLD."version"
    OR NEW."definition" IS DISTINCT FROM OLD."definition"
    OR NEW."checksum" IS DISTINCT FROM OLD."checksum"
    OR NEW."engineVersion" IS DISTINCT FROM OLD."engineVersion"
    OR NEW."publishedAt" IS DISTINCT FROM OLD."publishedAt"
  ) THEN
    RAISE EXCEPTION 'WorkflowDefinition % (% v%) está % e é imutável — crie uma nova versão',
      OLD."id", OLD."key", OLD."version", OLD."status"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "WorkflowDefinition_immutable"
  BEFORE UPDATE OR DELETE ON "WorkflowDefinition"
  FOR EACH ROW EXECUTE FUNCTION "workflow_definition_immutable"();

