import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import ImportExportHome from "@/components/painel/dados/ImportExportHome";

export const dynamic = "force-dynamic";

export default async function ImportacaoExportacaoPage() {
  const user = await getCurrentUser();
  // Mesma restrição da página de Configurações: só ADMIN.
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  return <ImportExportHome />;
}
