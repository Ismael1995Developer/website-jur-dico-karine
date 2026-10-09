import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import { AuthError } from "@/lib/auth";

export class ApiInputError extends Error {
  status = 400;
}

export function parsePositiveId(value: string, label = "ID"): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiInputError(`${label} inválido`);
  }
  return id;
}

/** Campos desconhecidos (schema estrito) apontados pelo Zod, com o caminho
 * do objeto onde apareceram (ex.: "installments.0.foo"). */
export function unknownFields(error: ZodError): string[] {
  return error.issues.flatMap((issue) =>
    issue.code === "unrecognized_keys"
      ? issue.keys.map((key) => [...issue.path, key].join("."))
      : [],
  );
}

function valueAt(input: unknown, path: PropertyKey[]): unknown {
  let current = input;
  for (const key of path) {
    if (current == null || typeof current !== "object") return undefined;
    current = (current as Record<PropertyKey, unknown>)[key];
  }
  return current;
}

/** Campos obrigatórios que não vieram no corpo (`input`): erro de tipo num
 * caminho cujo valor enviado é ausente/nulo. */
export function missingFields(error: ZodError, input: unknown): string[] {
  return error.issues
    .filter(
      (issue) =>
        issue.code === "invalid_type" && valueAt(input, issue.path) == null,
    )
    .map((issue) => issue.path.join("."));
}

/** 400 padrão para corpo/query inválido. Campo desconhecido ganha mensagem
 * própria — antes ele era descartado em silêncio e a API respondia 200 sem
 * mudar nada.
 *
 * - `fields`: cada problema com o caminho e a mensagem (ex.:
 *   `partners.0.lawyerId`);
 * - `missingFields` (com `options.input`): os obrigatórios que faltaram;
 * - `options.hints`: orientação para um campo desconhecido conhecido (ex.:
 *   "use a rota de repasse"). */
export function invalidInputResponse(
  error: ZodError,
  fallback = "Dados inválidos.",
  options: { input?: unknown; hints?: Record<string, string> } = {},
): NextResponse {
  const unknown = unknownFields(error);
  const missing =
    options.input !== undefined ? missingFields(error, options.input) : [];
  const hints = unknown.flatMap((field) => {
    const hint = options.hints?.[field.split(".").at(-1) ?? field];
    return hint ? [hint] : [];
  });
  const message =
    unknown.length > 0
      ? `Campo${unknown.length > 1 ? "s" : ""} não reconhecido${unknown.length > 1 ? "s" : ""}: ${unknown.join(", ")}.`
      : missing.length > 0
        ? `Campo${missing.length > 1 ? "s" : ""} obrigatório${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`
        : fallback;
  const fields = error.issues
    .filter((issue) => issue.code !== "unrecognized_keys")
    .map((issue) => ({ field: issue.path.join("."), message: issue.message }));
  return NextResponse.json(
    {
      error: [message, ...new Set(hints)].join(" "),
      fields,
      ...(missing.length > 0 ? { missingFields: missing } : {}),
      issues: error.issues,
    },
    { status: 400 },
  );
}

/** Converte erros (inclusive AuthError) em respostas JSON consistentes. */
export function handleApiError(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  }
  // Erros de domínio que carregam um status HTTP (ex.: NotFoundError → 404).
  // `payload` (opcional) vai junto no corpo — ex.: os avisos de um 409 que
  // pede confirmação.
  if (error instanceof Error) {
    const { status, payload } = error as Error & {
      status?: unknown;
      payload?: unknown;
    };
    if (typeof status === "number") {
      const extra =
        payload && typeof payload === "object"
          ? (payload as Record<string, unknown>)
          : {};
      return NextResponse.json({ error: error.message, ...extra }, { status });
    }
  }
  console.error("[API]", error);
  return NextResponse.json(
    { error: "Erro interno do servidor" },
    { status: 500 },
  );
}
