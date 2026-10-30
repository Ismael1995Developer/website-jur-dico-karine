import { describe, expect, it } from "vitest";
import {
  openingBalanceInAccumulated,
  openingBalanceSchema,
} from "./opening-balance";

describe("saldo inicial no acumulado", () => {
  it("entra quando a data de corte já passou ou é o fim do período", () => {
    expect(
      openingBalanceInAccumulated("2026-10-31", {
        amount: 1500.5,
        asOf: "2026-01-01",
      }),
    ).toBe(1500.5);
    expect(
      openingBalanceInAccumulated("2026-01-01", {
        amount: -200,
        asOf: "2026-01-01",
      }),
    ).toBe(-200);
  });

  it("fica de fora quando a data de corte é depois do período", () => {
    expect(
      openingBalanceInAccumulated("2025-12-31", {
        amount: 1500,
        asOf: "2026-01-01",
      }),
    ).toBe(0);
  });

  it("sem saldo, o acumulado não muda", () => {
    expect(openingBalanceInAccumulated("2026-10-31", null)).toBe(0);
  });
});

describe("openingBalanceSchema", () => {
  it("aceita valor negativo e data civil", () => {
    const parsed = openingBalanceSchema.safeParse({
      amount: "-1.500,25",
      asOf: "2026-01-01",
      note: "Caixa anterior ao sistema",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.amount).toBe(-1500.25);
  });

  it("recusa conta ou caixinha no corpo", () => {
    const parsed = openingBalanceSchema.safeParse({
      amount: 10,
      asOf: "2026-01-01",
      accountId: 1,
    });
    expect(parsed.success).toBe(false);
  });
});
