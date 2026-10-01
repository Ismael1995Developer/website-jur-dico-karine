"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileSignature } from "lucide-react";
import { downloadDocumentPdf } from "@/lib/documentos/pdf";
import {
  DOCUMENT_TYPE_LABELS,
  DOCUMENT_TYPE_BADGE,
} from "@/lib/documentos/labels";
import type { GeneratedDocListResult } from "@/lib/documentos/types";
import { formatInstantDateBR } from "@/lib/datas";

export default function ClienteDocumentos({
  clienteId,
}: {
  clienteId: number;
}) {
  const [data, setData] = useState<GeneratedDocListResult | null>(null);

  useEffect(() => {
    fetch(`/api/painel/documentos?clientId=${clienteId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .catch(() => {});
  }, [clienteId]);

  const docs = data?.documents.slice(0, 5) ?? [];

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
          <FileSignature className="w-4 h-4 text-primary" /> Documentos
        </h2>
        <Link
          href={`/painel/documentos/gerar?clienteId=${clienteId}`}
          className="inline-flex items-center gap-1 text-sm text-primary-dark hover:underline"
        >
          <FileSignature className="w-4 h-4" /> Gerar documento
        </Link>
      </div>

      {data === null ? (
        <p className="text-sm text-gray-400">Carregando…</p>
      ) : docs.length === 0 ? (
        <p className="text-sm text-gray-400">
          Nenhum documento gerado para este cliente.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {docs.map((d) => (
            <li
              key={d.id}
              className="flex items-center justify-between gap-2 py-2"
            >
              <button
                onClick={() => void downloadDocumentPdf(d.title, d.content)}
                className="text-sm text-primary-dark hover:underline truncate text-left"
                title="Baixar PDF"
              >
                {d.title}
              </button>
              <span className="flex items-center gap-2 shrink-0 text-xs">
                <span className="text-gray-600">
                  {formatInstantDateBR(d.createdAt)}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full font-medium ${DOCUMENT_TYPE_BADGE[d.type]}`}
                >
                  {DOCUMENT_TYPE_LABELS[d.type]}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
