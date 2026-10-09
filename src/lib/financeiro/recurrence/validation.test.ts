import { describe, expect, it } from "vitest";
import {
  createRecurrenceSchema,
  updateRecurrenceSchema,
  validateIntervalFor,
} from "./validation";

const openAi = {
  description: "OpenAI",
  amount: "100,00",
  category: "softwares_sistemas",
  frequency: "MONTHLY",
  startDate: "2026-09-20",
};

describe("createRecurrenceSchema", () => {
  it("OpenAI R$ 100,00 mensal: tipo despesa e interval 1 por padrão", () => {
    expect(createRecurrenceSchema.parse(openAi)).toEqual({
      type: "despesa",
      description: "OpenAI",
      amount: 100,
      category: "softwares_sistemas",
      frequency: "MONTHLY",
      interval: 1,
      startDate: "2026-09-20",
    });
  });

  it("v1: receita recorrente é recusada", () => {
    const result = createRecurrenceSchema.safeParse({
      ...openAi,
      type: "receita",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toMatch(/só despesas/);
  });

  it.each([
    [{ frequency: "CUSTOM" }, "frequency"],
    [{ frequency: "DAILY" }, "frequency"],
    [{ interval: 0 }, "interval"],
    [{ interval: 13 }, "interval"],
    [{ frequency: "YEARLY", interval: 11 }, "interval"],
    [{ amount: 0 }, "amount"],
    [{ amount: "abc" }, "amount"],
    [{ description: "x" }, "description"],
    [{ category: "" }, "category"],
    [{ startDate: "2026-02-30" }, "startDate"],
    [{ startDate: "30/09/2026" }, "startDate"],
    [{ startDate: "1999-12-31" }, "startDate"],
    [{ endDate: "2026-09-19" }, "endDate"],
    [{ paymentMethod: "bitcoin" }, "paymentMethod"],
  ])("rejeita %o (campo %s)", (patch, field) => {
    const result = createRecurrenceSchema.safeParse({ ...openAi, ...patch });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path[0])).toContain(field);
  });

  it("status não entra pela criação (campo desconhecido)", () => {
    expect(
      createRecurrenceSchema.safeParse({ ...openAi, status: "PAUSADA" })
        .success,
    ).toBe(false);
  });

  describe("dueDay na criação (F3-H)", () => {
    const issuesOf = (patch: Record<string, unknown>) =>
      createRecurrenceSchema
        .safeParse({ ...openAi, ...patch })
        .error?.issues.map((issue) => [issue.path[0], issue.message]);

    it("mensal/anual: opcional, 1–31, aceita texto do campo", () => {
      expect(
        createRecurrenceSchema.parse({ ...openAi, dueDay: "20" }),
      ).toMatchObject({ dueDay: 20 });
      expect(
        createRecurrenceSchema.parse({
          ...openAi,
          frequency: "YEARLY",
          dueDay: 31,
        }),
      ).toMatchObject({ frequency: "YEARLY", dueDay: 31 });
    });

    it.each([undefined, "", null])(
      "omitido (%o) = sem dueDay (o repositório usa o dia do início)",
      (dueDay) => {
        expect(
          createRecurrenceSchema.parse({ ...openAi, dueDay }).dueDay,
        ).toBeUndefined();
      },
    );

    it.each([0, 32, 5.5, "abc", -1])("dueDay %o é inválido", (dueDay) => {
      expect(issuesOf({ dueDay })).toContainEqual([
        "dueDay",
        expect.any(String),
      ]);
    });

    it("dueDay 0 e 32: mensagem da faixa", () => {
      expect(issuesOf({ dueDay: 0 })).toEqual([
        ["dueDay", "Dia de vencimento entre 1 e 31"],
      ]);
      expect(issuesOf({ dueDay: 32 })).toEqual([
        ["dueDay", "Dia de vencimento entre 1 e 31"],
      ]);
    });

    it("semanal + dueDay é recusado; semanal sem dueDay (ou null) segue válido", () => {
      expect(issuesOf({ frequency: "WEEKLY", dueDay: 5 })).toEqual([
        ["dueDay", "Recorrência semanal não tem dia de vencimento"],
      ]);
      expect(
        createRecurrenceSchema.safeParse({ ...openAi, frequency: "WEEKLY" })
          .success,
      ).toBe(true);
      expect(
        createRecurrenceSchema.parse({
          ...openAi,
          frequency: "WEEKLY",
          dueDay: null,
        }).dueDay,
      ).toBeUndefined();
    });
  });

  it("semanal quinzenal e anual válidos; endDate opcional", () => {
    expect(
      createRecurrenceSchema.parse({
        ...openAi,
        frequency: "WEEKLY",
        interval: "2",
        endDate: "",
      }),
    ).toMatchObject({ frequency: "WEEKLY", interval: 2 });
    expect(
      createRecurrenceSchema.parse({
        ...openAi,
        frequency: "YEARLY",
        startDate: "2028-02-29",
        endDate: "2032-02-29",
      }),
    ).toMatchObject({ startDate: "2028-02-29", endDate: "2032-02-29" });
  });
});

