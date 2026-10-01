/**
 * Permissões de TELA do Financeiro (F3) — só no servidor (páginas). Mesma
 * regra de `requirePermission`: ADMIN passa sempre; os demais pela permissão
 * efetiva (cargo + overrides). Serve para esconder botões; a API continua
 * sendo a autoridade (cada rota exige a sua permissão).
 */

import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions/engine";
import { getEffectivePermissions } from "@/lib/permissions/repository";
import {
  NO_FINANCE_PERMISSIONS,
  type FinanceUiPermissions,
} from "./presentation";

export async function getFinanceUiPermissions(): Promise<FinanceUiPermissions> {
  const user = await getCurrentUser();
  if (!user) return NO_FINANCE_PERMISSIONS;
  if (user.role === "ADMIN") {
    return { canView: true, canCreate: true, canEdit: true, canDelete: true };
  }
  const permissions = await getEffectivePermissions(user.id);
  return {
    canView: Boolean(can(permissions, "finance", "VIEW")),
    canCreate: Boolean(can(permissions, "finance", "CREATE")),
    canEdit: Boolean(can(permissions, "finance", "EDIT")),
    canDelete: Boolean(can(permissions, "finance", "DELETE")),
  };
}
