/**
 * Avisos que bloqueiam a gravação até o usuário confirmar — função pura.
 *
 * A API responde 409 `{ code: "CONFIRMATION_REQUIRED", warnings }` e o
 * cliente repete a requisição com `confirm: ["CODIGO", ...]`. Só os códigos
 * confirmados são liberados; um aviso novo (não confirmado) volta a bloquear.
 */

import { z } from "zod";

export const CONFIRMATION_CODES = [
  "DUPLICATE_PLAN",
  "DATE_RANGE",
  "PARTNER_NAME",
] as const;
export type ConfirmationCode = (typeof CONFIRMATION_CODES)[number];

export interface ConfirmationWarning {
  code: ConfirmationCode;
  message: string;
  details?: Record<string, unknown>;
}

export const confirmField = z
  .array(z.enum(CONFIRMATION_CODES))
  .max(CONFIRMATION_CODES.length)
  .optional();

export class ConfirmationRequiredError extends Error {
  readonly status = 409;
  readonly payload: {
    code: "CONFIRMATION_REQUIRED";
    warnings: ConfirmationWarning[];
  };

  constructor(warnings: ConfirmationWarning[]) {
    super(warnings.map((warning) => warning.message).join(" "));
    this.payload = { code: "CONFIRMATION_REQUIRED", warnings };
  }
}

/** Avisos ainda não confirmados (vazio = pode gravar). */
export function pendingWarnings(
  warnings: ConfirmationWarning[],
  confirmed: readonly string[] | undefined,
): ConfirmationWarning[] {
  const accepted = new Set(confirmed ?? []);
  return warnings.filter((warning) => !accepted.has(warning.code));
}

export function assertConfirmed(
  warnings: ConfirmationWarning[],
  confirmed: readonly string[] | undefined,
): void {
  const pending = pendingWarnings(warnings, confirmed);
  if (pending.length > 0) throw new ConfirmationRequiredError(pending);
}
