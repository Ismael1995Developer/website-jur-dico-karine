import { describe, expect, it } from "vitest";
import { agendaWhenLabel } from "./labels";

// Montado no servidor (UTC em produção) para avisos e e-mails da agenda.
describe("agendaWhenLabel", () => {
  it("evento com hora: hora de São Paulo, DD/MM/AAAA HH:mm", () => {
    expect(agendaWhenLabel(new Date("2026-09-30T17:30:00.000Z"), false)).toBe(
      "30/09/2026 14:30",
    );
  });

  it("evento às 22:00 de SP não vira o dia seguinte", () => {
    expect(agendaWhenLabel(new Date("2026-10-01T01:00:00.000Z"), false)).toBe(
      "30/09/2026 22:00",
    );
  });

  it("dia inteiro (ancorado ao meio-dia de SP): só a data", () => {
    expect(agendaWhenLabel(new Date("2026-09-30T15:00:00.000Z"), true)).toBe(
      "30/09/2026",
    );
  });
});
