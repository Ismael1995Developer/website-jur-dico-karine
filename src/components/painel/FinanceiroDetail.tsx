"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import PanelBreadcrumbs from "@/components/painel/PanelBreadcrumbs";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  Pencil,
  Trash2,
  Loader2,
  CircleCheck,
  CircleDashed,
  Repeat,
} from "lucide-react";
import {
  ENTRY_STATUS_META,
  ENTRY_TYPE_LABELS,
  CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  formatBRL,
} from "@/lib/financeiro/labels";
import type { EntryDetailResult } from "@/lib/financeiro/types";
import { formatDateBR, parseDateInput, saoPauloDateKey } from "@/lib/datas";
import { parseMoneyInput } from "@/lib/money";
import { fetchWithConfirmation } from "@/lib/financeiro/confirm-client";
import { OCCURRENCE_CANCEL_NOTE } from "@/lib/financeiro/recurrence/presentation";

export default function FinanceiroDetail({
  entryId,
  backHref = "/painel/financeiro",
}: {
  entryId: number;
  /** Lista do Financeiro com o estado de onde o usuário veio. */
  backHref?: string;
}) {
  const router = useRouter();
  const [data, setData] = useState<EntryDetailResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/painel/financeiro/${entryId}`);
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [entryId]);

  useEffect(() => {
    load();
  }, [load]);

  const setPaid = async (id: number, paid: boolean) => {
    const target =
      data?.title.find((item) => item.id === id) ??
      (data?.entry.id === id ? data.entry : undefined);
    let payload: Record<string, unknown> = { paid };
    if (paid) {
      const informed = window.prompt(
        "Data efetiva do pagamento (DD/MM/AAAA):",
        formatDateBR(saoPauloDateKey()),
      );
      if (!informed) return;
      // O usuário informa DD/MM/AAAA; a API recebe o valor técnico YYYY-MM-DD.
      const paidAt = parseDateInput(informed);
      if (!paidAt) {
        alert(
          "Data inválida. Informe uma data que exista, no formato DD/MM/AAAA (ex.: 30/09/2026).",
        );
        return;
      }
      // Parcial: informa-se o que entrou agora; a API recebe o total pago.
      const partial = target?.status === "parcial";
      const alreadyPaid = partial ? (target?.paidAmount ?? 0) : 0;
      const informedAmount = window.prompt(
        partial
          ? `Já pago ${formatBRL(alreadyPaid)}; saldo ${formatBRL(target?.remainingAmount ?? 0)}.\nValor recebido agora (R$):`
          : "Valor efetivamente pago (R$) — menor que o valor deixa o lançamento parcial:",
        String(
          (partial ? target?.remainingAmount : target?.amount) ?? "",
        ).replace(".", ","),
      );
      if (!informedAmount) return;
      const nowPaid = parseMoneyInput(informedAmount);
      if (!Number.isFinite(nowPaid) || nowPaid <= 0) {
        alert("Valor inválido.");
        return;
      }
      payload = {
        paid: true,
        paidAt,
        paidAmount: Math.round((alreadyPaid + nowPaid) * 100) / 100,
      };
    }
    setBusy(true);
    try {
      const {
        res,
        data: body,
        declined,
      } = await fetchWithConfirmation(`/api/painel/financeiro/${id}`, {
        method: "PATCH",
        body: payload,
      });
      if (declined) return;
      if (res.ok) load();
      else alert((body.error as string) || "Não foi possível atualizar.");
    } finally {
      setBusy(false);
    }
  };

  const cancelEntry = async (id: number, estorno = false) => {
    const reason = window.prompt(
      estorno
        ? "Motivo do estorno:"
        : data?.entry.recurrenceId
          ? `${OCCURRENCE_CANCEL_NOTE}

Motivo do cancelamento:`
          : "Motivo do cancelamento:",
    );
    if (!reason || !reason.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/painel/financeiro/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ canceled: true, cancelReason: reason.trim() }),
      });
      if (res.ok) load();
      else {
        const d = await res.json().catch(() => ({}));
        alert(
          d.error ||
            (estorno
              ? "Não foi possível estornar."
              : "Não foi possível cancelar."),
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const remove = async (scopeTitle: boolean) => {
    const msg = scopeTitle
      ? "Excluir o título inteiro (todas as parcelas)?"
      : "Excluir este lançamento?";
    if (!confirm(msg)) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/painel/financeiro/${entryId}${scopeTitle ? "?scope=title" : ""}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        router.push(backHref);
        router.refresh();
      } else if (res.status === 403) {
        alert("Apenas administradores podem excluir lançamentos.");
      } else {
        // 409 traz a orientação do domínio (ex.: pago ou recorrente → cancelar).
        const d = await res.json().catch(() => ({}));
        alert(
          res.status === 409 && d.error ? d.error : "Não foi possível excluir.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-gray-400 py-20 justify-center">
        <Loader2 className="w-5 h-5 animate-spin" /> Carregando lançamento…
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="text-center py-20">
        <p className="text-gray-500">Lançamento não encontrado.</p>
        <Link
          href={backHref}
          className="text-primary-dark hover:underline text-sm"
        >
          Voltar para a lista
        </Link>
      </div>
    );
  }

  const { entry, title, recurrence } = data;
  const isRecurrent = entry.recurrenceId != null;
  const isReceita = entry.type === "receita";
  const canReverseExpense =
    !isReceita && (entry.status === "pago" || entry.status === "parcial");
  const isTitle = entry.installmentTotal > 1;
  const meta = ENTRY_STATUS_META[entry.status];
  const paidCount = title.filter((t) => t.status === "pago").length;
  const titleTotal = title.reduce((s, t) => s + t.amount, 0);

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Trilha + voltar explícitos: não dependem do histórico do navegador
          e devolvem a lista com o mesmo período e filtros. */}
      <div className="space-y-2">
        <PanelBreadcrumbs
          items={[
            { label: "Início", href: "/painel" },
            { label: "Financeiro", href: backHref },
            { label: entry.description },
          ]}
        />
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 rounded text-sm text-gray-600 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden /> Voltar para a lista
        </Link>
      </div>

      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-gray-900">
              {entry.description}
            </h1>
            {/* Despesa em rose (não bg-red-*: o globals.css força texto
                branco nessas classes e o selo ficava ilegível). */}
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-medium ${isReceita ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-800"}`}
            >
              {ENTRY_TYPE_LABELS[entry.type]}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-medium ${meta.badge}`}
            >
              {meta.label}
            </span>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {isReceita ? "+" : "−"} {formatBRL(entry.amount)}
            {isTitle &&
              ` · parcela ${entry.installmentNumber}/${entry.installmentTotal}`}
          </p>
          {entry.status === "parcial" && (
            <p className="text-sm text-sky-800 mt-1">
              Pago {formatBRL(entry.paidAmount ?? 0)} · falta{" "}
              {formatBRL(entry.remainingAmount)}
            </p>
          )}
          {entry.canceledPaidAmount != null && (
            <p className="text-sm text-gray-600 mt-1">
              Cancelado com pagamento registrado:{" "}
              {formatBRL(entry.canceledPaidAmount)} em{" "}
              {formatDateBR(entry.canceledPaidAt)} (preservado para histórico)
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setPaid(entry.id, entry.status !== "pago")}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors disabled:opacity-50"
          >
            {entry.status === "pago" ? (
              <CircleCheck className="w-4 h-4" />
            ) : (
              <CircleDashed className="w-4 h-4" />
            )}
            {entry.status === "pago"
              ? "Reabrir"
              : entry.status === "parcial"
                ? "Completar pagamento"
                : "Dar baixa"}
          </button>
          <Link
            href={`/painel/financeiro/${entryId}/editar`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors"
          >
            <Pencil className="w-4 h-4" /> Editar
          </Link>
          {canReverseExpense && (
            <button
              onClick={() => cancelEntry(entry.id, true)}
              disabled={busy}
              title="Estorna a despesa paga — sai do caixa e guarda a baixa"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-200 text-amber-700 text-sm font-medium hover:bg-amber-50 transition-colors disabled:opacity-50"
            >
              <Ban className="w-4 h-4" /> Estornar
            </button>
          )}
          {entry.status !== "cancelado" &&
            entry.status !== "pago" &&
            !canReverseExpense && (
              <button
                onClick={() => cancelEntry(entry.id)}
                disabled={busy}
                title="Cancela sem excluir — preserva o histórico"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-200 text-amber-700 text-sm font-medium hover:bg-amber-50 transition-colors disabled:opacity-50"
              >
                <Ban className="w-4 h-4" /> Cancelar
              </button>
            )}
          {/* Ocorrência de despesa recorrente não é excluída: o período
              seria recriado pela sincronização — cancela-se (pula o mês). */}
          {!isRecurrent && (
            <button
              onClick={() => remove(false)}
              disabled={busy}
              title={
                entry.status === "pago"
                  ? "Lançamentos recebidos/pagos não podem ser excluídos"
                  : undefined
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" /> Excluir
            </button>
          )}
        </div>
      </div>

      {isRecurrent && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
          <p className="flex items-center gap-1.5 font-medium">
            <Repeat className="w-4 h-4" aria-hidden /> Origem: despesa
            recorrente
          </p>
          <p className="mt-1">
            Recorrência: {recurrence?.description ?? entry.description}
            {entry.recurrenceId && (
              <>
                {" · "}
                <Link
                  href={`/painel/financeiro/recorrencias/${entry.recurrenceId}`}
                  className="font-semibold underline"
                >
                  Ver recorrência
                </Link>
                {entry.status !== "cancelado" && entry.status !== "pago" && (
                  <>
                    {" · "}
                    <Link
                      href={`/painel/financeiro/recorrencias/${entry.recurrenceId}/editar?de=${entry.dueDate.slice(5, 7)}-${entry.dueDate.slice(0, 4)}`}
                      className="font-semibold underline"
                    >
                      Alterar esta e as próximas
                    </Link>
                  </>
                )}
              </>
            )}
          </p>
          {entry.status !== "cancelado" && entry.status !== "pago" && (
            <p className="mt-1 text-sky-800">{OCCURRENCE_CANCEL_NOTE}</p>
          )}
        </div>
      )}

      {/* Ficha */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
          {entry.clientId && entry.clientName && (
            <div>
              <dt className="text-xs font-medium text-gray-400 uppercase tracking-wide">
                Cliente
              </dt>
              <dd className="text-sm">
                <Link
                  href={`/painel/clientes/${entry.clientId}?tab=financeiro&entryId=${entry.id}`}
                  className="text-primary-dark hover:underline"
                >
                  {entry.clientName}
                </Link>
              </dd>
            </div>
          )}
          {/* Despesa recorrente é do escritório por definição (sem cliente):
              o aviso de "vincular cliente" não se aplica a ela. */}
          {!entry.clientId && !isRecurrent && (
            <div className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                Cliente não vinculado
              </dt>
              <dd className="mt-1 text-sm text-amber-800">
                Vincule este lançamento antes de navegar para uma pasta de
                cliente.{" "}
                <Link
                  href={`/painel/financeiro/${entry.id}/editar`}
                  className="font-semibold underline"
                >
                  Vincular agora
                </Link>
              </dd>
            </div>
          )}
          {entry.clientId && (
            <div>
              <dt className="text-xs font-medium text-gray-400 uppercase tracking-wide">
                Pasta de documentos
              </dt>
              <dd className="text-sm">
                <Link
                  href={`/painel/clientes/${entry.clientId}?tab=documentos`}
                  className="text-primary-dark hover:underline"
                >
                  Abrir documentos do cliente
                </Link>
              </dd>
            </div>
          )}
          <Item label="Processo" value={entry.processNumber ?? null} />
          <Item
            label="Categoria"
            value={
              entry.category
                ? CATEGORY_LABELS[entry.category] || entry.category
                : null
            }
          />
          <Item
            label="Forma de pagamento"
            value={
              entry.paymentMethod
                ? PAYMENT_METHOD_LABELS[entry.paymentMethod] ||
                  entry.paymentMethod
                : null
            }
          />
          <Item label="Vencimento" value={formatDateBR(entry.dueDate)} />
          <Item
            label="Competência"
            value={entry.competenceMonth ?? "mês do vencimento"}
          />
          <Item
            label="Pago em"
            value={entry.paidAt ? formatDateBR(entry.paidAt) : null}
          />
          <Item label="Observações" value={entry.notes} wide />
        </dl>
      </div>

      {/* Título parcelado */}
      {isTitle && (
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-gray-900">
              Parcelas do título
            </h2>
            <span className="text-xs text-gray-500">
              {paidCount}/{title.length} pagas · total {formatBRL(titleTotal)}
            </span>
          </div>
          <ul className="divide-y divide-gray-100">
            {title.map((t) => {
              const tMeta = ENTRY_STATUS_META[t.status];
              return (
                <li key={t.id} className="flex items-center gap-3 py-2.5">
                  <button
                    onClick={() => setPaid(t.id, t.status !== "pago")}
                    disabled={busy}
                    title={t.status === "pago" ? "Reabrir" : "Dar baixa"}
                    className="text-gray-400 hover:text-emerald-600 shrink-0"
                  >
                    {t.status === "pago" ? (
                      <CircleCheck className="w-5 h-5 text-emerald-500" />
                    ) : (
                      <CircleDashed className="w-5 h-5" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0">
                    <Link
                      href={`/painel/financeiro/${t.id}`}
                      className={`text-sm ${t.id === entry.id ? "font-semibold text-gray-900" : "text-gray-700 hover:underline"}`}
                    >
                      Parcela {t.installmentNumber}/{t.installmentTotal}
                    </Link>
                    <p className="text-xs text-gray-400">
                      Vence {formatDateBR(t.dueDate)}
                    </p>
                  </div>
                  <span className="text-sm text-gray-700">
                    {formatBRL(t.amount)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-medium ${tMeta.badge}`}
                  >
                    {tMeta.label}
                  </span>
                </li>
              );
            })}
          </ul>
          <button
            onClick={() => remove(true)}
            disabled={busy}
            className="mt-3 text-xs text-red-600 hover:underline"
          >
            Excluir título inteiro
          </button>
        </div>
      )}
    </div>
  );
}

function Item({
  label,
  value,
  wide,
}: {
  label: string;
  value: string | null;
  wide?: boolean;
}) {
  if (!value) return null;
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <dt className="text-xs font-medium text-gray-400 uppercase tracking-wide">
        {label}
      </dt>
      <dd className="text-sm text-gray-800 whitespace-pre-wrap">{value}</dd>
    </div>
  );
}
