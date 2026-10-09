/**
 * Prévia da criação (F3) — mesmas funções de calendário do backend
 * (`plannedOccurrences`). Dias civis fixos; roda com TZ=UTC.
 */
import { describe, expect, it } from "vitest";
import {
  nextDueForList,
  nextForecastDueDate,
  previewRecurrenceCreation as previewWith,
  PREVIEW_MINIMUM,
  type RecurrencePreviewInput,
} from "./preview";
import {
  creationDueDay,
  generationStart,
  plannedOccurrences as plannedWith,
  type RecurrenceSchedule,
} from "./schedule";

// Casos escritos com o horizonte M+2 (a regra de calendário não depende
// dele); o padrão configurável é coberto em schedule.test.ts.
const LEGACY_HORIZON = 2;
const previewRecurrenceCreation = (
  input: RecurrencePreviewInput,
  today: string,
  minimum: number = PREVIEW_MINIMUM,
) => previewWith(input, today, minimum, LEGACY_HORIZON);
const plannedOccurrences = (
  s: RecurrenceSchedule,
  generateFrom: string,
  today: string,
) => plannedWith(s, generateFrom, today, LEGACY_HORIZON);

const TODAY = "2026-09-15";
const dates = (list: { dueDate: string }[]) => list.map((o) => o.dueDate);

describe("previewRecurrenceCreation", () => {
  it("OpenAI mensal dia 20 a partir de 20/10: 20/10, 20/11 lançados agora + 20/12 previsto", () => {
    const preview = previewRecurrenceCreation(
      { frequency: "MONTHLY", interval: 1, startDate: "2026-10-20" },
      TODAY,
    );
    expect(dates(preview.createdNow)).toEqual(["2026-10-20", "2026-11-20"]);
    expect(dates(preview.later)).toEqual(["2026-12-20"]);
    expect(preview.horizon).toBe("2026-11-30");
    expect(preview.overdue).toEqual([]);
  });

  it("mostra pelo menos 3 vencimentos mesmo quando a criação lança menos (anual)", () => {
    const preview = previewRecurrenceCreation(
      { frequency: "YEARLY", interval: 1, startDate: "2026-11-10" },
      TODAY,
    );
    expect(dates(preview.createdNow)).toEqual(["2026-11-10"]);
    expect(dates(preview.later)).toEqual(["2027-11-10", "2028-11-10"]);
  });

  it("mensal dia 31: 31/01 → 28/02 → 31/03 (âncora preservada)", () => {
    const preview = previewRecurrenceCreation(
      { frequency: "MONTHLY", interval: 1, startDate: "2027-01-31" },
      "2027-01-10",
    );
    expect(dates(preview.createdNow)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
    ]);
  });

  it("período atual já vencido: entra na criação e aparece como vencido", () => {
    const preview = previewRecurrenceCreation(
      { frequency: "MONTHLY", interval: 1, startDate: "2026-09-10" },
      TODAY,
    );
    expect(dates(preview.createdNow)[0]).toBe("2026-09-10");
    expect(dates(preview.overdue)).toEqual(["2026-09-10"]);
    // início no próprio mês atual: nenhum período é pulado
    expect(preview.skipsPastPeriods).toBe(false);
  });

  it("início antigo NÃO gera retroativo: começa no período atual", () => {
    const preview = previewRecurrenceCreation(
      { frequency: "MONTHLY", interval: 1, startDate: "2025-01-10" },
      TODAY,
    );
    expect(preview.generateFrom).toBe(TODAY);
    expect(dates(preview.createdNow)).toEqual([
      "2026-09-10",
      "2026-10-10",
      "2026-11-10",
    ]);
    expect(preview.createdNow.some((o) => o.dueDate.startsWith("2025"))).toBe(
      false,
    );
    expect(preview.skipsPastPeriods).toBe(true);
  });

  it("é exatamente o que o backend materializa (mesma fonte)", () => {
    for (const startDate of ["2025-01-10", "2026-09-10", "2027-01-31"]) {
      const preview = previewRecurrenceCreation(
        { frequency: "MONTHLY", interval: 2, startDate },
        TODAY,
      );
      expect(preview.createdNow).toEqual(
        plannedOccurrences(preview.schedule, preview.generateFrom, TODAY),
      );
    }
  });

  it("quinzenal: lança as semanas até M+2", () => {
    const preview = previewRecurrenceCreation(
      { frequency: "WEEKLY", interval: 2, startDate: "2026-09-28" },
      TODAY,
    );
    expect(dates(preview.createdNow)).toEqual([
      "2026-09-28",
      "2026-10-12",
      "2026-10-26",
      "2026-11-09",
      "2026-11-23",
    ]);
    expect(preview.schedule.dueDay).toBeNull();
  });

  it("início depois do horizonte: nada agora, 3 previstos", () => {
    const preview = previewRecurrenceCreation(
      { frequency: "MONTHLY", interval: 1, startDate: "2027-03-05" },
      TODAY,
    );
    expect(preview.createdNow).toEqual([]);
    expect(dates(preview.later)).toEqual([
      "2027-03-05",
      "2027-04-05",
      "2027-05-05",
    ]);
  });

  it("data final corta lançados e previstos", () => {
    const preview = previewRecurrenceCreation(
      {
        frequency: "MONTHLY",
        interval: 1,
        startDate: "2026-10-01",
        endDate: "2026-10-31",
      },
      TODAY,
    );
    expect(dates(preview.createdNow)).toEqual(["2026-10-01"]);
    expect(preview.later).toEqual([]);
  });
});

