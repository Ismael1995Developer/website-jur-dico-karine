import { beforeEach, describe, expect, it, vi } from "vitest";

const readUpcoming = vi.hoisted(() =>
  vi.fn(async () => ({ events: [], complete: true })),
);
vi.mock("@/lib/integracoes/google", () => ({
  readUpcomingGoogleEvents: readUpcoming,
  getGoogleStatus: vi.fn(async () => ({ calendarId: "primary" })),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { agendaEvent: { findMany: vi.fn(async () => []) } },
}));

import {
  refreshGoogleShadowsIfStale,
  resetGooglePullState,
} from "./google-pull";

describe("refreshGoogleShadowsIfStale", () => {
  beforeEach(() => {
    resetGooglePullState();
    readUpcoming.mockClear();
  });

  it("lê o Google uma vez e respeita o intervalo mínimo", async () => {
    await refreshGoogleShadowsIfStale({ maxAgeMs: 60_000 });
    await refreshGoogleShadowsIfStale({ maxAgeMs: 60_000 });
    expect(readUpcoming).toHaveBeenCalledTimes(1);
  });

  it("chamadas simultâneas compartilham a mesma leitura", async () => {
    await Promise.all([
      refreshGoogleShadowsIfStale(),
      refreshGoogleShadowsIfStale(),
    ]);
    expect(readUpcoming).toHaveBeenCalledTimes(1);
  });

  it("não segura quem chamou quando o Google demora", async () => {
    readUpcoming.mockImplementationOnce(
      () =>
        new Promise((r) =>
          setTimeout(() => r({ events: [], complete: true }), 200),
        ),
    );
    const finished = await refreshGoogleShadowsIfStale({ timeoutMs: 10 });
    expect(finished).toBe(false);
  });
});
