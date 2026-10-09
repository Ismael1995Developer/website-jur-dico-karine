-- Mês de competência do lançamento (item 20) e deslocamento da competência
-- nas despesas recorrentes (pró-labore pago no dia 5 = competência do mês
-- anterior).
--
-- Migration SOMENTE ADITIVA: coluna nula, coluna com DEFAULT 0, índice e
-- CHECKs. Nenhum UPDATE/DELETE, nenhum backfill: competência nula = mês do
-- vencimento, então nenhum número muda até alguém preencher o campo. O
-- preenchimento de lançamentos antigos (ex.: id 228) é feito pelo script
-- revisado prisma/data-fixes/financeiro/competencia.ts, nunca aqui.
--
-- Parte 1 (até "SQL MANUAL"): gerada por `prisma migrate diff` a partir do
-- schema.prisma, sem edição. Parte 2: CHECKs que o DSL do Prisma não expressa.

-- AlterTable
ALTER TABLE "FinancialEntry" ADD COLUMN     "competenceMonth" DATE;

-- AlterTable
ALTER TABLE "FinancialRecurrence" ADD COLUMN     "competenceOffsetMonths" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "FinancialEntry_tenantId_competenceMonth_idx" ON "FinancialEntry"("tenantId", "competenceMonth");

-- ===================== SQL MANUAL =====================
-- Competência é um MÊS: sempre o dia 1.
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_competenceMonth_first_day_check"
  CHECK ("competenceMonth" IS NULL OR EXTRACT(DAY FROM "competenceMonth") = 1);

-- Deslocamento só para trás, no máximo 12 meses.
ALTER TABLE "FinancialRecurrence" ADD CONSTRAINT "FinancialRecurrence_competenceOffsetMonths_check"
  CHECK ("competenceOffsetMonths" BETWEEN -12 AND 0);
