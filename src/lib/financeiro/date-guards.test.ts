import { describe, expect, it } from "vitest";
import {
  cnjYear,
  dateRangeWarnings,
  dueDateMaxKey,
  futurePaymentError,
} from "./date-guards";

/** Item 5 — pagamento no futuro é recusado; ano fora da faixa pede
 * confirmação. "Hoje" é sempre o dia civil de São Paulo. */

// 08/10/2026 às 23:30 em SP — já é dia 09 em UTC.
const NOW = new Date("2026-10-09T02:30:00.000Z");

describe("pagamento no futuro (recusado)", () => {
  it("hoje e passado são aceitos", () => {
    expect(futurePaymentError("2026-10-08", NOW)).toBeNull();
    expect(futurePaymentError("2026-01-15", NOW)).toBeNull();
  });

  it("amanhã (no calendário de SP) é recusado — mesmo já sendo 'hoje' em UTC", () => {
    expect(futurePaymentError("2026-10-09", NOW)).toMatch(/está no futuro/);
  });

  it("sem data não há erro (a obrigatoriedade é de outra regra)", () => {
    expect(futurePaymentError(null, NOW)).toBeNull();
    expect(futurePaymentError(undefined, NOW)).toBeNull();
  });
});

describe("faixa de anos (confirmação DATE_RANGE)", () => {
  it("limite do vencimento: hoje + 10 anos", () => {
    expect(dueDateMaxKey(NOW)).toBe("2036-10-08");
  });

  it("vencimento dentro da faixa não gera aviso", () => {
    expect(dateRangeWarnings({ dueDate: "2027-03-10" }, NOW)).toEqual([]);
  });

  it("ano digitado errado (2062, 2006) gera aviso", () => {
    const [ahead] = dateRangeWarnings({ dueDate: "2062-03-10" }, NOW);
    expect(ahead).toMatchObject({
      code: "DATE_RANGE",
      details: { field: "dueDate", value: "2062-03-10" },
    });
    const [behind] = dateRangeWarnings({ dueDate: "2006-03-10" }, NOW);
    expect(behind.code).toBe("DATE_RANGE");
  });

  it("pagamento anterior a 2015 gera aviso", () => {
    const warnings = dateRangeWarnings({ paidAt: "2012-05-01" }, NOW);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].details).toMatchObject({ field: "paidAt" });
  });

  it("vencimento anterior ao ano do processo (CNJ) gera aviso", () => {
    const warnings = dateRangeWarnings(
      { dueDate: "2018-06-10", processNumber: "0001234-56.2019.8.26.0100" },
      NOW,
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0].details).toMatchObject({ processYear: 2019 });
  });

  it("ano do CNJ com ou sem máscara; número inválido é ignorado", () => {
    expect(cnjYear("0001234-56.2019.8.26.0100")).toBe(2019);
    expect(cnjYear("00012345620198260100")).toBe(2019);
    expect(cnjYear("123")).toBeNull();
    expect(cnjYear(null)).toBeNull();
  });
});
