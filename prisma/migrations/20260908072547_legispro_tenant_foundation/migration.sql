-- DropIndex
DROP INDEX "Agreement_agreementNumber_idx";

-- DropIndex
DROP INDEX "Agreement_agreementNumber_key";

-- DropIndex
DROP INDEX "Agreement_externalCode_key";

-- DropIndex
DROP INDEX "Client_externalCode_key";

-- DropIndex
DROP INDEX "Department_code_key";

-- DropIndex
DROP INDEX "Department_name_key";

-- DropIndex
DROP INDEX "LegalActionStage_key_key";

-- DropIndex
DROP INDEX "Process_externalCode_key";

-- DropIndex
DROP INDEX "Role_name_key";

-- DropIndex
DROP INDEX "Setting_key_key";

-- DropIndex
DROP INDEX "SystemOption_kind_value_key";

-- DropIndex
DROP INDEX "Tag_name_key";

-- AlterTable
ALTER TABLE "AdverseParty" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "AgendaEvent" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "Agreement" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "Attendance" ADD COLUMN     "responsibleLawyerId" INTEGER,
ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "responsibleLawyerId" INTEGER,
ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "Contract" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "DataExportBatch" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "DataImportBatch" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "Department" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "DocumentTemplate" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "EntityReminder" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "FinancialEntry" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "Lawyer" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "LegalAction" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "LegalActionStage" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "MarketingAdAccount" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "MarketingInvestment" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "Process" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "Role" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "Setting" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "SystemOption" ADD COLUMN     "tenantId" TEXT;

-- AlterTable
ALTER TABLE "Tag" ADD COLUMN     "tenantId" TEXT;

-- CreateTable
CREATE TABLE "Tenant" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "branding" JSONB,
    "contact" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantUnit" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "document" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantMembership" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantMembership_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_slug_key" ON "Tenant"("slug");

-- CreateIndex
CREATE INDEX "Tenant_status_idx" ON "Tenant"("status");

-- CreateIndex
CREATE INDEX "TenantUnit_tenantId_idx" ON "TenantUnit"("tenantId");

