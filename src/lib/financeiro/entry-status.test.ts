import { describe, it, expect } from "vitest";
import { computeEntryStatus, overdueDueDateLimit } from "./entry-status";

// Instantes explícitos — a suíte roda com TZ=UTC (produção). O antigo
// `new Date(2026, 5, 17)` era meia-noite do fuso do PROCESSO (em UTC, 21:00
// de 16/06 em São Paulo), e o status dependia desse fuso.
const NOW = new Date("2026-06-17T15:00:00.000Z"); // 17/06/2026 12:00 em SP
const due = (key: string) => new Date(`${key}T12:00:00-03:00`); // parseBrazilDate

describe("computeEntryStatus", () => {
  it("'pago' quando há paidAt (independe da data)", () => {
    expect(computeEntryStatus(due("2026-06-10"), due("2026-06-11"), NOW)).toBe(
      "pago",
    );
  });

  it("'cancelado' prevalece sobre pagamento e vencimento", () => {
    expect(
      computeEntryStatus(
        due("2026-06-10"),
        due("2026-06-11"),
        NOW,
        due("2026-06-12"),
      ),
    ).toBe("cancelado");
  });

  it("'vencido' quando o vencimento passou e não foi pago", () => {
    expect(computeEntryStatus(due("2026-06-16"), null, NOW)).toBe("vencido");
  });

  it("'pendente' quando vence hoje", () => {
    expect(computeEntryStatus(due("2026-06-17"), null, NOW)).toBe("pendente");
  });

  it("'pendente' quando vence no futuro", () => {
    expect(computeEntryStatus(due("2026-06-25"), null, NOW)).toBe("pendente");
  });
});

describe("computeEntryStatus — 'hoje' é o dia civil de São Paulo", () => {
  const vence30 = due("2026-09-30");

  it("vence hoje não vira 'vencido' às 21:30 de SP (UTC já é 01/10)", () => {
    const as2130 = new Date("2026-10-01T00:30:00.000Z"); // 30/09 21:30 SP
    expect(computeEntryStatus(vence30, null, as2130)).toBe("pendente");
    expect(
      computeEntryStatus(vence30, null, new Date("2026-10-01T02:59:00Z")),
    ).toBe("pendente");
  });

  it("vira 'vencido' à meia-noite de SP (03:00Z)", () => {
    expect(
      computeEntryStatus(vence30, null, new Date("2026-10-01T03:00:00.000Z")),
    ).toBe("vencido");
  });

  it("vale para vencimento legado gravado à 00:00Z e para texto ISO", () => {
    const as2130 = new Date("2026-10-01T00:30:00.000Z");
    expect(
      computeEntryStatus(new Date("2026-09-30T00:00:00.000Z"), null, as2130),
    ).toBe("pendente");
    expect(computeEntryStatus("2026-09-30T15:00:00.000Z", null, as2130)).toBe(
      "pendente",
    );
    expect(computeEntryStatus("2026-09-29T15:00:00.000Z", null, as2130)).toBe(
      "vencido",
    );
  });

  it("overdueDueDateLimit: mesma regra para consultas (dueDate < limite)", () => {
    const limit = overdueDueDateLimit(new Date("2026-10-01T00:30:00.000Z"));
    expect(limit.toISOString()).toBe("2026-09-30T00:00:00.000Z");
    // 30/09 (qualquer convenção) não é < limite; 29/09 é.
    expect(new Date("2026-09-30T00:00:00.000Z") < limit).toBe(false);
    expect(new Date("2026-09-30T15:00:00.000Z") < limit).toBe(false);
    expect(new Date("2026-09-29T15:00:00.000Z") < limit).toBe(true);
  });
});
