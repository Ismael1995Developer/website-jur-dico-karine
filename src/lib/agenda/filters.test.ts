import { describe, it, expect } from "vitest";
import {
  EMPTY_FILTERS,
  categoryOf,
  matchesFilters,
  countActiveFilters,
  isLateItem,
  agendaItemDayKey,
} from "./filters";
import type { AgendaItem } from "./repository";

function makeAgendaEvent(
  overrides: Partial<Extract<AgendaItem, { kind: "agenda_event" }>> = {},
): AgendaItem {
  return {
    kind: "agenda_event",
    id: 1,
    date: "2026-08-10T14:00:00.000Z",
    title: "Reunião com cliente",
    status: "A_FAZER",
    processId: null,
    processNumber: null,
    clientId: null,
    clientName: null,
    location: null,
    description: "pauta interna",
    allDay: false,
    endDate: null,
    category: "REUNIAO",
    categorySource: "MANUAL",
    origin: "INTERNO",
    priority: "normal",
    responsibleId: 5,
    responsibleName: "Fulano",
    modality: null,
    meetLink: null,
    htmlLink: null,
    hasReminder: false,
    ...overrides,
  };
}

describe("categoryOf", () => {
  it("deriva a categoria de prazo/audiência/agendamento pelo kind", () => {
    expect(
      categoryOf({ kind: "prazo", status: "no_prazo" } as AgendaItem),
    ).toBe("PRAZO");
    expect(
      categoryOf({ kind: "audiencia", status: "agendada" } as AgendaItem),
    ).toBe("AUDIENCIA");
    expect(
      categoryOf({ kind: "agendamento", status: "NOVO" } as AgendaItem),
    ).toBe("AGENDAMENTO");
  });

  it("usa o campo category em agenda_event", () => {
    expect(categoryOf(makeAgendaEvent({ category: "PERICIA" }))).toBe(
      "PERICIA",
    );
  });
});

describe("matchesFilters", () => {
  it("sem filtros, tudo passa", () => {
    expect(matchesFilters(makeAgendaEvent(), EMPTY_FILTERS, null)).toBe(true);
  });

  it("busca por texto no título", () => {
    const f = { ...EMPTY_FILTERS, q: "cliente" };
    expect(matchesFilters(makeAgendaEvent(), f, null)).toBe(true);
    expect(
      matchesFilters(makeAgendaEvent({ title: "Outra coisa" }), f, null),
    ).toBe(false);
  });

  it("filtra por categoria", () => {
    const f = { ...EMPTY_FILTERS, category: "PERICIA" };
    expect(matchesFilters(makeAgendaEvent(), f, null)).toBe(false);
    expect(
      matchesFilters(makeAgendaEvent({ category: "PERICIA" }), f, null),
    ).toBe(true);
  });

  it("'meus itens' compara com o usuário logado", () => {
    const f = { ...EMPTY_FILTERS, onlyMine: true };
    expect(matchesFilters(makeAgendaEvent({ responsibleId: 5 }), f, 5)).toBe(
      true,
    );
    expect(matchesFilters(makeAgendaEvent({ responsibleId: 5 }), f, 9)).toBe(
      false,
    );
  });

  it("filtra por período (from/to)", () => {
    const f = { ...EMPTY_FILTERS, from: "2026-08-11" };
    expect(matchesFilters(makeAgendaEvent(), f, null)).toBe(false);
    const f2 = { ...EMPTY_FILTERS, from: "2026-08-01", to: "2026-08-31" };
    expect(matchesFilters(makeAgendaEvent(), f2, null)).toBe(true);
  });

  it("usa a data civil de São Paulo em eventos noturnos em UTC", () => {
    const event = makeAgendaEvent({ date: "2026-08-11T01:30:00.000Z" });
    const filters = {
      ...EMPTY_FILTERS,
      from: "2026-08-10",
      to: "2026-08-10",
    };
    expect(matchesFilters(event, filters, null)).toBe(true);
  });

  it("filtra por lembrete (com/sem)", () => {
    const withReminder = makeAgendaEvent({ hasReminder: true });
    expect(
      matchesFilters(withReminder, { ...EMPTY_FILTERS, reminder: "com" }, null),
    ).toBe(true);
    expect(
      matchesFilters(withReminder, { ...EMPTY_FILTERS, reminder: "sem" }, null),
    ).toBe(false);
  });
});

