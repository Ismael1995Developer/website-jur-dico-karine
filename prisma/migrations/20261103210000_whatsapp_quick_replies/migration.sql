-- Atalhos de texto do chat de WhatsApp, um conjunto por escritório.
CREATE TABLE "WhatsAppQuickReply" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppQuickReply_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "WhatsAppQuickReply_tenantId_idx" ON "WhatsAppQuickReply"("tenantId");

ALTER TABLE "WhatsAppQuickReply" ADD CONSTRAINT "WhatsAppQuickReply_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
