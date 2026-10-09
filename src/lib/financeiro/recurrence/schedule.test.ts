/**
 * Calendário das despesas recorrentes (F2) — funções puras. Só dias civis
 * "YYYY-MM-DD": o resultado não depende do fuso do processo (a suíte roda com
 * TZ=UTC, como produção).
 */
import { describe, expect, it } from "vitest";
import {
  creationDueDay,
  dueDateForPeriod,
  endOfPeriod,
  generationStart,
  materializationHorizon as horizonWith,
  occurrenceAt,
  occurrencesAfter,
  occurrencesInWindow,
  plannedOccurrences as plannedWith,
  RECURRENCE_HORIZON_MONTHS,
  recurrencePeriodOf,
  skipsStartPeriod,
  type RecurrenceFrequency,
  type RecurrenceSchedule,
} from "./schedule";
import {
  DEFAULT_RECURRENCE_HORIZON_MONTHS,
  parseRecurrenceHorizon,
} from "../horizon";

const plannedWithHorizon = plannedWith;

// Os casos de calendário abaixo fixam o horizonte em M+2 (a regra de
// calendário não depende dele). O padrão configurável e o máximo (12) têm
// testes próprios no fim do arquivo.
const LEGACY_HORIZON = 2;
const materializationHorizon = (today: string) =>
  horizonWith(today, LEGACY_HORIZON);
const plannedOccurrences = (
  s: RecurrenceSchedule,
  generateFrom: string,
  today: string,
) => plannedWith(s, generateFrom, today, LEGACY_HORIZON);

const schedule = (
  frequency: RecurrenceFrequency,
  startDate: string,
  extra: Partial<RecurrenceSchedule> = {},
): RecurrenceSchedule => ({
  frequency,
  interval: 1,
  startDate,
  endDate: null,
  dueDay: frequency === "WEEKLY" ? null : Number(startDate.slice(8, 10)),
  ...extra,
});

const series = (s: RecurrenceSchedule, count: number) =>
  Array.from({ length: count }, (_, n) => occurrenceAt(s, n));

describe("recurrencePeriodOf — chave determinística do período", () => {
  it("mensal YYYY-MM, anual YYYY, semanal ano-semana ISO", () => {
    expect(recurrencePeriodOf("MONTHLY", "2026-09-30")).toBe("2026-09");
    expect(recurrencePeriodOf("YEARLY", "2026-09-30")).toBe("2026");
    expect(recurrencePeriodOf("WEEKLY", "2026-09-30")).toBe("2026-W40");
    expect(recurrencePeriodOf("WEEKLY", "2027-01-01")).toBe("2026-W53");
  });

  it("data inválida não vira período", () => {
    expect(() => recurrencePeriodOf("MONTHLY", "2026-02-30")).toThrow(
      RangeError,
    );
  });
});

describe("MONTHLY — âncora preservada", () => {
  it("31/01/2027: 31/01 → 28/02 → 31/03 → 30/04 → 31/05 (nunca 31 → 28 → 28)", () => {
    expect(series(schedule("MONTHLY", "2027-01-31"), 5)).toEqual([
      { period: "2027-01", dueDate: "2027-01-31" },
      { period: "2027-02", dueDate: "2027-02-28" },
      { period: "2027-03", dueDate: "2027-03-31" },
      { period: "2027-04", dueDate: "2027-04-30" },
      { period: "2027-05", dueDate: "2027-05-31" },
    ]);
  });

  it("ano bissexto: 31/01/2028 → 29/02/2028 → 31/03/2028", () => {
    expect(
      series(schedule("MONTHLY", "2028-01-31"), 3).map((o) => o.dueDate),
    ).toEqual(["2028-01-31", "2028-02-29", "2028-03-31"]);
  });

  it("virada de ano", () => {
    expect(
      series(schedule("MONTHLY", "2026-11-30"), 4).map((o) => o.period),
    ).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });

  it("interval 2 (bimestral) a partir de 31/08 — fim de mês respeitado", () => {
    expect(
      series(schedule("MONTHLY", "2026-08-31", { interval: 2 }), 5),
    ).toEqual([
      { period: "2026-08", dueDate: "2026-08-31" },
      { period: "2026-10", dueDate: "2026-10-31" },
      { period: "2026-12", dueDate: "2026-12-31" },
      { period: "2027-02", dueDate: "2027-02-28" },
      { period: "2027-04", dueDate: "2027-04-30" },
    ]);
  });

  it("interval 3 (trimestral) e 6 (semestral)", () => {
    expect(
      series(schedule("MONTHLY", "2026-01-15", { interval: 3 }), 4).map(
        (o) => o.dueDate,
      ),
    ).toEqual(["2026-01-15", "2026-04-15", "2026-07-15", "2026-10-15"]);
    expect(
      series(schedule("MONTHLY", "2026-03-10", { interval: 6 }), 3).map(
        (o) => o.period,
      ),
    ).toEqual(["2026-03", "2026-09", "2027-03"]);
  });

  it("dueDay diferente da âncora (vencimento alterado): mesmos períodos, outro dia", () => {
    const s = schedule("MONTHLY", "2026-09-20", { dueDay: 25 });
    expect(series(s, 3)).toEqual([
      { period: "2026-09", dueDate: "2026-09-25" },
      { period: "2026-10", dueDate: "2026-10-25" },
      { period: "2026-11", dueDate: "2026-11-25" },
    ]);
    // dia 31 limitado ao último dia de cada mês
    expect(
      series(schedule("MONTHLY", "2027-01-10", { dueDay: 31 }), 3).map(
        (o) => o.dueDate,
      ),
    ).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
  });
});

