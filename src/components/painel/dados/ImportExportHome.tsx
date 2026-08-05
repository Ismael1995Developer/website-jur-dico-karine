"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ClipboardList,
  Download,
  FileUp,
  Handshake,
  History,
  Scale,
  UserSquare2,
} from "lucide-react";
import ExportPanel from "./ExportPanel";
import HistoryTable from "./HistoryTable";

const ENTITY_CARDS = [
  { slug: "clientes", label: "Clientes", icon: UserSquare2 },
  { slug: "processos", label: "Processos", icon: Scale },
  { slug: "acordos", label: "Acordos", icon: Handshake },
] as const;

type Tab = "clientes" | "processos" | "acordos" | "completa" | "historico";

export default function ImportExportHome() {
  const [tab, setTab] = useState<Tab>("clientes");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">
          Importação e exportação de dados
        </h1>
        <p className="text-sm text-gray-500">
          Importe, atualize e exporte clientes, processos e acordos em massa
          utilizando arquivos Excel.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        {ENTITY_CARDS.map((card) => (
          <TabButton
            key={card.slug}
            active={tab === card.slug}
            onClick={() => setTab(card.slug)}
            icon={card.icon}
          >
            {card.label}
          </TabButton>
        ))}
        <TabButton
          active={tab === "completa"}
          onClick={() => setTab("completa")}
          icon={FileUp}
        >
          Importação completa
        </TabButton>
        <TabButton
          active={tab === "historico"}
          onClick={() => setTab("historico")}
          icon={History}
        >
          Histórico
        </TabButton>
      </div>

      {tab !== "historico" && tab !== "completa" && <EntityPanel slug={tab} />}
      {tab === "completa" && <FullImportPanel />}
      {tab === "historico" && <HistoryTable />}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
        active ? "bg-primary text-white" : "text-gray-600 hover:bg-gray-100"
      }`}
    >
      <Icon className="h-4 w-4" /> {children}
    </button>
  );
}

function EntityPanel({ slug }: { slug: "clientes" | "processos" | "acordos" }) {
  const card = ENTITY_CARDS.find((c) => c.slug === slug)!;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex items-center gap-2">
          <card.icon className="h-5 w-5 text-primary" />
          <h2 className="font-semibold text-gray-900">{card.label}</h2>
        </div>
        <p className="mt-2 text-sm text-gray-500">
          Baixe o modelo, importe um arquivo preenchido ou consulte o histórico
          dessa entidade.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href={`/api/painel/dados/${slug}/modelo`}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Download className="h-4 w-4" /> Baixar modelo Excel
          </a>
          <Link
            href={`/painel/configuracoes/importacao-exportacao/${slug}`}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white hover:bg-primary-dark"
          >
            <FileUp className="h-4 w-4" /> Importar Excel
          </Link>
        </div>
      </div>

      <ExportPanel entidade={slug} />
    </div>
  );
}

function FullImportPanel() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-primary" />
          <h2 className="font-semibold text-gray-900">Importação completa</h2>
        </div>
        <p className="mt-2 text-sm text-gray-500">
          Um único arquivo com as planilhas Clientes, Processos e Acordos —
          processadas nessa ordem. Um Processo pode referenciar um Cliente da
          mesma planilha (por código externo ou CPF/CNPJ).
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href="/api/painel/dados/modelo-completo"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Download className="h-4 w-4" /> Baixar modelo completo
          </a>
          <Link
            href="/painel/configuracoes/importacao-exportacao/completo"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white hover:bg-primary-dark"
          >
            <FileUp className="h-4 w-4" /> Importar arquivo completo
          </Link>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex items-center gap-2">
          <Download className="h-5 w-5 text-primary" />
          <h2 className="font-semibold text-gray-900">
            Exportar base completa
          </h2>
        </div>
        <p className="mt-2 text-sm text-gray-500">
          Um workbook com 3 planilhas (Clientes, Processos, Acordos), relações
          preservadas por ID.
        </p>
        <form
          action="/api/painel/dados/exportar-completo"
          method="POST"
          className="mt-4"
        >
          <ExportCompleteButton />
        </form>
      </div>
    </div>
  );
}

function ExportCompleteButton() {
  const [busy, setBusy] = useState(false);
  async function handleClick() {
    setBusy(true);
    try {
      const res = await fetch("/api/painel/dados/exportar-completo", {
        method: "POST",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(data.error || "Não foi possível exportar.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "base-completa-exportada.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50"
    >
      <Download className="h-4 w-4" />{" "}
      {busy ? "Exportando…" : "Exportar base completa"}
    </button>
  );
}
