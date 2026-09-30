import { describe, it, expect } from "vitest";
import { formatDateBR } from "@/lib/datas";
import { generateInstallments, addMonths } from "./installments";

// Datas explícitas ("YYYY-MM-DD" / ISO com Z): o resultado não pode depender
// do fuso do processo — a suíte roda com TZ=UTC, como produção.
const keys = (parcels: { dueDate: Date }[]) =>
  parcels.map((p) => p.dueDate.toISOString());

describe("generateInstallments", () => {
  it("count=1 gera uma parcela com o valor total", () => {
    const r = generateInstallments({
      total: 1500,
      count: 1,
      firstDueDate: "2026-01-10",
    });
    expect(r).toHaveLength(1);
    expect(r[0].amount).toBe(1500);
    expect(r[0].number).toBe(1);
  });

  it("divide e ajusta os centavos na última parcela (soma exata)", () => {
    const r = generateInstallments({
      total: 1000,
      count: 3,
      firstDueDate: "2026-01-10",
    });
    expect(r[0].amount).toBeCloseTo(333.33, 2);
    expect(r[1].amount).toBeCloseTo(333.33, 2);
    expect(r[2].amount).toBeCloseTo(333.34, 2);
    const somaCents = r.reduce((s, p) => s + Math.round(p.amount * 100), 0);
    expect(somaCents).toBe(100000); // R$ 1.000,00
  });

  it("gera N parcelas numeradas com vencimentos mensais", () => {
    const r = generateInstallments({
      total: 1200,
      count: 12,
      firstDueDate: "2026-01-15",
    });
    expect(r).toHaveLength(12);
    expect(r[0].number).toBe(1);
    expect(r[11].number).toBe(12);
    expect(formatDateBR(r[0].dueDate)).toBe("15/01/2026");
    expect(formatDateBR(r[1].dueDate)).toBe("15/02/2026");
    expect(formatDateBR(r[11].dueDate)).toBe("15/12/2026");
  });

  it("vencimento 01/10 fica 01/10 — gravado ao meio-dia de SP (15:00Z), nunca 00:00Z", () => {
    // Antes (servidor UTC): 2026-10-01T00:00Z, exibido como 30/09 em SP.
    const r = generateInstallments({
      total: 300,
      count: 3,
      firstDueDate: new Date("2026-10-01T12:00:00-03:00"), // parseBrazilDate
    });
    expect(keys(r)).toEqual([
      "2026-10-01T15:00:00.000Z",
      "2026-11-01T15:00:00.000Z",
      "2026-12-01T15:00:00.000Z",
    ]);
    expect(r.map((p) => formatDateBR(p.dueDate))).toEqual([
      "01/10/2026",
      "01/11/2026",
      "01/12/2026",
    ]);
  });

  it("dia 31 seguido de fevereiro não encolhe o dia-base (31 → 28 → 31 → 30)", () => {
    const r = generateInstallments({
      total: 400,
      count: 4,
      firstDueDate: "2027-01-31",
    });
    expect(r.map((p) => formatDateBR(p.dueDate))).toEqual([
      "31/01/2027",
      "28/02/2027",
      "31/03/2027",
      "30/04/2027",
    ]);
  });

  it("aceita 1ª parcela legada gravada à 00:00Z sem mudar o dia", () => {
    const r = generateInstallments({
      total: 200,
      count: 2,
      firstDueDate: new Date("2026-10-01T00:00:00.000Z"),
    });
    expect(keys(r)).toEqual([
      "2026-10-01T15:00:00.000Z",
      "2026-11-01T15:00:00.000Z",
    ]);
  });
});

describe("addMonths", () => {
  it("ajusta para o último dia do mês quando o dia não existe", () => {
    const r = addMonths("2026-01-31", 1); // 31/jan + 1 mês
    expect(formatDateBR(r)).toBe("28/02/2026"); // 2026 não é bissexto
    expect(r.toISOString()).toBe("2026-02-28T15:00:00.000Z");
  });

  it("fevereiro bissexto", () => {
    expect(formatDateBR(addMonths("2028-01-31", 1))).toBe("29/02/2028");
  });

  it("data inválida lança em vez de rolar para outro mês", () => {
    expect(() => addMonths("2026-02-31", 1)).toThrow(RangeError);
  });
});
