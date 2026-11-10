/**
 * Cliente da API pública do SIJ — GET /api/public/cases (somente leitura).
 * Contrato real em docs/integrations/sij.md. Mesmo estilo de
 * `@/lib/integracoes/meta`: fetch cru, timeout, retry com backoff só em
 * 429/5xx/rede e erro tipado.
 *
 * Segurança: o token vai SÓ no header `X-API-Token` (o `?token=` expirou em
 * 2026-08-01) e nunca aparece em mensagem de erro — `SijApiError.message`
 * é sempre texto nosso, sem eco do corpo cru.
 *
 * Armadilhas confirmadas na Fase 0:
 * - `date` junto com `dateFrom/dateTo` NÃO dá 400: `date` prevalece em
 *   silêncio. Esta função só aceita intervalo (`dateFrom` + `dateTo`).
 * - O filtro `viewed` devolve totais errados — não é exposto aqui.
 */

import type { SijConfig } from "./config";
import { sijCasesResponseSchema, type SijCasesResponse } from "./schema";

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_RETRIES = 3;
const RETRY_BASE_MS = 500;
export const SIJ_MAX_PAGE_SIZE = 1000;

export type SijErrorCode =
  | "AUTH"
  | "BAD_REQUEST"
  | "RATE_LIMIT"
  | "UPSTREAM"
  | "PARSE";

export class SijApiError extends Error {
  constructor(
    message: string,
    public code: SijErrorCode,
    public httpStatus?: number,
  ) {
    super(message);
    this.name = "SijApiError";
  }
}

const MESSAGES: Record<SijErrorCode, string> = {
  AUTH: "Token do SIJ inválido, ausente ou expirado.",
  BAD_REQUEST: "O SIJ recusou os parâmetros da consulta.",
  RATE_LIMIT: "O SIJ limitou as requisições. Tente novamente mais tarde.",
  UPSTREAM: "O SIJ está indisponível no momento.",
  PARSE: "O SIJ respondeu num formato inesperado.",
};

export interface SijCasesQuery {
  dateFrom: string; // YYYY-MM-DD
  dateTo: string; // YYYY-MM-DD
  page?: number;
  pageSize?: number;
  q?: string;
  tribunal?: string;
}

function classify(status: number): SijErrorCode {
  if (status === 401 || status === 403) return "AUTH";
  if (status === 429) return "RATE_LIMIT";
  if (status >= 500) return "UPSTREAM";
  return "BAD_REQUEST";
}

function isRetryable(code: SijErrorCode): boolean {
  return code === "RATE_LIMIT" || code === "UPSTREAM";
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function fetchSijCases(
  query: SijCasesQuery,
  config: SijConfig,
  options: { retryBaseMs?: number } = {},
): Promise<SijCasesResponse> {
  const retryBase = options.retryBaseMs ?? RETRY_BASE_MS;
  const url = new URL(`${config.baseUrl}/api/public/cases`);
  url.searchParams.set("dateFrom", query.dateFrom);
  url.searchParams.set("dateTo", query.dateTo);
  url.searchParams.set("page", String(query.page ?? 1));
  url.searchParams.set(
    "pageSize",
    String(Math.min(query.pageSize ?? 50, SIJ_MAX_PAGE_SIZE)),
  );
  if (query.q) url.searchParams.set("q", query.q);
  if (query.tribunal) url.searchParams.set("tribunal", query.tribunal);

  let attempt = 0;
  for (;;) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(url.toString(), {
        headers: { "X-API-Token": config.token, Accept: "application/json" },
        cache: "no-store",
        signal: controller.signal,
      });
    } catch {
      clearTimeout(timer);
      if (attempt < MAX_RETRIES) {
        await sleep(retryBase * 2 ** attempt);
        attempt++;
        continue;
      }
      throw new SijApiError(MESSAGES.UPSTREAM, "UPSTREAM");
    }
    clearTimeout(timer);

    if (!res.ok) {
      const code = classify(res.status);
      if (isRetryable(code) && attempt < MAX_RETRIES) {
        await sleep(retryBase * 2 ** attempt);
        attempt++;
        continue;
      }
      throw new SijApiError(MESSAGES[code], code, res.status);
    }

    const json = await res.json().catch(() => null);
    const parsed = sijCasesResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new SijApiError(MESSAGES.PARSE, "PARSE", res.status);
    }
    return parsed.data;
  }
}
