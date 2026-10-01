/**
 * Helper central de datas (F1a). Todo instante aqui é EXPLÍCITO (ISO com Z)
 * — nenhum `new Date(y, m, d)` —, então o resultado não pode depender do
 * fuso do processo. A suíte roda com TZ=UTC (produção) e deve passar igual
 * em qualquer outro fuso.
 */
import { describe, expect, it } from "vitest";
import {
  addDaysToDateKey,
  addMonthsToDateKey,
  calendarCellDateKey,
  dateOnlyKey,
  dateOnlyRange,
  diffDaysBetweenDateKeys,
  endOfMonthDateKey,
  isoWeekKey,
  isPastDateOnly,
  readDateTyping,
  formatDateBR,
  formatDateTimeBR,
  formatInstantDateBR,
  formatLongDateBR,
  formatMonthYearBR,
  formatTimeBR,
  isValidDateKey,
  parseDateInput,
  parseDateTimeInput,
  saoPauloDateKey,
  saoPauloDateTimeToInstant,
  startOfDateOnlyDay,
  toDateOnlyInstant,
} from "./datas";

describe("formatDateBR — date-only", () => {
  it.each([
    ["2026-09-30", "30/09/2026"],
    ["2027-01-01", "01/01/2027"],
    ["2028-02-29", "29/02/2028"],
  ])("string %s → %s", (input, expected) => {
    expect(formatDateBR(input)).toBe(expected);
  });

  it("legado 00:00Z (new Date('YYYY-MM-DD') / meia-noite de servidor UTC) mantém o dia civil", () => {
    expect(formatDateBR(new Date("2026-10-01T00:00:00.000Z"))).toBe(
      "01/10/2026",
    );
    expect(formatDateBR("2026-10-01T00:00:00.000Z")).toBe("01/10/2026");
  });

  it("convenção nova 15:00Z (meio-dia de São Paulo) mantém o dia civil", () => {
    expect(formatDateBR(new Date("2026-10-01T15:00:00.000Z"))).toBe(
      "01/10/2026",
    );
    expect(formatDateBR("2026-10-01T15:00:00.000Z")).toBe("01/10/2026");
  });

  it("meia-noite de São Paulo (03:00Z) também mantém o dia civil", () => {
    expect(formatDateBR(new Date("2026-10-01T03:00:00.000Z"))).toBe(
      "01/10/2026",
    );
  });

  it("null/undefined/vazio → fallback", () => {
    expect(formatDateBR(null)).toBe("—");
    expect(formatDateBR(undefined)).toBe("—");
    expect(formatDateBR("")).toBe("—");
    expect(formatDateBR(null, "")).toBe("");
  });

  it("inválido → fallback (sem rollover de 31/02)", () => {
    expect(formatDateBR("abc")).toBe("—");
    expect(formatDateBR("2026-02-31")).toBe("—");
    expect(formatDateBR("2027-02-29")).toBe("—");
    expect(formatDateBR("30/09/2026")).toBe("—");
    expect(formatDateBR(new Date("invalido"))).toBe("—");
  });
});

describe("formatDateTimeBR — instante em São Paulo", () => {
  it("formato DD/MM/AAAA HH:mm, sem vírgula nem segundos", () => {
    expect(formatDateTimeBR("2026-09-30T17:30:45.000Z")).toBe(
      "30/09/2026 14:30",
    );
  });

  it("limite perto da meia-noite: 02:59Z ainda é o dia anterior em SP", () => {
    expect(formatDateTimeBR(new Date("2026-10-01T02:59:00.000Z"))).toBe(
      "30/09/2026 23:59",
    );
    expect(formatDateTimeBR(new Date("2026-10-01T03:00:00.000Z"))).toBe(
      "01/10/2026 00:00",
    );
  });

  it("virada do mês", () => {
    expect(formatDateTimeBR("2026-11-01T02:30:00Z")).toBe("31/10/2026 23:30");
    expect(formatDateTimeBR("2028-03-01T02:00:00Z")).toBe("29/02/2028 23:00");
  });

  it("virada do ano", () => {
    expect(formatDateTimeBR("2027-01-01T02:59:00Z")).toBe("31/12/2026 23:59");
    expect(formatDateTimeBR("2027-01-01T03:00:00Z")).toBe("01/01/2027 00:00");
  });

  it("texto sem fuso é hora de São Paulo (não a do servidor)", () => {
    expect(formatDateTimeBR("2026-09-30T14:30")).toBe("30/09/2026 14:30");
  });

  it("null/inválido → fallback", () => {
    expect(formatDateTimeBR(null)).toBe("—");
    expect(formatDateTimeBR("abc")).toBe("—");
    expect(formatDateTimeBR("2026-09-30")).toBe("—");
    expect(formatDateTimeBR(new Date("x"), "")).toBe("");
  });
});

