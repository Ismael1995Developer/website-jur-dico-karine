import { describe, it, expect } from "vitest";
import {
  SHADOW_REMOVED_STATUS,
  googleShadowEnd,
  parseGoogleDate,
  resolveShadowCategory,
  shadowNeedsUpdate,
  type ExistingShadow,
} from "./google-shadow";

describe("parseGoogleDate — bug real de produção (evento de dia inteiro chegava um dia antes)", () => {
  it('evento de dia inteiro ("YYYY-MM-DD", sem hora) ancora ao meio-dia em São Paulo, não meia-noite UTC', () => {
    // `new Date("2026-08-18")` puro é 2026-08-18T00:00:00.000Z — meia-noite
    // UTC, que em UTC-3 (Brasil) já é 17/08 21h. Lido de volta com getters
    // locais (como faz `AgendaView.dayKey`), o evento caía no dia 17 — um
    // antes do que estava marcado no Google Agenda. Ancorado ao meio-dia
    // (-03:00 explícito), o instante fica bem longe de qualquer fronteira
    // de dia nos dois sentidos.
    expect(parseGoogleDate("2026-08-18").toISOString()).toBe(
      "2026-08-18T15:00:00.000Z",
    );
  });

  it("evento com hora (dateTime, já traz timezone) é interpretado como veio, sem reancorar", () => {
    expect(parseGoogleDate("2026-08-18T14:00:00-03:00").toISOString()).toBe(
      "2026-08-18T17:00:00.000Z",
    );
  });

  it("virada de ano continua no dia certo (31/12 não escorrega pra 30/12)", () => {
    expect(parseGoogleDate("2026-12-31").toISOString()).toBe(
      "2026-12-31T15:00:00.000Z",
    );
  });
});

describe("resolveShadowCategory", () => {
  it("classifica automaticamente quando não há sombra existente", () => {
    const r = resolveShadowCategory(
      { title: "Audiência de instrução", description: null },
      undefined,
    );
    expect(r).toEqual({ category: "AUDIENCIA", categorySource: "AUTO" });
  });

  it("reclassifica no resync enquanto a categoria for AUTO", () => {
    const existing: ExistingShadow = {
      id: 1,
      googleEventId: "abc",
      category: "OUTRO",
      categorySource: "AUTO",
    };
    // Título mudou no Google e agora bate com outra regra — deve atualizar.
    const r = resolveShadowCategory(
      { title: "Reunião com o cliente (Zoom)", description: null },
      existing,
    );
    expect(r).toEqual({ category: "REUNIAO", categorySource: "AUTO" });
  });

  it("preserva a categoria manual mesmo que o título mude no Google", () => {
    const existing: ExistingShadow = {
      id: 1,
      googleEventId: "abc",
      category: "PERICIA",
      categorySource: "MANUAL",
    };
    const r = resolveShadowCategory(
      { title: "Reunião de alinhamento", description: null },
      existing,
    );
    expect(r).toEqual({ category: "PERICIA", categorySource: "MANUAL" });
  });
});

describe("googleShadowEnd — fim exclusivo do Google em evento de dia inteiro", () => {
  it("evento de um dia só (end = dia seguinte) fica sem fim", () => {
    expect(
      googleShadowEnd({ start: "2026-11-18", end: "2026-11-19", allDay: true }),
    ).toBeNull();
  });

  it("evento de 18 a 20 termina no dia 20 (não no 21)", () => {
    expect(
      googleShadowEnd({
        start: "2026-11-18",
        end: "2026-11-21",
        allDay: true,
      })?.toISOString(),
    ).toBe("2026-11-20T15:00:00.000Z");
  });

  it("evento com hora mantém o fim como veio", () => {
    expect(
      googleShadowEnd({
        start: "2026-11-18T10:00:00-03:00",
        end: "2026-11-18T11:00:00-03:00",
        allDay: false,
      })?.toISOString(),
    ).toBe("2026-11-18T14:00:00.000Z");
  });
});

describe("shadowNeedsUpdate — não regrava sombra sem mudança", () => {
  const event = {
    id: "g1",
    title: "Almoço com cliente",
    start: "2026-11-18T12:00:00-03:00",
    end: "2026-11-18T13:00:00-03:00",
    allDay: false,
    location: null,
    description: null,
    meetLink: null,
    eventType: null,
    htmlLink: null,
    organizerEmail: null,
  };
  const synced = {
    id: 1,
    googleEventId: "g1",
    categorySource: "MANUAL",
    category: "REUNIAO",
    title: "Almoço com cliente",
    description: null,
    start: new Date("2026-11-18T15:00:00.000Z"),
    end: new Date("2026-11-18T16:00:00.000Z"),
    allDay: false,
    location: null,
    modality: null,
    googleCalendarId: "primary",
    status: "A_FAZER",
    syncStatus: "OK",
  };

  it("igual ao Google → não precisa gravar", () => {
    expect(shadowNeedsUpdate(event, "primary", synced)).toBe(false);
  });

  it("horário mudou no Google → grava", () => {
    expect(
      shadowNeedsUpdate(
        { ...event, start: "2026-11-18T14:00:00-03:00" },
        "primary",
        synced,
      ),
    ).toBe(true);
  });

  it("sombra marcada como apagada que voltou ao Google → grava (restaura)", () => {
    expect(
      shadowNeedsUpdate(event, "primary", {
        ...synced,
        syncStatus: SHADOW_REMOVED_STATUS,
      }),
    ).toBe(true);
  });
});
