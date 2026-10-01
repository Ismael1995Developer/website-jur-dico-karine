import { describe, expect, it } from "vitest";
import {
  FREQUENCY_LABELS,
  FREQUENCY_OPTIONS,
  IDLE_ACTION_FLOW,
  NO_FINANCE_PERMISSIONS,
  RECURRENCE_CONFIRMATIONS,
  RECURRENCE_STATUS_META,
  dueDescription,
  frequencyDescription,
  intervalUnit,
  periodLabel,
  recurrenceActionFlow,
  recurrenceActions,
  syncResultMessage,
  type FinanceUiPermissions,
} from "./presentation";

const ALL: FinanceUiPermissions = {
  canView: true,
  canCreate: true,
  canEdit: true,
  canDelete: true,
};
const VIEW_ONLY: FinanceUiPermissions = {
  ...NO_FINANCE_PERMISSIONS,
  canView: true,
};

describe("frequência em português", () => {
  it("rótulos nunca mostram o código técnico", () => {
    expect(FREQUENCY_LABELS).toEqual({
      MONTHLY: "Mensal",
      WEEKLY: "Semanal",
      YEARLY: "Anual",
    });
    expect(FREQUENCY_OPTIONS.map((o) => o.label)).toEqual([
      "Mensal",
      "Semanal",
      "Anual",
    ]);
  });

  it.each([
    ["MONTHLY", 1, "Mensal"],
    ["MONTHLY", 2, "A cada 2 meses"],
    ["MONTHLY", 3, "A cada 3 meses"],
    ["MONTHLY", 6, "A cada 6 meses"],
    ["WEEKLY", 1, "Semanal"],
    ["WEEKLY", 2, "Quinzenal (a cada 2 semanas)"],
    ["WEEKLY", 3, "A cada 3 semanas"],
    ["YEARLY", 1, "Anual"],
    ["YEARLY", 2, "A cada 2 anos"],
  ] as const)("%s + %i → %s", (frequency, interval, expected) => {
    const text = frequencyDescription(frequency, interval);
    expect(text).toBe(expected);
    expect(text).not.toMatch(/MONTHLY|WEEKLY|YEARLY/);
  });

  it("unidade do intervalo no singular e no plural", () => {
    expect(intervalUnit("MONTHLY", 1)).toBe("mês");
    expect(intervalUnit("MONTHLY", 2)).toBe("meses");
    expect(intervalUnit("WEEKLY", 2)).toBe("semanas");
    expect(intervalUnit("YEARLY", 1)).toBe("ano");
  });
});

describe("vencimento e período", () => {
  it("dia do mês, dia/mês no anual e dia da semana no semanal", () => {
    expect(dueDescription("MONTHLY", 20, "2026-10-20")).toBe(
      "Vence todo dia 20",
    );
    expect(dueDescription("MONTHLY", null, "2027-01-31")).toBe(
      "Vence todo dia 31",
    );
    expect(dueDescription("YEARLY", 29, "2028-02-29")).toBe(
      "Vence todo ano em 29/02",
    );
    expect(dueDescription("WEEKLY", null, "2026-09-28")).toBe(
      "Vence toda segunda-feira",
    );
  });

  it("períodos legíveis", () => {
    expect(periodLabel("MONTHLY", "2026-09")).toBe("09/2026");
    expect(periodLabel("YEARLY", "2026")).toBe("2026");
    expect(periodLabel("WEEKLY", "2026-W05")).toBe("Semana 5 de 2026");
  });
});

describe("status", () => {
  it("cada status tem rótulo em texto (a cor não é o único indicador)", () => {
    expect(RECURRENCE_STATUS_META.ATIVA.label).toBe("Ativa");
    expect(RECURRENCE_STATUS_META.PAUSADA.label).toBe("Pausada");
    expect(RECURRENCE_STATUS_META.ENCERRADA.label).toBe("Encerrada");
    for (const meta of Object.values(RECURRENCE_STATUS_META)) {
      expect(meta.description.length).toBeGreaterThan(10);
    }
  });
});

