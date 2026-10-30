import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { duplicatePlanWarnings } from "./duplicate-repository";

/**
 * A busca não filtra responsável nem installmentTotal: acordo de uma parcela
 * já gravado entra na comparação. Plano novo de uma parcela não é aviso
 * (DUPLICATE_PLAN). Mesmo valor no mesmo mês continua sendo a regra.
 */

const findMany = vi.fn();
const db = { financialEntry: { findMany } } as never;

const params = {
  tenantId: "karine",
  clientId: 7,
  type: "receita",
};

beforeEach(() => {
  findMany.mockReset();
});

describe("duplicatePlanWarnings", () => {
  it("plano novo de uma parcela não consulta o banco", async () => {
    const warnings = await duplicatePlanWarnings(db, {
      ...params,
      candidate: [{ amount: 800, dueDate: "2026-01-10" }],
    });
    expect(warnings).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("acordo de uma parcela já gravado entra quando o valor do mês coincide", async () => {
    findMany.mockResolvedValueOnce([
      {
        installmentGroupId: "acordo-5",
        description: "Acordo ACD-5 — parcela 1/1",
        amount: new Prisma.Decimal("800"),
        dueDate: new Date("2026-01-10T15:00:00.000Z"),
      },
    ]);

    const warnings = await duplicatePlanWarnings(db, {
      ...params,
      candidate: [
        { amount: 800, dueDate: "2026-01-10" },
        { amount: 800, dueDate: "2026-02-10" },
      ],
    });

    const where = findMany.mock.calls[0][0].where;
    expect(where).not.toHaveProperty("installmentTotal");
    expect(where).not.toHaveProperty("responsibleId");
    expect(where).toMatchObject({
      tenantId: "karine",
      clientId: 7,
      type: "receita",
      canceledAt: null,
    });
    expect(warnings[0]?.code).toBe("DUPLICATE_PLAN");
    expect(warnings[0]?.message).toContain("Acordo ACD-5");
  });

  it("valor diferente no mesmo mês continua sem aviso", async () => {
    findMany.mockResolvedValueOnce([
      {
        installmentGroupId: "acordo-6",
        description: "outro",
        amount: new Prisma.Decimal("750"),
        dueDate: new Date("2026-01-10T15:00:00.000Z"),
      },
    ]);

    const warnings = await duplicatePlanWarnings(db, {
      ...params,
      candidate: [
        { amount: 800, dueDate: "2026-01-10" },
        { amount: 800, dueDate: "2026-02-10" },
      ],
    });

    expect(warnings).toEqual([]);
  });
});
