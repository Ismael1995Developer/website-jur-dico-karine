import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * F3-H — rota de cron das despesas recorrentes. Mesmo padrão de
 * /api/cron/agenda-reminders e /api/cron/crm-retention: header
 * `x-cron-secret` == CRON_SECRET; sem CRON_SECRET a rota fica desativada.
 * A varredura em si é testada contra PostgreSQL em
 * src/lib/financeiro/recurrence/sweep.integration.test.ts.
 */

vi.mock("@/lib/prisma", () => ({ prisma: { tag: "prisma-global" } }));
const sweepMock = vi.hoisted(() => ({ sweepFinancialRecurrences: vi.fn() }));
vi.mock("@/lib/financeiro/recurrence/sweep", () => sweepMock);

const { POST } = await import("./route");

const SECRET = "segredo-cron-de-teste-F3H-0123456789";

const request = (headers: Record<string, string> = {}) =>
  new NextRequest("http://localhost/api/cron/financial-recurrences", {
    method: "POST",
    headers,
  });

/** Tudo o que a rota escreveu no console nesta execução. */
const logs: string[] = [];

describe("POST /api/cron/financial-recurrences", () => {
  const originalSecret = process.env.CRON_SECRET;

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
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
  });

  async function bodyOf(res: Response) {
    const text = await res.text();
    expect(text).not.toContain(SECRET);
    return JSON.parse(text);
  }

  it("CRON_SECRET não configurado: rota desativada (503), nada executa", async () => {
    delete process.env.CRON_SECRET;
    const res = await POST(request({ "x-cron-secret": SECRET }));
    expect(res.status).toBe(503);
    expect(await bodyOf(res)).toEqual({
      ok: false,
      error: "RECURRENCES_DISABLED",
    });
    expect(sweepMock.sweepFinancialRecurrences).not.toHaveBeenCalled();
  });

  it("1. secret ausente → 401", async () => {
    const res = await POST(request());
    expect(res.status).toBe(401);
    expect(await bodyOf(res)).toEqual({ ok: false, error: "UNAUTHORIZED" });
    expect(sweepMock.sweepFinancialRecurrences).not.toHaveBeenCalled();
  });

  it("2. secret incorreto → 401, sem ecoar o valor recebido", async () => {
    const wrong = `${SECRET}-errado`;
    const res = await POST(request({ "x-cron-secret": wrong }));
    expect(res.status).toBe(401);
    const text = await res.text();
    expect(text).not.toContain(wrong);
    expect(JSON.parse(text)).toEqual({ ok: false, error: "UNAUTHORIZED" });
    expect(sweepMock.sweepFinancialRecurrences).not.toHaveBeenCalled();
  });

  it("secret em outro header (Authorization) não vale", async () => {
    const res = await POST(request({ authorization: `Bearer ${SECRET}` }));
    expect(res.status).toBe(401);
    expect(sweepMock.sweepFinancialRecurrences).not.toHaveBeenCalled();
  });

  it("3. secret correto → executa a varredura com o prisma do servidor e devolve só o resumo", async () => {
    sweepMock.sweepFinancialRecurrences.mockResolvedValue({
      tenants: 2,
      failed: 0,
      recurrences: 3,
      created: 4,
    });
    const res = await POST(request({ "x-cron-secret": SECRET }));
    expect(res.status).toBe(200);
    expect(await bodyOf(res)).toEqual({
      ok: true,
      tenants: 2,
      failed: 0,
      recurrences: 3,
      created: 4,
    });
    expect(sweepMock.sweepFinancialRecurrences).toHaveBeenCalledTimes(1);
    expect(sweepMock.sweepFinancialRecurrences).toHaveBeenCalledWith({
      tag: "prisma-global",
    });
  });

  it("CRON_SECRET com espaços em volta é aparado (mesmo padrão das outras rotas)", async () => {
    process.env.CRON_SECRET = `  ${SECRET}\n`;
    sweepMock.sweepFinancialRecurrences.mockResolvedValue({
      tenants: 0,
      failed: 0,
      recurrences: 0,
      created: 0,
    });
    const res = await POST(request({ "x-cron-secret": SECRET }));
    expect(res.status).toBe(200);
  });

  it("F3.1 — falha parcial (um escritório): 500 com ok=false e o mesmo resumo, para o agendador detectar", async () => {
    sweepMock.sweepFinancialRecurrences.mockResolvedValue({
      tenants: 3,
      failed: 1,
      recurrences: 2,
      created: 2,
    });
    const res = await POST(request({ "x-cron-secret": SECRET }));
    expect(res.status).toBe(500);
    expect(res.ok).toBe(false);
    // os demais escritórios foram processados: o resumo vem inteiro
    expect(await bodyOf(res)).toEqual({
      ok: false,
      tenants: 3,
      failed: 1,
      recurrences: 2,
      created: 2,
    });
    for (const line of logs) expect(line).not.toContain(SECRET);
  });

  it("F3.1 — zero falhas: 200 e ok=true; retry depois de falha volta a 200", async () => {
    sweepMock.sweepFinancialRecurrences
      .mockResolvedValueOnce({
        tenants: 2,
        failed: 1,
        recurrences: 1,
        created: 1,
      })
      .mockResolvedValueOnce({
        tenants: 2,
        failed: 0,
        recurrences: 2,
        created: 1,
      })
      .mockResolvedValueOnce({
        tenants: 2,
        failed: 0,
        recurrences: 2,
        created: 0,
      });
    const statuses = [];
    const bodies = [];
    for (let i = 0; i < 3; i += 1) {
      const res = await POST(request({ "x-cron-secret": SECRET }));
      statuses.push(res.status);
      bodies.push(await bodyOf(res));
    }
    expect(statuses).toEqual([500, 200, 200]);
    expect(bodies.map((b) => [b.ok, b.failed, b.created])).toEqual([
      [false, 1, 1],
      [true, 0, 1],
      [true, 0, 0],
    ]);
  });

  it("erro geral → 500 genérico; 9. o secret não aparece na resposta nem no log", async () => {
    sweepMock.sweepFinancialRecurrences.mockRejectedValue(
      new Error("conexão recusada"),
    );
    const res = await POST(request({ "x-cron-secret": SECRET }));
    expect(res.status).toBe(500);
    expect(await bodyOf(res)).toEqual({ ok: false, error: "INTERNAL" });
    expect(logs.join("\n")).toContain("[cron/financial-recurrences] erro:");
    for (const line of logs) expect(line).not.toContain(SECRET);
  });

  it("9. nenhuma resposta (503/401/200/500) nem log contém o secret", async () => {
    sweepMock.sweepFinancialRecurrences.mockResolvedValue({
      tenants: 1,
      failed: 0,
      recurrences: 1,
      created: 1,
    });
    const responses = [
      await POST(request()),
      await POST(request({ "x-cron-secret": "x" })),
      await POST(request({ "x-cron-secret": SECRET })),
    ];
    for (const res of responses) {
      expect(JSON.stringify(Object.fromEntries(res.headers))).not.toContain(
        SECRET,
      );
      await bodyOf(res);
    }
    for (const line of logs) expect(line).not.toContain(SECRET);
  });
});
