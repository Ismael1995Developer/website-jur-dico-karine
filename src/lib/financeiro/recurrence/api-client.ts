/**
 * Cliente HTTP das despesas recorrentes (F3) — usado pelas telas. Traduz as
 * respostas da API (F2) em mensagens seguras para o usuário:
 *
 * - 400: mensagem de validação + erro por campo (issues do Zod);
 * - 403: sem permissão (sem expor o nome técnico do recurso);
 * - 404: regra não encontrada;
 * - 409: mensagem do domínio (ex.: "Encerre a recorrência.");
 * - 5xx/rede: genérica — nunca stack, código Prisma (P2002…) ou SQL.
 *
 * `fetcher` injetável para os testes.
 */

import type { RecurrenceStatus } from "./rules";
import type { RecurrenceApplyTo } from "./validation";
import type {
  RecurrenceDTO,
  RecurrenceDetailDTO,
  RecurrenceSyncResult,
} from "./types";
import {
  issuesToFieldErrors,
  validateCreate,
  validateUpdate,
  type RecurrenceFieldErrors,
  type RecurrenceFormValues,
} from "./form";

const BASE = "/api/painel/financeiro/recorrencias";

export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

export type ApiResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: number;
      message: string;
      fieldErrors: RecurrenceFieldErrors;
    };

export const API_MESSAGES = {
  validation: "Verifique os campos destacados.",
  forbidden: "Você não tem permissão para esta ação no Financeiro.",
  notFound: "Despesa recorrente não encontrada.",
  conflict: "Esta ação não é permitida no estado atual da recorrência.",
  generic: "Não foi possível concluir a ação. Tente novamente.",
  network:
    "Sem conexão com o servidor. Verifique a internet e tente novamente.",
} as const;