-- CreateIndex
CREATE INDEX "TenantMembership_userId_active_idx" ON "TenantMembership"("userId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "TenantMembership_tenantId_userId_key" ON "TenantMembership"("tenantId", "userId");

-- CreateIndex
CREATE INDEX "AdverseParty_tenantId_idx" ON "AdverseParty"("tenantId");

-- CreateIndex
CREATE INDEX "AgendaEvent_tenantId_idx" ON "AgendaEvent"("tenantId");

-- CreateIndex
CREATE INDEX "Agreement_tenantId_idx" ON "Agreement"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Agreement_tenantId_agreementNumber_key" ON "Agreement"("tenantId", "agreementNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Agreement_tenantId_externalCode_key" ON "Agreement"("tenantId", "externalCode");

-- CreateIndex
CREATE INDEX "Attendance_tenantId_idx" ON "Attendance"("tenantId");

-- CreateIndex
CREATE INDEX "Attendance_responsibleLawyerId_idx" ON "Attendance"("responsibleLawyerId");

-- CreateIndex
CREATE INDEX "AuditLog_tenantId_idx" ON "AuditLog"("tenantId");

-- CreateIndex
CREATE INDEX "Booking_tenantId_idx" ON "Booking"("tenantId");

-- CreateIndex
CREATE INDEX "Client_tenantId_idx" ON "Client"("tenantId");

-- CreateIndex
CREATE INDEX "Client_responsibleLawyerId_idx" ON "Client"("responsibleLawyerId");

-- CreateIndex
CREATE UNIQUE INDEX "Client_tenantId_externalCode_key" ON "Client"("tenantId", "externalCode");

-- CreateIndex
CREATE INDEX "Contract_tenantId_idx" ON "Contract"("tenantId");

-- CreateIndex
CREATE INDEX "DataExportBatch_tenantId_idx" ON "DataExportBatch"("tenantId");

-- CreateIndex
CREATE INDEX "DataImportBatch_tenantId_idx" ON "DataImportBatch"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Department_tenantId_name_key" ON "Department"("tenantId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Department_tenantId_code_key" ON "Department"("tenantId", "code");

-- CreateIndex
CREATE INDEX "DocumentTemplate_tenantId_idx" ON "DocumentTemplate"("tenantId");

-- CreateIndex
CREATE INDEX "EntityReminder_tenantId_idx" ON "EntityReminder"("tenantId");

-- CreateIndex
CREATE INDEX "FinancialEntry_tenantId_idx" ON "FinancialEntry"("tenantId");

-- CreateIndex
CREATE INDEX "Lawyer_tenantId_idx" ON "Lawyer"("tenantId");

-- CreateIndex
CREATE INDEX "Lead_tenantId_idx" ON "Lead"("tenantId");

-- CreateIndex
CREATE INDEX "LegalAction_tenantId_idx" ON "LegalAction"("tenantId");

-- CreateIndex
CREATE INDEX "LegalActionStage_tenantId_idx" ON "LegalActionStage"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "LegalActionStage_tenantId_key_key" ON "LegalActionStage"("tenantId", "key");

-- CreateIndex
CREATE INDEX "MarketingAdAccount_tenantId_idx" ON "MarketingAdAccount"("tenantId");

-- CreateIndex
CREATE INDEX "MarketingInvestment_tenantId_idx" ON "MarketingInvestment"("tenantId");

-- CreateIndex
CREATE INDEX "Process_tenantId_idx" ON "Process"("tenantId");

-- CreateIndex
CREATE INDEX "Process_tenantId_responsibleLawyerId_idx" ON "Process"("tenantId", "responsibleLawyerId");

-- CreateIndex
CREATE UNIQUE INDEX "Process_tenantId_externalCode_key" ON "Process"("tenantId", "externalCode");

-- CreateIndex
CREATE UNIQUE INDEX "Role_tenantId_name_key" ON "Role"("tenantId", "name");

-- CreateIndex
CREATE INDEX "Setting_tenantId_idx" ON "Setting"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Setting_tenantId_key_key" ON "Setting"("tenantId", "key");

-- CreateIndex
CREATE INDEX "SystemOption_tenantId_idx" ON "SystemOption"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "SystemOption_tenantId_kind_value_key" ON "SystemOption"("tenantId", "kind", "value");

-- CreateIndex
CREATE INDEX "Tag_tenantId_idx" ON "Tag"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Tag_tenantId_name_key" ON "Tag"("tenantId", "name");

-- AddForeignKey
ALTER TABLE "TenantUnit" ADD CONSTRAINT "TenantUnit_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantMembership" ADD CONSTRAINT "TenantMembership_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantMembership" ADD CONSTRAINT "TenantMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Role" ADD CONSTRAINT "Role_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_responsibleLawyerId_fkey" FOREIGN KEY ("responsibleLawyerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Process" ADD CONSTRAINT "Process_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgendaEvent" ADD CONSTRAINT "AgendaEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentTemplate" ADD CONSTRAINT "DocumentTemplate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_responsibleLawyerId_fkey" FOREIGN KEY ("responsibleLawyerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SystemOption" ADD CONSTRAINT "SystemOption_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdverseParty" ADD CONSTRAINT "AdverseParty_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityReminder" ADD CONSTRAINT "EntityReminder_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingInvestment" ADD CONSTRAINT "MarketingInvestment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingAdAccount" ADD CONSTRAINT "MarketingAdAccount_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Setting" ADD CONSTRAINT "Setting_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lawyer" ADD CONSTRAINT "Lawyer_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tag" ADD CONSTRAINT "Tag_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Agreement" ADD CONSTRAINT "Agreement_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalActionStage" ADD CONSTRAINT "LegalActionStage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAction" ADD CONSTRAINT "LegalAction_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataImportBatch" ADD CONSTRAINT "DataImportBatch_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataExportBatch" ADD CONSTRAINT "DataExportBatch_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

