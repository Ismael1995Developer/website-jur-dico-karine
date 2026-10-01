import Link from "next/link";
import RecorrenciaForm from "@/components/painel/recorrencias/RecorrenciaForm";
import { getFinanceUiPermissions } from "@/lib/financeiro/recurrence/ui-permissions";

export const dynamic = "force-dynamic";

export default async function NovaRecorrenciaPage() {
  const { canCreate } = await getFinanceUiPermissions();
  if (!canCreate) {
    return (
      <div className="max-w-3xl space-y-2 py-10">
        <p role="alert" className="text-gray-700">
          Você não tem permissão para cadastrar despesas recorrentes.
        </p>
        <Link
          href="/painel/financeiro/recorrencias"
          className="text-sm text-primary-dark hover:underline"
        >
          Voltar para despesas recorrentes
        </Link>
      </div>
    );
  }
  return <RecorrenciaForm mode="create" />;
}
