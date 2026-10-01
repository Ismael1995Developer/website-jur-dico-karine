/**
 * F1a — datas do Financeiro contra PostgreSQL REAL (WORKFLOW_DB_TEST_URL,
 * banco descartável; sem a variável a suíte é pulada). Roda com TZ=UTC,
 * como produção. Tudo num tenant próprio, apagado no fim.
 *
 * Entradas passam pelos MESMOS schemas Zod das APIs — o teste grava o que a
 * tela enviaria ("YYYY-MM-DD" do `<input type="date">`).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Repositórios do Financeiro usam o `prisma` GLOBAL: aqui ele aponta para o
// banco descartável — nunca para o DATABASE_URL do .env (karine_dev). Sem
// WORKFLOW_DB_TEST_URL, uma porta sem servidor.
vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.WORKFLOW_DB_TEST_URL ||
            "postgresql://ninguem@127.0.0.1:1/sem_banco_test",
        },
      },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { formatDateBR, parseDateInput } from "@/lib/datas";
import {
  createPartnerLawyer,
  createPartnerPayout,
} from "@/lib/parceiros/repository";
import { createPartnerLawyerSchema } from "@/lib/parceiros/validation";
import {
  createFeeConfiguration,
  upsertSuccumbencyFee,
} from "@/lib/processos/fee-repository";
import {
  createFeeConfigurationSchema,
  succumbencyFeeSchema,
} from "@/lib/processos/fee-validation";
import {
  DB_TEST_OPTIONS,
  isLocalDb,
} from "@/lib/workflow/runtime/test-support";
import {
  createEntries,
  getEntry,
  listEntries,
  updateEntry,
} from "./finance-repository";
import type { EntryListResult } from "./types";
import { createEntrySchema, updateEntrySchema } from "./validation";

const iso = (date: Date | null | undefined) => date?.toISOString() ?? null;
const idsOf = (result: EntryListResult) => result.entries.map((e) => e.id);
const statusOf = (result: EntryListResult, id: number) =>
  result.entries.find((e) => e.id === id)?.status;

describe.skipIf(!isLocalDb)(
  "F1a — datas do Financeiro (PostgreSQL, TZ do processo irrelevante)",
  DB_TEST_OPTIONS,
  () => {
    let tenantId = "";
    let clientId = 0;
    let processId = 0;
    let lawyerId = 0;

    beforeAll(async () => {
      const suffix = randomUUID().slice(0, 8);
      const tenant = await prisma.tenant.create({
        data: { slug: `f1a-fin-${suffix}`, name: `F1a Financeiro ${suffix}` },
      });
      tenantId = tenant.id;
      const client = await prisma.client.create({
        data: { name: `Cliente F1a ${suffix}`, tenantId },
      });
      clientId = client.id;
      const process = await prisma.process.create({
        data: { clientId, area: "trabalhista", tenantId },
      });
      processId = process.id;
      const lawyer = await prisma.lawyer.create({
        data: { tenantId, name: `Dr. Parceiro ${suffix}` },
      });
      lawyerId = lawyer.id;
    });

    afterAll(async () => {
      if (tenantId) {
        await prisma.financialEntry.deleteMany({ where: { tenantId } });
        await prisma.feeConfiguration.deleteMany({ where: { processId } });
        await prisma.succumbencyFee.deleteMany({ where: { processId } });
        await prisma.processPartnerLawyer.deleteMany({ where: { processId } });
        await prisma.process.deleteMany({ where: { tenantId } });
        await prisma.lawyer.deleteMany({ where: { tenantId } });
        await prisma.client.deleteMany({ where: { tenantId } });
        await prisma.tenant.delete({ where: { id: tenantId } });
      }
      await prisma.$disconnect();
    });

    it("1. parcela 01/10 permanece 01/10 — gravação, exibição, filtro mensal e relatório", async () => {
      const [first, second, third] = await createEntries(
        createEntrySchema.parse({
          type: "receita",
          description: "F1a parcelado outubro",
          amount: 300,
          dueDate: "2026-10-01",
          clientId,
          installmentCount: 3,
        }),
        tenantId,
      );

      // Armazenamento lógico: meio-dia de SP (15:00Z), nunca 00:00Z.
      const rows = await prisma.financialEntry.findMany({
        where: { installmentGroupId: first.installmentGroupId },
        orderBy: { installmentNumber: "asc" },
      });
      expect(rows.map((row) => iso(row.dueDate))).toEqual([
        "2026-10-01T15:00:00.000Z",
        "2026-11-01T15:00:00.000Z",
        "2026-12-01T15:00:00.000Z",
      ]);

      // Exibição (a partir do DTO da API).
      expect(
        [first, second, third].map((e) => formatDateBR(e.dueDate)),
      ).toEqual(["01/10/2026", "01/11/2026", "01/12/2026"]);

      // Filtro mensal e relatório do período: a 1ª parcela é de OUTUBRO.
      const outubro = await listEntries(
        { from: "2026-10-01", to: "2026-10-31" },
        tenantId,
      );
      expect(idsOf(outubro)).toContain(first.id);
      expect(idsOf(outubro)).not.toContain(second.id);
      expect(outubro.summary.periodo.previsto).toBe(100);

      const setembro = await listEntries(
        { from: "2026-09-01", to: "2026-09-30" },
        tenantId,
      );
      expect(idsOf(setembro)).not.toContain(first.id);
      expect(setembro.summary.periodo.previsto).toBe(0);
    });

    it("2. parcela no dia 31 seguida de fevereiro não muda progressivamente o dia-base", async () => {
      const [first] = await createEntries(
        createEntrySchema.parse({
          type: "despesa",
          description: "F1a parcelado dia 31",
          amount: 400,
          dueDate: "2027-01-31",
          installmentCount: 4,
        }),
        tenantId,
      );
      const rows = await prisma.financialEntry.findMany({
        where: { installmentGroupId: first.installmentGroupId },
        orderBy: { installmentNumber: "asc" },
      });
      expect(rows.map((row) => formatDateBR(row.dueDate))).toEqual([
        "31/01/2027",
        "28/02/2027",
        "31/03/2027",
        "30/04/2027",
      ]);
      expect(rows.map((row) => iso(row.dueDate))).toEqual([
        "2027-01-31T15:00:00.000Z",
        "2027-02-28T15:00:00.000Z",
        "2027-03-31T15:00:00.000Z",
        "2027-04-30T15:00:00.000Z",
      ]);
    });

    it("3. pagamento informado em DD/MM/AAAA fica no dia correto (gravação, exibição e filtro de pagos)", async () => {
      const paidAt = parseDateInput("05/10/2026");
      expect(paidAt).toBe("2026-10-05");

      const [entry] = await createEntries(
        createEntrySchema.parse({
          type: "despesa",
          description: "F1a pagamento informado",
          amount: 80,
          dueDate: "2026-10-03",
        }),
        tenantId,
      );
      const updated = await updateEntry(
        entry.id,
        tenantId,
        updateEntrySchema.parse({ paid: true, paidAt, paidAmount: 80 }),
      );

      const row = await prisma.financialEntry.findUniqueOrThrow({
        where: { id: entry.id },
      });
      expect(iso(row.paidAt)).toBe("2026-10-05T15:00:00.000Z");
      expect(formatDateBR(updated.paidAt)).toBe("05/10/2026");
      expect(updated.status).toBe("pago");

      const pagosNoDia = await listEntries(
        { status: "pago", from: "2026-10-05", to: "2026-10-05" },
        tenantId,
      );
      expect(idsOf(pagosNoDia)).toContain(entry.id);
      const diaAnterior = await listEntries(
        { status: "pago", from: "2026-10-04", to: "2026-10-04" },
        tenantId,
      );
      expect(idsOf(diaAnterior)).not.toContain(entry.id);
    });

    it("4. status financeiro considera HOJE em São Paulo (selo e filtro concordam)", async () => {
      const [entry] = await createEntries(
        createEntrySchema.parse({
          type: "despesa",
          description: "F1a status vence 30/09",
          amount: 10,
          dueDate: "2026-09-30",
        }),
        tenantId,
      );
      // Legado: como o servidor UTC gravava antes (`new Date("2026-09-30")`).
      const legado = await prisma.financialEntry.create({
        data: {
          tenantId,
          type: "despesa",
          description: "F1a status legado 00:00Z",
          amount: 10,
          dueDate: new Date("2026-09-30T00:00:00.000Z"),
        },
      });

      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        // 30/09 21:30 em SP — o UTC já é 01/10.
        vi.setSystemTime(new Date("2026-10-01T00:30:00.000Z"));
        const pendentes = await listEntries(
          { status: "pendente", q: "F1a status" },
          tenantId,
        );
        expect(idsOf(pendentes)).toEqual(
          expect.arrayContaining([entry.id, legado.id]),
        );
        expect(statusOf(pendentes, entry.id)).toBe("pendente");
        expect(statusOf(pendentes, legado.id)).toBe("pendente");
        const vencidosAs2130 = await listEntries(
          { status: "vencido", q: "F1a status" },
          tenantId,
        );
        expect(idsOf(vencidosAs2130)).not.toContain(entry.id);
        expect(idsOf(vencidosAs2130)).not.toContain(legado.id);

        // 01/10 00:30 em SP — agora sim, vencidos.
        vi.setSystemTime(new Date("2026-10-01T03:30:00.000Z"));
        const vencidos = await listEntries(
          { status: "vencido", q: "F1a status" },
          tenantId,
        );
        expect(idsOf(vencidos)).toEqual(
          expect.arrayContaining([entry.id, legado.id]),
        );
        expect(statusOf(vencidos, entry.id)).toBe("vencido");
        expect(statusOf(vencidos, legado.id)).toBe("vencido");
      } finally {
        vi.useRealTimers();
      }
    });

    it("5. repasse a parceiro (e data do acordo com o parceiro) não mudam de dia", async () => {
      const partner = await createPartnerLawyer(
        processId,
        tenantId,
        createPartnerLawyerSchema.parse({
          lawyerId,
          participationType: "percentual_contratual",
          percentage: 10,
          agreementDate: "2026-09-30",
        }),
      );
      const link = await prisma.processPartnerLawyer.findUniqueOrThrow({
        where: { id: partner.id },
      });
      expect(iso(link.agreementDate)).toBe("2026-09-30T15:00:00.000Z");
      expect(formatDateBR(partner.agreementDate)).toBe("30/09/2026");

      const { id } = await createPartnerPayout(
        processId,
        partner.id,
        tenantId,
        {
          amount: 50,
          dueDate: "2026-09-30",
        },
      );
      const row = await prisma.financialEntry.findUniqueOrThrow({
        where: { id },
      });
      // Antes: new Date("2026-09-30") → 00:00Z → 29/09 em São Paulo.
      expect(iso(row.dueDate)).toBe("2026-09-30T15:00:00.000Z");
      const detail = await getEntry(id, tenantId);
      expect(formatDateBR(detail?.entry.dueDate)).toBe("30/09/2026");
    });

    it("6. datas de honorários recorrentes e de sucumbência são date-only (meio-dia de SP)", async () => {
      const fee = await createFeeConfiguration(
        processId,
        tenantId,
        createFeeConfigurationSchema.parse({
          kind: "recorrente",
          recurringAmount: 500,
          recurringFrequency: "mensal",
          recurringStartDate: "2026-10-01",
          recurringEndDate: "2027-09-30",
        }),
      );
      const feeRow = await prisma.feeConfiguration.findUniqueOrThrow({
        where: { id: fee.id },
      });
      expect(iso(feeRow.recurringStartDate)).toBe("2026-10-01T15:00:00.000Z");
      expect(iso(feeRow.recurringEndDate)).toBe("2027-09-30T15:00:00.000Z");
      expect(formatDateBR(fee.recurringStartDate)).toBe("01/10/2026");

      const succumbency = await upsertSuccumbencyFee(
        processId,
        tenantId,
        succumbencyFeeSchema.parse({
          hasProvision: true,
          type: "fixo",
          fixedAmount: 1000,
          definedAt: "2026-09-30",
          status: "deferido",
        }),
      );
      expect(succumbency.definedAt).toBe("2026-09-30T15:00:00.000Z");
      expect(formatDateBR(succumbency.definedAt)).toBe("30/09/2026");
    });

    it("7. (F1b) filtro mensal por DIA CIVIL: 01/10 gravado à 00:00Z, 03:00Z ou 15:00Z é de OUTUBRO, nunca de setembro", async () => {
      // Tenant próprio: o resumo do período é do tenant inteiro.
      const suffix = randomUUID().slice(0, 8);
      const tenant = await prisma.tenant.create({
        data: { slug: `f1b-leg-${suffix}`, name: `F1b legado ${suffix}` },
      });
      try {
        const client = await prisma.client.create({
          data: { name: `Cliente legado ${suffix}`, tenantId: tenant.id },
        });
        // Linhas como estão no banco hoje — sem UPDATE, sem migração.
        const stored = [
          ["2026-10-01T00:00:00.000Z", 10], // legado: servidor UTC
          ["2026-10-01T03:00:00.000Z", 20], // legado: meia-noite de SP
          ["2026-10-01T15:00:00.000Z", 40], // atual: meio-dia de SP
        ] as const;
        const ids: number[] = [];
        for (const [dueDate, amount] of stored) {
          const row = await prisma.financialEntry.create({
            data: {
              tenantId: tenant.id,
              clientId: client.id,
              type: "receita",
              description: `F1b legado ${dueDate}`,
              amount,
              dueDate: new Date(dueDate),
              // Pagamento no mesmo dia, na mesma convenção.
              paidAt: new Date(dueDate),
              paidAmount: amount,
            },
          });
          ids.push(row.id);
        }

        const outubro = await listEntries(
          { from: "2026-10-01", to: "2026-10-31" },
          tenant.id,
        );
        expect(idsOf(outubro).sort()).toEqual([...ids].sort());
        expect(outubro.summary.periodo.previsto).toBe(70);
        expect(outubro.summary.periodo.recebido).toBe(70);

        const setembro = await listEntries(
          { from: "2026-09-01", to: "2026-09-30" },
          tenant.id,
        );
        expect(idsOf(setembro)).toEqual([]);
        expect(setembro.summary.periodo.previsto).toBe(0);

        // Filtro de pagos (data de pagamento, também date-only).
        const pagosOutubro = await listEntries(
          { status: "pago", from: "2026-10-01", to: "2026-10-01" },
          tenant.id,
        );
        expect(idsOf(pagosOutubro).sort()).toEqual([...ids].sort());
        const pagosSetembro = await listEntries(
          { status: "pago", from: "2026-09-30", to: "2026-09-30" },
          tenant.id,
        );
        expect(idsOf(pagosSetembro)).toEqual([]);

        // Exibição: o mesmo dia nas três convenções.
        expect(outubro.entries.map((e) => formatDateBR(e.dueDate))).toEqual([
          "01/10/2026",
          "01/10/2026",
          "01/10/2026",
        ]);
      } finally {
        await prisma.financialEntry.deleteMany({
          where: { tenantId: tenant.id },
        });
        await prisma.client.deleteMany({ where: { tenantId: tenant.id } });
        await prisma.tenant.delete({ where: { id: tenant.id } });
      }
    });

    it("8. (F1b) 30/09/2026 22:00 em SP: vence 30/09 → pendente; vence 29/09 → vencido (selo e filtro)", async () => {
      const [vence30, vence29] = await Promise.all(
        ["2026-09-30", "2026-09-29"].map(async (dueDate) => {
          const [entry] = await createEntries(
            createEntrySchema.parse({
              type: "despesa",
              description: `F1b 22h vence ${dueDate}`,
              amount: 5,
              dueDate,
            }),
            tenantId,
          );
          return entry;
        }),
      );
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        vi.setSystemTime(new Date("2026-10-01T01:00:00.000Z")); // 30/09 22:00 SP
        const pendentes = await listEntries(
          { status: "pendente", q: "F1b 22h" },
          tenantId,
        );
        const vencidos = await listEntries(
          { status: "vencido", q: "F1b 22h" },
          tenantId,
        );
        expect(idsOf(pendentes)).toEqual([vence30.id]);
        expect(statusOf(pendentes, vence30.id)).toBe("pendente");
        expect(idsOf(vencidos)).toEqual([vence29.id]);
        expect(statusOf(vencidos, vence29.id)).toBe("vencido");
      } finally {
        vi.useRealTimers();
      }
    });
  },
);