/** Texto técnico que nunca vai para a tela. */
const TECHNICAL = /prisma|P\d{4}\b|constraint|violates|sql|stack|invalid `/i;

function safeDomainMessage(raw: unknown, fallback: string): string {
  return typeof raw === "string" && raw.trim() && !TECHNICAL.test(raw)
    ? raw
    : fallback;
}

/** Converte uma resposta de erro em mensagem + erros de campo. */
export function describeApiError(
  status: number,
  body: unknown,
): { message: string; fieldErrors: RecurrenceFieldErrors } {
  const data = (body ?? {}) as { error?: unknown; issues?: unknown };
  if (status === 400) {
    const fieldErrors = Array.isArray(data.issues)
      ? issuesToFieldErrors(
          data.issues as { path?: PropertyKey[]; message: string }[],
        )
      : {};
    const hasFieldErrors = Object.keys(fieldErrors).some((k) => k !== "form");
    return {
      message: hasFieldErrors
        ? API_MESSAGES.validation
        : safeDomainMessage(
            fieldErrors.form ?? data.error,
            API_MESSAGES.validation,
          ),
      fieldErrors,
    };
  }
  if (status === 401) {
    return {
      message: "Sua sessão expirou. Entre novamente.",
      fieldErrors: {},
    };
  }
  if (status === 403) {
    return { message: API_MESSAGES.forbidden, fieldErrors: {} };
  }
  if (status === 404) {
    return { message: API_MESSAGES.notFound, fieldErrors: {} };
  }
  if (status === 409) {
    return {
      message: safeDomainMessage(data.error, API_MESSAGES.conflict),
      fieldErrors: {},
    };
  }
  return { message: API_MESSAGES.generic, fieldErrors: {} };
}

async function request<T>(
  fetcher: Fetcher,
  url: string,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetcher(url, init);
  } catch {
    return {
      ok: false,
      status: 0,
      message: API_MESSAGES.network,
      fieldErrors: {},
    };
  }
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return { ok: true, data: body as T };
  return {
    ok: false,
    status: response.status,
    ...describeApiError(response.status, body),
  };
}

const jsonInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

const defaultFetcher: Fetcher = (input, init) => fetch(input, init);

export function listRecurrences(
  status?: RecurrenceStatus,
  fetcher: Fetcher = defaultFetcher,
) {
  const query = status ? `?status=${status}` : "";
  return request<{ recurrences: RecurrenceDTO[] }>(fetcher, `${BASE}${query}`);
}

export function getRecurrence(id: number, fetcher: Fetcher = defaultFetcher) {
  return request<{ recurrence: RecurrenceDetailDTO }>(fetcher, `${BASE}/${id}`);
}

export function createRecurrence(
  body: unknown,
  fetcher: Fetcher = defaultFetcher,
) {
  return request<{ recurrence: RecurrenceDetailDTO }>(
    fetcher,
    BASE,
    jsonInit("POST", body),
  );
}

export function updateRecurrence(
  id: number,
  body: unknown,
  fetcher: Fetcher = defaultFetcher,
) {
  return request<{ recurrence: RecurrenceDetailDTO }>(
    fetcher,
    `${BASE}/${id}`,
    jsonInit("PATCH", body),
  );
}

/** Ações de estado (POST sem corpo). */
export const RECURRENCE_ACTION_PATHS = {
  PAUSE: "pausar",
  RESUME: "reativar",
  END: "encerrar",
} as const;

export function runRecurrenceAction(
  id: number,
  action: keyof typeof RECURRENCE_ACTION_PATHS,
  fetcher: Fetcher = defaultFetcher,
) {
  return request<{ recurrence: RecurrenceDetailDTO }>(
    fetcher,
    `${BASE}/${id}/${RECURRENCE_ACTION_PATHS[action]}`,
    jsonInit("POST"),
  );
}

export function deleteRecurrence(
  id: number,
  fetcher: Fetcher = defaultFetcher,
) {
  return request<{ ok: true }>(fetcher, `${BASE}/${id}`, jsonInit("DELETE"));
}

/** Escrita explícita (botão) — a tela nunca sincroniza só por abrir. */
export function syncRecurrences(fetcher: Fetcher = defaultFetcher) {
  return request<RecurrenceSyncResult>(
    fetcher,
    `${BASE}/sincronizar`,
    jsonInit("POST"),
  );
}

/* --------------------------- envio do formulário --------------------------- */

export type SubmitResult =
  | { ok: true; id: number }
  | { ok: false; message: string; fieldErrors: RecurrenceFieldErrors };

/** Criação: valida com o schema da API e faz o POST. */
export async function submitRecurrenceCreate(
  values: RecurrenceFormValues,
  fetcher: Fetcher = defaultFetcher,
): Promise<SubmitResult> {
  const validated = validateCreate(values);
  if (!validated.ok) {
    return {
      ok: false,
      message: validated.errors.form ?? API_MESSAGES.validation,
      fieldErrors: validated.errors,
    };
  }
  const result = await createRecurrence(validated.data, fetcher);
  return result.ok
    ? { ok: true, id: result.data.recurrence.id }
    : { ok: false, message: result.message, fieldErrors: result.fieldErrors };
}

/** Edição: PATCH só com o que mudou (ver `buildUpdatePayload`). */
export async function submitRecurrenceUpdate(
  values: RecurrenceFormValues,
  original: RecurrenceDTO,
  structuralEditable: boolean,
  fetcher: Fetcher = defaultFetcher,
  applyTo: RecurrenceApplyTo | { fromPeriod: string } = "future",
): Promise<SubmitResult> {
  const validated = validateUpdate(values, original, structuralEditable);
  if (!validated.ok) {
    return {
      ok: false,
      message: validated.errors.form ?? API_MESSAGES.validation,
      fieldErrors: validated.errors,
    };
  }
  // "MM-AAAA" vai como digitado — a API valida e converte.
  const scope =
    typeof applyTo === "object"
      ? { fromPeriod: applyTo.fromPeriod.trim() }
      : applyTo === "future"
        ? {}
        : { applyTo };
  const result = await updateRecurrence(
    original.id,
    { ...validated.data, ...scope },
    fetcher,
  );
  return result.ok
    ? { ok: true, id: result.data.recurrence.id }
    : { ok: false, message: result.message, fieldErrors: result.fieldErrors };
}