describe("formatMonthYearBR", () => {
  it("competência em MM/AAAA", () => {
    expect(formatMonthYearBR({ year: 2026, month: 9 })).toBe("09/2026");
    expect(formatMonthYearBR("2026-09")).toBe("09/2026");
    expect(formatMonthYearBR("2026-09-30")).toBe("09/2026");
    expect(formatMonthYearBR(new Date("2026-10-01T00:00:00.000Z"))).toBe(
      "10/2026",
    );
  });

  it("inválido → fallback", () => {
    expect(formatMonthYearBR({ year: 2026, month: 13 })).toBe("—");
    expect(formatMonthYearBR("2026-13")).toBe("—");
    expect(formatMonthYearBR(null)).toBe("—");
  });
});

describe("parseDateInput — DD/MM/AAAA digitado", () => {
  it("válido → YYYY-MM-DD", () => {
    expect(parseDateInput("30/09/2026")).toBe("2026-09-30");
    expect(parseDateInput(" 01/01/2027 ")).toBe("2027-01-01");
  });

  it("ano bissexto: 29/02/2028 aceito, 29/02/2027 rejeitado", () => {
    expect(parseDateInput("29/02/2028")).toBe("2028-02-29");
    expect(parseDateInput("29/02/2027")).toBeNull();
  });

  it("rejeita rollover e texto inválido", () => {
    expect(parseDateInput("31/02/2026")).toBeNull();
    expect(parseDateInput("31/04/2026")).toBeNull();
    expect(parseDateInput("00/01/2026")).toBeNull();
    expect(parseDateInput("10/13/2026")).toBeNull();
    expect(parseDateInput("2026-09-30")).toBeNull();
    expect(parseDateInput("1/9/2026")).toBeNull();
    expect(parseDateInput("abc")).toBeNull();
    expect(parseDateInput("")).toBeNull();
  });
});

describe("toDateOnlyInstant — gravação de date-only", () => {
  it("dia civil → 12:00 de São Paulo (15:00Z)", () => {
    expect(toDateOnlyInstant("2026-09-30").toISOString()).toBe(
      "2026-09-30T15:00:00.000Z",
    );
    expect(toDateOnlyInstant("2028-02-29").toISOString()).toBe(
      "2028-02-29T15:00:00.000Z",
    );
  });

  it("re-ancora texto ISO e Date legado no meio-dia do MESMO dia", () => {
    expect(toDateOnlyInstant("2026-10-01T00:00:00.000Z").toISOString()).toBe(
      "2026-10-01T15:00:00.000Z",
    );
    expect(
      toDateOnlyInstant(new Date("2026-10-01T00:00:00.000Z")).toISOString(),
    ).toBe("2026-10-01T15:00:00.000Z");
  });

  it("inválido lança (nunca grava Invalid Date nem rola 31/02)", () => {
    expect(() => toDateOnlyInstant("2026-02-31")).toThrow(RangeError);
    expect(() => toDateOnlyInstant("30/09/2026")).toThrow(RangeError);
    expect(() => toDateOnlyInstant("")).toThrow(RangeError);
  });

  it("ida e volta: gravar e exibir devolve o mesmo dia", () => {
    for (const key of [
      "2026-01-01",
      "2026-09-30",
      "2026-12-31",
      "2028-02-29",
    ]) {
      expect(dateOnlyKey(toDateOnlyInstant(key))).toBe(key);
    }
  });
});

