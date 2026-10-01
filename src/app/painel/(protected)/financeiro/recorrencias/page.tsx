import RecorrenciasList from "@/components/painel/recorrencias/RecorrenciasList";
import { getFinanceUiPermissions } from "@/lib/financeiro/recurrence/ui-permissions";

export const dynamic = "force-dynamic";

/** Despesas recorrentes (aba Financeiro). Abrir a página só lê — a geração
 * vem da rotina agendada ou da ação explícita "Sincronizar recorrências". */
export default async function RecorrenciasPage() {
  const permissions = await getFinanceUiPermissions();
  return <RecorrenciasList permissions={permissions} />;
}
