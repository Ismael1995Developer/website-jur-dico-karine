/** Dispara a exportação Excel de uma entidade com os filtros atuais da tela e baixa o arquivo. */
export async function downloadExport(
  entidade: "clientes" | "processos" | "acordos",
  filters: Record<string, unknown>,
): Promise<string | null> {
  const res = await fetch(`/api/painel/dados/${entidade}/exportar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(filters),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    return (data.error as string) || "Não foi possível exportar.";
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${entidade}-exportado.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
  return null;
}