describe("saoPauloDateTimeToInstant / parseDateTimeInput", () => {
  it("30/09/2026 14:30 em São Paulo → 2026-09-30T17:30:00Z", () => {
    expect(saoPauloDateTimeToInstant("2026-09-30", "14:30").toISOString()).toBe(
      "2026-09-30T17:30:00.000Z",
    );
  });

  it("23:30 de SP já é o dia seguinte em UTC", () => {
    expect(saoPauloDateTimeToInstant("2026-09-30", "23:30").toISOString()).toBe(
      "2026-10-01T02:30:00.000Z",
    );
  });

  it("usa a tabela de fusos: horário de verão antigo (dez/2018, −02:00)", () => {
    expect(saoPauloDateTimeToInstant("2018-12-10", "14:30").toISOString()).toBe(
      "2018-12-10T16:30:00.000Z",
    );
  });

  it("datetime-local (sem fuso) é hora de São Paulo", () => {
    expect(parseDateTimeInput("2026-09-30T14:30")?.toISOString()).toBe(
      "2026-09-30T17:30:00.000Z",
    );
    expect(parseDateTimeInput("2026-09-30T14:30:15")?.toISOString()).toBe(
      "2026-09-30T17:30:15.000Z",
    );
  });

  it("texto com fuso explícito é o próprio instante", () => {
    expect(parseDateTimeInput("2026-09-30T17:30:00.000Z")?.toISOString()).toBe(
      "2026-09-30T17:30:00.000Z",
    );
    expect(parseDateTimeInput("2026-09-30T14:30:00-03:00")?.toISOString()).toBe(
      "2026-09-30T17:30:00.000Z",
    );
  });

  it("rejeita data inexistente, hora fora do relógio e texto solto", () => {
    expect(parseDateTimeInput("2026-02-31T10:00")).toBeNull();
    expect(parseDateTimeInput("2026-09-30T24:00")).toBeNull();
    expect(parseDateTimeInput("2026-09-30T14:60")).toBeNull();
    expect(parseDateTimeInput("2026-09-30")).toBeNull();
    expect(parseDateTimeInput("30/09/2026 14:30")).toBeNull();
    expect(() => saoPauloDateTimeToInstant("2026-02-31", "10:00")).toThrow(
      RangeError,
    );
    expect(() => saoPauloDateTimeToInstant("2026-09-30", "7h")).toThrow(
      RangeError,
    );
  });

  it("ida e volta: gravar 14:30 e exibir devolve 14:30", () => {
    const instant = parseDateTimeInput("2026-09-30T14:30");
    expect(formatDateTimeBR(instant)).toBe("30/09/2026 14:30");
  });
});

describe("dia civil de hoje e limites de coluna date-only", () => {
  it("saoPauloDateKey: 21:30 de SP ainda é o mesmo dia (UTC já virou)", () => {
    expect(saoPauloDateKey(new Date("2026-10-01T00:30:00.000Z"))).toBe(
      "2026-09-30",
    );
    expect(saoPauloDateKey(new Date("2026-10-01T03:00:00.000Z"))).toBe(
      "2026-10-01",
    );
  });

  it("startOfDateOnlyDay: meia-noite UTC do dia (comparação com as três convenções)", () => {
    const start = startOfDateOnlyDay("2026-09-30");
    expect(start.toISOString()).toBe("2026-09-30T00:00:00.000Z");
    // Nada gravado para 30/09 fica antes do limite; 29/09 fica.
    for (const stored of [
      "2026-09-30T00:00:00.000Z",
      "2026-09-30T03:00:00.000Z",
      "2026-09-30T15:00:00.000Z",
    ]) {
      expect(new Date(stored).getTime()).toBeGreaterThanOrEqual(
        start.getTime(),
      );
    }
    expect(new Date("2026-09-29T15:00:00.000Z").getTime()).toBeLessThan(
      start.getTime(),
    );
    expect(() => startOfDateOnlyDay("2026-02-31")).toThrow(RangeError);
  });
});

