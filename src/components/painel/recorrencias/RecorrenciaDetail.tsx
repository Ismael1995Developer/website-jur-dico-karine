"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CirclePause,
  CirclePlay,
  CircleStop,
  Loader2,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formatDateBR, formatDateTimeBR } from "@/lib/datas";
import {
  CATEGORY_LABELS,
  ENTRY_STATUS_META,
  PAYMENT_METHOD_LABELS,
  formatBRL,
} from "@/lib/financeiro/labels";
import {
  deleteRecurrence,
  getRecurrence,
  runRecurrenceAction,
} from "@/lib/financeiro/recurrence/api-client";
import {
  IDLE_ACTION_FLOW,
  RECURRENCE_CONFIRMATIONS,
  recurrenceActionFlow,
  dueDescription,
  frequencyDescription,
  periodLabel,
  recurrenceActions,
  type FinanceUiPermissions,
  type RecurrenceActionFlowEvent,
  type RecurrenceActionFlowState,
  type RecurrenceConfirmAction,
} from "@/lib/financeiro/recurrence/presentation";
import type { RecurrenceDetailDTO } from "@/lib/financeiro/recurrence/types";
import { FeedbackMessage } from "./FeedbackMessage";
import { RecurrenceStatusBadge } from "./RecurrenceBadges";

