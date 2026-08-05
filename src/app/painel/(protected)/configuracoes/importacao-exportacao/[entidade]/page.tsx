import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import ImportWizard from "@/components/painel/dados/ImportWizard";
import FullImportWizard from "@/components/painel/dados/FullImportWizard";
import {
  ENTITY_LABELS,
  SLUG_TO_ENTITY,
  type EntityKind,
} from "@/lib/dados/types";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string }> };

export default async function ImportarEntidadePage({ params }: Params) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }

  const { entidade } = await params;
  const isCompleto = entidade === "completo";
  const entityKind: EntityKind | undefined = SLUG_TO_ENTITY[entidade];
  if (!isCompleto && !entityKind) {
    notFound();
  }

  const title = isCompleto
    ? "Importação completa"
    : `Importar ${ENTITY_LABELS[entityKind!]}`;

  return (
    <div className="max-w-4xl space-y-4">
      <Link
        href="/painel/configuracoes/importacao-exportacao"
        className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
      >
        <ChevronLeft className="h-4 w-4" /> Importação e exportação de dados
      </Link>
      <h1 className="text-xl font-semibold text-gray-900">{title}</h1>

      {isCompleto ? (
        <FullImportWizard />
      ) : (
        <ImportWizard entidade={entidade} label={ENTITY_LABELS[entityKind!]} />
      )}
    </div>
  );
}
