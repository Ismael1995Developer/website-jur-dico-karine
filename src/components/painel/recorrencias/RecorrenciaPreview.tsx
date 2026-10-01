import { CalendarClock, Info, TriangleAlert } from "lucide-react";
import { formatDateBR } from "@/lib/datas";
import { formatBRL } from "@/lib/financeiro/labels";
import {
  SYNC_EXPLANATION,
  dueDescription,
  frequencyDescription,
} from "@/lib/financeiro/recurrence/presentation";
import type { RecurrencePreview } from "@/lib/financeiro/recurrence/preview";
import type { RecurrenceOccurrence } from "@/lib/financeiro/recurrence/schedule";

/** Quantos lançamentos "criados agora" listar antes de resumir (semanal). */
const MAX_LISTED = 8;

/**
 * Prévia OBRIGATÓRIA antes de salvar: o que a criação lança agora — o mesmo
 * cálculo do backend — e os próximos vencimentos previstos.
 */
export default function RecorrenciaPreview({
  preview,
  description,
  amount,
}: {
  preview: RecurrencePreview | null;
  description: string;
  /** Valor já interpretado (`null` enquanto inválido). */
  amount: number | null;
}) {
  const titleId = "previa-recorrencia-titulo";
  if (!preview) {
    return (
      <section
        aria-labelledby={titleId}
        className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-4"
      >
        <h2 id={titleId} className="text-sm font-semibold text-gray-900">
          Prévia dos lançamentos
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Informe frequência, intervalo e data de início (e, no mensal/anual, um
          dia do vencimento de 1 a 31) para ver os próximos lançamentos antes de
          salvar.
        </p>
      </section>
    );
  }

  const { schedule, createdNow, later, overdue, horizon } = preview;
  const amountText = amount !== null ? formatBRL(amount) : "R$ —";
  const listed = createdNow.slice(0, MAX_LISTED);
  const hidden = createdNow.length - listed.length;

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-xl border border-gray-200 bg-white p-4 space-y-3"
    >
      <div>
        <h2
          id={titleId}
          className="flex items-center gap-1.5 text-sm font-semibold text-gray-900"
        >
          <CalendarClock className="h-4 w-4 text-gray-500" aria-hidden />
          Prévia dos lançamentos
        </h2>
        <p className="mt-1 text-sm text-gray-700">
          <span className="font-medium">{description.trim() || "Despesa"}</span>
          {" · "}
          {amountText}
          {" · "}
          {frequencyDescription(schedule.frequency, schedule.interval)}
          {" · "}
          {dueDescription(
            schedule.frequency,
            schedule.dueDay,
            schedule.startDate,
          )}
        </p>
      </div>

      {overdue.length > 0 && (
        <p
          role="status"
          className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            <strong>Atenção:</strong>{" "}
            {overdue.length === 1
              ? `A primeira despesa será criada com vencimento em ${formatDateBR(overdue[0].dueDate)} e já estará vencida.`
              : `${overdue.length} despesas serão criadas já vencidas (a primeira em ${formatDateBR(overdue[0].dueDate)}).`}{" "}
            Você pode confirmar mesmo assim.
          </span>
        </p>
      )}

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
          Serão lançados agora
        </h3>
        {createdNow.length === 0 ? (
          <p className="mt-1 text-sm text-gray-600">
            Nenhum lançamento agora: o primeiro vencimento fica depois de{" "}
            {formatDateBR(horizon)} — os lançamentos são mantidos até o fim do
            2º mês seguinte ao atual.
          </p>
        ) : (
          <OccurrenceList
            occurrences={listed}
            amountText={amountText}
            overdue={overdue}
          />
        )}
        {hidden > 0 && (
          <p className="mt-1 text-xs text-gray-500">
            e mais {hidden} {hidden === 1 ? "lançamento" : "lançamentos"} até{" "}
            {formatDateBR(createdNow[createdNow.length - 1].dueDate)}.
          </p>
        )}
      </div>

      {later.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Próximos previstos
          </h3>
          <OccurrenceList occurrences={later} amountText={amountText} muted />
        </div>
      )}

      <p className="flex gap-2 text-xs text-gray-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          Ao criar, ficam lançados os vencimentos até {formatDateBR(horizon)}.{" "}
          {SYNC_EXPLANATION}
          {preview.skipsPastPeriods &&
            ` Como o início (${formatDateBR(schedule.startDate)}) é anterior a hoje, períodos passados não são lançados — se precisar, registre-os como lançamento avulso.`}
        </span>
      </p>
    </section>
  );
}

function OccurrenceList({
  occurrences,
  amountText,
  overdue = [],
  muted = false,
}: {
  occurrences: RecurrenceOccurrence[];
  amountText: string;
  overdue?: RecurrenceOccurrence[];
  muted?: boolean;
}) {
  return (
    <ul
      className={`mt-1 divide-y divide-gray-100 text-sm ${muted ? "text-gray-500" : "text-gray-800"}`}
    >
      {occurrences.map((occurrence) => {
        const isOverdue = overdue.some((o) => o.period === occurrence.period);
        return (
          <li
            key={occurrence.period}
            className="flex items-center justify-between gap-3 py-1.5"
          >
            <span>
              {formatDateBR(occurrence.dueDate)}
              {isOverdue && (
                <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                  já vencida
                </span>
              )}
            </span>
            <span className="font-medium">{amountText}</span>
          </li>
        );
      })}
    </ul>
  );
}
