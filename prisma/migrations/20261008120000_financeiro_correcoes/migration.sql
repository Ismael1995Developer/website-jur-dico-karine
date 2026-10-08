-- Correções do módulo Financeiro (repasse por parcela, cancelamento lógico,
-- percentual padrão do parceiro, justificativa de honorário).
--
-- Migration SOMENTE ADITIVA: colunas novas nulas ou com DEFAULT, índices e
-- FKs novos. Nenhum UPDATE/DELETE de dados, nenhum backfill. A troca do
-- DEFAULT de "ProcessPartnerLawyer"."includeSuccumbency" vale só para linhas
-- novas — as existentes não mudam. Correção de dados antigos fica nos
-- scripts revisados de scripts/financeiro/, nunca aqui.
--
-- Parte 1 (até "SQL MANUAL"): gerada por `prisma migrate diff` a partir do
-- schema.prisma, sem edição. Parte 2: CHECKs que o DSL do Prisma não expressa.

-- AlterTable
ALTER TABLE "FinancialEntry" ADD COLUMN     "canceledById" INTEGER,
ADD COLUMN     "canceledPaidAmount" DECIMAL(14,2),
ADD COLUMN     "canceledPaidAt" TIMESTAMP(3),
ADD COLUMN     "partnerPayoutInstallmentId" INTEGER;

-- AlterTable
ALTER TABLE "Lawyer" ADD COLUMN     "defaultIncludeSuccumbency" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "defaultPercentage" DECIMAL(5,2);

-- AlterTable
ALTER TABLE "ProcessPartnerLawyer" ALTER COLUMN "includeSuccumbency" SET DEFAULT true;

-- AlterTable
ALTER TABLE "AgreementInstallment" ADD COLUMN     "feeOverrideReason" TEXT;

-- CreateIndex
CREATE INDEX "FinancialEntry_partnerPayoutInstallmentId_idx" ON "FinancialEntry"("partnerPayoutInstallmentId");

-- CreateIndex
CREATE INDEX "FinancialEntry_tenantId_dueDate_id_idx" ON "FinancialEntry"("tenantId", "dueDate", "id");

-- AddForeignKey
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_canceledById_fkey" FOREIGN KEY ("canceledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_partnerPayoutInstallmentId_fkey" FOREIGN KEY ("partnerPayoutInstallmentId") REFERENCES "AgreementInstallment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===================== SQL MANUAL =====================
-- Pagamento preservado só existe em lançamento cancelado.
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_canceled_paid_check"
  CHECK (("canceledPaidAt" IS NULL AND "canceledPaidAmount" IS NULL) OR "canceledAt" IS NOT NULL);

-- Percentual padrão do parceiro entre 0 e 100.
ALTER TABLE "Lawyer" ADD CONSTRAINT "Lawyer_defaultPercentage_check"
  CHECK ("defaultPercentage" IS NULL OR ("defaultPercentage" >= 0 AND "defaultPercentage" <= 100));
