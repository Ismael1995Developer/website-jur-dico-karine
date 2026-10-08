/**
 * Lado do navegador do protocolo de confirmação (ver `confirmations.ts`):
 * envia a requisição; se o servidor responder 409 `CONFIRMATION_REQUIRED`,
 * mostra os avisos ao usuário e, se ele aceitar, reenvia com `confirm`
 * contendo os códigos aceitos. Recusou => devolve a resposta 409 original.
 */

import type { ConfirmationWarning } from "./confirmations";

export interface ConfirmableResult {
  res: Response;
  data: Record<string, unknown>;
  /** `true` quando o usuário recusou os avisos. */
  declined: boolean;
}

export async function fetchWithConfirmation(
  url: string,
  init: { method: string; body: Record<string, unknown> },
  ask: (message: string) => boolean = (message) => window.confirm(message),
): Promise<ConfirmableResult> {
  const send = (body: Record<string, unknown>) =>
    fetch(url, {
      method: init.method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  let res = await send(init.body);
  let data = await res.json().catch(() => ({}));
  if (res.status !== 409 || data?.code !== "CONFIRMATION_REQUIRED")
    return { res, data, declined: false };

  const warnings = (data.warnings ?? []) as ConfirmationWarning[];
  const message = [
    "Atenção:",
    ...warnings.map((warning) => `• ${warning.message}`),
    "",
    "Deseja continuar mesmo assim?",
  ].join("\n");
  if (!ask(message)) return { res, data, declined: true };

  const previous = (init.body.confirm as string[] | undefined) ?? [];
  res = await send({
    ...init.body,
    confirm: [
      ...new Set([...previous, ...warnings.map((warning) => warning.code)]),
    ],
  });
  data = await res.json().catch(() => ({}));
  return { res, data, declined: false };
}
