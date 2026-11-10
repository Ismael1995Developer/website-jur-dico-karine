import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchSijCases, SijApiError } from "./client";
import fixture from "./__fixtures__/cases-sample.json";

const TOKEN = "tok-sij-de-teste-0123456789abcdef";
const config = { token: TOKEN, baseUrl: "https://sij.exemplo" };
const query = { dateFrom: "2026-11-03", dateTo: "2026-11-10" };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

describe("fetchSijCases", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("manda o token SÓ no header e nunca usa `date` (só intervalo)", async () => {
    fetchMock.mockResolvedValue(json(fixture));
    const result = await fetchSijCases({ ...query, pageSize: 5000 }, config);

    expect(result.cases).toHaveLength(6);
    const [url, init] = fetchMock.mock.calls[0];
    const parsed = new URL(url as string);
    expect(parsed.origin + parsed.pathname).toBe(
      "https://sij.exemplo/api/public/cases",
    );
    expect(String(url)).not.toContain(TOKEN);
    expect(parsed.searchParams.has("token")).toBe(false);
    expect(parsed.searchParams.has("date")).toBe(false);
    expect(parsed.searchParams.has("viewed")).toBe(false);
    expect(parsed.searchParams.get("dateFrom")).toBe("2026-11-03");
    expect(parsed.searchParams.get("dateTo")).toBe("2026-11-10");
    expect(parsed.searchParams.get("pageSize")).toBe("1000"); // teto da API
    expect((init as RequestInit).headers).toMatchObject({
      "X-API-Token": TOKEN,
    });
  });

  it.each([
    [401, "AUTH"],
    [403, "AUTH"],
    [400, "BAD_REQUEST"],
  ] as const)("HTTP %i → %s sem retry", async (status, code) => {
    fetchMock.mockResolvedValue(json({ message: `eco ${TOKEN}` }, status));
    const error = await fetchSijCases(query, config, { retryBaseMs: 0 }).catch(
      (e) => e,
    );
    expect(error).toBeInstanceOf(SijApiError);
    expect(error.code).toBe(code);
    expect(error.httpStatus).toBe(status);
    expect(error.message).not.toContain(TOKEN);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("429 e 5xx: tenta de novo e devolve quando o SIJ volta", async () => {
    fetchMock
      .mockResolvedValueOnce(json({}, 429))
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValueOnce(json(fixture));
    const result = await fetchSijCases(query, config, { retryBaseMs: 0 });
    expect(result.pagination.total).toBe(6);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("5xx persistente: UPSTREAM depois de 1 + 3 tentativas", async () => {
    fetchMock.mockResolvedValue(json({}, 502));
    const error = await fetchSijCases(query, config, { retryBaseMs: 0 }).catch(
      (e) => e,
    );
    expect(error.code).toBe("UPSTREAM");
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("falha de rede persistente: UPSTREAM sem vazar detalhes", async () => {
    fetchMock.mockRejectedValue(new Error(`socket hang up ${TOKEN}`));
    const error = await fetchSijCases(query, config, { retryBaseMs: 0 }).catch(
      (e) => e,
    );
    expect(error.code).toBe("UPSTREAM");
    expect(error.message).not.toContain(TOKEN);
  });

  it("corpo fora do formato: PARSE", async () => {
    fetchMock.mockResolvedValue(json({ cases: "x" }));
    const error = await fetchSijCases(query, config, { retryBaseMs: 0 }).catch(
      (e) => e,
    );
    expect(error.code).toBe("PARSE");
  });
});
