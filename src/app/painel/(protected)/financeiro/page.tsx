import { Suspense } from "react";
import FinanceiroList from "@/components/painel/FinanceiroList";

export const dynamic = "force-dynamic";

export default function FinanceiroPage() {
  // A tela lê aba, período e filtros da URL (useSearchParams).
  return (
    <Suspense fallback={<p className="text-sm text-gray-600">Carregando…</p>}>
      <FinanceiroList />
    </Suspense>
  );
}
