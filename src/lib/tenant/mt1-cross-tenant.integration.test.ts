/**
 * Fase 1.2 — testes anti-IDOR da Onda MT-1 (Clients/Processes/Attendances/
 * CRM) contra o banco PARALELO real. Complementa
 * `tenant-isolation.integration.test.ts` (que prova o schema); este arquivo
 * prova que os REPOSITORIES da onda migrada (client-repository.ts,
 * process-repository.ts, atendimentos/repository.ts) de fato bloqueiam
 * leitura/escrita cross-tenant — não só a query de listagem, mas também
 * UPDATE/DELETE/CREATE (Etapas 1.2H/1.2N/1.2O do plano).
 *
 * `describe.skipIf` — mesmo padrão do arquivo irmão: pulado (não falha) fora
 * do banco paralelo.
 *
 *   DATABASE_URL="postgresql://legispro:legispro_paralelo_pw@localhost:5434/legispro_paralelo?schema=public" \
 *     npx vitest run src/lib/tenant/mt1-cross-tenant.integration.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../prisma-client";
import {
  getClient,
  updateClient,
  deleteClient,
  createClient,
} from "@/lib/clientes/client-repository";
import { NotFoundError as ClientNotFoundError } from "@/lib/clientes/client-repository";
import {
  getProcessDetail,
  createProcess,
} from "@/lib/processos/process-repository";
import { NotFoundError as ProcessNotFoundError } from "@/lib/processos/process-repository";
import {
  getAttendance,
  createAttendance,
  AttendanceCrossTenantError,
} from "@/lib/atendimentos/repository";

const dbUrl = process.env.DATABASE_URL ?? "";
const isParaleloDb = /legispro|paralelo/i.test(dbUrl);

describe.skipIf(!isParaleloDb)(
  "Fase 1.2 — anti-IDOR onda MT-1 (banco paralelo)",
  () => {
    const prisma = createPrismaClient();

    const KARINE_TENANT_ID = "karine";
    const TENANT_B_ID = "test-tenant-b-mt1";

    let clientB: { id: number };
    let processB: { id: number };
    let attendanceB: { id: number };

    beforeAll(async () => {
      if (!/legispro|paralelo/i.test(process.env.DATABASE_URL ?? "")) {
        throw new Error(
          "Recusando rodar: DATABASE_URL não é o banco paralelo.",
        );
      }

      await prisma.tenant.upsert({
        where: { id: TENANT_B_ID },
        update: {},
        create: { id: TENANT_B_ID, slug: TENANT_B_ID, name: "Tenant B (MT-1)" },
      });

      clientB = await prisma.client.create({
        data: {
          type: "PF",
          name: "Cliente Tenant B (MT-1)",
          tenantId: TENANT_B_ID,
        },
      });
      processB = await prisma.process.create({
        data: {
          clientId: clientB.id,
          area: "civil",
          tenantId: TENANT_B_ID,
        },
      });
      attendanceB = await prisma.attendance.create({
        data: { clientId: clientB.id, area: "civil", tenantId: TENANT_B_ID },
      });
    });

    afterAll(async () => {
      await prisma.attendance.deleteMany({ where: { tenantId: TENANT_B_ID } });
      await prisma.process.deleteMany({ where: { tenantId: TENANT_B_ID } });
      await prisma.client.deleteMany({ where: { tenantId: TENANT_B_ID } });
      await prisma.tenant
        .delete({ where: { id: TENANT_B_ID } })
        .catch(() => {});
      await prisma.$disconnect();
    });

    describe("Client", () => {
      it("GET cross-tenant: tenant errado não enxerga o cliente (null, não erro)", async () => {
        const result = await getClient(clientB.id, KARINE_TENANT_ID);
        expect(result).toBeNull();
      });

      it("GET same-tenant: o próprio tenant enxerga normalmente", async () => {
        const result = await getClient(clientB.id, TENANT_B_ID);
        expect(result?.id).toBe(clientB.id);
      });

      it("UPDATE cross-tenant: bloqueado (NotFoundError, nunca escreve)", async () => {
        await expect(
          updateClient(clientB.id, KARINE_TENANT_ID, { name: "Hackeado" }),
        ).rejects.toBeInstanceOf(ClientNotFoundError);
        const stillOriginal = await getClient(clientB.id, TENANT_B_ID);
        expect(stillOriginal?.name).toBe("Cliente Tenant B (MT-1)");
      });

      it("DELETE cross-tenant: bloqueado (NotFoundError, nunca apaga)", async () => {
        await expect(
          deleteClient(clientB.id, KARINE_TENANT_ID),
        ).rejects.toBeInstanceOf(ClientNotFoundError);
        const stillThere = await getClient(clientB.id, TENANT_B_ID);
        expect(stillThere).not.toBeNull();
      });
    });

    describe("Process — CREATE cross-tenant via relação (Etapa 1.2O)", () => {
      it("criar processo no tenant karine apontando para Client de outro tenant falha", async () => {
        await expect(
          createProcess(
            {
              clientId: clientB.id,
              area: "civil",
              status: "pre_protocolo",
            } as never,
            KARINE_TENANT_ID,
          ),
        ).rejects.toBeInstanceOf(ProcessNotFoundError);
      });

      it("GET cross-tenant do processo: tenant errado não enxerga (null)", async () => {
        const result = await getProcessDetail(processB.id, KARINE_TENANT_ID);
        expect(result).toBeNull();
      });

      it("GET same-tenant: o próprio tenant enxerga normalmente", async () => {
        const result = await getProcessDetail(processB.id, TENANT_B_ID);
        expect(result?.id).toBe(processB.id);
      });
    });

    describe("Attendance — CREATE cross-tenant via relação (Etapa 1.2O)", () => {
      it("criar atendimento no tenant karine apontando para Client de outro tenant falha", async () => {
        await expect(
          createAttendance(
            { clientId: clientB.id, area: "civil" } as never,
            KARINE_TENANT_ID,
          ),
        ).rejects.toBeInstanceOf(AttendanceCrossTenantError);
      });

      it("criar atendimento apontando para Process de outro tenant falha", async () => {
        // Cliente sintético do próprio tenant karine, mas processId de B —
        // prova que a checagem cross-tenant cobre a relação processId
        // também, não só clientId.
        const clientKarine = await createClient(
          { type: "PF", name: "Cliente Karine Temp MT-1" } as never,
          KARINE_TENANT_ID,
        );
        try {
          await expect(
            createAttendance(
              {
                clientId: clientKarine.id,
                processId: processB.id,
                area: "civil",
              } as never,
              KARINE_TENANT_ID,
            ),
          ).rejects.toBeInstanceOf(AttendanceCrossTenantError);
        } finally {
          await prisma.client.delete({ where: { id: clientKarine.id } });
        }
      });

      it("GET cross-tenant do atendimento: tenant errado não enxerga (null)", async () => {
        const result = await getAttendance(attendanceB.id, KARINE_TENANT_ID);
        expect(result).toBeNull();
      });
    });

    describe("Lead (CRM) — isolamento direto (Etapa 1.2)", () => {
      let leadB: { id: number };

      beforeAll(async () => {
        leadB = await prisma.lead.create({
          data: {
            trackingCode: `mt1-test-${Date.now()}`,
            name: "Lead Tenant B",
            tenantId: TENANT_B_ID,
          },
        });
      });

      afterAll(async () => {
        await prisma.lead.delete({ where: { id: leadB.id } }).catch(() => {});
      });

      it("findFirst com tenantId errado não retorna o lead de outro tenant", async () => {
        const result = await prisma.lead.findFirst({
          where: { id: leadB.id, tenantId: KARINE_TENANT_ID },
        });
        expect(result).toBeNull();
      });

      it("findFirst com tenantId certo retorna o lead normalmente", async () => {
        const result = await prisma.lead.findFirst({
          where: { id: leadB.id, tenantId: TENANT_B_ID },
        });
        expect(result?.id).toBe(leadB.id);
      });
    });
  },
);
