import Link from "next/link";
import { CirclePause, CirclePlay, CircleStop, Repeat } from "lucide-react";
import { RECURRENCE_STATUS_META } from "@/lib/financeiro/recurrence/presentation";
import type { RecurrenceStatus } from "@/lib/financeiro/recurrence/rules";

const STATUS_ICON = {
  ATIVA: CirclePlay,
  PAUSADA: CirclePause,
  ENCERRADA: CircleStop,
} as const;

/** Status da regra: ícone + texto (a cor nunca é o único indicador). */
export function RecurrenceStatusBadge({
  status,
}: {
  status: RecurrenceStatus;
}) {
  const meta = RECURRENCE_STATUS_META[status];
  const Icon = STATUS_ICON[status];
  return (
    <span
      title={meta.description}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${meta.badge}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {meta.label}
    </span>
  );
}

/** Selo discreto do lançamento gerado por uma despesa recorrente — leva à
 * regra correspondente. */
export function RecurrentEntryBadge({
  recurrenceId,
}: {
  recurrenceId: number;
}) {
  return (
    <Link
      href={`/painel/financeiro/recorrencias/${recurrenceId}`}
      title="Lançamento gerado por despesa recorrente — ver a recorrência"
      className="ml-2 inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800 hover:bg-sky-100"
    >
      <Repeat className="h-3 w-3" aria-hidden />
      Recorrente
    </Link>
  );
}
