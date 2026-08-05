import type { ZodError } from "zod";

/** Converte um ZodError no formato `{field, message}[]` usado pelo motor de importação. */
export function zodErrors(
  error: ZodError,
): { field: string; message: string }[] {
  return error.issues.map((issue) => ({
    field: issue.path.join(".") || "_root",
    message: issue.message,
  }));
}
