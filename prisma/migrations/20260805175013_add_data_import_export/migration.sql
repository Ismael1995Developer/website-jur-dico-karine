-- AlterTable
ALTER TABLE "Agreement" ADD COLUMN     "externalCode" TEXT;

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "externalCode" TEXT;

-- AlterTable
ALTER TABLE "Process" ADD COLUMN     "externalCode" TEXT;

-- CreateTable
CREATE TABLE "DataImportBatch" (
    "id" SERIAL NOT NULL,
    "groupId" TEXT,
    "entityType" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "emptyCellPolicy" TEXT NOT NULL DEFAULT 'IGNORE',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "fileName" TEXT NOT NULL,
    "fileHash" TEXT NOT NULL,
    "storagePath" TEXT,
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "validRows" INTEGER NOT NULL DEFAULT 0,
    "createdRows" INTEGER NOT NULL DEFAULT 0,
    "updatedRows" INTEGER NOT NULL DEFAULT 0,
    "skippedRows" INTEGER NOT NULL DEFAULT 0,
    "errorRows" INTEGER NOT NULL DEFAULT 0,
    "warningRows" INTEGER NOT NULL DEFAULT 0,
    "columnMapping" JSONB,
    "errorMessage" TEXT,
    "canceledAt" TIMESTAMP(3),
    "userId" INTEGER,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DataImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataImportRow" (
    "id" SERIAL NOT NULL,
    "batchId" INTEGER NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "entityId" INTEGER,
    "matchedBy" TEXT,
    "errorMessage" TEXT,
    "fieldChanges" JSONB,
    "rawData" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DataImportRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataExportBatch" (
    "id" SERIAL NOT NULL,
    "entityType" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "filters" JSONB,
    "rowCount" INTEGER NOT NULL DEFAULT 0,
    "userId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DataExportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DataImportBatch_entityType_status_idx" ON "DataImportBatch"("entityType", "status");

-- CreateIndex
CREATE INDEX "DataImportBatch_groupId_idx" ON "DataImportBatch"("groupId");

-- CreateIndex
CREATE INDEX "DataImportBatch_userId_createdAt_idx" ON "DataImportBatch"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "DataImportBatch_fileHash_idx" ON "DataImportBatch"("fileHash");

-- CreateIndex
CREATE INDEX "DataImportRow_batchId_rowNumber_idx" ON "DataImportRow"("batchId", "rowNumber");

-- CreateIndex
CREATE INDEX "DataImportRow_batchId_status_idx" ON "DataImportRow"("batchId", "status");

-- CreateIndex
CREATE INDEX "DataExportBatch_entityType_createdAt_idx" ON "DataExportBatch"("entityType", "createdAt");

-- CreateIndex
CREATE INDEX "DataExportBatch_userId_createdAt_idx" ON "DataExportBatch"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Agreement_externalCode_key" ON "Agreement"("externalCode");

-- CreateIndex
CREATE UNIQUE INDEX "Client_externalCode_key" ON "Client"("externalCode");

-- CreateIndex
CREATE UNIQUE INDEX "Process_externalCode_key" ON "Process"("externalCode");

-- AddForeignKey
ALTER TABLE "DataImportBatch" ADD CONSTRAINT "DataImportBatch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataImportRow" ADD CONSTRAINT "DataImportRow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "DataImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataExportBatch" ADD CONSTRAINT "DataExportBatch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

