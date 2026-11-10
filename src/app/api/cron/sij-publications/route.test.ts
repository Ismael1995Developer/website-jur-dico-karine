import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Rota de cron da importação SIJ. O núcleo (sync) é testado contra
 * PostgreSQL em src/lib/publicacoes/sync.integration.test.ts. */

vi.mock("@/lib/prisma", () => ({ prisma: { tag: "prisma-global" } }));
const syncMock = vi.hoisted(() => ({ syncSijPublications: vi.fn() }));
vi.mock("@/lib/publicacoes/sync", () => syncMock);

const { POST } = await import("./route");

const SECRET = "segredo-cron-de-teste-SIJ-0123456789";
const TOKEN = "token-sij-de-teste-abcdef0123456789";

const request = (headers: Record<string, string> = {}) =>
  new NextRequest("http://localhost/api/cron/sij-publications", {
    method: "POST",
    headers,
  });

const summary = (status: string) => ({
  runId: 7,
  status,
  windowFrom: "2026-11-07",
  windowTo: "2026-11-10",
  counters: {
    fetched: 3,
    created: 2,
    updated: 0,
    skipped: 0,
    linked: 1,
    suggested: 0,
  },
  errorCode: status === "OK" ? null : "UPSTREAM",
  errorMessage: status === "OK" ? null : "O SIJ está indisponível no momento.",
});

const logs: string[] = [];

describe("POST /api/cron/sij-publications", () => {
  const original = {
    secret: process.env.CRON_SECRET,
    token: process.env.SIJ_API_TOKEN,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    logs.length = 0;
    for (const method of ["error", "warn", "log", "info"] as const) {
      vi.spyOn(console, method).mockImplementation((...args) => {
        logs.push(
          args.map((a) => (a instanceof Error ? a.stack : String(a))).join(" "),
        );
      });
    }
    process.env.CRON_SECRET = SECRET;
    process.env.SIJ_API_TOKEN = TOKEN;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const [key, value] of [
      ["CRON_SECRET", original.secret],
      ["SIJ_API_TOKEN", original.token],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    for (const line of logs) {
      expect(line).not.toContain(SECRET);
      expect(line).not.toContain(TOKEN);
    }
  });

  async function bodyOf(res: Response) {
    const text = await res.text();
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain(TOKEN);
    return JSON.parse(text);
  }

  it("sem CRON_SECRET: 503 e nada executa", async () => {
    delete process.env.CRON_SECRET;
    const res = await POST(request({ "x-cron-secret": SECRET }));
    expect(res.status).toBe(503);
    expect(syncMock.syncSijPublications).not.toHaveBeenCalled();
  });

  it.each<Record<string, string>>([
    {},
    { "x-cron-secret": "errado" },
    { "x-cron-secret": `${SECRET}x` },
  ])("segredo ausente/errado: 401 (%o)", async (headers) => {
    const res = await POST(request(headers));
    expect(res.status).toBe(401);
    expect(syncMock.syncSijPublications).not.toHaveBeenCalled();
  });

  it("sem SIJ_API_TOKEN: 503", async () => {
    delete process.env.SIJ_API_TOKEN;
    const res = await POST(request({ "x-cron-secret": SECRET }));
    expect(res.status).toBe(503);
    expect((await bodyOf(res)).error).toBe("SIJ_NOT_CONFIGURED");
  });

  it("OK: 200 com resumo; dispara como CRON", async () => {
    syncMock.syncSijPublications.mockResolvedValue(summary("OK"));
    const res = await POST(request({ "x-cron-secret": SECRET }));
    expect(res.status).toBe(200);
    expect(await bodyOf(res)).toMatchObject({ ok: true, runId: 7 });
    expect(syncMock.syncSijPublications).toHaveBeenCalledWith({
      trigger: "CRON",
    });
  });

  it.each(["FAILED", "PARTIAL"])(
    "%s: 500 com o mesmo resumo",
    async (status) => {
      syncMock.syncSijPublications.mockResolvedValue(summary(status));
      const res = await POST(request({ "x-cron-secret": SECRET }));
      expect(res.status).toBe(500);
      expect(await bodyOf(res)).toMatchObject({ ok: false, status });
    },
  );

  it("execução já em andamento: 200 com skipped", async () => {
    syncMock.syncSijPublications.mockResolvedValue({
      ...summary("SKIPPED"),
      skippedReason: "RUNNING",
    });
    const res = await POST(request({ "x-cron-secret": SECRET }));
    expect(res.status).toBe(200);
    expect(await bodyOf(res)).toMatchObject({
      ok: true,
      skippedReason: "RUNNING",
    });
  });

  it("exceção inesperada: 500 INTERNAL", async () => {
    syncMock.syncSijPublications.mockRejectedValue(new Error("boom"));
    const res = await POST(request({ "x-cron-secret": SECRET }));
    expect(res.status).toBe(500);
    expect((await bodyOf(res)).error).toBe("INTERNAL");
  });
});