describe("countActiveFilters", () => {
  it("conta 0 quando vazio", () => {
    expect(countActiveFilters(EMPTY_FILTERS)).toBe(0);
  });

  it("conta cada filtro ativo", () => {
    expect(
      countActiveFilters({
        ...EMPTY_FILTERS,
        q: "x",
        onlyMine: true,
        category: "PRAZO",
      }),
    ).toBe(3);
  });
});

describe("isLateItem", () => {
  const now = new Date("2026-08-10T12:00:00.000Z");

  it("item pendente com data no passado está atrasado", () => {
    expect(
      isLateItem(
        makeAgendaEvent({
          date: "2026-08-09T12:00:00.000Z",
          status: "A_FAZER",
        }),
        now,
      ),
    ).toBe(true);
  });

  it("item concluído nunca está atrasado", () => {
    expect(
      isLateItem(
        makeAgendaEvent({
          date: "2026-08-09T12:00:00.000Z",
          status: "CONCLUIDO",
        }),
        now,
      ),
    ).toBe(false);
  });
});

describe("isLateItem — prazo e dia inteiro são dia civil em São Paulo", () => {
  const as22h = new Date("2026-10-01T01:00:00.000Z"); // 30/09/2026 22:00 SP
  const prazo = (date: string) =>
    ({ kind: "prazo", status: "no_prazo", date, allDay: true }) as AgendaItem;

  it("prazo de 30/09 não está atrasado às 22:00 de 30/09; o de 29/09 está", () => {
    expect(isLateItem(prazo("2026-09-30T15:00:00.000Z"), as22h)).toBe(false);
    expect(isLateItem(prazo("2026-09-29T15:00:00.000Z"), as22h)).toBe(true);
  });

  it("prazo não atrasa ao meio-dia do próprio dia", () => {
    const meioDiaEMeia = new Date("2026-09-30T15:30:00.000Z");
    expect(isLateItem(prazo("2026-09-30T15:00:00.000Z"), meioDiaEMeia)).toBe(
      false,
    );
  });

  it("evento de dia inteiro (inclusive 'YYYY-MM-DD' do Google) segue o dia civil", () => {
    expect(
      isLateItem(
        makeAgendaEvent({ date: "2026-09-30T15:00:00.000Z", allDay: true }),
        as22h,
      ),
    ).toBe(false);
    expect(
      isLateItem(makeAgendaEvent({ date: "2026-09-30", allDay: true }), as22h),
    ).toBe(false);
  });

  it("agendaItemDayKey: dia civil (date-only) ou dia de SP do instante", () => {
    // Evento às 22:30 de SP (01/10 01:30Z) cai em 30/09, não em 01/10.
    expect(
      agendaItemDayKey(
        makeAgendaEvent({ date: "2026-10-01T01:30:00.000Z", allDay: false }),
      ),
    ).toBe("2026-09-30");
    // Prazo legado gravado à 00:00Z cai no próprio dia.
    expect(agendaItemDayKey(prazo("2026-10-01T00:00:00.000Z"))).toBe(
      "2026-10-01",
    );
    expect(
      agendaItemDayKey(makeAgendaEvent({ date: "2026-09-30", allDay: true })),
    ).toBe("2026-09-30");
  });

  it("evento com hora continua sendo instante: 14:00 de SP já passou às 22:00", () => {
    expect(
      isLateItem(
        makeAgendaEvent({ date: "2026-09-30T17:00:00.000Z", allDay: false }),
        as22h,
      ),
    ).toBe(true);
  });
});
