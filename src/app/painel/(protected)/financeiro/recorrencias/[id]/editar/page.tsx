import Link from "next/link";
import { notFound } from "next/navigation";
import RecorrenciaEdit from "@/components/painel/recorrencias/RecorrenciaEdit";
import { getFinanceUiPermissions } from "@/lib/financeiro/recurrence/ui-permissions";

export const dynamic = "force-dynamic";

export default async function EditarRecorrenciaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) notFound();

  const { canEdit } = await getFinanceUiPermissions();
  if (!canEdit) {
    return (
      <div className="max-w-3xl space-y-2 py-10">
        <p role="alert" className="text-gray-700">
          Você não tem permissão para editar despesas recorrentes.
        </p>
        <Link
          href={`/painel/financeiro/recorrencias/${numId}`}
          className="text-sm text-primary-dark hover:underline"
        >
          Voltar para a recorrência
        </Link>
      </div>
    );
  }
  return <RecorrenciaEdit recurrenceId={numId} />;
}