export default function RecorrenciaDetail({
  recurrenceId,
  permissions,
  initialData = null,
  initialFlow = IDLE_ACTION_FLOW,
}: {
  recurrenceId: number;
  permissions: FinanceUiPermissions;
  /** Só testes: dados já carregados (a tela busca na API). */
  initialData?: RecurrenceDetailDTO | null;
  /** Só testes: estado inicial da confirmação. */
  initialFlow?: RecurrenceActionFlowState;
}) {
  const router = useRouter();
  const [data, setData] = useState<RecurrenceDetailDTO | null>(initialData);
  const [loading, setLoading] = useState(initialData === null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [flow, setFlow] = useState<RecurrenceActionFlowState>(initialFlow);
  const [feedback, setFeedback] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await getRecurrence(recurrenceId);
    if (result.ok) {
      setData(result.data.recurrence);
      setLoadError(null);
    } else {
      setLoadError(result.message);
    }
    setLoading(false);
  }, [recurrenceId]);

  useEffect(() => {
    if (initialData === null) void load();
  }, [initialData, load]);

  // Pedir uma ação só abre a confirmação; a API é chamada apenas como efeito
  // do "confirmar" (recurrenceActionFlow).
  function dispatch(event: RecurrenceActionFlowEvent) {
    const next = recurrenceActionFlow(flow, event);
    setFlow(next.state);
    if (next.run) void execute(next.run);
  }

  async function execute(action: RecurrenceConfirmAction) {
    if (!data) return;
    setFeedback(null);
    try {
      if (action === "DELETE") {
        const result = await deleteRecurrence(data.id);
        if (result.ok) {
          router.push("/painel/financeiro/recorrencias");
          router.refresh();
          return;
        }
        // 409: regra já gerou lançamento — mostra a orientação do domínio
        // ("Encerre a recorrência"); NUNCA vira encerramento automático.
        setFeedback({ tone: "error", text: result.message });
        return;
      }
      const result = await runRecurrenceAction(data.id, action);
      if (result.ok) {
        setData(result.data.recurrence);
        setFeedback({
          tone: "success",
          text:
            action === "PAUSE"
              ? "Recorrência pausada."
              : action === "RESUME"
                ? "Recorrência reativada."
                : "Recorrência encerrada.",
        });
      } else {
        setFeedback({ tone: "error", text: result.message });
      }
    } finally {
      setFlow(
        (current) => recurrenceActionFlow(current, { type: "done" }).state,
      );
    }
  }

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center justify-center gap-2 py-20 text-gray-500"
      >
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> Carregando
        despesa recorrente…
      </div>
    );
  }

  if (!data) {
    return (
      <div className="py-20 text-center">
        <p role="alert" className="text-gray-600">
          {loadError ?? "Despesa recorrente não encontrada."}
        </p>
        <Link
          href="/painel/financeiro/recorrencias"
          className="text-sm text-primary-dark hover:underline"
        >
          Voltar para despesas recorrentes
        </Link>
      </div>
    );
  }

  const actions = recurrenceActions(data, permissions);
  const busy = flow.busy;
  const confirmation = flow.pending
    ? RECURRENCE_CONFIRMATIONS[flow.pending]
    : null;

  return (
    <div className="max-w-4xl space-y-6">
      <Link
        href="/painel/financeiro/recorrencias"
        className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> Despesas recorrentes
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-gray-900 break-words">
              {data.description}
            </h1>
            <RecurrenceStatusBadge status={data.status} />
          </div>
          <p className="mt-1 text-sm text-gray-600">
            Despesa · {formatBRL(data.amount)} ·{" "}
            {frequencyDescription(data.frequency, data.interval)} ·{" "}
            {dueDescription(data.frequency, data.dueDay, data.startDate)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {actions.edit && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/painel/financeiro/recorrencias/${data.id}/editar`}>
                <Pencil className="h-4 w-4" aria-hidden /> Editar
              </Link>
            </Button>
          )}
          {actions.pause && (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => dispatch({ type: "request", action: "PAUSE" })}
            >
              <CirclePause className="h-4 w-4" aria-hidden /> Pausar
            </Button>
          )}
          {actions.resume && (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => dispatch({ type: "request", action: "RESUME" })}
            >
              <CirclePlay className="h-4 w-4" aria-hidden /> Reativar
            </Button>
          )}
          {actions.end && (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => dispatch({ type: "request", action: "END" })}
            >
              <CircleStop className="h-4 w-4" aria-hidden /> Encerrar
            </Button>
          )}
          {actions.delete && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => dispatch({ type: "request", action: "DELETE" })}
              className="text-red-700"
            >
              <Trash2 className="h-4 w-4" aria-hidden /> Excluir
            </Button>
          )}
        </div>
      </div>

      <div aria-live="polite">
        {feedback && (
          <FeedbackMessage tone={feedback.tone}>
            {feedback.text}
          </FeedbackMessage>
        )}
      </div>

      {data.status === "ENCERRADA" && (
        <p className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
          Encerrada
          {data.endedAt ? ` em ${formatDateTimeBR(data.endedAt)}` : ""}. Ela não
          pode ser reativada — para voltar a lançar esta despesa, crie uma nova
          recorrência.
        </p>
      )}
      {data.status === "PAUSADA" && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Pausada{data.pausedAt ? ` em ${formatDateTimeBR(data.pausedAt)}` : ""}
          : não gera novos lançamentos até ser reativada.
        </p>
      )}

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <Item label="Valor" value={formatBRL(data.amount)} />
          <Item
            label="Categoria"
            value={CATEGORY_LABELS[data.category] ?? data.category}
          />
          <Item
            label="Forma de pagamento"
            value={
              data.paymentMethod
                ? (PAYMENT_METHOD_LABELS[data.paymentMethod] ??
                  data.paymentMethod)
                : null
            }
          />
          <Item
            label="Frequência"
            value={frequencyDescription(data.frequency, data.interval)}
          />
          <Item label="Início" value={formatDateBR(data.startDate)} />
          <Item
            label="Fim"
            value={data.endDate ? formatDateBR(data.endDate) : "Sem data final"}
          />
          <Item
            label="Lançamentos gerados"
            value={`${data.counts.total} (${data.counts.open} em aberto · ${data.counts.paid} pagos · ${data.counts.canceled} cancelados)`}
          />
          <Item
            label="Próximo vencimento em aberto"
            value={data.nextDueDate ? formatDateBR(data.nextDueDate) : null}
          />
          <Item label="Observações" value={data.notes} wide />
        </dl>
      </div>

      <section
        aria-labelledby="ocorrencias-titulo"
        className="rounded-xl border border-gray-200 bg-white p-4"
      >
        <h2
          id="ocorrencias-titulo"
          className="mb-3 text-sm font-semibold text-gray-900"
        >
          Lançamentos desta recorrência
        </h2>
        {data.occurrences.length === 0 ? (
          <p className="text-sm text-gray-500">
            Nenhum lançamento gerado ainda.
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {data.occurrences.map((occurrence) => {
              const meta = ENTRY_STATUS_META[occurrence.status];
              return (
                <li
                  key={occurrence.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5"
                >
                  <div className="min-w-[140px] flex-1">
                    <Link
                      href={`/painel/financeiro/${occurrence.id}`}
                      className="text-sm font-medium text-gray-900 hover:underline"
                    >
                      {periodLabel(data.frequency, occurrence.period)}
                    </Link>
                    <p className="text-xs text-gray-500">
                      Vence {formatDateBR(occurrence.dueDate)}
                      {occurrence.cancelReason && occurrence.canceledAt
                        ? ` · ${occurrence.cancelReason}`
                        : ""}
                    </p>
                  </div>
                  <span className="text-sm text-gray-700">
                    {formatBRL(occurrence.amount)}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${meta.badge}`}
                  >
                    {meta.label}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {confirmation && (
        <ConfirmDialog
          isOpen
          onClose={() => dispatch({ type: "cancel" })}
          onConfirm={() => dispatch({ type: "confirm" })}
          title={confirmation.title}
          message={confirmation.message}
          confirmText={confirmation.confirmText}
          variant={confirmation.variant}
          loading={busy}
        />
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
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">
        {label}
      </dt>
      <dd className="whitespace-pre-wrap text-sm text-gray-800">{value}</dd>
    </div>
  );
}
