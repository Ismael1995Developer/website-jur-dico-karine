import { describe, expect, it } from "vitest";
import { extractHearingHint } from "./hearing-hint";
import fixture from "@/lib/sij/__fixtures__/cases-sample.json";

describe("extractHearingHint", () => {
  it.each([
    [
      "Designada audiência de conciliação para o dia 01/12/2026 às 10h00.",
      "2026-12-01",
      "10:00",
    ],
    [
      "Audiência una redesignada para 15/01/2027, às 14:30, presencial.",
      "2027-01-15",
      "14:30",
    ],
    [
      "Mantida a audiência de instrução do dia 03/02/2027 às 9h.",
      "2027-02-03",
      "09:00",
    ],
    ["Audiência telepresencial designada para 20/03/2027.", "2027-03-20", null],
  ])("%s", (text, date, time) => {
    expect(extractHearingHint(text)).toEqual({ date, time });
  });

  it("fixture do SIJ (item de audiência)", () => {
    expect(extractHearingHint(fixture.cases[0].texto)).toEqual({
      date: "2026-12-01",
      time: "10:00",
    });
  });

  it("sem 'audiência' ou sem data válida: null", () => {
    expect(
      extractHearingHint("Prazo de 15 dias a contar de 01/12/2026."),
    ).toBeNull();
    expect(
      extractHearingHint("Audiência a ser designada oportunamente."),
    ).toBeNull();
    expect(extractHearingHint("Audiência em 45/13/2026.")).toBeNull();
  });

  it("data que não é o agendamento não vira sugestão (caso real, anonimizado)", () => {
    expect(
      extractHearingHint(
        "Designação de audiência visando a instrução processual. Consoante manifestação anexada em 08/10/2026, a prova testemunhal teria como desiderato…",
      ),
    ).toBeNull();
    expect(
      extractHearingHint(
        "A audiência deverá ser acessada pelo link a seguir: https://exemplo",
      ),
    ).toBeNull();
  });
});
