/**
 * Sessão do escritório = `tenantId`. Aceita cuid e slug curto (`karine`).
 * Só letras minúsculas, números, hífen e underscore: sem ponto, barra ou `..`,
 * para o id poder ser nome de pasta sem path traversal.
 */
const TENANT_SESSION_ID = /^[a-z0-9][a-z0-9_-]{2,40}$/;

export function isTenantSessionId(id: string): boolean {
  return TENANT_SESSION_ID.test(id);
}
