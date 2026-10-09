import { describe, expect, it } from "vitest";
import {
  EMPTY_RECURRENCE_FORM,
  amountToInput,
  buildUpdatePayload,
  dueDayFromStart,
  formValuesFrom,
  issuesToFieldErrors,
  previewInputFrom,
  validateCreate,
  validateUpdate,
  withStartDate,
  type RecurrenceFormValues,
} from "./form";
import type { RecurrenceDTO } from "./types";

const openAi: RecurrenceFormValues = {
  ...EMPTY_RECURRENCE_FORM,
  description: "OpenAI",
  amount: "100,00",
  category: "softwares_sistemas",
  frequency: "MONTHLY",
  interval: "1",
  startDate: "2026-10-20",
};

const saved: RecurrenceDTO = {
  id: 7,
  type: "despesa",
  description: "OpenAI",
  amount: 100,
  category: "softwares_sistemas",
  paymentMethod: "cartao",
  notes: "Plano mensal",
  frequency: "MONTHLY",
  interval: 1,
  startDate: "2026-09-20",
  endDate: null,
  dueDay: 20,
  competenceOffsetMonths: 0,
  generateFrom: "2026-09-20",
  status: "ATIVA",
  pausedAt: null,
  endedAt: null,
  lastGeneratedAt: null,
  createdById: 1,
  createdAt: "2026-09-15T15:00:00.000Z",
  updatedAt: "2026-09-15T15:00:00.000Z",
  counts: { total: 3, open: 3, paid: 0, canceled: 0 },
  nextDueDate: "2026-09-20",
};

describe("validateCreate — mesmo schema da API", () => {
  it("formulário válido vira o payload da API (despesa, valor numérico)", () => {
    expect(validateCreate(openAi)).toEqual({
      ok: true,
      data: {
        type: "despesa",
        description: "OpenAI",
        amount: 100,
        category: "softwares_sistemas",
        frequency: "MONTHLY",
        interval: 1,
        startDate: "2026-10-20",
      },
    });
  });

  it("formulário vazio: erros nos campos obrigatórios", () => {
    const result = validateCreate(EMPTY_RECURRENCE_FORM);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(
      ["amount", "category", "description", "startDate"].sort(),
    );
  });

  it.each([
    [{ interval: "13" }, "interval"],
    [{ frequency: "WEEKLY", interval: "53" }, "interval"],
    [{ interval: "0" }, "interval"],
    [{ amount: "abc" }, "amount"],
    [{ endDate: "2026-10-19" }, "endDate"],
    [{ startDate: "1999-01-01" }, "startDate"],
  ] as const)("rejeita %o no campo %s (limites da F2)", (patch, field) => {
    const result = validateCreate({ ...openAi, ...patch });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[field]).toBeTruthy();
  });

  it("valor no formato brasileiro", () => {
    const result = validateCreate({ ...openAi, amount: "1.234,56" });
    expect(result.ok && result.data.amount).toBe(1234.56);
  });
});

describe("edição — só o que a F2 permite", () => {
  it("monta o formulário a partir da regra salva", () => {
    expect(formValuesFrom(saved)).toMatchObject({
      amount: "100,00",
      paymentMethod: "cartao",
      dueDay: "20",
      interval: "1",
    });
    expect(amountToInput(1234.5)).toBe("1234,50");
  });

  it("PATCH só com o que mudou; apagar forma de pagamento/observações envia null", () => {
    const values = {
      ...formValuesFrom(saved),
      amount: "120,00",
      paymentMethod: "",
      notes: "",
    };
    expect(buildUpdatePayload(values, saved, false)).toEqual({
      amount: "120,00",
      paymentMethod: null,
      notes: null,
    });
  });

  it("frequência/intervalo/início ficam fora quando a regra já gerou lançamento", () => {
    const values = {
      ...formValuesFrom(saved),
      frequency: "WEEKLY" as const,
      interval: "2",
      startDate: "2026-10-01",
    };
    expect(buildUpdatePayload(values, saved, false)).toEqual({});
    expect(buildUpdatePayload(values, saved, true)).toEqual({
      frequency: "WEEKLY",
      interval: "2",
      startDate: "2026-10-01",
    });
  });

  it("novo dia de vencimento", () => {
    const result = validateUpdate(
      { ...formValuesFrom(saved), dueDay: "25" },
      saved,
      false,
    );
    expect(result).toEqual({ ok: true, data: { dueDay: 25 } });
  });

  it("sem alteração, valor vazio e dia vazio são recusados antes da API", () => {
    expect(validateUpdate(formValuesFrom(saved), saved, false)).toEqual({
      ok: false,
      errors: { form: "Nenhuma alteração para salvar." },
    });
    const empty = validateUpdate(
      { ...formValuesFrom(saved), amount: "" },
      saved,
      false,
    );
    expect(!empty.ok && empty.errors.amount).toBeTruthy();
    const noDay = validateUpdate(
      { ...formValuesFrom(saved), dueDay: "" },
      saved,
      false,
    );
    expect(!noDay.ok && noDay.errors.dueDay).toBeTruthy();
    const badDay = validateUpdate(
      { ...formValuesFrom(saved), dueDay: "32" },
      saved,
      false,
    );
    expect(!badDay.ok && badDay.errors.dueDay).toBeTruthy();
  });
});