describe("ações por status e permissão", () => {
  const rule = (status: string, total = 3) => ({ status, counts: { total } });

  it("ATIVA: editar, pausar, encerrar", () => {
    expect(recurrenceActions(rule("ATIVA"), ALL)).toEqual({
      edit: true,
      pause: true,
      resume: false,
      end: true,
      delete: false,
    });
  });

  it("PAUSADA: editar, reativar, encerrar", () => {
    expect(recurrenceActions(rule("PAUSADA"), ALL)).toEqual({
      edit: true,
      pause: false,
      resume: true,
      end: true,
      delete: false,
    });
  });

  it("ENCERRADA: só visualizar — nunca reativar", () => {
    expect(recurrenceActions(rule("ENCERRADA", 0), ALL)).toEqual({
      edit: false,
      pause: false,
      resume: false,
      end: false,
      delete: false,
    });
  });

  it("excluir só aparece quando a API permitiria (nenhum lançamento)", () => {
    expect(recurrenceActions(rule("ATIVA", 0), ALL).delete).toBe(true);
    expect(recurrenceActions(rule("ATIVA", 1), ALL).delete).toBe(false);
    expect(
      recurrenceActions(rule("ATIVA", 0), { ...ALL, canDelete: false }).delete,
    ).toBe(false);
  });

  it("somente VIEW: nenhuma ação de escrita", () => {
    for (const status of ["ATIVA", "PAUSADA", "ENCERRADA"]) {
      expect(
        Object.values(recurrenceActions(rule(status, 0), VIEW_ONLY)),
      ).toEqual([false, false, false, false, false]);
    }
  });
});

describe("confirmação obrigatória (fluxo puro)", () => {
  it("pedir a ação só abre a confirmação — nada é executado", () => {
    const requested = recurrenceActionFlow(IDLE_ACTION_FLOW, {
      type: "request",
      action: "PAUSE",
    });
    expect(requested).toEqual({
      state: { pending: "PAUSE", busy: false },
      run: null,
    });
  });

  it("confirmar executa exatamente a ação pendente, uma vez", () => {
    const confirmed = recurrenceActionFlow(
      { pending: "END", busy: false },
      { type: "confirm" },
    );
    expect(confirmed.run).toBe("END");
    expect(confirmed.state.busy).toBe(true);
    // clique duplo enquanto processa: não executa de novo
    expect(recurrenceActionFlow(confirmed.state, { type: "confirm" }).run).toBe(
      null,
    );
  });

  it("cancelar descarta; confirmar sem pedido não faz nada", () => {
    expect(
      recurrenceActionFlow(
        { pending: "RESUME", busy: false },
        { type: "cancel" },
      ),
    ).toEqual({ state: IDLE_ACTION_FLOW, run: null });
    expect(
      recurrenceActionFlow(IDLE_ACTION_FLOW, { type: "confirm" }).run,
    ).toBeNull();
  });

  it("textos seguem a semântica da F2", () => {
    expect(RECURRENCE_CONFIRMATIONS.PAUSE.message).toMatch(
      /período atual é mantido/,
    );
    expect(RECURRENCE_CONFIRMATIONS.PAUSE.message).toMatch(/histórico/);
    expect(RECURRENCE_CONFIRMATIONS.RESUME.message).toMatch(
      /Cancelamentos manuais não serão reabertos/,
    );
    expect(RECURRENCE_CONFIRMATIONS.END.message).toMatch(
      /não poderá ser reativada/,
    );
    expect(RECURRENCE_CONFIRMATIONS.END.message).toMatch(/nova recorrência/);
    expect(RECURRENCE_CONFIRMATIONS.END.variant).toBe("danger");
  });
});

describe("resultado da sincronização", () => {
  it.each([
    [
      { recurrences: 0, created: 0 },
      "Nenhuma recorrência ativa para sincronizar.",
    ],
    [{ recurrences: 2, created: 0 }, "Tudo em dia: nenhum lançamento novo."],
    [{ recurrences: 1, created: 1 }, "1 lançamento gerado."],
    [{ recurrences: 3, created: 4 }, "4 lançamentos gerados."],
  ])("%o → %s", (result, message) => {
    expect(syncResultMessage(result)).toBe(message);
  });
});
