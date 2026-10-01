import { describe, it, expect } from "vitest";
import { computeDeadlineStatus } from "./deadline-status";

/**
 * Datas construídas com offset explícito (-03:00), nunca `new Date(y, m, d)`
 * (que usa o fuso LOCAL da máquina que roda o teste) — o próprio bug (BUG-005)
 * era uma dependência implícita do fuso do processo. Testar com instantes
 * inequívocos prova que o cálculo funciona igual em qualquer TZ de execução
 * (dev, CI, container de produção sem `TZ` configurado).
 */
function sp(dateStr: string, time = "12:00:00"): Date {
  return new Date(`${dateStr}T${time}-03:00`);
}

// Referência fixa: 17 de junho de 2026, meio-dia em São Paulo.
const NOW = sp("2026-06-17");

describe("computeDeadlineStatus", () => {
  it("'concluido' quando há completedAt (independe da data)", () => {
    expect(computeDeadlineStatus(sp("2026-06-10"), sp("2026-06-09"), NOW)).toBe(
      "concluido",
    );
  });

  it("'vencido' quando a data já passou", () => {
    expect(computeDeadlineStatus(sp("2026-06-16"), null, NOW)).toBe("vencido");
  });

  it("'urgente' quando faltam 0–2 dias", () => {
    expect(computeDeadlineStatus(sp("2026-06-17"), null, NOW)).toBe("urgente");
    expect(computeDeadlineStatus(sp("2026-06-19"), null, NOW)).toBe("urgente");
  });

  it("'proximo' quando faltam 3–7 dias", () => {
    expect(computeDeadlineStatus(sp("2026-06-20"), null, NOW)).toBe("proximo");
    expect(computeDeadlineStatus(sp("2026-06-24"), null, NOW)).toBe("proximo");
  });

  it("'no_prazo' quando faltam mais de 7 dias", () => {
    expect(computeDeadlineStatus(sp("2026-06-25"), null, NOW)).toBe("no_prazo");
  });

  describe("BUG-005 — prazo de data civil não pode deslocar um dia por fuso", () => {
    it("prazo cadastrado para HOJE (meio-dia -03:00) é 'urgente', nunca 'vencido', mesmo perto da virada UTC", () => {
      // 23h50 em São Paulo ainda é dia 9 lá, mas já é dia 10 em UTC — é
      // exatamente essa borda que o bug antigo (getters locais sobre um
      // instante UTC) classificava errado.
      const now = sp("2026-09-09", "23:50:00");
      const due = sp("2026-09-09"); // prazo do mesmo dia
      expect(computeDeadlineStatus(due, null, now)).toBe("urgente");
    });

    it("prazo legado gravado à 00:00Z (new Date('YYYY-MM-DD')) vale pelo dia pretendido, não pelo anterior", () => {
      // 2026-09-10T00:00:00Z é 09/09 21:00 em São Paulo: lido pelo fuso de
      // SP, o prazo do dia 10 vencia no dia 10 — um dia antes. A leitura
      // agora é pelo DIA CIVIL gravado (src/lib/datas.ts, `dateOnlyKey`).
      const legacyDue = new Date("2026-09-10T00:00:00.000Z"); // pretendido: 10
      const noDia10As22h = sp("2026-09-10", "22:00:00");
      expect(computeDeadlineStatus(legacyDue, null, noDia10As22h)).toBe(
        "urgente",
      );
      const noDia11 = sp("2026-09-11", "08:00:00");
      expect(computeDeadlineStatus(legacyDue, null, noDia11)).toBe("vencido");
    });

    it("30/09/2026 22:00 em SP: prazo 30/09 NÃO vencido; prazo 29/09 vencido", () => {
      const now = sp("2026-09-30", "22:00:00");
      expect(computeDeadlineStatus(sp("2026-09-30"), null, now)).toBe(
        "urgente",
      );
      expect(computeDeadlineStatus(sp("2026-09-29"), null, now)).toBe(
        "vencido",
      );
      // O prazo do dia não vence ao meio-dia do próprio dia.
      expect(
        computeDeadlineStatus(
          sp("2026-09-30"),
          null,
          sp("2026-09-30", "12:30:00"),
        ),
      ).toBe("urgente");
    });

    it("prazo gravado com parseBrazilDate (meio-dia -03:00, formato corrigido) fecha exatamente no dia certo", () => {
      const dueFixed = sp("2026-09-10"); // equivalente a parseBrazilDate("2026-09-10")
      const now = sp("2026-09-10", "08:00:00");
      expect(computeDeadlineStatus(dueFixed, null, now)).toBe("urgente");
    });
  });
});
