/**
 * Google Agenda — corpo dos eventos (PATCH/insert) e cache do access token.
 * Sem rede: `fetch` e o armazenamento de Settings são simulados. TZ=UTC.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const settings: Record<string, string> = {};
vi.mock("./settings", () => ({
  getSettings: vi.fn(async (keys: string[]) =>
    Object.fromEntries(keys.map((k) => [k, settings[k] ?? ""])),
  ),
  setSetting: vi.fn(async (key: string, value: string) => {
    settings[key] = value;
  }),
}));
vi.mock("./crypto", () => ({
  encryptSecret: (v: string) => `enc:${v}`,
  decryptSecret: (v: string) => v.replace(/^enc:/, ""),
}));

import {
  GOOGLE_KEYS,
  GOOGLE_REVOKED_MESSAGE,
  buildEventBody,
  readUpcomingGoogleEvents,
  resetGoogleTokenCache,
  upsertCalendarEvent,
} from "./google";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("buildEventBody", () => {
  const start = new Date("2026-11-10T13:00:00.000Z"); // 10:00 em SP

  it("insert não manda campos vazios", () => {
    const body = buildEventBody({ summary: "X", start }, "insert");
    expect(body).not.toHaveProperty("status");
    expect(JSON.parse(JSON.stringify(body))).toEqual({
      summary: "X",
      start: { dateTime: start.toISOString(), timeZone: "America/Sao_Paulo" },
      end: {
        dateTime: "2026-11-10T14:00:00.000Z",
        timeZone: "America/Sao_Paulo",
      },
    });
  });

  it("patch limpa descrição/local apagados e o tipo de data oposto", () => {
    const body = JSON.parse(
      JSON.stringify(buildEventBody({ summary: "X", start }, "patch")),
    );
    expect(body.description).toBeNull();
    expect(body.location).toBeNull();
    expect(body.start.date).toBeNull();
    expect(body.status).toBe("confirmed");
  });

  it("patch de dia inteiro zera o dateTime antigo", () => {
    const body = JSON.parse(
      JSON.stringify(
        buildEventBody({ summary: "X", start, allDay: true }, "patch"),
      ),
    );
    expect(body.start).toEqual({
      date: "2026-11-10",
      dateTime: null,
      timeZone: null,
    });
    expect(body.end.date).toBe("2026-11-11");
  });

  it("dia inteiro de vários dias: fim inclusivo vira end.date exclusivo", () => {
    const body = buildEventBody({
      summary: "Prazo",
      start,
      end: new Date("2026-11-12T15:00:00.000Z"),
      allDay: true,
    });
    expect(body.start.date).toBe("2026-11-10");
    expect(body.end.date).toBe("2026-11-13");
  });

  it("fim anterior ao início cai no padrão de 1h", () => {
    const body = buildEventBody({
      summary: "X",
      start,
      end: new Date("2026-11-10T12:00:00.000Z"),
    });
    expect(body.end.dateTime).toBe("2026-11-10T14:00:00.000Z");
  });
});

describe("access token", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    resetGoogleTokenCache();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    Object.assign(settings, {
      [GOOGLE_KEYS.clientId]: "cid",
      [GOOGLE_KEYS.clientSecret]: "enc:secret",
      [GOOGLE_KEYS.refreshToken]: "enc:refresh",
      [GOOGLE_KEYS.calendarId]: "primary",
      [GOOGLE_KEYS.lastSyncError]: "",
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reaproveita o token entre chamadas (um só pedido ao endpoint de token)", async () => {
    fetchMock.mockImplementation(async (url) =>
      String(url).includes("oauth2")
        ? json({ access_token: "tok", expires_in: 3600 })
        : json({ id: "ev1" }),
    );
    await upsertCalendarEvent({ summary: "a", start: new Date() });
    await upsertCalendarEvent({ summary: "b", start: new Date() });
    const tokenCalls = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes("oauth2"),
    );
    expect(tokenCalls).toHaveLength(1);
  });

  it("refresh token revogado (invalid_grant) fica registrado para a tela", async () => {
    fetchMock.mockResolvedValue(json({ error: "invalid_grant" }, 400));
    const read = await readUpcomingGoogleEvents();
    expect(read).toEqual({ events: [], complete: false });
    expect(settings[GOOGLE_KEYS.lastSyncError]).toBe(GOOGLE_REVOKED_MESSAGE);
  });

  it("leitura em uma página só é completa; erro HTTP não é", async () => {
    fetchMock.mockImplementation(async (url) =>
      String(url).includes("oauth2")
        ? json({ access_token: "tok", expires_in: 3600 })
        : json({
            items: [{ id: "g1", summary: "A", start: { date: "2026-11-20" } }],
          }),
    );
    const ok = await readUpcomingGoogleEvents();
    expect(ok.complete).toBe(true);
    expect(ok.events.map((e) => e.id)).toEqual(["g1"]);

    fetchMock.mockImplementation(async (url) =>
      String(url).includes("oauth2")
        ? json({ access_token: "tok", expires_in: 3600 })
        : json({}, 500),
    );
    expect((await readUpcomingGoogleEvents()).complete).toBe(false);
  });

  it("agenda trocada: apaga o evento da agenda antiga e cria na atual", async () => {
    fetchMock.mockImplementation(async (url, init) => {
      if (String(url).includes("oauth2")) {
        return json({ access_token: "tok", expires_in: 3600 });
      }
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      return json({ id: "novo" });
    });
    const id = await upsertCalendarEvent(
      { summary: "x", start: new Date() },
      "antigo",
      "agenda-antiga@group.calendar.google.com",
    );
    expect(id).toBe("novo");
    const calls = fetchMock.mock.calls
      .filter(([u]) => !String(u).includes("oauth2"))
      .map(([u, init]) => `${init?.method} ${decodeURIComponent(String(u))}`);
    expect(calls[0]).toContain(
      "DELETE https://www.googleapis.com/calendar/v3/calendars/agenda-antiga@group.calendar.google.com/events/antigo",
    );
    expect(calls[1]).toBe(
      "POST https://www.googleapis.com/calendar/v3/calendars/primary/events",
    );
  });
});
