/**
 * Sessão do escritório = `tenantId` (Prisma `cuid()`). Recusa caminho,
 * ponto e qualquer id que não seja o identificador do tenant.
 */
const TENANT_SESSION_ID = /^c[a-z0-9]{20,32}$/;

export function isTenantSessionId(id: string): boolean {
  return TENANT_SESSION_ID.test(id);
}