describe("previewInputFrom", () => {
  it("agenda válida vira entrada da prévia", () => {
    expect(previewInputFrom(openAi)).toEqual({
      frequency: "MONTHLY",
      interval: 1,
      startDate: "2026-10-20",
      endDate: null,
      dueDay: null,
    });
  });

  it("sem prévia enquanto a agenda é inválida (mesmos limites da API)", () => {
    expect(previewInputFrom({ ...openAi, startDate: "" })).toBeNull();
    expect(previewInputFrom({ ...openAi, interval: "0" })).toBeNull();
    expect(previewInputFrom({ ...openAi, interval: "13" })).toBeNull();
    expect(
      previewInputFrom({ ...openAi, frequency: "WEEKLY", interval: "52" }),
    ).not.toBeNull();
    expect(previewInputFrom({ ...openAi, endDate: "2026-10-01" })).toBeNull();
  });

  it("reage ao dia do vencimento; dia inválido esconde a prévia; semanal ignora", () => {
    expect(
      previewInputFrom({ ...openAi, startDate: "2026-10-01", dueDay: "20" }),
    ).toMatchObject({ startDate: "2026-10-01", dueDay: 20 });
    expect(previewInputFrom({ ...openAi, dueDay: "0" })).toBeNull();
    expect(previewInputFrom({ ...openAi, dueDay: "32" })).toBeNull();
    expect(
      previewInputFrom({ ...openAi, frequency: "WEEKLY", dueDay: "20" }),
    ).toMatchObject({ frequency: "WEEKLY", dueDay: null });
  });
});

describe("dia do vencimento na criação (F3-H)", () => {
  it("mensal/anual enviam o dia escolhido", () => {
    const monthly = validateCreate({ ...openAi, dueDay: "20" });
    expect(monthly.ok && monthly.data.dueDay).toBe(20);
    const yearly = validateCreate({
      ...openAi,
      frequency: "YEARLY",
      dueDay: "31",
    });
    expect(yearly.ok && yearly.data.dueDay).toBe(31);
  });

  it("vazio = omitido (API usa o dia do início); semanal nunca envia", () => {
    const empty = validateCreate({ ...openAi, dueDay: "" });
    expect(empty.ok && "dueDay" in empty.data && empty.data.dueDay).toBeFalsy();
    const weekly = validateCreate({
      ...openAi,
      frequency: "WEEKLY",
      dueDay: "20",
    });
    expect(weekly.ok).toBe(true);
    expect(weekly.ok && weekly.data.dueDay).toBeUndefined();
  });

  it("0 e 32: erro no campo, antes da API", () => {
    for (const dueDay of ["0", "32"]) {
      const result = validateCreate({ ...openAi, dueDay });
      expect(result).toEqual({
        ok: false,
        errors: { dueDay: "Dia de vencimento entre 1 e 31" },
      });
    }
  });

  it("padrão visual = dia da data de início", () => {
    expect(dueDayFromStart("2026-10-01")).toBe("1");
    expect(dueDayFromStart("2026-10-20")).toBe("20");
    expect(dueDayFromStart("")).toBe("");
    expect(dueDayFromStart("2026-02-30")).toBe("");
  });

  it("acompanha a data de início até ser editado; depois é preservado", () => {
    const start = { ...openAi, startDate: "", dueDay: "" };
    const followed = withStartDate(start, "2026-10-07", false);
    expect(followed).toMatchObject({ startDate: "2026-10-07", dueDay: "7" });
    const kept = withStartDate(
      { ...followed, dueDay: "20" },
      "2026-11-03",
      true,
    );
    expect(kept).toMatchObject({ startDate: "2026-11-03", dueDay: "20" });
  });
});

describe("issuesToFieldErrors", () => {
  it("primeira mensagem por campo; campo desconhecido vira erro do formulário", () => {
    expect(
      issuesToFieldErrors([
        { path: ["amount"], message: "Informe um valor válido" },
        { path: ["amount"], message: "outra" },
        { path: [], message: "Nada para alterar" },
        { path: ["status"], message: "não editável" },
      ]),
    ).toEqual({ amount: "Informe um valor válido", form: "Nada para alterar" });
  });
});