describe("addMonthsToDateKey — sem deriva do dia-base", () => {
  it("31/01 → 28/02 → 31/03 → 30/04 (sempre a partir do dia original)", () => {
    expect(
      [0, 1, 2, 3].map((months) => addMonthsToDateKey("2027-01-31", months)),
    ).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });

  it("fevereiro bissexto e virada de ano", () => {
    expect(addMonthsToDateKey("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonthsToDateKey("2026-11-15", 3)).toBe("2027-02-15");
    expect(addMonthsToDateKey("2026-01-15", -1)).toBe("2025-12-15");
  });

  it("isValidDateKey", () => {
    expect(isValidDateKey("2028-02-29")).toBe(true);
    expect(isValidDateKey("2027-02-29")).toBe(false);
    expect(isValidDateKey("2026-9-30")).toBe(false);
    expect(isValidDateKey(null)).toBe(false);
  });

  it("addDaysToDateKey: virada de mês, de ano e bissexto", () => {
    expect(addDaysToDateKey("2026-09-30", 1)).toBe("2026-10-01");
    expect(addDaysToDateKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToDateKey("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDaysToDateKey("2026-10-01", -1)).toBe("2026-09-30");
  });
});

describe("helpers de calendário da recorrência (F2)", () => {
  it("diffDaysBetweenDateKeys: corridos, com bissexto e sinal", () => {
    expect(diffDaysBetweenDateKeys("2026-09-30", "2026-10-01")).toBe(1);
    expect(diffDaysBetweenDateKeys("2028-02-28", "2028-03-01")).toBe(2);
    expect(diffDaysBetweenDateKeys("2027-02-28", "2027-03-01")).toBe(1);
    expect(diffDaysBetweenDateKeys("2026-10-01", "2026-09-30")).toBe(-1);
    expect(diffDaysBetweenDateKeys("2026-01-01", "2027-01-01")).toBe(365);
  });

  it("endOfMonthDateKey: 28/29/30/31", () => {
    expect(endOfMonthDateKey("2027-02-10")).toBe("2027-02-28");
    expect(endOfMonthDateKey("2028-02-01")).toBe("2028-02-29");
    expect(endOfMonthDateKey("2026-09-30")).toBe("2026-09-30");
    expect(endOfMonthDateKey("2026-12-01")).toBe("2026-12-31");
    expect(() => endOfMonthDateKey("2026-02-31")).toThrow(RangeError);
  });

  it.each([
    ["2026-09-28", "2026-W40"], // segunda
    ["2026-10-04", "2026-W40"], // domingo da mesma semana
    ["2026-12-31", "2026-W53"], // 2026 tem 53 semanas ISO
    ["2027-01-01", "2026-W53"], // sexta: ainda o ano-semana 2026
    ["2027-01-03", "2026-W53"], // domingo
    ["2027-01-04", "2027-W01"], // segunda: nova semana 1
    ["2024-12-30", "2025-W01"], // ano-semana à frente do ano civil
    ["2021-01-03", "2020-W53"],
    ["2028-02-29", "2028-W09"],
  ])("isoWeekKey(%s) = %s", (dateKey, expected) => {
    expect(isoWeekKey(dateKey)).toBe(expected);
  });
});

describe("formatInstantDateBR — data de um instante (uso correto x incorreto)", () => {
  const cadastro2230 = "2026-10-01T01:30:00.000Z"; // 30/09/2026 22:30 em SP

  it("data do instante no dia civil de São Paulo", () => {
    expect(formatInstantDateBR(cadastro2230)).toBe("30/09/2026");
    expect(formatInstantDateBR(new Date("2026-10-01T03:00:00.000Z"))).toBe(
      "01/10/2026",
    );
    expect(formatInstantDateBR(null)).toBe("—");
  });

  it("dia civil puro ('YYYY-MM-DD') é aceito como a própria data", () => {
    expect(formatInstantDateBR("2024-01-20")).toBe("20/01/2024");
  });

  it("calendarCellDateKey: célula local do calendário vira o próprio dia", () => {
    // `new Date(2026, 8, 30)` é a célula "30/09" em QUALQUER fuso.
    expect(calendarCellDateKey(new Date(2026, 8, 30))).toBe("2026-09-30");
    expect(calendarCellDateKey(new Date(2028, 1, 29))).toBe("2028-02-29");
  });

  it("formatDateBR num instante é USO INCORRETO: pega o dia UTC (01/10)", () => {
    // Documenta por que timestamp nunca passa por formatDateBR.
    expect(formatDateBR(cadastro2230)).toBe("01/10/2026");
    expect(formatInstantDateBR(cadastro2230)).toBe("30/09/2026");
  });

  it("nenhum formato americano (MM/DD/AAAA) em data, data-hora ou mês/ano", () => {
    const outputs = [
      formatDateBR("2026-09-30"),
      formatInstantDateBR("2026-09-30T17:30:00Z"),
      formatDateTimeBR("2026-09-30T17:30:00Z"),
      formatMonthYearBR("2026-09"),
    ];
    expect(outputs).toEqual([
      "30/09/2026",
      "30/09/2026",
      "30/09/2026 14:30",
      "09/2026",
    ]);
    for (const text of outputs) expect(text).not.toContain("09/30");
  });
});

describe("formatTimeBR / formatLongDateBR", () => {
  it("hora de São Paulo em 24 h", () => {
    expect(formatTimeBR("2026-09-30T17:30:00.000Z")).toBe("14:30");
    expect(formatTimeBR("2026-10-01T02:59:00.000Z")).toBe("23:59");
    expect(formatTimeBR(null)).toBe("—");
  });

  it("por extenso (narrativo) preserva o dia civil — inclusive legado 00:00Z", () => {
    expect(formatLongDateBR("2026-09-30")).toBe(
      "quarta-feira, 30 de setembro de 2026",
    );
    expect(formatLongDateBR(new Date("2026-10-01T00:00:00.000Z"))).toBe(
      "quinta-feira, 1 de outubro de 2026",
    );
    expect(formatLongDateBR("2026-09-30", { year: false })).toBe(
      "quarta-feira, 30 de setembro",
    );
    expect(formatLongDateBR("lixo")).toBe("—");
  });
});

describe("dateOnlyRange — filtro de período de coluna date-only", () => {
  const outubro = dateOnlyRange("2026-10-01", "2026-10-31");
  const dentro = (iso: string, range: { gte?: Date; lt?: Date }) => {
    const t = new Date(iso).getTime();
    return (
      (!range.gte || t >= range.gte.getTime()) &&
      (!range.lt || t < range.lt.getTime())
    );
  };

  it("limites em meia-noite UTC, fim exclusivo no dia seguinte", () => {
    expect(outubro.gte?.toISOString()).toBe("2026-10-01T00:00:00.000Z");
    expect(outubro.lt?.toISOString()).toBe("2026-11-01T00:00:00.000Z");
  });

  it("01/10 em TODAS as convenções gravadas pertence a outubro, nunca a setembro", () => {
    const setembro = dateOnlyRange("2026-09-01", "2026-09-30");
    for (const stored of [
      "2026-10-01T00:00:00.000Z", // legado servidor UTC
      "2026-10-01T03:00:00.000Z", // meia-noite de SP
      "2026-10-01T12:00:00.000Z", // seed de demonstração
      "2026-10-01T15:00:00.000Z", // atual (meio-dia de SP)
    ]) {
      expect(dentro(stored, outubro), stored).toBe(true);
      expect(dentro(stored, setembro), stored).toBe(false);
    }
  });

  it("31/10 em todas as convenções fica em outubro", () => {
    for (const stored of [
      "2026-10-31T00:00:00.000Z",
      "2026-10-31T03:00:00.000Z",
      "2026-10-31T15:00:00.000Z",
    ]) {
      expect(dentro(stored, outubro), stored).toBe(true);
    }
  });

  it("limite aberto e datas inválidas ficam de fora do filtro", () => {
    expect(dateOnlyRange("2026-10-01")).toEqual({
      gte: new Date("2026-10-01T00:00:00.000Z"),
    });
    expect(dateOnlyRange(undefined, "2026-10-31")).toEqual({
      lt: new Date("2026-11-01T00:00:00.000Z"),
    });
    expect(dateOnlyRange("2026-02-31", "lixo")).toEqual({});
    expect(dateOnlyRange()).toEqual({});
  });
});

describe("isPastDateOnly — vencimento de dia civil", () => {
  const as22h = new Date("2026-10-01T01:00:00.000Z"); // 30/09/2026 22:00 em SP

  it("30/09 22:00 em SP: vencimento 30/09 NÃO está vencido; 29/09 está", () => {
    expect(isPastDateOnly("2026-09-30T15:00:00.000Z", as22h)).toBe(false);
    expect(isPastDateOnly(new Date("2026-09-30T00:00:00.000Z"), as22h)).toBe(
      false,
    );
    expect(isPastDateOnly("2026-09-29T15:00:00.000Z", as22h)).toBe(true);
  });

  it("ao meio-dia do próprio vencimento não está vencido", () => {
    const meioDia = new Date("2026-09-30T15:00:00.000Z");
    expect(isPastDateOnly("2026-09-30", meioDia)).toBe(false);
  });

  it("sem data → false", () => {
    expect(isPastDateOnly(null, as22h)).toBe(false);
    expect(isPastDateOnly("lixo", as22h)).toBe(false);
  });
});

describe("readDateTyping — digitação/colagem DD/MM/AAAA", () => {
  it("máscara e estados", () => {
    expect(readDateTyping("")).toEqual({ text: "", value: "", state: "empty" });
    expect(readDateTyping("3009")).toEqual({
      text: "30/09",
      value: "",
      state: "incomplete",
    });
    expect(readDateTyping("30092026")).toEqual({
      text: "30/09/2026",
      value: "2026-09-30",
      state: "valid",
    });
    expect(readDateTyping("31/02/2026")).toEqual({
      text: "31/02/2026",
      value: "",
      state: "invalid",
    });
  });

  it("ignora letras e excesso de dígitos; aceita o formato técnico colado", () => {
    expect(readDateTyping("30a09b2026c").text).toBe("30/09/2026");
    expect(readDateTyping("300920261234").text).toBe("30/09/2026");
    expect(readDateTyping("2026-09-30")).toEqual({
      text: "30/09/2026",
      value: "2026-09-30",
      state: "valid",
    });
    expect(readDateTyping("2027-02-29").state).toBe("invalid");
  });
});