describe("updateRecurrenceSchema", () => {
  it("vazio é recusado", () => {
    expect(updateRecurrenceSchema.safeParse({}).success).toBe(false);
  });

  it("status e endDate não são editáveis por PATCH", () => {
    expect(updateRecurrenceSchema.safeParse({ status: "ATIVA" }).success).toBe(
      false,
    );
    expect(
      updateRecurrenceSchema.safeParse({ endDate: "2027-01-01" }).success,
    ).toBe(false);
  });

  it("dueDay 1–31", () => {
    expect(updateRecurrenceSchema.parse({ dueDay: "25" })).toEqual({
      dueDay: 25,
    });
    expect(updateRecurrenceSchema.safeParse({ dueDay: 0 }).success).toBe(false);
    expect(updateRecurrenceSchema.safeParse({ dueDay: 32 }).success).toBe(
      false,
    );
  });

  it("null limpa forma de pagamento/observações; ausente não altera", () => {
    expect(
      updateRecurrenceSchema.parse({ paymentMethod: null, notes: null }),
    ).toEqual({ paymentMethod: null, notes: null });
    expect(updateRecurrenceSchema.parse({ amount: "120,50" })).toEqual({
      amount: 120.5,
    });
  });

  it("item 8: applyTo escolhe até onde a mudança de valor propaga", () => {
    expect(
      updateRecurrenceSchema.parse({
        amount: 150,
        applyTo: "current_and_future",
      }),
    ).toEqual({ amount: 150, applyTo: "current_and_future" });
    expect(
      updateRecurrenceSchema.safeParse({ amount: 150, applyTo: "past" })
        .success,
    ).toBe(false);
  });

  it("item 8: só applyTo, sem nenhuma mudança, é recusado", () => {
    expect(
      updateRecurrenceSchema.safeParse({ applyTo: "future" }).success,
    ).toBe(false);
  });

  it("item 18: fromPeriod MM-AAAA (ou MM/AAAA) vira AAAA-MM", () => {
    expect(
      updateRecurrenceSchema.parse({ amount: 71, fromPeriod: "11-2026" }),
    ).toEqual({ amount: 71, fromPeriod: "2026-11" });
    expect(
      updateRecurrenceSchema.parse({ amount: 71, fromPeriod: "01/2027" }),
    ).toEqual({ amount: 71, fromPeriod: "2027-01" });
  });

  it("item 18: fromPeriod em formato errado, sozinho ou com applyTo é recusado", () => {
    const wrong = updateRecurrenceSchema.safeParse({
      amount: 71,
      fromPeriod: "2026-11",
    });
    expect(wrong.success).toBe(false);
    expect(wrong.error!.issues[0].message).toBe(
      "Mês inválido (use MM-AAAA, ex.: 11-2026)",
    );
    expect(
      updateRecurrenceSchema.safeParse({ fromPeriod: "11-2026" }).success,
    ).toBe(false);
    expect(
      updateRecurrenceSchema.safeParse({
        amount: 71,
        applyTo: "future",
        fromPeriod: "11-2026",
      }).success,
    ).toBe(false);
  });

  it("item 20: competenceOffsetMonths entre -12 e 0", () => {
    expect(
      updateRecurrenceSchema.parse({ competenceOffsetMonths: -1 }),
    ).toEqual({ competenceOffsetMonths: -1 });
    expect(
      updateRecurrenceSchema.safeParse({ competenceOffsetMonths: 1 }).success,
    ).toBe(false);
    expect(
      updateRecurrenceSchema.safeParse({ competenceOffsetMonths: -13 }).success,
    ).toBe(false);
  });
});

describe("validateIntervalFor", () => {
  it.each([
    ["MONTHLY", 12, true],
    ["MONTHLY", 13, false],
    ["WEEKLY", 52, true],
    ["WEEKLY", 53, false],
    ["YEARLY", 10, true],
    ["YEARLY", 0, false],
  ] as const)("%s %i → válido=%s", (frequency, interval, valid) => {
    expect(validateIntervalFor(frequency, interval) === null).toBe(valid);
  });
});
