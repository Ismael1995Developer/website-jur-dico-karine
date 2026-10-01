"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, HandCoins } from "lucide-react";
import { formatBRL } from "@/lib/financeiro/labels";
import { formatCnj } from "@/lib/processos/cnj";
import { cn } from "@/lib/utils";
import type { ClientFinancialSummary } from "@/lib/financeiro/client-case-receipt";
import { formatDateBR } from "@/lib/datas";

const STATUS_LABEL: Record<string, { label: string; className: string }> = {
  previsto: { label: "Previsto", className: "bg-blue-50 text-blue-700" },
  pendente: { label: "Pendente", className: "bg-amber-50 text-amber-700" },
  pago: { label: "Recebido", className: "bg-emerald-50 text-emerald-700" },
  atrasado: { label: "Atrasado", className: "bg-red-100 text-red-800" },
  cancelado: { label: "Cancelado", className: "bg-gray-100 text-gray-600" },
};

/** "RESULTADO FINANCEIRO DO CLIENTE" (Épico 07.1) — valor destinado ao
 * cliente (nunca receita do escritório): processos, acordos e o total, com
 * os registros que compõem cada soma. Some fora deste cartão -> nada a
 * mostrar (evita ruído na ficha de clientes sem histórico financeiro). */
export default function ClienteResultadoFinanceiro({
  resultado,
}: {
  resultado: ClientFinancialSummary | null;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!resultado || resultado.receipts.length === 0) return null;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-900">
        <HandCoins className="h-4 w-4 text-emerald-700" /> Resultado financeiro
        do cliente
      </h2>
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg bg-gray-50 p-3">
          <p className="text-xs text-gray-500">Processos</p>
          <p className="text-base font-bold text-gray-900">
            {formatBRL(resultado.receivedFromProcesses)}
          </p>
        </div>
        <div className="rounded-lg bg-gray-50 p-3">
          <p className="text-xs text-gray-500">Acordos</p>
          <p className="text-base font-bold text-gray-900">
            {formatBRL(resultado.receivedFromAgreements)}
          </p>
        </div>
        <div className="rounded-lg bg-emerald-50 p-3">
          <p className="text-xs text-emerald-700">Total recebido</p>
          <p className="text-base font-bold text-emerald-700">
            {formatBRL(resultado.totalReceived)}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        className="mt-3 flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-800"
      >
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 transition-transform",
            expanded && "rotate-180",
          )}
        />
        {expanded ? "Ocultar registros" : "Ver registros que compõem o total"}
      </button>

      {expanded && (
        <ul className="mt-2 divide-y divide-gray-100 border-t border-gray-100">
          {resultado.receipts.map((receipt) => {
            const meta = STATUS_LABEL[receipt.status];
            return (
              <li
                key={receipt.id}
                className="flex items-center justify-between gap-2 py-2"
              >
                <div className="min-w-0">
                  {receipt.agreementId ? (
                    <Link
                      href={`/painel/acordos/${receipt.agreementId}`}
                      className="truncate text-sm text-primary-dark hover:underline"
                    >
                      Acordo {receipt.agreementNumber}
                    </Link>
                  ) : (
                    <span className="text-sm text-gray-700">Recebimento</span>
                  )}
                  {receipt.processNumber && (
                    <p className="truncate text-xs text-gray-400">
                      Processo {formatCnj(receipt.processNumber)}
                    </p>
                  )}
                </div>
                <span className="flex shrink-0 items-center gap-2 text-xs">
                  <span className="text-gray-600">
                    {formatDateBR(receipt.dueDate)} ·{" "}
                    {formatBRL(receipt.amount)}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-medium ${meta.className}`}
                  >
                    {meta.label}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
