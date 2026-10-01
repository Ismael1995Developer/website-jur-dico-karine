"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, Plus } from "lucide-react";
import type { AgendaItem } from "@/lib/agenda/repository";
import { formatDateBR, formatDateTimeBR } from "@/lib/datas";
import { isDateOnlyAgendaItem } from "@/lib/agenda/filters";

export default function ClienteAgenda({ clienteId }: { clienteId: number }) {
  const [items, setItems] = useState<AgendaItem[] | null>(null);

  useEffect(() => {
    fetch(`/api/painel/agenda?clientId=${clienteId}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => setItems(result?.items ?? []))
      .catch(() => setItems([]));
  }, [clienteId]);

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          <CalendarClock className="h-4 w-4 text-primary" /> Agenda e
          compromissos
        </h2>
        <Link
          href={`/painel/agenda?clienteId=${clienteId}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary-dark hover:underline"
        >
          <Plus className="h-4 w-4" /> Abrir agenda
        </Link>
      </div>
      {items === null ? (
        <p className="text-sm text-gray-400">Carregando…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-gray-400">
          Nenhum compromisso vinculado a este cliente pelo identificador do
          cadastro.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {items.map((item) => (
            <li
              key={`${item.kind}-${item.id}`}
              className="flex items-start justify-between gap-3 py-3"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-gray-800">
                  {item.title}
                </span>
                <span className="block text-xs text-gray-500">
                  {item.kind.replace("_", " ")} · {item.status}
                </span>
              </span>
              <span className="shrink-0 text-xs text-gray-500">
                {isDateOnlyAgendaItem(item)
                  ? formatDateBR(item.date)
                  : formatDateTimeBR(item.date)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
