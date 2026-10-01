-- Rodada 4B.1 — dados do protocolo no Process. Aditiva: nenhuma linha
-- existente é regravada (ADD COLUMN nulo e ADD COLUMN com DEFAULT constante
-- são só metadado no PostgreSQL 11+).
--
-- "rito": vocabulário por área, validado na aplicação — sem CHECK de
-- propósito (src/lib/processos/process-rules.ts).
-- "segredoJustica": processos antigos ficam false (público, o padrão legal).

-- AlterTable
ALTER TABLE "Process" ADD COLUMN "rito" TEXT;

-- AlterTable
ALTER TABLE "Process" ADD COLUMN "segredoJustica" BOOLEAN NOT NULL DEFAULT false;
