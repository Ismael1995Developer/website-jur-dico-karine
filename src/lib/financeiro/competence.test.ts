import { describe, expect, it } from "vitest";
import {
  competencePeriodWhere,
  formatCompetenceMonth,
  parseCompetenceMonth,
  recurrenceCompetence,
} from "./competence";
import { createEntrySchema, updateEntrySchema } from "./validation";

/** Item 20 — mês de competência no formato brasileiro (MM-AAAA). */

describe("formato MM-AAAA", () => {
  it("aceita MM-AAAA e MM/AAAA; recusa AAAA-MM, mês 13 e lixo", () => {
    expect(parseCompetenceMonth("09-2026")).toBe("2026-09-01");
    expect(parseCompetenceMonth("09/2026")).toBe("2026-09-01");
    expect(parseCompetenceMonth(" 12-2026 ")).toBe("2026-12-01");
    expect(parseCompetenceMonth("2026-09")).toBeNull();
    expect(parseCompetenceMonth("13-2026")).toBeNull();
    expect(parseCompetenceMonth("00-2026")).toBeNull();
    expect(parseCompetenceMonth("9-2026")).toBeNull();
    expect(parseCompetenceMonth("setembro")).toBeNull();
  });

  it("devolve MM-AAAA a partir do DATE do banco", () => {
    expect(formatCompetenceMonth(new Date("2026-09-01T00:00:00.000Z"))).toBe(
      "09-2026",
    );
    expect(formatCompetenceMonth(null)).toBeNull();
  });
});

describe("competência da recorrência", () => {
  it("offset 0 = vazio (mês do vencimento); -1 = mês anterior, virando o ano", () => {
    expect(recurrenceCompetence("2026-11-05", 0)).toBeNull();
    expect(recurrenceCompetence("2026-11-05", -1)?.toISOString()).toBe(
      "2026-10-01T00:00:00.000Z",
    );
    expect(recurrenceCompetence("2027-01-05", -1)?.toISOString()).toBe(
      "2026-12-01T00:00:00.000Z",
    );
  });
});

describe("recorte do período", () => {
  it("sem from/to: sem recorte", () => {
    expect(competencePeriodWhere()).toBeUndefined();
  });

  it("competência pelo mês; sem competência, o vencimento por dia", () => {
    const where = competencePeriodWhere("2026-09-15", "2026-10-14");
    expect(where).toEqual({
      OR: [
        {
          competenceMonth: {
            gte: new Date("2026-09-01T00:00:00.000Z"),
            lte: new Date("2026-10-01T00:00:00.000Z"),
          },
        },
        {
          competenceMonth: null,
          dueDate: {
            gte: new Date("2026-09-15T00:00:00.000Z"),
            lt: new Date("2026-10-15T00:00:00.000Z"),
          },
        },
      ],
    });
  });
});

describe("POST/PATCH do Financeiro", () => {
  const base = {
    type: "despesa",
    description: "Pró-labore Karine",
    amount: "6000",
    dueDate: "2026-10-05",
    category: "pro_labore",
  };

  it("criação aceita competência MM-AAAA e grava como AAAA-MM-01", () => {
    const parsed = createEntrySchema.safeParse({
      ...base,
      competenceMonth: "09-2026",
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.competenceMonth).toBe("2026-09-01");
  });

  it("formato errado é 400 com a orientação do formato", () => {
    const parsed = createEntrySchema.safeParse({
      ...base,
      competenceMonth: "2026-09",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error!.issues[0]).toMatchObject({
      path: ["competenceMonth"],
      message: "Competência inválida (use MM-AAAA, ex.: 09-2026)",
    });
  });

  it("edição: null limpa; vazio ou ausente não mexe", () => {
    expect(updateEntrySchema.parse({ competenceMonth: null })).toEqual({
      competenceMonth: null,
    });
    expect(updateEntrySchema.parse({ competenceMonth: "" })).toEqual({});
    expect(updateEntrySchema.parse({ competenceMonth: "09/2026" })).toEqual({
      competenceMonth: "2026-09-01",
    });
  });
});
