import { describe, expect, it } from "vitest";
import { createEntrySchema, updateEntrySchema } from "./validation";
import { unknownFields } from "@/lib/api";

/** Item 10 — POST cria já pago/parcial; POST e PATCH recusam campo
 * desconhecido (antes o PATCH com `status` respondia 200 sem mudar nada). */

const base = {
  type: "despesa",
  description: "Aluguel",
  amount: 1000,
  dueDate: "2026-10-05",
};

describe("POST — criar já pago ou parcial", () => {
  it("pendente (sem baixa) continua o padrão", () => {
    expect(createEntrySchema.safeParse(base).success).toBe(true);
  });

  it("pago com data", () => {
    const parsed = createEntrySchema.safeParse({
      ...base,
      status: "pago",
      paidAt: "2026-10-05",
    });
    expect(parsed.success).toBe(true);
  });

  it("parcial exige valor pago menor que o valor", () => {
    expect(
      createEntrySchema.safeParse({
        ...base,
        status: "parcial",
        paidAt: "2026-10-05",
        paidAmount: 400,
      }).success,
    ).toBe(true);
    expect(
      createEntrySchema.safeParse({
        ...base,
        status: "parcial",
        paidAt: "2026-10-05",
        paidAmount: 1000,
      }).success,
    ).toBe(false);
    expect(
      createEntrySchema.safeParse({
        ...base,
        status: "parcial",
        paidAt: "2026-10-05",
      }).success,
    ).toBe(false);
  });

  it("pago com valor menor é recusado (deveria ser parcial)", () => {
    expect(
      createEntrySchema.safeParse({
        ...base,
        status: "pago",
        paidAt: "2026-10-05",
        paidAmount: 999,
      }).success,
    ).toBe(false);
  });

  it("baixa sem data é recusada; data de pagamento no futuro também (item 5)", () => {
    expect(
      createEntrySchema.safeParse({ ...base, status: "pago" }).success,
    ).toBe(false);
    const future = createEntrySchema.safeParse({
      ...base,
      status: "pago",
      paidAt: "2099-01-01",
    });
    expect(future.success).toBe(false);
    expect(future.error?.issues[0].message).toMatch(/futuro/);
  });

  it("baixa na criação só vale para lançamento avulso", () => {
    expect(
      createEntrySchema.safeParse({
        ...base,
        status: "pago",
        paidAt: "2026-10-05",
        installmentCount: 3,
      }).success,
    ).toBe(false);
  });
});

describe("campo desconhecido é 400 (POST e PATCH)", () => {
  it("POST com campo extra é recusado e o campo é apontado", () => {
    const parsed = createEntrySchema.safeParse({ ...base, favorecido: "X" });
    expect(parsed.success).toBe(false);
    expect(unknownFields(parsed.error!)).toEqual(["favorecido"]);
  });

  it("PATCH com `status` é recusado (antes era ignorado em silêncio)", () => {
    const parsed = updateEntrySchema.safeParse({ status: "pago" });
    expect(parsed.success).toBe(false);
    expect(unknownFields(parsed.error!)).toEqual(["status"]);
  });

  it("PATCH válido continua aceito", () => {
    expect(
      updateEntrySchema.safeParse({ paid: true, paidAt: "2026-10-05" }).success,
    ).toBe(true);
  });

  it("PATCH: baixa com data futura é recusada", () => {
    expect(
      updateEntrySchema.safeParse({ paid: true, paidAt: "2099-01-01" }).success,
    ).toBe(false);
  });
});
