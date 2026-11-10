"use client";

/** Publicações do SIJ vinculadas a um processo (detalhe do processo). A
 * triagem em si fica na caixa de publicações (Atualizações). */

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, ExternalLink, FileText } from "lucide-react";
import { formatDateBR } from "@/lib/datas";
import type { PublicationDTO } from "@/lib/publicacoes/repository";

const STATUS_LABEL: Record<string, string> = {
  VINCULADA: "Aguardando triagem",
  TRATADA: "Tratada",
  DESCARTADA: "Descartada",
};

export default function ProcessoPublicacoes({
  processId,
}: {
  processId: number;
}) {
  const [items, setItems] = useState<PublicationDTO[] | null>(null);
  const [total, setTotal] = useState(0);
  const [expanded, setExpanded] = useState<number | null>(null);

  useEffect(() => {
    fetch(`/api/painel/publicacoes/caixa?processId=${processId}&pageSize=20`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setItems(d?.items ?? []);
        setTotal(d?.total ?? 0);
      })
      .catch(() => setItems([]));
  }, [processId]);

  if (!items || items.length === 0) return null;

  return (
    <section className="rounded-xl border border-gray-200 bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-gray-900">
          Publicações (SIJ) <span className="text-gray-400">{total}</span>
        </h2>
        <Link
          href={`/painel/atualizacoes?processo=${processId}`}
          className="text-sm text-primary-dark hover:underline"
        >
          Caixa de publicações
        </Link>
      </div>
      <ul className="divide-y divide-gray-100">
        {items.map((publication) => (
          <li key={publication.id} className="px-4 py-3">
            <div className="flex items-start gap-3">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-gray-800">
                  <strong className="font-semibold">
                    {publication.categoryLabel}
                  </strong>
                  <span className="text-gray-400">
                    {" "}
                    · {formatDateBR(publication.availableAt)}
                    {publication.orgao ? ` · ${publication.orgao}` : ""}
                  </span>
                </p>
                <p className="text-xs text-gray-500">
                  {STATUS_LABEL[publication.status] ?? publication.status}
                  {publication.handleNote ? ` — ${publication.handleNote}` : ""}
                </p>
                <p
                  className={`mt-1 text-xs leading-5 text-gray-600 ${expanded === publication.id ? "whitespace-pre-wrap" : "line-clamp-2"}`}
                >
                  {publication.text}
                </p>
                <div className="mt-1 flex flex-wrap gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setExpanded(
                        expanded === publication.id ? null : publication.id,
                      )
                    }
                    className="inline-flex items-center gap-1 text-primary-dark hover:underline"
                  >
                    {expanded === publication.id ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    {expanded === publication.id
                      ? "Ocultar texto"
                      : "Ver texto completo"}
                  </button>
                  {publication.link && (
                    <a
                      href={publication.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-gray-500 hover:text-primary"
                    >
                      Abrir no tribunal <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
