import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildCalendarMonth, shiftMonth } from "./DateCalendar";
import { BrDateInput } from "./BrDateInput";

describe("buildCalendarMonth", () => {
  it("novembro/2026 começa no domingo e tem 30 dias", () => {
    const cells = buildCalendarMonth(2026, 10);
    expect(cells[0]).toBe("2026-11-01");
    expect(cells.filter(Boolean)).toHaveLength(30);
    expect(cells.length % 7).toBe(0);
  });

  it("fevereiro/2028 (bissexto) tem 29 dias e espaços antes do dia 1", () => {
    const cells = buildCalendarMonth(2028, 1);
    // 01/02/2028 é terça → 2 espaços (domingo, segunda).
    expect(cells.slice(0, 3)).toEqual([null, null, "2028-02-01"]);
    expect(cells.filter(Boolean).at(-1)).toBe("2028-02-29");
  });
});

describe("shiftMonth", () => {
  it("vira o ano nos dois sentidos", () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month0: 0 });
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month0: 11 });
  });
});

describe("BrDateInput withCalendar", () => {
  it("mostra o botão de calendário sem mudar o valor exibido", () => {
    const html = renderToStaticMarkup(
      createElement(BrDateInput, {
        value: "2026-09-30",
        onChange: () => {},
        withCalendar: true,
      }),
    );
    expect(html).toContain('value="30/09/2026"');
    expect(html).toContain('aria-label="Abrir calendário"');
    expect(html).toContain('aria-expanded="false"');
  });

  it("sem withCalendar continua só o campo", () => {
    const html = renderToStaticMarkup(
      createElement(BrDateInput, { value: "", onChange: () => {} }),
    );
    expect(html).not.toContain("Abrir calendário");
  });
});
