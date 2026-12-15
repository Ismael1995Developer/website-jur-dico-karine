/**
 * Fase 1.2B — testes anti-IDOR da Onda MT-2 (Financial/Agreements/
 * Contracts/Documents) contra o banco PARALELO real. Mesmo padrão dos
 * arquivos irmãos (`tenant-isolation.integration.test.ts`,
 * `mt1-cross-tenant.integration.test.ts`): `describe.skipIf` fora do
 * paralelo.
 *
 *   DATABASE_URL="postgresql://legispro:legispro_paralelo_pw@localhost:5434/legispro_paralelo?schema=public" \
 *     npx vitest run src/lib/tenant/mt2-cross-tenant.integration.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../prisma-client";
import {
  getEntry,
  updateEntry,
  deleteEntry,
  createEntries,
} from "@/lib/financeiro/finance-repository";
import { FinanceError } from "@/lib/financeiro/finance-repository";
import {
  getAgreement,
  deleteAgreement,
  createAgreement,
} from "@/lib/acordos/repository";
import { AgreementError } from "@/lib/acordos/repository";
import { getContract, signContract } from "@/lib/contracts/repository";
import { ContractError } from "@/lib/contracts/repository";
import {
  getGeneratedDoc,
  generateDocument,
} from "@/lib/documentos/document-repository";
import { getTemplate } from "@/lib/documentos/template-repository";

const dbUrl = process.env.DATABASE_URL ?? "";
const isParaleloDb = /legispro|paralelo/i.test(dbUrl);

describe.skipIf(!isParaleloDb)(
  "Fase 1.2 — anti-IDOR onda MT-2 (banco paralelo)",
  () => {
    const prisma = createPrismaClient();

    const KARINE_TENANT_ID = "karine";
    const TENANT_B_ID = "test-tenant-b-mt2";

    let clientB: { id: number };
    let entryB: { id: number };
    let agreementB: { id: number };
    let contractB: { id: number };
    let templateB: { id: number };
    let docB: { id: number };

    beforeAll(async () => {
      if (!/legispro|paralelo/i.test(process.env.DATABASE_URL ?? "")) {
        throw new Error(
          "Recusando rodar: DATABASE_URL não é o banco paralelo.",
        );
      }

      await prisma.tenant.upsert({
        where: { id: TENANT_B_ID },
        update: {},
        create: { id: TENANT_B_ID, slug: TENANT_B_ID, name: "Tenant B (MT-2)" },
      });

      clientB = await prisma.client.create({
        data: {
          type: "PF",
          name: "Cliente Tenant B (MT-2)",
          tenantId: TENANT_B_ID,
        },
      });

      entryB = await prisma.financialEntry.create({
        data: {
          type: "receita",
          description: "Honorário Tenant B",
          amount: 1000,
          dueDate: new Date(),
          clientId: clientB.id,
          tenantId: TENANT_B_ID,
        },
      });

      // Etapas são por pipeline: o tenant B tem o seu.
      const pipelineB = await prisma.legalActionPipeline.upsert({
        where: { key: "MT2_TENANT_B" },
        update: {},
        create: {
          key: "MT2_TENANT_B",
          name: "Pipeline tenant B",
          kind: "GERAL",
        },
      });
      const stage = await prisma.legalActionStage.upsert({
        where: {
          pipelineId_key: {
            pipelineId: pipelineB.id,
            key: "PROTOCOLAR_INICIAL",
          },
        },
        update: {},
        create: {
          tenantId: TENANT_B_ID,
          key: "PROTOCOLAR_INICIAL",
          name: "Protocolar inicial",
          pipelineId: pipelineB.id,
        },
      });
      void stage;

      contractB = await prisma.contract.create({
        data: {
          clientId: clientB.id,
          area: "civil",
          priority: "normal",
          signedAt: new Date(),
          tenantId: TENANT_B_ID,
        },
      });

      templateB = await prisma.documentTemplate.create({
        data: {
          name: "Modelo Tenant B",
          type: "peticao",
          content: "Olá {{cliente_nome}}",
          variables: ["cliente_nome"],
          tenantId: TENANT_B_ID,
        },
      });

      docB = await prisma.generatedDocument.create({
        data: {
          title: "Documento Tenant B",
          type: "peticao",
          content: "Olá Cliente Tenant B",
          templateId: templateB.id,
          clientId: clientB.id,
        },
      });

      const agreement = await prisma.agreement.create({
        data: {
          clientId: clientB.id,
          agreementNumber: `MT2-TEST-${Date.now()}`,
          type: "receita",
          tenantId: TENANT_B_ID,
        },
      });
      agreementB = agreement;
    });

    afterAll(async () => {
      await prisma.generatedDocument.deleteMany({
        where: { clientId: clientB.id },
      });
      await prisma.documentTemplate.deleteMany({
        where: { tenantId: TENANT_B_ID },
      });
      await prisma.agreement.deleteMany({ where: { tenantId: TENANT_B_ID } });
      await prisma.contract.deleteMany({ where: { tenantId: TENANT_B_ID } });
      await prisma.financialEntry.deleteMany({
        where: { tenantId: TENANT_B_ID },
      });
      await prisma.legalActionStage.deleteMany({
        where: { tenantId: TENANT_B_ID },
      });
      await prisma.client.deleteMany({ where: { tenantId: TENANT_B_ID } });
      await prisma.tenant
        .delete({ where: { id: TENANT_B_ID } })
        .catch(() => {});
      await prisma.$disconnect();
    });

    describe("FinancialEntry", () => {
      it("GET cross-tenant: tenant errado não enxerga (null)", async () => {
        const result = await getEntry(entryB.id, KARINE_TENANT_ID);
        expect(result).toBeNull();
      });

      it("UPDATE cross-tenant: bloqueado (FinanceError), nunca escreve", async () => {
        await expect(
          updateEntry(entryB.id, KARINE_TENANT_ID, { description: "hackeado" }),
        ).rejects.toBeInstanceOf(FinanceError);
        const stillOriginal = await getEntry(entryB.id, TENANT_B_ID);
        expect(stillOriginal?.entry.description).toBe("Honorário Tenant B");
      });

      it("DELETE cross-tenant: bloqueado (FinanceError), nunca apaga", async () => {
        await expect(
          deleteEntry(entryB.id, KARINE_TENANT_ID),
        ).rejects.toBeInstanceOf(FinanceError);
        const stillThere = await getEntry(entryB.id, TENANT_B_ID);
        expect(stillThere).not.toBeNull();
      });

      it("CREATE cross-tenant via relação (clientId de outro tenant) falha", async () => {
        await expect(
          createEntries(
            {
              type: "receita",
              description: "Tentativa cross-tenant",
              amount: 100,
              dueDate: "2026-12-01",
              clientId: clientB.id,
            } as never,
            KARINE_TENANT_ID,
          ),
        ).rejects.toBeInstanceOf(FinanceError);
      });
    });

    describe("Agreement", () => {
      it("GET cross-tenant: tenant errado não enxerga (null)", async () => {
        const result = await getAgreement(agreementB.id, KARINE_TENANT_ID);
        expect(result).toBeNull();
      });

      it("DELETE cross-tenant: bloqueado (AgreementError), nunca apaga", async () => {
        await expect(
          deleteAgreement(agreementB.id, KARINE_TENANT_ID, 1),
        ).rejects.toBeInstanceOf(AgreementError);
        const stillThere = await getAgreement(agreementB.id, TENANT_B_ID);
        expect(stillThere).not.toBeNull();
      });

      it("CREATE cross-tenant via relação (clientId de outro tenant) falha", async () => {
        await expect(
          createAgreement(
            {
              clientId: clientB.id,
              installments: [
                {
                  dueDate: "2026-12-01",
                  baseAmount: 100,
                  adjustmentAmount: 0,
                  discountAmount: 0,
                },
              ],
            } as never,
            KARINE_TENANT_ID,
            1,
          ),
        ).rejects.toBeInstanceOf(AgreementError);
      });
    });

    describe("Contract", () => {
      it("GET cross-tenant: tenant errado não enxerga (null)", async () => {
        const result = await getContract(contractB.id, KARINE_TENANT_ID);
        expect(result).toBeNull();
      });

      it("CREATE (signContract) cross-tenant via relação (clientId de outro tenant) falha", async () => {
        await expect(
          signContract(
            {
              clientId: clientB.id,
              area: "civil",
              priority: "normal",
              signedAt: "2026-01-01",
            } as never,
            KARINE_TENANT_ID,
            1,
          ),
        ).rejects.toBeInstanceOf(ContractError);
      });
    });

    describe("Documents (GeneratedDocument herda tenant via Client; DocumentTemplate é direto)", () => {
      it("GET template cross-tenant: tenant errado não enxerga (null)", async () => {
        const result = await getTemplate(templateB.id, KARINE_TENANT_ID);
        expect(result).toBeNull();
      });

      it("GET documento gerado cross-tenant: tenant errado não enxerga (null)", async () => {
        const result = await getGeneratedDoc(docB.id, KARINE_TENANT_ID);
        expect(result).toBeNull();
      });

      it("CREATE cross-tenant via relação (clientId de outro tenant) falha", async () => {
        await expect(
          generateDocument(
            { templateId: templateB.id, clientId: clientB.id } as never,
            KARINE_TENANT_ID,
          ),
        ).rejects.toMatchObject({ status: 404 });
      });
    });
  },
);
