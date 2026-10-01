import { notFound } from "next/navigation";
import RecorrenciaDetail from "@/components/painel/recorrencias/RecorrenciaDetail";
import { getFinanceUiPermissions } from "@/lib/financeiro/recurrence/ui-permissions";

export const dynamic = "force-dynamic";

export default async function RecorrenciaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) notFound();

  const permissions = await getFinanceUiPermissions();
  return <RecorrenciaDetail recurrenceId={numId} permissions={permissions} />;
}
