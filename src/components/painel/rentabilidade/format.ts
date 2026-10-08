import { formatBRL } from "@/lib/financeiro/labels";

export const SEM_DADOS = "Sem dados suficientes";

/** `null` (base zero/indisponível — nunca inventado) vira "Sem dados
 * suficientes" em vez de um R$ 0,00 enganoso (Épico 04). */
export function formatBRLOrNA(value: number | null): string {
  return value === null ? SEM_DADOS : formatBRL(value);
}

export function formatPercentOrNA(value: number | null, digits = 1): string {
  return value === null ? SEM_DADOS : `${value.toFixed(digits)}%`;
}

export function formatMultiplierOrNA(value: number | null): string {
  return value === null ? SEM_DADOS : `${value.toFixed(1)}x`;
}

export function formatCountOrNA(value: number | null): string {
  return value === null ? SEM_DADOS : String(value);
}

/** Mensagem de erro da API (`{ error }`), ou `fallback`. */
export async function apiErrorMessage(
  res: Response,
  fallback: string,
): Promise<string> {
  const body: unknown = await res.json().catch(() => null);
  const error = (body as { error?: unknown } | null)?.error;
  return typeof error === "string" && error ? error : fallback;
}
