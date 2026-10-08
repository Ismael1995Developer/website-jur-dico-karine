import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertConfirmed,
  ConfirmationRequiredError,
  pendingWarnings,
  type ConfirmationWarning,
} from "./confirmations";
import { fetchWithConfirmation } from "./confirm-client";
import { handleApiError } from "@/lib/api";

/** Protocolo de confirmação (itens 1, 3 e 5): 409 com avisos; o cliente
 * reenvia com `confirm`. */

const DUP: ConfirmationWarning = {
  code: "DUPLICATE_PLAN",
  message: "Parcelamento parecido.",
};
const DATE: ConfirmationWarning = { code: "DATE_RANGE", message: "Ano?" };

describe("assertConfirmed", () => {
  it("sem avisos, passa", () => {
    expect(() => assertConfirmed([], undefined)).not.toThrow();
  });

  it("aviso não confirmado bloqueia com 409 e devolve os avisos", () => {
    try {
      assertConfirmed([DUP, DATE], ["DATE_RANGE"]);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ConfirmationRequiredError);
      const err = error as ConfirmationRequiredError;
      expect(err.status).toBe(409);
      expect(err.payload.warnings).toEqual([DUP]);
    }
  });

  it("todos confirmados, passa", () => {
    expect(
      pendingWarnings([DUP, DATE], ["DUPLICATE_PLAN", "DATE_RANGE"]),
    ).toEqual([]);
  });

  it("handleApiError leva código e avisos no corpo do 409", async () => {
    const res = handleApiError(new ConfirmationRequiredError([DUP]));
    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toMatchObject({
      code: "CONFIRMATION_REQUIRED",
      warnings: [DUP],
    });
  });
});

describe("fetchWithConfirmation (navegador)", () => {
  afterEach(() => vi.unstubAllGlobals());

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status });

  it("409 + usuário aceita: reenvia com os códigos confirmados", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        json(409, { code: "CONFIRMATION_REQUIRED", warnings: [DUP] }),
      )
      .mockResolvedValueOnce(json(201, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const ask = vi.fn(() => true);

    const result = await fetchWithConfirmation(
      "/api/x",
      { method: "POST", body: { a: 1, confirm: ["DATE_RANGE"] } },
      ask,
    );

    expect(ask).toHaveBeenCalledWith(expect.stringContaining(DUP.message));
    expect(result).toMatchObject({ declined: false, data: { ok: true } });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      a: 1,
      confirm: ["DATE_RANGE", "DUPLICATE_PLAN"],
    });
  });

  it("usuário recusa: não reenvia", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        json(409, { code: "CONFIRMATION_REQUIRED", warnings: [DUP] }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchWithConfirmation(
      "/api/x",
      { method: "POST", body: {} },
      () => false,
    );
    expect(result.declined).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("outro 409 (conflito comum) passa direto, sem perguntar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(json(409, { error: "Já pago" })),
    );
    const ask = vi.fn();
    const result = await fetchWithConfirmation(
      "/api/x",
      { method: "PATCH", body: {} },
      ask,
    );
    expect(ask).not.toHaveBeenCalled();
    expect(result.res.status).toBe(409);
  });
});
