/**
 * Uma linha JSON por chamada autenticada por chave de API (ou recusada),
 * direto no stdout: o `removeConsole` do build de produção apaga
 * `console.log/info`. Nunca grava a chave, o header `Authorization` nem a
 * query string — só id da chave, agente, tenant, método e caminho.
 */

export type ApiKeyAccessEvent =
  | "API_KEY_ACCESS"
  | "API_KEY_REJECTED"
  | "API_KEY_RATE_LIMITED";

export interface ApiKeyAccessFields {
  keyId?: string;
  userId?: number;
  tenantId?: string;
  method: string | null;
  path: string | null;
}

export function logApiKeyAccess(
  event: ApiKeyAccessEvent,
  fields: ApiKeyAccessFields,
  now: Date = new Date(),
): void {
  const line = JSON.stringify({ event, at: now.toISOString(), ...fields });
  try {
    process.stdout.write(`${line}\n`);
  } catch {
    // Log nunca derruba a requisição.
  }
}
