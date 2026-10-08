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

/** 400 padrão para corpo/query inválido. Campo desconhecido ganha mensagem
 * própria — antes ele era descartado em silêncio e a API respondia 200 sem
 * mudar nada. */
export function invalidInputResponse(
  error: ZodError,
  fallback = "Dados inválidos.",
): NextResponse {
  const unknown = unknownFields(error);
  const message =
    unknown.length > 0
      ? `Campo${unknown.length > 1 ? "s" : ""} não reconhecido${unknown.length > 1 ? "s" : ""}: ${unknown.join(", ")}.`
      : fallback;
  return NextResponse.json(
    { error: message, issues: error.issues },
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
