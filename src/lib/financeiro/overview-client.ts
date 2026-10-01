/**
 * Visão Geral do Financeiro (F4B) — chamada à API, PURA e testável com um
 * `fetcher` falso. Uma única chamada traz o read model completo (F4A): a
 * tela nunca busca card a card nem recalcula números.
 */

import { isValidDateKey } from "@/lib/datas";
import type { FinanceOverview } from "./overview";

export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

export const OVERVIEW_ENDPOINT = "/api/painel/financeiro/visao-geral";

export const OVERVIEW_MESSAGES = {
  error: "Não foi possível carregar a visão financeira.",
  forbidden: "Você não tem permissão para ver a visão financeira.",
  incomplete:
    "Informe a data inicial e a final do período para ver a visão financeira.",
} as const;

export type OverviewLoadResult =
  | { ok: true; overview: FinanceOverview }
  | { ok: false; reason: "forbidden" | "error"; message: string };

/** URL da Visão Geral para o período da tela, ou `null` enquanto o período
 * está incompleto/inválido (personalizado sem as duas datas) — nesse caso
 * nada é buscado. */
export function overviewRequestUrl(from: string, to: string): string | null {
  if (!isValidDateKey(from) || !isValidDateKey(to) || from > to) return null;
  const params = new URLSearchParams({ from, to });
  return `${OVERVIEW_ENDPOINT}?${params.toString()}`;
}

const defaultFetcher: Fetcher = (input, init) => fetch(input, init);

/** Busca a Visão Geral. Erros viram mensagens fixas — nada do corpo de erro
 * do servidor (Prisma/SQL/stack) chega à tela. */
export async function loadFinanceOverview(
  url: string,
  fetcher: Fetcher = defaultFetcher,
  signal?: AbortSignal,
): Promise<OverviewLoadResult> {
  try {
    // Painel autenticado: sem cache — uma baixa recém-feita aparece na hora.
    const res = await fetcher(url, { cache: "no-store", signal });
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        reason: "forbidden",
        message: OVERVIEW_MESSAGES.forbidden,
      };
    }
    if (!res.ok) {
      return { ok: false, reason: "error", message: OVERVIEW_MESSAGES.error };
    }
    const body = (await res.json()) as { overview?: FinanceOverview };
    if (!body.overview) {
      return { ok: false, reason: "error", message: OVERVIEW_MESSAGES.error };
    }
    return { ok: true, overview: body.overview };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { ok: false, reason: "error", message: OVERVIEW_MESSAGES.error };
  }
}
