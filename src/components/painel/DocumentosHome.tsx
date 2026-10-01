"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Loader2,
  FileSignature,
  Plus,
  Pencil,
  Copy,
  Trash2,
  Download,
  FileText,
} from "lucide-react";
import { downloadDocumentPdf } from "@/lib/documentos/pdf";
import {
  DOCUMENT_TYPE_LABELS,
  DOCUMENT_TYPE_BADGE,
} from "@/lib/documentos/labels";
import type { TemplateDTO, GeneratedDocDTO } from "@/lib/documentos/types";
import { formatInstantDateBR } from "@/lib/datas";

export default function DocumentosHome() {
  const [templates, setTemplates] = useState<TemplateDTO[] | null>(null);
  const [docs, setDocs] = useState<GeneratedDocDTO[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const loadTemplates = useCallback(() => {
    fetch("/api/painel/documentos/modelos")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setTemplates(d?.templates ?? []))
      .catch(() => setTemplates([]));
  }, []);

  const loadDocs = useCallback(() => {
    fetch("/api/painel/documentos")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setDocs(d?.documents ?? []))
      .catch(() => setDocs([]));
  }, []);

  useEffect(() => {
    loadTemplates();
    loadDocs();
  }, [loadTemplates, loadDocs]);

  async function duplicate(id: number) {
    setBusy(id);
    try {
      await fetch(`/api/painel/documentos/modelos/${id}/duplicar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      loadTemplates();
    } finally {
      setBusy(null);
    }
  }

  async function deleteTemplate(id: number) {
    if (!confirm("Excluir este modelo? Esta ação não pode ser desfeita."))
      return;
    setBusy(id);
    try {
      const res = await fetch(`/api/painel/documentos/modelos/${id}`, {
        method: "DELETE",
      });
      if (res.ok) loadTemplates();
      else alert("Não foi possível excluir (apenas admin pode excluir).");
    } finally {
      setBusy(null);
    }
  }

  async function deleteDoc(id: number) {
    if (!confirm("Excluir este documento gerado?")) return;
    setBusy(id);
    try {
      const res = await fetch(`/api/painel/documentos/${id}`, {
        method: "DELETE",
      });
      if (res.ok) loadDocs();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-8">
      {/* Ações */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex gap-2">
          <Link
            href="/painel/documentos/gerar"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors"
          >
            <FileSignature className="w-4 h-4" /> Gerar documento
          </Link>
          <Link
            href="/painel/documentos/modelos/novo"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors"
          >
            <Plus className="w-4 h-4" /> Novo modelo
          </Link>
        </div>
      </div>

      {/* Modelos */}
      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-400 mb-3">
          Modelos
        </h2>
        {templates === null ? (
          <Loading />
        ) : templates.length === 0 ? (
          <Empty
            icon={<FileText className="w-5 h-5" />}
            text="Nenhum modelo ainda. Crie o primeiro."
          />
        ) : (
          <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
            {templates.map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50"
              >
                <span
                  className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded ${DOCUMENT_TYPE_BADGE[t.type]}`}
                >
                  {DOCUMENT_TYPE_LABELS[t.type]}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {t.name}
                  </p>
                  <p className="text-xs text-gray-400">
                    {t.variables.length} variáve
                    {t.variables.length === 1 ? "l" : "is"}
                    {!t.isActive && " · inativo"}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Link
                    href={`/painel/documentos/modelos/${t.id}`}
                    className="p-2 text-gray-400 hover:text-primary"
                    title="Editar"
                  >
                    <Pencil className="w-4 h-4" />
                  </Link>
                  <button
                    onClick={() => duplicate(t.id)}
                    disabled={busy === t.id}
                    className="p-2 text-gray-400 hover:text-primary disabled:opacity-50"
                    title="Duplicar"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteTemplate(t.id)}
                    disabled={busy === t.id}
                    className="p-2 text-gray-400 hover:text-red-600 disabled:opacity-50"
                    title="Excluir"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Documentos gerados */}
      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-400 mb-3">
          Documentos gerados
        </h2>
        {docs === null ? (
          <Loading />
        ) : docs.length === 0 ? (
          <Empty
            icon={<FileSignature className="w-5 h-5" />}
            text="Nenhum documento gerado ainda."
          />
        ) : (
          <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
            {docs.map((d) => (
              <div
                key={d.id}
                className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50"
              >
                <span
                  className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded ${DOCUMENT_TYPE_BADGE[d.type]}`}
                >
                  {DOCUMENT_TYPE_LABELS[d.type]}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {d.title}
                  </p>
                  <p className="text-xs text-gray-400 truncate">
                    {d.clientName ?? "—"}
                    {d.processNumber ? ` · ${d.processNumber}` : ""} ·{" "}
                    {formatInstantDateBR(d.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => void downloadDocumentPdf(d.title, d.content)}
                    className="p-2 text-gray-400 hover:text-primary"
                    title="Baixar PDF"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteDoc(d.id)}
                    disabled={busy === d.id}
                    className="p-2 text-gray-400 hover:text-red-600 disabled:opacity-50"
                    title="Excluir"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Loading() {
  return (
    <div className="flex items-center gap-2 text-gray-400 py-10 justify-center">
      <Loader2 className="w-5 h-5 animate-spin" /> Carregando…
    </div>
  );
}

function Empty({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="border border-dashed border-gray-200 rounded-xl p-8 text-center text-sm text-gray-400 flex flex-col items-center gap-2">
      {icon}
      {text}
    </div>
  );
}
