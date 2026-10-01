-- Gestão Financeira — F2: despesas recorrentes (regra FinancialRecurrence →
-- ocorrências FinancialEntry normais).
--
-- Migration SOMENTE ADITIVA: nenhum DROP, nenhuma troca de tipo, nenhum
-- UPDATE/DELETE de dados, nenhum backfill. As 3 colunas novas de
-- FinancialEntry são NULL sem DEFAULT — todo lançamento existente fica com
-- recurrenceId/recurrencePeriod/cancelSource nulos e continua independente.
-- NULLs não colidem no UNIQUE do PostgreSQL, então o UNIQUE
-- (recurrenceId, recurrencePeriod) não afeta lançamentos avulsos/parcelados.
--
-- Parte 1 (até "SQL MANUAL"): gerada por `prisma migrate diff` a partir do
-- schema.prisma, sem edição. Parte 2: CHECKs que o DSL do Prisma não expressa
-- (Prisma não faz diff de CHECK, então não gera drift).
-- AlterTable
ALTER TABLE "FinancialEntry" ADD COLUMN     "cancelSource" TEXT,
ADD COLUMN     "recurrenceId" INTEGER,
ADD COLUMN     "recurrencePeriod" TEXT;

-- CreateTable
CREATE TABLE "FinancialRecurrence" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'despesa',
    "description" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "category" TEXT NOT NULL,
    "paymentMethod" TEXT,
    "notes" TEXT,
    "frequency" TEXT NOT NULL,
    "interval" INTEGER NOT NULL DEFAULT 1,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "dueDay" INTEGER,
    "generateFrom" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ATIVA',
    "pausedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "lastGeneratedAt" TIMESTAMP(3),
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinancialRecurrence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FinancialRecurrence_tenantId_status_idx" ON "FinancialRecurrence"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialEntry_recurrenceId_recurrencePeriod_key" ON "FinancialEntry"("recurrenceId", "recurrencePeriod");

-- AddForeignKey
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_recurrenceId_fkey" FOREIGN KEY ("recurrenceId") REFERENCES "FinancialRecurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialRecurrence" ADD CONSTRAINT "FinancialRecurrence_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialRecurrence" ADD CONSTRAINT "FinancialRecurrence_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ============================================================================
-- SQL MANUAL — revisar à mão. Nenhum CHECK abaixo pode falhar contra dados
-- existentes: FinancialRecurrence nasce vazia e as colunas novas de
-- FinancialEntry nascem NULL.
-- ============================================================================

-- v1: somente despesa recorrente.
ALTER TABLE "FinancialRecurrence" ADD CONSTRAINT "FinancialRecurrence_type_check"
  CHECK ("type" = 'despesa');

ALTER TABLE "FinancialRecurrence" ADD CONSTRAINT "FinancialRecurrence_frequency_check"
  CHECK ("frequency" IN ('MONTHLY', 'WEEKLY', 'YEARLY'));

ALTER TABLE "FinancialRecurrence" ADD CONSTRAINT "FinancialRecurrence_interval_check"
  CHECK ("interval" >= 1);

ALTER TABLE "FinancialRecurrence" ADD CONSTRAINT "FinancialRecurrence_status_check"
  CHECK ("status" IN ('ATIVA', 'PAUSADA', 'ENCERRADA'));

ALTER TABLE "FinancialRecurrence" ADD CONSTRAINT "FinancialRecurrence_amount_check"
  CHECK ("amount" > 0);

ALTER TABLE "FinancialRecurrence" ADD CONSTRAINT "FinancialRecurrence_dates_check"
  CHECK ("endDate" IS NULL OR "endDate" >= "startDate");

-- dueDay: dia do mês (1–31) em MONTHLY/YEARLY; nulo em WEEKLY.
ALTER TABLE "FinancialRecurrence" ADD CONSTRAINT "FinancialRecurrence_dueDay_check"
  CHECK (
    ("frequency" = 'WEEKLY' AND "dueDay" IS NULL)
    OR ("frequency" <> 'WEEKLY' AND "dueDay" BETWEEN 1 AND 31)
  );

-- ENCERRADA é definitiva e sempre tem endedAt; PAUSADA sempre tem pausedAt.
ALTER TABLE "FinancialRecurrence" ADD CONSTRAINT "FinancialRecurrence_ended_check"
  CHECK (("status" = 'ENCERRADA') = ("endedAt" IS NOT NULL));

ALTER TABLE "FinancialRecurrence" ADD CONSTRAINT "FinancialRecurrence_paused_check"
  CHECK ("status" <> 'PAUSADA' OR "pausedAt" IS NOT NULL);

-- Ocorrência de recorrência: regra e período sempre juntos.
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_recurrence_pair_check"
  CHECK (("recurrenceId" IS NULL) = ("recurrencePeriod" IS NULL));

-- Marca de cancelamento automático (cancelSource), em duas regras explícitas:
-- 1) valores: só os dois códigos da recorrência — nenhum texto arbitrário;
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_cancelSource_values_check"
  CHECK (
    "cancelSource" IS NULL
    OR "cancelSource" IN ('RECURRENCE_PAUSE', 'RECURRENCE_END')
  );

-- 2) estrutura: só em ocorrência de recorrência efetivamente cancelada.
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_cancelSource_structure_check"
  CHECK (
    "cancelSource" IS NULL
    OR ("canceledAt" IS NOT NULL AND "recurrenceId" IS NOT NULL)
  );
