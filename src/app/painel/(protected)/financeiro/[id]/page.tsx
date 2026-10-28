import { notFound } from "next/navigation";
import FinanceiroDetail from "@/components/painel/FinanceiroDetail";
import { financeListHref } from "@/lib/financeiro/page-state";

export const dynamic = "force-dynamic";

export default async function LancamentoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ voltar?: string | string[] }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isFinite(numId)) notFound();
  // `?voltar=` traz o estado da lista (aba, período, filtros); relido e
  // reescrito só com as chaves conhecidas — nunca leva para fora do painel.
  const { voltar } = await searchParams;
  const backHref = financeListHref(typeof voltar === "string" ? voltar : null);

  return <FinanceiroDetail entryId={numId} backHref={backHref} />;
}
