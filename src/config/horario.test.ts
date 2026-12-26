import { describe, expect, it } from "vitest";
import { agoraEmSaoPaulo, diaDaSemana, horariosDoDia } from "./horario";

// 2027-01-04 é segunda; 2027-01-08, sexta; 2027-01-09, sábado.
const ANTES = new Date("2026-12-01T12:00:00Z");

describe("horariosDoDia", () => {
  it("segunda a quinta: 9h às 17h30, sem o intervalo do almoço", () => {
    const h = horariosDoDia("2027-01-04", ANTES);
    expect(h[0]).toBe("09:00");
    expect(h.at(-1)).toBe("17:30");
    expect(h).not.toContain("12:00");
    expect(h).not.toContain("08:00");
    expect(h).not.toContain("18:00");
  });

  it("sexta: termina às 16h30 (atendimento até 17h)", () => {
    const h = horariosDoDia("2027-01-08", ANTES);
    expect(h.at(-1)).toBe("16:30");
    expect(h).not.toContain("17:00");
  });

  it("fim de semana: nenhum horário", () => {
    expect(horariosDoDia("2027-01-09", ANTES)).toEqual([]);
    expect(diaDaSemana("2027-01-10")).toBe(0);
  });

  it("hoje: só horários com pelo menos 1h de antecedência (fuso de São Paulo)", () => {
    // 13h05 UTC = 10h05 em São Paulo, segunda 2027-01-04.
    const agora = new Date("2027-01-04T13:05:00Z");
    expect(agoraEmSaoPaulo(agora)).toEqual({
      dateKey: "2027-01-04",
      hora: "10:05",
    });
    const h = horariosDoDia("2027-01-04", agora);
    expect(h[0]).toBe("11:30");
    expect(h).not.toContain("11:00");
  });
});
