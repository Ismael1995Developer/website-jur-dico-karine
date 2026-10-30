-- Saldo inicial do tenant. Um registro por escritório.
-- Não cria conta bancária nem caixinha. Migration só aditiva.

-- CreateTable
CREATE TABLE "TenantOpeningBalance" (
    "tenantId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "asOf" DATE NOT NULL,
    "note" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantOpeningBalance_pkey" PRIMARY KEY ("tenantId")
);

-- AddForeignKey
ALTER TABLE "TenantOpeningBalance" ADD CONSTRAINT "TenantOpeningBalance_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