describe("YEARLY", () => {
  it("29/02/2028 → 28/02 em ano não bissexto → volta a 29/02 em 2032", () => {
    expect(series(schedule("YEARLY", "2028-02-29"), 5)).toEqual([
      { period: "2028", dueDate: "2028-02-29" },
      { period: "2029", dueDate: "2029-02-28" },
      { period: "2030", dueDate: "2030-02-28" },
      { period: "2031", dueDate: "2031-02-28" },
      { period: "2032", dueDate: "2032-02-29" },
    ]);
  });

  it("interval 2 (bienal)", () => {
    expect(
      series(schedule("YEARLY", "2026-05-10", { interval: 2 }), 3).map(
        (o) => o.period,
      ),
    ).toEqual(["2026", "2028", "2030"]);
  });
});

describe("WEEKLY — semana ISO na virada do ano", () => {
  it("2026 tem W53: W51 → W52 → W53 → 2027-W01, sem período repetido", () => {
    expect(series(schedule("WEEKLY", "2026-12-17"), 5)).toEqual([
      { period: "2026-W51", dueDate: "2026-12-17" },
      { period: "2026-W52", dueDate: "2026-12-24" },
      { period: "2026-W53", dueDate: "2026-12-31" },
      { period: "2027-W01", dueDate: "2027-01-07" },
      { period: "2027-W02", dueDate: "2027-01-14" },
    ]);
  });

  it("interval 2 (quinzenal)", () => {
    expect(
      series(schedule("WEEKLY", "2026-09-28", { interval: 2 }), 3),
    ).toEqual([
      { period: "2026-W40", dueDate: "2026-09-28" },
      { period: "2026-W42", dueDate: "2026-10-12" },
      { period: "2026-W44", dueDate: "2026-10-26" },
    ]);
  });
});

describe("períodos únicos e crescentes em séries longas (qualquer interval)", () => {
  it.each([
    ["MONTHLY", "2027-01-31", 1],
    ["MONTHLY", "2026-08-31", 2],
    ["MONTHLY", "2026-05-29", 12],
    ["YEARLY", "2028-02-29", 1],
    ["YEARLY", "2026-12-31", 3],
    ["WEEKLY", "2026-12-28", 1],
    ["WEEKLY", "2020-12-31", 2],
    ["WEEKLY", "2026-01-01", 52],
  ] as const)("%s %s interval %i", (frequency, startDate, interval) => {
    const occurrences = series(
      schedule(frequency, startDate, { interval }),
      300,
    );
    const periods = occurrences.map((o) => o.period);
    expect(new Set(periods).size).toBe(periods.length);
    for (let i = 1; i < occurrences.length; i += 1) {
      expect(occurrences[i].period > occurrences[i - 1].period).toBe(true);
      expect(occurrences[i].dueDate > occurrences[i - 1].dueDate).toBe(true);
      // o período é o da própria data de vencimento
      expect(occurrences[i].period).toBe(
        recurrencePeriodOf(frequency, occurrences[i].dueDate),
      );
    }
  });
});

