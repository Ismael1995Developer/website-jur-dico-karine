/**
 * Cliente HTTP das recorrências (F3) com `fetch` simulado — contratos com a
 * API da F2 e mensagens de erro seguras.
 */
import { describe, expect, it, vi } from "vitest";
import {
  API_MESSAGES,
  deleteRecurrence,
  describeApiError,
  listRecurrences,
  runRecurrenceAction,
  submitRecurrenceCreate,
  submitRecurrenceUpdate,
  syncRecurrences,
  type Fetcher,
} from "./api-client";
import { EMPTY_RECURRENCE_FORM, formValuesFrom } from "./form";
import type { RecurrenceDTO } from "./types";

const reply = (status: number, body: unknown) =>
  vi.fn<Fetcher>(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
  );

const openAi = {
  ...EMPTY_RECURRENCE_FORM,
  description: "OpenAI",
  amount: "100,00",
  category: "softwares_sistemas",
  frequency: "MONTHLY" as const,
  interval: "1",
  startDate: "2026-10-20",
};

describe("submitRecurrenceCreate", () => {
  it("chama POST /api/painel/financeiro/recorrencias com o payload validado", async () => {
    const fetcher = reply(201, { recurrence: { id: 42 } });
    await expect(submitRecurrenceCreate(openAi, fetcher)).resolves.toEqual({
      ok: true,
      id: 42,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe("/api/painel/financeiro/recorrencias");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      type: "despesa",
      description: "OpenAI",
      amount: 100,
      category: "softwares_sistemas",
      frequency: "MONTHLY",
      interval: 1,
      startDate: "2026-10-20",
    });
  });

  it("inválido no cliente: nem chama a API", async () => {
    const fetcher = reply(201, {});
    const result = await submitRecurrenceCreate(EMPTY_RECURRENCE_FORM, fetcher);
    expect(result.ok).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("400 da API: erro aparece no campo", async () => {
    const fetcher = reply(400, {
      error: "Dados inválidos.",
      issues: [
        {
          path: ["interval"],
          message: "Intervalo máximo para esta frequência: 12",
        },
      ],
    });
    const result = await submitRecurrenceCreate(openAi, fetcher);
    expect(result).toEqual({
      ok: false,
      message: API_MESSAGES.validation,
      fieldErrors: { interval: "Intervalo máximo para esta frequência: 12" },
    });
  });
});

describe("submitRecurrenceUpdate", () => {
  it("PATCH na regra com só o que mudou", async () => {
    const original = {
      id: 7,
      description: "OpenAI",
      amount: 100,
      category: "softwares_sistemas",
      paymentMethod: null,
      notes: null,
      frequency: "MONTHLY",
      interval: 1,
      startDate: "2026-09-20",
      endDate: null,
      dueDay: 20,
      counts: { total: 3, open: 3, paid: 0, canceled: 0 },
    } as unknown as RecurrenceDTO;
    const fetcher = reply(200, { recurrence: { id: 7 } });
    const result = await submitRecurrenceUpdate(
      { ...formValuesFrom(original), amount: "120,00" },
      original,
      false,
      fetcher,
    );
    expect(result).toEqual({ ok: true, id: 7 });
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe("/api/painel/financeiro/recorrencias/7");
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toEqual({ amount: 120 });
  });

  it("item 8: 'aplicar também ao mês atual' envia applyTo; o padrão (só futuros) não envia", async () => {
    const original = {
      id: 7,
      description: "Pró-labore",
      amount: 3000,
      category: "pro_labore",
      paymentMethod: null,
      notes: null,
      frequency: "MONTHLY",
      interval: 1,
      startDate: "2026-01-05",
      endDate: null,
      dueDay: 5,
      counts: { total: 12, open: 12, paid: 0, canceled: 0 },
    } as unknown as RecurrenceDTO;
    const values = { ...formValuesFrom(original), amount: "3.500,00" };

    const current = reply(200, { recurrence: { id: 7 } });
    await submitRecurrenceUpdate(
      values,
      original,
      false,
      current,
      "current_and_future",
    );
    expect(JSON.parse(String(current.mock.calls[0][1]?.body))).toEqual({
      amount: 3500,
      applyTo: "current_and_future",
    });

    const futureOnly = reply(200, { recurrence: { id: 7 } });
    await submitRecurrenceUpdate(values, original, false, futureOnly);
    expect(JSON.parse(String(futureOnly.mock.calls[0][1]?.body))).toEqual({
      amount: 3500,
    });
  });
});

describe("ações e leitura", () => {
  it.each([
    ["PAUSE", "/api/painel/financeiro/recorrencias/7/pausar"],
    ["RESUME", "/api/painel/financeiro/recorrencias/7/reativar"],
    ["END", "/api/painel/financeiro/recorrencias/7/encerrar"],
  ] as const)("%s → POST %s", async (action, url) => {
    const fetcher = reply(200, { recurrence: { id: 7 } });
    await runRecurrenceAction(7, action, fetcher);
    expect(fetcher).toHaveBeenCalledWith(
      url,
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("listar é GET (sem escrita); filtro de status na query", async () => {
    const fetcher = reply(200, { recurrences: [] });
    await listRecurrences("PAUSADA", fetcher);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe("/api/painel/financeiro/recorrencias?status=PAUSADA");
    expect(init?.method ?? "GET").toBe("GET");
  });

  it("sincronizar é POST explícito e devolve a quantidade gerada", async () => {
    const fetcher = reply(200, { recurrences: 2, created: 3 });
    await expect(syncRecurrences(fetcher)).resolves.toEqual({
      ok: true,
      data: { recurrences: 2, created: 3 },
    });
    expect(fetcher).toHaveBeenCalledWith(
      "/api/painel/financeiro/recorrencias/sincronizar",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("DELETE com ocorrência (409): mostra a orientação do domínio", async () => {
    const message =
      "Esta recorrência já gerou lançamentos e não pode ser excluída — o histórico financeiro é preservado. Encerre a recorrência.";
    const result = await deleteRecurrence(7, reply(409, { error: message }));
    expect(result).toEqual({
      ok: false,
      status: 409,
      message,
      fieldErrors: {},
    });
  });
});

describe("describeApiError — mensagens seguras", () => {
  it("403 sem o nome técnico do recurso", () => {
    expect(
      describeApiError(403, {
        error: "Acesso negado: sem permissão para finance:create",
      }).message,
    ).toBe(API_MESSAGES.forbidden);
  });

  it("404, 500 e rede", async () => {
    expect(describeApiError(404, {}).message).toBe(API_MESSAGES.notFound);
    expect(
      describeApiError(500, { error: "Erro interno do servidor" }).message,
    ).toBe(API_MESSAGES.generic);
    const offline: Fetcher = async () => {
      throw new TypeError("Failed to fetch");
    };
    await expect(syncRecurrences(offline)).resolves.toMatchObject({
      ok: false,
      status: 0,
      message: API_MESSAGES.network,
    });
  });

  it("nunca mostra código/texto do Prisma, mesmo num 409/400", () => {
    for (const leak of [
      "Unique constraint failed (P2002)",
      "Foreign key constraint violated: P2003",
      "Invalid `prisma.financialEntry.create()` invocation",
    ]) {
      expect(describeApiError(409, { error: leak }).message).toBe(
        API_MESSAGES.conflict,
      );
      expect(describeApiError(400, { error: leak }).message).toBe(
        API_MESSAGES.validation,
      );
    }
  });

  it("400 sem issues: mensagem de domínio (ex.: semanal sem dia de vencimento)", () => {
    expect(
      describeApiError(400, {
        error:
          "Recorrência semanal vence na própria data da série — não há dia de vencimento para alterar.",
      }).message,
    ).toMatch(/semanal/);
  });
});
