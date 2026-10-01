"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileUp,
  Loader2,
} from "lucide-react";
import {
  BATCH_STATUS_LABELS,
  ENTITY_LABELS,
  type EntityKind,
} from "@/lib/dados/types";
import { formatDateTimeBR } from "@/lib/datas";

interface HistoryEntry {
  id: number;
  kind: "import" | "export";
  entityType: string;
  fileName: string;
  status: string | null;
  rowCount: number;
  userName: string | null;
  createdAt: string;
}

export default function HistoryTable() {
  const [items, setItems] = useState<HistoryEntry[] | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pageSize = 20;

  const load = useCallback(async () => {
    const res = await fetch(`/api/painel/dados/historico?page=${page}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3">Entidade</th>
              <th className="px-4 py-3">Arquivo</th>
              <th className="px-4 py-3">Situação</th>
              <th className="px-4 py-3">Registros</th>
              <th className="px-4 py-3">Responsável</th>
              <th className="px-4 py-3">Data</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items === null && (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-10 text-center text-gray-400"
                >
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            )}
            {items?.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-10 text-center text-gray-400"
                >
                  Nenhuma importação ou exportação ainda.
                </td>
              </tr>
            )}
            {items?.map((item) => (
              <tr key={`${item.kind}-${item.id}`} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1.5 text-gray-600">
                    {item.kind === "import" ? (
                      <FileUp className="h-4 w-4" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    {item.kind === "import" ? "Importação" : "Exportação"}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {ENTITY_LABELS[item.entityType as EntityKind] ??
                    item.entityType}
                </td>
                <td className="px-4 py-3 text-gray-600">{item.fileName}</td>
                <td className="px-4 py-3">
                  {item.status ? (
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                      {BATCH_STATUS_LABELS[
                        item.status as keyof typeof BATCH_STATUS_LABELS
                      ] ?? item.status}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-4 py-3 text-gray-600">{item.rowCount}</td>
                <td className="px-4 py-3 text-gray-600">
                  {item.userName ?? "—"}
                </td>
                <td className="px-4 py-3 text-gray-500">
                  {formatDateTimeBR(item.createdAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {total > pageSize && (
        <div className="flex items-center justify-between text-sm text-gray-500">
          <span>
            {total} registro(s) · página {page} de {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-gray-200 p-2 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-gray-200 p-2 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
