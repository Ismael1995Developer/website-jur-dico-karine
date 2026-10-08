-- Agentes de IA — conta de pessoa ou de IA (User.kind) e chaves de acesso à
-- API (UserApiKey).
--
-- Migration SOMENTE ADITIVA: nenhum DROP, nenhuma troca de tipo, nenhum
-- UPDATE/DELETE de dados, nenhum backfill. Toda conta existente vira HUMAN
-- pelo DEFAULT. Tabela nova vazia; só o hash da chave é gravado.
--
-- Parte 1 (até "SQL MANUAL"): gerada por `prisma migrate diff` a partir do
-- schema.prisma, sem edição. Parte 2: CHECK que o DSL do Prisma não expressa
-- (Prisma não faz diff de CHECK, então não gera drift).

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'HUMAN';

-- CreateTable
CREATE TABLE "UserApiKey" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revokedById" INTEGER,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserApiKey_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserApiKey_keyHash_key" ON "UserApiKey"("keyHash");

-- CreateIndex
CREATE INDEX "UserApiKey_tenantId_userId_idx" ON "UserApiKey"("tenantId", "userId");

-- AddForeignKey
ALTER TABLE "UserApiKey" ADD CONSTRAINT "UserApiKey_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserApiKey" ADD CONSTRAINT "UserApiKey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ===================== SQL MANUAL =====================
-- Só os dois tipos de conta existem; qualquer outro valor é erro de código.
ALTER TABLE "User" ADD CONSTRAINT "User_kind_check" CHECK ("kind" IN ('HUMAN', 'AI'));
