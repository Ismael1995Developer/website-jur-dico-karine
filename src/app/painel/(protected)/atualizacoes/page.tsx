import AtualizacoesProcessuais from "@/components/painel/AtualizacoesProcessuais";
import CaixaPublicacoes from "@/components/painel/publicacoes/CaixaPublicacoes";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Atualizações processuais | Sistema Karine Paulino",
};

export default async function AtualizacoesPage({
  searchParams,
}: {
  searchParams: Promise<{ processo?: string }>;
}) {
  const { processo } = await searchParams;
  const parsed = processo ? Number(processo) : NaN;
  // ?processo=ID — vindo do badge de sugestão no Kanban.
  const processId = Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
  const user = await getCurrentUser();
  const isAdmin = user?.role === "ADMIN" && user.kind !== "AI";
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900">
          Atualizações processuais
        </h1>
        <p className="text-sm text-gray-500">
          Publicações importadas do SIJ para triagem e, abaixo, a consulta ao
          vivo do DJEN pela OAB.
        </p>
      </div>
      <CaixaPublicacoes isAdmin={isAdmin} initialProcessId={processId} />
      <AtualizacoesProcessuais compact={false} />
    </div>
  );
}