describe("horizonte M+2", () => {
  it.each([
    ["2026-09-15", "2026-11-30"],
    ["2026-09-01", "2026-11-30"],
    ["2026-12-05", "2027-02-28"],
    ["2027-12-31", "2028-02-29"],
    ["2026-11-30", "2027-01-31"],
  ])("hoje %s → até %s", (today, horizon) => {
    expect(materializationHorizon(today)).toBe(horizon);
  });
});

describe("occurrencesInWindow — M+2 e sem retroativo", () => {
  const today = "2026-09-15";
  const horizon = materializationHorizon(today);

  it("mensal criada hoje: setembro, outubro e novembro — não 12 meses", () => {
    const s = schedule("MONTHLY", "2026-09-20");
    expect(
      occurrencesInWindow(s, {
        fromDate: generationStart(s.startDate, today),
        untilDate: horizon,
      }),
    ).toEqual([
      { period: "2026-09", dueDate: "2026-09-20" },
      { period: "2026-10", dueDate: "2026-10-20" },
      { period: "2026-11", dueDate: "2026-11-20" },
    ]);
  });

  it("início antigo (01/2025) não preenche o passado: começa no período atual", () => {
    const s = schedule("MONTHLY", "2025-01-10");
    const occurrences = occurrencesInWindow(s, {
      fromDate: generationStart(s.startDate, today),
      untilDate: horizon,
    });
    expect(occurrences.map((o) => o.period)).toEqual([
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    // o do período atual entra mesmo com o dia já passado no mês
    expect(occurrences[0].dueDate).toBe("2026-09-10");
  });

  it("início depois do horizonte: nada a gerar", () => {
    const s = schedule("MONTHLY", "2027-03-01");
    expect(
      occurrencesInWindow(s, {
        fromDate: generationStart(s.startDate, today),
        untilDate: horizon,
      }),
    ).toEqual([]);
  });

  it("endDate corta a série", () => {
    const s = schedule("MONTHLY", "2026-09-05", { endDate: "2026-10-31" });
    expect(
      occurrencesInWindow(s, { fromDate: today, untilDate: horizon }).map(
        (o) => o.dueDate,
      ),
    ).toEqual(["2026-09-05", "2026-10-05"]);
  });

  it("semanal: entra a ocorrência da semana atual mesmo antes de hoje", () => {
    // Hoje = quarta 16/09 (W38); a série vence às segundas.
    const s = schedule("WEEKLY", "2026-09-07");
    const occurrences = occurrencesInWindow(s, {
      fromDate: "2026-09-16",
      untilDate: materializationHorizon("2026-09-16"),
    });
    expect(occurrences[0]).toEqual({
      period: "2026-W38",
      dueDate: "2026-09-14",
    });
    expect(occurrences.at(-1)?.dueDate).toBe("2026-11-30");
    expect(occurrences).toHaveLength(12);
  });

  it("anual: período atual = ano corrente; o próximo ano fica fora de M+2", () => {
    const s = schedule("YEARLY", "2025-03-10");
    expect(
      occurrencesInWindow(s, {
        fromDate: generationStart(s.startDate, today),
        untilDate: horizon,
      }),
    ).toEqual([{ period: "2026", dueDate: "2026-03-10" }]);
  });

  it("âncora muito antiga não percorre a série inteira (resultado igual)", () => {
    const s = schedule("WEEKLY", "2000-01-03");
    const occurrences = occurrencesInWindow(s, {
      fromDate: today,
      untilDate: horizon,
    });
    expect(occurrences[0].period).toBe("2026-W38");
    expect(occurrences.at(-1)?.dueDate).toBe("2026-11-30");
  });
});

describe("dueDateForPeriod — novo dia de vencimento sem mudar o período", () => {
  it("mensal: dia 31 limitado; dia 25", () => {
    const s = schedule("MONTHLY", "2027-01-31");
    expect(dueDateForPeriod(s, "2027-02")).toBe("2027-02-28");
    expect(dueDateForPeriod(s, "2026-11", 25)).toBe("2026-11-25");
  });

  it("anual: mês da âncora; 29/02 → 28/02 em ano comum", () => {
    const s = schedule("YEARLY", "2028-02-29");
    expect(dueDateForPeriod(s, "2029")).toBe("2029-02-28");
    expect(dueDateForPeriod(s, "2032")).toBe("2032-02-29");
  });

  it("semanal não tem dia de vencimento", () => {
    expect(() =>
      dueDateForPeriod(schedule("WEEKLY", "2026-09-28"), "2026-W40"),
    ).toThrow(RangeError);
  });
});

describe("endOfPeriod / generationStart", () => {
  it("fim do mês, do ano e domingo da semana ISO", () => {
    expect(endOfPeriod("MONTHLY", "2028-02-10")).toBe("2028-02-29");
    expect(endOfPeriod("YEARLY", "2026-09-30")).toBe("2026-12-31");
    expect(endOfPeriod("WEEKLY", "2026-09-30")).toBe("2026-10-04");
    expect(endOfPeriod("WEEKLY", "2026-10-04")).toBe("2026-10-04");
    expect(endOfPeriod("WEEKLY", "2027-01-01")).toBe("2027-01-03");
  });

  it("generationStart = max(início, hoje)", () => {
    expect(generationStart("2025-01-10", "2026-09-15")).toBe("2026-09-15");
    expect(generationStart("2026-10-01", "2026-09-15")).toBe("2026-10-01");
  });
});

describe("creationDueDay — dia de vencimento gravado na criação (F3-H)", () => {
  it("informado vale em MONTHLY/YEARLY; omitido = dia da âncora", () => {
    expect(creationDueDay("MONTHLY", "2026-10-01", 20)).toBe(20);
    expect(creationDueDay("YEARLY", "2026-10-01", 31)).toBe(31);
    expect(creationDueDay("MONTHLY", "2026-10-07")).toBe(7);
    expect(creationDueDay("MONTHLY", "2026-10-07", null)).toBe(7);
  });

  it("WEEKLY nunca tem dia de vencimento", () => {
    expect(creationDueDay("WEEKLY", "2026-10-07", 20)).toBeNull();
    expect(creationDueDay("WEEKLY", "2026-10-07")).toBeNull();
  });

  it("início 01/10 + dia 20: primeira ocorrência 20/10 no MESMO período", () => {
    const s = schedule("MONTHLY", "2026-10-01", {
      dueDay: creationDueDay("MONTHLY", "2026-10-01", 20),
    });
    expect(occurrenceAt(s, 0)).toEqual({
      period: "2026-10",
      dueDate: "2026-10-20",
    });
  });
});

describe("F3.1 — nenhum vencimento antes da data de início", () => {
  /** O que a CRIAÇÃO lança "hoje" + o que as sincronizações seguintes
   * gerariam: a série efetiva a partir do início. */
  const firstDueDates = (s: RecurrenceSchedule, count = 3) =>
    occurrencesAfter(s, "2000-01-01", count).map((o) => o.dueDate);
  const created = (s: RecurrenceSchedule, todayKey: string) =>
    plannedOccurrences(s, generationStart(s.startDate, todayKey), todayKey);

  it("1. mensal, início 25/10/2026, dia 5 → 05/11, 05/12, 05/01 (nunca 05/10)", () => {
    const s = schedule("MONTHLY", "2026-10-25", { dueDay: 5 });
    expect(skipsStartPeriod(s)).toBe(true);
    expect(firstDueDates(s)).toEqual([
      "2026-11-05",
      "2026-12-05",
      "2027-01-05",
    ]);
    expect(created(s, "2026-10-01").map((o) => o.dueDate)).toEqual([
      "2026-11-05",
      "2026-12-05",
    ]);
    // o período vem do vencimento: novembro, não outubro
    expect(created(s, "2026-10-01")[0].period).toBe("2026-11");
    // criada no próprio dia do início: também não volta para 05/10
    expect(created(s, "2026-10-25")[0].dueDate).toBe("2026-11-05");
  });

  it("2. mensal, início 01/10/2026, dia 20 → 20/10", () => {
    const s = schedule("MONTHLY", "2026-10-01", { dueDay: 20 });
    expect(skipsStartPeriod(s)).toBe(false);
    expect(firstDueDates(s)).toEqual([
      "2026-10-20",
      "2026-11-20",
      "2026-12-20",
    ]);
  });

  it("3. vencimento no próprio dia do início vale: 20/10 com dia 20 → 20/10", () => {
    const s = schedule("MONTHLY", "2026-10-20", { dueDay: 20 });
    expect(skipsStartPeriod(s)).toBe(false);
    expect(firstDueDates(s, 1)).toEqual(["2026-10-20"]);
  });

  it("4. interval 2, início 25/10, dia 5 → segue a sequência (dez, fev, abr), sem inventar novembro", () => {
    const s = schedule("MONTHLY", "2026-10-25", { interval: 2, dueDay: 5 });
    const dates = firstDueDates(s, 4);
    expect(dates).toEqual([
      "2026-12-05",
      "2027-02-05",
      "2027-04-05",
      "2027-06-05",
    ]);
    // mesmos termos da sequência bruta (n >= 1), só sem o termo anterior ao início
    expect(dates).toEqual([1, 2, 3, 4].map((n) => occurrenceAt(s, n).dueDate));
    expect(dates.every((d) => d >= s.startDate)).toBe(true);
    expect(created(s, "2026-10-01").map((o) => o.period)).toEqual(["2026-12"]);
  });

  it("5. 31/01/2027 com dia 31 → 31/01, 28/02, 31/03 (último dia válido preservado)", () => {
    const s = schedule("MONTHLY", "2027-01-31", { dueDay: 31 });
    expect(firstDueDates(s)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
    ]);
  });

  it("6. anual com dia anterior ao do início → só no ano seguinte; 29/02 preservado", () => {
    const s = schedule("YEARLY", "2026-10-25", { dueDay: 5 });
    expect(skipsStartPeriod(s)).toBe(true);
    expect(firstDueDates(s, 2)).toEqual(["2027-10-05", "2028-10-05"]);
    expect(created(s, "2026-10-01")).toEqual([]); // 2027 está além de M+2
    const leap = schedule("YEARLY", "2028-02-29", { dueDay: 29 });
    expect(firstDueDates(leap, 5)).toEqual([
      "2028-02-29",
      "2029-02-28",
      "2030-02-28",
      "2031-02-28",
      "2032-02-29",
    ]);
  });

  it("7. semanal sem mudança: a própria data de início é o 1º vencimento", () => {
    const s = schedule("WEEKLY", "2026-10-25", { interval: 2 });
    expect(skipsStartPeriod(s)).toBe(false);
    expect(firstDueDates(s)).toEqual([
      "2026-10-25",
      "2026-11-08",
      "2026-11-22",
    ]);
    expect(created(s, "2026-10-01").map((o) => o.dueDate)).toEqual([
      "2026-10-25",
      "2026-11-08",
      "2026-11-22",
      "2026-12-06",
      "2026-12-20",
    ]);
  });

  it("8. início antigo + generateFrom atual: nenhum retroativo, período atual mantido", () => {
    const s = schedule("MONTHLY", "2025-01-25", { dueDay: 5 });
    const list = created(s, "2026-10-15");
    expect(list.map((o) => o.dueDate)).toEqual([
      "2026-10-05", // período atual (já vencido), como na F2
      "2026-11-05",
      "2026-12-05",
    ]);
    expect(list.every((o) => o.period >= "2026-10")).toBe(true);
  });

  it("início no mês atual depois do dia do vencimento: 1º no próximo período (não nasce vencido)", () => {
    const s = schedule("MONTHLY", "2026-10-20", { dueDay: 5 });
    expect(created(s, "2026-10-20").map((o) => o.dueDate)).toEqual([
      "2026-11-05",
      "2026-12-05",
    ]);
  });

  it("propriedade: em qualquer combinação, nenhum vencimento antes do início e o 1º é o primeiro termo válido da sequência", () => {
    const frequencies: RecurrenceFrequency[] = ["MONTHLY", "YEARLY", "WEEKLY"];
    for (const frequency of frequencies) {
      for (const interval of [1, 2, 3]) {
        for (const startDate of [
          "2026-01-31",
          "2026-02-28",
          "2026-10-01",
          "2026-10-15",
          "2026-10-25",
          "2028-02-29",
        ]) {
          for (const dueDay of frequency === "WEEKLY"
            ? [null]
            : [1, 5, 15, 25, 28, 29, 30, 31]) {
            const s = schedule(frequency, startDate, { interval, dueDay });
            const dates = occurrencesAfter(s, "2000-01-01", 6).map(
              (o) => o.dueDate,
            );
            expect(dates.every((d) => d >= startDate)).toBe(true);
            const raw = [0, 1, 2, 3, 4, 5, 6].map(
              (n) => occurrenceAt(s, n).dueDate,
            );
            expect(dates).toEqual(
              raw.filter((d) => d >= startDate).slice(0, 6),
            );
            for (const today of ["2026-09-15", "2026-10-20", "2027-03-01"]) {
              expect(
                created(s, today).every((o) => o.dueDate >= startDate),
              ).toBe(true);
            }
          }
        }
      }
    }
  });
});

describe("horizonte configurável (item 17)", () => {
  it("padrão de produção é M+2 (3 meses, contando o atual)", () => {
    expect(RECURRENCE_HORIZON_MONTHS).toBe(DEFAULT_RECURRENCE_HORIZON_MONTHS);
    expect(DEFAULT_RECURRENCE_HORIZON_MONTHS).toBe(2);
    expect(horizonWith("2026-10-08")).toBe("2026-12-31");
    expect(horizonWith("2026-12-31")).toBe("2027-02-28");
  });

  it("variável de ambiente aceita 0–12; vazio ou inválido cai no padrão", () => {
    expect(parseRecurrenceHorizon("3")).toBe(3);
    expect(parseRecurrenceHorizon("0")).toBe(0);
    expect(parseRecurrenceHorizon("12")).toBe(12);
    expect(parseRecurrenceHorizon(undefined)).toBe(2);
    expect(parseRecurrenceHorizon("")).toBe(2);
    expect(parseRecurrenceHorizon("13")).toBe(2);
    expect(parseRecurrenceHorizon("-1")).toBe(2);
    expect(parseRecurrenceHorizon("2.5")).toBe(2);
    expect(parseRecurrenceHorizon("abc")).toBe(2);
  });

  it("com M+2, uma sync em 08/10 lança só out–dez (nunca 2027)", () => {
    const s = schedule("MONTHLY", "2026-01-05");
    const periods = plannedWith(s, "2026-10-08", "2026-10-08").map(
      (o) => o.period,
    );
    expect(periods).toEqual(["2026-10", "2026-11", "2026-12"]);
  });
});

describe("horizonte de 12 meses (configuração máxima)", () => {
  const plannedWith = (
    s: RecurrenceSchedule,
    generateFrom: string,
    today: string,
  ) => plannedWithHorizon(s, generateFrom, today, 12);

  it("fim do horizonte = fim do mês atual + 12", () => {
    expect(horizonWith("2026-10-08", 12)).toBe("2027-10-31");
    expect(horizonWith("2026-12-31", 12)).toBe("2027-12-31");
  });

  it("pró-labore mensal: 13 meses seguidos, sem lacuna nem período repetido, valor fixo por regra", () => {
    const s = schedule("MONTHLY", "2026-01-05");
    const occurrences = plannedWith(s, "2026-10-08", "2026-10-08");
    const periods = occurrences.map((o) => o.period);
    expect(periods[0]).toBe("2026-10");
    expect(periods.at(-1)).toBe("2027-10");
    expect(periods).toHaveLength(13);
    expect(new Set(periods).size).toBe(periods.length);
    // Sem lacunas: cada período é o mês seguinte do anterior.
    for (let i = 1; i < periods.length; i += 1) {
      const [y0, m0] = periods[i - 1].split("-").map(Number);
      const [y1, m1] = periods[i].split("-").map(Number);
      expect(y1 * 12 + m1 - (y0 * 12 + m0)).toBe(1);
    }
  });

  it("para na data final antes do horizonte", () => {
    const s = schedule("MONTHLY", "2026-01-10", { endDate: "2027-03-31" });
    const periods = plannedWith(s, "2026-10-08", "2026-10-08").map(
      (o) => o.period,
    );
    expect(periods.at(-1)).toBe("2027-03");
    expect(periods).toHaveLength(6);
  });

  it("meses sem sincronizar são recuperados a partir de generateFrom (sem buraco)", () => {
    const s = schedule("MONTHLY", "2026-05-05");
    // Última geração em maio; sync só roda em outubro: junho–setembro voltam.
    const periods = plannedWith(s, "2026-05-05", "2026-10-08").map(
      (o) => o.period,
    );
    expect(periods.slice(0, 6)).toEqual([
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
    ]);
  });
});
