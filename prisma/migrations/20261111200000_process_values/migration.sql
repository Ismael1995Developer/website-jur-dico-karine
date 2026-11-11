-- Valores jurídicos do processo com origem e conferência (Fase E).
-- Parte 1: gerado por `prisma migrate diff`.

-- CreateTable
CREATE TABLE "ProcessValue" (
    "id" SERIAL NOT NULL,
    "processId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "referenceDate" TIMESTAMP(3),
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "publicationId" INTEGER,
    "excerpt" TEXT,
    "status" TEXT NOT NULL DEFAULT 'A_CONFERIR',
    "note" TEXT,
    "confirmedById" INTEGER,
    "confirmedAt" TIMESTAMP(3),
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessValue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProcessValue_processId_status_idx" ON "ProcessValue"("processId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessValue_publicationId_kind_amount_key" ON "ProcessValue"("publicationId", "kind", "amount");

-- AddForeignKey
ALTER TABLE "ProcessValue" ADD CONSTRAINT "ProcessValue_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessValue" ADD CONSTRAINT "ProcessValue_publicationId_fkey" FOREIGN KEY ("publicationId") REFERENCES "CourtPublication"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessValue" ADD CONSTRAINT "ProcessValue_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessValue" ADD CONSTRAINT "ProcessValue_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Parte 2 — SQL MANUAL (tabela nova e vazia: nenhum CHECK pode falhar).
ALTER TABLE "ProcessValue" ADD CONSTRAINT "ProcessValue_kind_check"
  CHECK ("kind" IN ('CAUSA', 'CONDENACAO', 'HOMOLOGADO', 'LIQUIDADO', 'ACORDO'));
ALTER TABLE "ProcessValue" ADD CONSTRAINT "ProcessValue_source_check"
  CHECK ("source" IN ('MANUAL', 'PUBLICACAO'));
ALTER TABLE "ProcessValue" ADD CONSTRAINT "ProcessValue_status_check"
  CHECK ("status" IN ('A_CONFERIR', 'CONFIRMADO', 'DESCARTADO'));
ALTER TABLE "ProcessValue" ADD CONSTRAINT "ProcessValue_amount_check"
  CHECK ("amount" > 0);
-- Valor MANUAL nunca aponta publicação (o extraído pode perder a sua: SetNull).
ALTER TABLE "ProcessValue" ADD CONSTRAINT "ProcessValue_source_publication_check"
  CHECK ("source" = 'PUBLICACAO' OR "publicationId" IS NULL);