describe("prévia com dia do vencimento escolhido na criação (F3-H)", () => {
  it("OpenAI: início 01/10/2026, vencimento dia 20 → 20/10, 20/11, 20/12", () => {
    const preview = previewRecurrenceCreation(
      {
        frequency: "MONTHLY",
        interval: 1,
        startDate: "2026-10-01",
        dueDay: 20,
      },
      "2026-10-01",
    );
    expect(dates(preview.createdNow)).toEqual([
      "2026-10-20",
      "2026-11-20",
      "2026-12-20",
    ]);
    expect(preview.schedule.dueDay).toBe(20);
    // o período não muda: segue o mês da data de início
    expect(preview.createdNow.map((o) => o.period)).toEqual([
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
  });

  it("sem dueDay = dia da data de início (comportamento anterior)", () => {
    const preview = previewRecurrenceCreation(
      { frequency: "MONTHLY", interval: 1, startDate: "2026-10-01" },
      "2026-10-01",
    );
    expect(preview.schedule.dueDay).toBe(1);
    expect(dates(preview.createdNow)[0]).toBe("2026-10-01");
  });

  it("dia 31: janeiro 31, fevereiro 28, março 31, abril 30", () => {
    const preview = previewRecurrenceCreation(
      {
        frequency: "MONTHLY",
        interval: 1,
        startDate: "2027-01-01",
        dueDay: 31,
      },
      "2027-01-10",
      4,
    );
    expect(dates([...preview.createdNow, ...preview.later])).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
    ]);
  });

  it("anual: dia escolhido no mês da data de início", () => {
    const preview = previewRecurrenceCreation(
      { frequency: "YEARLY", interval: 1, startDate: "2026-11-01", dueDay: 15 },
      TODAY,
    );
    expect(dates(preview.createdNow)).toEqual(["2026-11-15"]);
    expect(dates(preview.later)).toEqual(["2027-11-15", "2028-11-15"]);
  });

  it("semanal ignora dueDay (sempre null)", () => {
    const preview = previewRecurrenceCreation(
      { frequency: "WEEKLY", interval: 1, startDate: "2026-09-28", dueDay: 5 },
      TODAY,
    );
    expect(preview.schedule.dueDay).toBeNull();
  });

  it("primeira ocorrência já vencida usa o dia escolhido (início no mês atual, dia 5, hoje 20)", () => {
    const preview = previewRecurrenceCreation(
      { frequency: "MONTHLY", interval: 1, startDate: "2026-10-01", dueDay: 5 },
      "2026-10-20",
    );
    expect(dates(preview.createdNow)).toEqual([
      "2026-10-05",
      "2026-11-05",
      "2026-12-05",
    ]);
    expect(dates(preview.overdue)).toEqual(["2026-10-05"]);
  });

  it("equivalência: prévia = plannedOccurrences com o dueDay de creationDueDay", () => {
    for (const dueDay of [1, 5, 20, 28, 29, 30, 31]) {
      for (const today of ["2026-10-01", "2026-10-20", "2027-01-31"]) {
        const preview = previewRecurrenceCreation(
          {
            frequency: "MONTHLY",
            interval: 1,
            startDate: "2026-10-01",
            dueDay,
          },
          today,
        );
        expect(preview.createdNow).toEqual(
          plannedOccurrences(
            {
              frequency: "MONTHLY",
              interval: 1,
              startDate: "2026-10-01",
              endDate: null,
              dueDay: creationDueDay("MONTHLY", "2026-10-01", dueDay),
            },
            generationStart("2026-10-01", today),
            today,
          ),
        );
      }
    }
  });
});

