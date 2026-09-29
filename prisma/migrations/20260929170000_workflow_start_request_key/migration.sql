-- Motor de Workflow Jurídico — Rodada 2B: idempotência do START do caso raiz.
-- Aditiva e mínima: coluna nullable + UNIQUE. NULLs não colidem no UNIQUE do
-- PostgreSQL, então subfluxos (sempre NULL) e linhas já existentes não são
-- afetados. O hash da intenção NÃO é coluna: fica nos metadados da transição
-- START (`payload.__workflow.startRequestHash`).

-- AlterTable
ALTER TABLE "WorkflowInstance" ADD COLUMN     "startRequestKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowInstance_startRequestKey_key" ON "WorkflowInstance"("startRequestKey");
