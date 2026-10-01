"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";
import { AREA_LABELS } from "@/lib/processos/labels";
import type { AttendanceListResult } from "@/lib/atendimentos/types";
import { formatInstantDateBR } from "@/lib/datas";

export default function ClienteAtendimentos({
  clienteId,
}: {
  clienteId: number;
}) {
  const [data, setData] = useState<AttendanceListResult | null>(null);

  useEffect(() => {
    fetch(`/api/painel/atendimentos?clientId=${clienteId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .catch(() => {});
  }, [clienteId]);

  const items = data?.attendances.slice(0, 5) ?? [];

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-primary" /> Atendimentos
        </h2>
        <Link
          href="/painel/atendimentos/novo"
          className="inline-flex items-center gap-1 text-sm text-primary-dark hover:underline"
        >
          <Plus className="w-4 h-4" /> Novo atendimento
        </Link>
      </div>

      {data === null ? (
        <p className="text-sm text-gray-400">Carregando…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-gray-400">
          Nenhum atendimento para este cliente.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {items.map((a) => (
            <li
              key={a.id}
              className="flex items-center justify-between gap-2 py-2"
            >
              <span className="min-w-0">
                <span className="block text-sm text-gray-800 truncate">
                  {a.summary ?? AREA_LABELS[a.area] ?? a.area}
                </span>
                <span className="block text-xs text-gray-400">
                  {AREA_LABELS[a.area] ?? a.area}
                </span>
              </span>
              <span className="text-xs text-gray-600 shrink-0">
                {formatInstantDateBR(a.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