describe("próximo vencimento da lista", () => {
  const monthly = {
    frequency: "MONTHLY" as const,
    interval: 1,
    startDate: "2026-09-20",
    endDate: null,
    dueDay: 20,
  };

  it("previsão a partir de hoje (inclusive)", () => {
    expect(nextForecastDueDate(monthly, "2026-09-20")).toBe("2026-09-20");
    expect(nextForecastDueDate(monthly, "2026-09-21")).toBe("2026-10-20");
  });

  it("lançamento em aberto prevalece (e pode estar vencido)", () => {
    expect(
      nextDueForList(
        { ...monthly, status: "ATIVA", nextDueDate: "2026-09-20" },
        "2026-09-25",
      ),
    ).toEqual({ date: "2026-09-20", kind: "aberto", overdue: true });
  });

  it("ativa sem lançamento em aberto: data prevista; pausada: nada", () => {
    expect(
      nextDueForList(
        { ...monthly, status: "ATIVA", nextDueDate: null },
        "2026-09-25",
      ),
    ).toEqual({ date: "2026-10-20", kind: "previsto", overdue: false });
    expect(
      nextDueForList(
        { ...monthly, status: "PAUSADA", nextDueDate: null },
        "2026-09-25",
      ),
    ).toBeNull();
  });
});

describe("F3.1 — prévia nunca mostra vencimento antes do início", () => {
  it("início 25/10/2026, dia 5: começa em 05/11 e avisa que fica no próximo período", () => {
    const preview = previewRecurrenceCreation(
      { frequency: "MONTHLY", interval: 1, startDate: "2026-10-25", dueDay: 5 },
      "2026-10-01",
    );
    expect(dates(preview.createdNow)).toEqual(["2026-11-05", "2026-12-05"]);
    expect(dates(preview.later)).toEqual(["2027-01-05"]);
    expect(preview.startsNextPeriod).toBe(true);
    expect(preview.overdue).toEqual([]);
  });

  it("sem o caso (dia >= dia do início) não há aviso", () => {
    const preview = previewRecurrenceCreation(
      {
        frequency: "MONTHLY",
        interval: 1,
        startDate: "2026-10-01",
        dueDay: 20,
      },
      "2026-10-01",
    );
    expect(preview.startsNextPeriod).toBe(false);
    expect(dates(preview.createdNow)[0]).toBe("2026-10-20");
  });

  it("início antigo: o aviso não se aplica (o período do início já passou)", () => {
    const preview = previewRecurrenceCreation(
      { frequency: "MONTHLY", interval: 1, startDate: "2025-01-25", dueDay: 5 },
      "2026-10-15",
    );
    expect(preview.skipsPastPeriods).toBe(true);
    expect(preview.startsNextPeriod).toBe(false);
  });

  it("próximo vencimento previsto da lista também respeita o início", () => {
    expect(
      nextForecastDueDate(
        {
          frequency: "MONTHLY",
          interval: 1,
          startDate: "2026-10-25",
          endDate: null,
          dueDay: 5,
        },
        "2026-10-01",
      ),
    ).toBe("2026-11-05");
  });
});
