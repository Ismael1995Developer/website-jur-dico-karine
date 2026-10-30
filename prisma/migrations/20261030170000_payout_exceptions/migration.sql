-- Exceções de repasse ao parceiro. Colunas com default: lançamento antigo
-- continua dentro do caixa e dentro do devido. Migration só aditiva.

-- AlterTable
ALTER TABLE "FinancialEntry" ADD COLUMN "aboveDue" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "FinancialEntry" ADD COLUMN "aboveDueReason" TEXT;
ALTER TABLE "FinancialEntry" ADD COLUMN "paidOutside" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "FinancialEntry" ADD COLUMN "paidOutsideReason" TEXT;

-- ===================== SQL MANUAL =====================
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_above_due_reason_check"
  CHECK ("aboveDue" = false OR ("aboveDueReason" IS NOT NULL AND length(btrim("aboveDueReason")) >= 3));

ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_paid_outside_reason_check"
  CHECK ("paidOutside" = false OR ("paidOutsideReason" IS NOT NULL AND length(btrim("paidOutsideReason")) >= 3));
