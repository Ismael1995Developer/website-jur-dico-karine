import ProcessoForm from "@/components/painel/ProcessoForm";

export const dynamic = "force-dynamic";

export default async function NovoProcessoPage({
  searchParams,
}: {
  searchParams: Promise<{ clienteId?: string; publicacaoId?: string }>;
}) {
  const { clienteId, publicacaoId } = await searchParams;
  const parsed = clienteId ? Number(clienteId) : NaN;
  const initialClientId = Number.isFinite(parsed) ? parsed : undefined;
  // "Cadastrar processo a partir da publicação" (caixa do SIJ).
  const publication = publicacaoId ? Number(publicacaoId) : NaN;
  const fromPublicationId =
    Number.isInteger(publication) && publication > 0 ? publication : undefined;

  return (
    <ProcessoForm
      initialClientId={initialClientId}
      fromPublicationId={fromPublicationId}
    />
  );
}
