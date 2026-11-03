import { requireAdmin } from "@/lib/auth";
import {
  requireTenantPermission,
  resolveTenantContext,
} from "@/lib/tenant/context";
import type { CurrentUser } from "@/lib/auth";

/** A sessão é sempre o tenant resolvido no servidor. */
export async function requireChatView(): Promise<{
  user: CurrentUser;
  tenantId: string;
}> {
  const { user, tenant } = await requireTenantPermission("chat", "VIEW");
  return { user, tenantId: tenant.tenantId };
}

export async function requireChatSend(): Promise<{
  user: CurrentUser;
  tenantId: string;
}> {
  const { user, tenant } = await requireTenantPermission("chat", "CREATE");
  return { user, tenantId: tenant.tenantId };
}

/** Parear, resetar e desconectar ficam na área de administrador. */
export async function requireChatAdmin(): Promise<{
  user: CurrentUser;
  tenantId: string;
}> {
  const user = await requireAdmin();
  const tenant = await resolveTenantContext(user.id, {
    pinnedTenantId: user.apiKeyTenantId,
  });
  return { user, tenantId: tenant.tenantId };
}
