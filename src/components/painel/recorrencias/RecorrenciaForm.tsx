"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useFinanceOptions } from "@/hooks/useFinanceOptions";
import { formatDateBR, saoPauloDateKey } from "@/lib/datas";
import { CATEGORY_LABELS } from "@/lib/financeiro/labels";
import { parseMoneyInput } from "@/lib/money";
import {
  submitRecurrenceCreate,
  submitRecurrenceUpdate,
} from "@/lib/financeiro/recurrence/api-client";
import {
  EMPTY_RECURRENCE_FORM,
  dueDayFromStart,
  formValuesFrom,
  previewInputFrom,
  validateUpdate,
  withStartDate,
  type RecurrenceFieldErrors,
  type RecurrenceFormValues,
} from "@/lib/financeiro/recurrence/form";
import {
  DUE_DAY_CLAMP_HINT,
  EDIT_PROPAGATION_CONFIRMATION,
  FREQUENCY_OPTIONS,
  START_NEXT_PERIOD_HINT,
  STRUCTURAL_LOCKED_MESSAGE,
  WEEKLY_DUE_HINT,
  dueDescription,
  frequencyDescription,
  intervalUnit,
} from "@/lib/financeiro/recurrence/presentation";
import { previewRecurrenceCreation } from "@/lib/financeiro/recurrence/preview";
import { MAX_RECURRENCE_INTERVAL } from "@/lib/financeiro/recurrence/schedule";
import type { RecurrenceDetailDTO } from "@/lib/financeiro/recurrence/types";
import { FeedbackMessage } from "./FeedbackMessage";
import RecorrenciaPreview from "./RecorrenciaPreview";

const inputClass =
  "w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary aria-[invalid=true]:border-red-500";

type Props =
  | {
      mode: "create";
      /** Só testes/estado inicial — a tela abre vazia. */
      initialValues?: Partial<RecurrenceFormValues>;
      /** Só testes: erros já recebidos (ex.: 400 da API). */
      initialErrors?: RecurrenceFieldErrors;
      /** Dia civil de "hoje" (SP); padrão: agora. */
      todayKey?: string;
    }
  | {
      mode: "edit";
      recurrence: RecurrenceDetailDTO;
      todayKey?: string;
      /** "MM-AAAA": abre em "esta e as próximas" a partir deste mês. */
      initialFromPeriod?: string;
    };

/**
 * Formulário de despesa recorrente — criação (com prévia obrigatória) e
 * edição (só o que a F2 permite). Fluxo SEPARADO do "Novo lançamento".
 */
export default function RecorrenciaForm(props: Props) {
  const router = useRouter();
  const isEdit = props.mode === "edit";
  const original = isEdit ? props.recurrence : null;
  const todayKey = props.todayKey ?? saoPauloDateKey();
  const idPrefix = useId();
  const id = (field: string) => `${idPrefix}-${field}`;

  const initialCreate =
    props.mode === "create" ? props.initialValues : undefined;
  const [values, setValues] = useState<RecurrenceFormValues>(() => {
    if (original) return formValuesFrom(original);
    const start = { ...EMPTY_RECURRENCE_FORM, ...initialCreate };
    // Dia do vencimento: por padrão, o dia da data de início.
    return start.dueDay
      ? start
      : { ...start, dueDay: dueDayFromStart(start.startDate) };
  });
  // Na criação, o dia do vencimento acompanha a data de início até o usuário
  // alterá-lo.
  const [dueDayEdited, setDueDayEdited] = useState(
    Boolean(initialCreate?.dueDay),
  );
  const [errors, setErrors] = useState<RecurrenceFieldErrors>(
    props.mode === "create" ? (props.initialErrors ?? {}) : {},
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const initialFromPeriod =
    props.mode === "edit" ? (props.initialFromPeriod ?? "") : "";
  const [editScope, setEditScope] = useState<
    "future" | "current_and_future" | "from"
  >(initialFromPeriod ? "from" : "future");
  const [fromPeriod, setFromPeriod] = useState(initialFromPeriod);
  const { categoryOptions, paymentOptions } = useFinanceOptions("despesa");

  // Frequência/intervalo/início: só enquanto a regra não gerou lançamento
  // (mesma regra da API — a tela nunca é mais permissiva).
  const structuralEditable = !original || original.counts.total === 0;
  const isWeekly = values.frequency === "WEEKLY";
  const intervalNumber = Number(values.interval);
  const maxInterval = MAX_RECURRENCE_INTERVAL[values.frequency];

  const preview = useMemo(() => {
    if (isEdit) return null;
    const input = previewInputFrom(values);
    return input ? previewRecurrenceCreation(input, todayKey) : null;
  }, [isEdit, values, todayKey]);
  const amountNumber = parseMoneyInput(values.amount || "");

  if (original && original.status === "ENCERRADA") {
    return (
      <div className="max-w-3xl space-y-3">
        <p className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
          Esta recorrência está encerrada e não pode ser editada. Para voltar a
          lançar esta despesa, crie uma nova recorrência.
        </p>
        <Link
          href={`/painel/financeiro/recorrencias/${original.id}`}
          className="text-sm text-primary-dark hover:underline"
        >
          Voltar para a recorrência
        </Link>
      </div>
    );
  }

  const set =
    <K extends keyof RecurrenceFormValues>(key: K) =>
    (value: RecurrenceFormValues[K]) => {
      setValues((current) => ({ ...current, [key]: value }));
      setErrors((current) => ({ ...current, [key]: undefined }));
    };

  function setStartDate(startDate: string) {
    if (isEdit) return set("startDate")(startDate);
    setValues((current) => withStartDate(current, startDate, dueDayEdited));
    setErrors((current) => ({
      ...current,
      startDate: undefined,
      ...(dueDayEdited ? {} : { dueDay: undefined }),
    }));
  }

  function setDueDay(dueDay: string) {
    setDueDayEdited(true);
    set("dueDay")(dueDay);
  }

  const describedBy = (field: keyof RecurrenceFormValues, help?: string) =>
    [errors[field] ? id(`${field}-erro`) : null, help ?? null]
      .filter(Boolean)
      .join(" ") || undefined;

  const backHref = original
    ? `/painel/financeiro/recorrencias/${original.id}`
    : "/painel/financeiro/recorrencias";

  async function save() {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = original
        ? await submitRecurrenceUpdate(
            values,
            original,
            structuralEditable,
            undefined,
            editScope === "from" ? { fromPeriod } : editScope,
          )
        : await submitRecurrenceCreate(values);
      if (!result.ok) {
        setErrors(result.fieldErrors);
        setSubmitError(result.message);
        return;
      }
      router.push(`/painel/financeiro/recorrencias/${result.id}`);
      router.refresh();
    } finally {
      setSubmitting(false);
      setConfirmOpen(false);
    }
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (original) {
      const validated = validateUpdate(values, original, structuralEditable);
      if (!validated.ok) {
        setErrors(validated.errors);
        setSubmitError(
          validated.errors.form ?? "Verifique os campos destacados.",
        );
        return;
      }
      // Regra com lançamentos: confirma o efeito nos lançamentos futuros.
      if (original.counts.total > 0) {
        setConfirmOpen(true);
        return;
      }
    }
    void save();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {isEdit ? "Editar despesa recorrente" : "Nova despesa recorrente"}
          </h1>
          <p className="text-sm text-gray-500">
            Despesa do escritório que se repete (OpenAI, hospedagem, contador,
            aluguel…). Cada vencimento vira um lançamento normal do Financeiro.
          </p>
        </div>
        <Link
          href={backHref}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          Cancelar
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-2">
        <p className="sm:col-span-2 text-xs font-medium uppercase tracking-wide text-gray-500">
          Tipo: Despesa
        </p>

        <div className="sm:col-span-2">
          <Label htmlFor={id("description")} required>
            Descrição
          </Label>
          <input
            id={id("description")}
            value={values.description}
            onChange={(e) => set("description")(e.target.value)}
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={describedBy("description")}
            className={inputClass}
            placeholder="Ex.: OpenAI, Hospedagem do site, Contador"
          />
          <FieldError
            id={id("description-erro")}
            message={errors.description}
          />
        </div>

        <div>
          <Label htmlFor={id("amount")} required>
            Valor (R$)
          </Label>
          <input
            id={id("amount")}
            value={values.amount}
            onChange={(e) => set("amount")(e.target.value)}
            inputMode="decimal"
            aria-invalid={errors.amount ? true : undefined}
            aria-describedby={describedBy("amount")}
            className={inputClass}
            placeholder="0,00"
          />
          <FieldError id={id("amount-erro")} message={errors.amount} />
        </div>

        <Select
          id={id("category")}
          label="Categoria"
          required
          value={values.category}
          onChange={(e) => set("category")(e.target.value)}
          error={errors.category}
          placeholder="Selecione"
        >
          {categoryOptions.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
          {values.category &&
            !categoryOptions.some((c) => c.value === values.category) && (
              <option value={values.category}>
                {CATEGORY_LABELS[values.category] ?? values.category}
              </option>
            )}
        </Select>

        <Select
          id={id("paymentMethod")}
          label="Forma de pagamento (opcional)"
          value={values.paymentMethod}
          onChange={(e) => set("paymentMethod")(e.target.value)}
          error={errors.paymentMethod}
          placeholder="—"
        >
          {paymentOptions.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </Select>
      </div>

      {/* Agenda */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-2">
        {structuralEditable ? (
          <>
            <fieldset className="sm:col-span-2">
              <legend className="mb-1 block text-sm font-medium text-gray-700">
                Frequência
              </legend>
              <div className="flex flex-wrap gap-2">
                {FREQUENCY_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className={`flex-1 min-w-[96px] cursor-pointer rounded-xl border px-4 py-2.5 text-center text-sm font-medium transition-colors focus-within:ring-2 focus-within:ring-primary/40 ${
                      values.frequency === option.value
                        ? "border-brand-primary bg-brand-primary-light text-brand-primary-active"
                        : "border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name={id("frequency")}
                      value={option.value}
                      checked={values.frequency === option.value}
                      onChange={() => set("frequency")(option.value)}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
              <FieldError
                id={id("frequency-erro")}
                message={errors.frequency}
              />
            </fieldset>

            <div>
              <Label htmlFor={id("interval")}>A cada</Label>
              <div className="flex items-center gap-2">
                <input
                  id={id("interval")}
                  type="number"
                  min={1}
                  max={maxInterval}
                  step={1}
                  value={values.interval}
                  onChange={(e) => set("interval")(e.target.value)}
                  aria-invalid={errors.interval ? true : undefined}
                  aria-describedby={describedBy(
                    "interval",
                    id("interval-ajuda"),
                  )}
                  className={`${inputClass} max-w-[96px]`}
                />
                <span className="text-sm text-gray-700">
                  {intervalUnit(
                    values.frequency,
                    Number.isInteger(intervalNumber) ? intervalNumber : 2,
                  )}
                </span>
              </div>
              <p
                id={id("interval-ajuda")}
                className="mt-1 text-xs text-gray-500"
              >
                {Number.isInteger(intervalNumber) && intervalNumber >= 1
                  ? `${frequencyDescription(values.frequency, intervalNumber)} · máximo ${maxInterval}`
                  : `De 1 a ${maxInterval}`}
              </p>
              <FieldError id={id("interval-erro")} message={errors.interval} />
            </div>

            <div>
              <Label htmlFor={id("startDate")} required>
                Data de início
              </Label>
              <BrDateInput
                id={id("startDate")}
                value={values.startDate}
                onChange={setStartDate}
                error={errors.startDate}
                aria-describedby={id("startDate-ajuda")}
                className={inputClass}
              />
              <p
                id={id("startDate-ajuda")}
                className="mt-1 text-xs text-gray-500"
              >
                {startDateHint(values.frequency, values.startDate)}
              </p>
            </div>
          </>
        ) : (
          original && (
            <div className="sm:col-span-2 rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
              <p className="flex items-center gap-1.5 font-medium text-gray-900">
                <Lock className="h-4 w-4 text-gray-500" aria-hidden />
                {frequencyDescription(original.frequency, original.interval)} ·
                início em {formatDateBR(original.startDate)}
              </p>
              <p className="mt-1">{STRUCTURAL_LOCKED_MESSAGE}</p>
            </div>
          )
        )}

        {/* Dia de vencimento */}
        {isWeekly ? (
          <p className="sm:col-span-2 text-xs text-gray-500">
            {WEEKLY_DUE_HINT}
          </p>
        ) : (
          <div>
            <Label htmlFor={id("dueDay")} required={isEdit}>
              Dia do vencimento
            </Label>
            <input
              id={id("dueDay")}
              type="number"
              min={1}
              max={31}
              step={1}
              value={values.dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              aria-invalid={errors.dueDay ? true : undefined}
              aria-describedby={describedBy("dueDay", id("dueDay-ajuda"))}
              className={`${inputClass} max-w-[96px]`}
            />
            <p id={id("dueDay-ajuda")} className="mt-1 text-xs text-gray-500">
              {isEdit
                ? "Vale para os próximos períodos."
                : createDueDayHint(values)}{" "}
              {DUE_DAY_CLAMP_HINT}
              {preview?.startsNextPeriod && (
                <span className="mt-1 block font-medium text-gray-700">
                  {START_NEXT_PERIOD_HINT}
                </span>
              )}
            </p>
            <FieldError id={id("dueDay-erro")} message={errors.dueDay} />
          </div>
        )}

        <div>
          <Label htmlFor={id("competenceOffsetMonths")}>Competência</Label>
          <select
            id={id("competenceOffsetMonths")}
            value={values.competenceOffsetMonths}
            onChange={(e) => set("competenceOffsetMonths")(e.target.value)}
            className={inputClass}
          >
            <option value="0">Mesmo mês do vencimento</option>
            <option value="-1">
              Mês anterior ao vencimento (ex.: pró-labore)
            </option>
          </select>
          <FieldError
            id={id("competenceOffsetMonths-erro")}
            message={errors.competenceOffsetMonths}
          />
        </div>

        {isEdit ? (
          original?.endDate && (
            <p className="text-sm text-gray-700">
              Termina em {formatDateBR(original.endDate)}
            </p>
          )
        ) : (
          <div>
            <Label htmlFor={id("endDate")}>Data final (opcional)</Label>
            <BrDateInput
              id={id("endDate")}
              value={values.endDate}
              onChange={set("endDate")}
              error={errors.endDate}
              className={inputClass}
            />
          </div>
        )}

        <div className="sm:col-span-2">
          <Label htmlFor={id("notes")}>Observações</Label>
          <textarea
            id={id("notes")}
            rows={2}
            value={values.notes}
            onChange={(e) => set("notes")(e.target.value)}
            aria-invalid={errors.notes ? true : undefined}
            aria-describedby={describedBy("notes")}
            className={inputClass}
          />
          <FieldError id={id("notes-erro")} message={errors.notes} />
        </div>
      </div>

      {!isEdit && (
        <RecorrenciaPreview
          preview={preview}
          description={values.description}
          amount={
            Number.isFinite(amountNumber) && amountNumber > 0
              ? amountNumber
              : null
          }
        />
      )}

      {isEdit && original && original.counts.total > 0 && (
        <fieldset className="space-y-2 text-sm text-gray-700">
          <legend className="font-medium text-gray-900">
            Aplicar a alteração a
          </legend>
          {(
            [
              ["future", "Só os meses seguintes (padrão)"],
              [
                "current_and_future",
                "Também o lançamento do mês atual, se ainda estiver em aberto",
              ],
              ["from", "Esta e as próximas, a partir do mês"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex items-start gap-2">
              <input
                type="radio"
                name={id("editScope")}
                checked={editScope === value}
                onChange={() => setEditScope(value)}
                className="mt-0.5"
              />
              <span>{label}</span>
            </label>
          ))}
          {editScope === "from" && (
            <input
              aria-label="Mês inicial (MM-AAAA)"
              value={fromPeriod}
              onChange={(e) => setFromPeriod(e.target.value)}
              placeholder="MM-AAAA, ex.: 11-2026"
              inputMode="numeric"
              className={`${inputClass} max-w-[180px]`}
            />
          )}
          <p className="text-xs text-gray-500">
            Meses pagos, passados ou com valor alterado à mão no lançamento
            nunca mudam. Os próximos lançamentos gerados já usam a regra nova.
          </p>
        </fieldset>
      )}

      {submitError && (
        <FeedbackMessage tone="error">{submitError}</FeedbackMessage>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={submitting}>
          {isEdit ? "Salvar alterações" : "Criar despesa recorrente"}
        </Button>
        <Button asChild variant="ghost">
          <Link href={backHref}>Cancelar</Link>
        </Button>
      </div>

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void save()}
        title={EDIT_PROPAGATION_CONFIRMATION.title}
        message={EDIT_PROPAGATION_CONFIRMATION.message}
        confirmText={EDIT_PROPAGATION_CONFIRMATION.confirmText}
        variant="info"
        loading={submitting}
      />
    </form>
  );
}

function startDateHint(
  frequency: RecurrenceFormValues["frequency"],
  startDate: string,
): string {
  if (!startDate) return "Início da recorrência.";
  if (frequency === "WEEKLY") {
    return `${dueDescription(frequency, null, startDate)}.`;
  }
  return frequency === "YEARLY"
    ? "Vence todo ano no mês desta data, nunca antes dela."
    : "Nenhum vencimento é gerado antes desta data.";
}

/** Ajuda do dia do vencimento na criação: "Vence todo dia 20." (ou o
 * padrão, quando o campo está vazio). */
function createDueDayHint(values: RecurrenceFormValues): string {
  const day = Number(values.dueDay);
  if (!values.dueDay.trim()) return "Em branco: o dia da data de início.";
  if (!Number.isInteger(day) || day < 1 || day > 31 || !values.startDate) {
    return "De 1 a 31.";
  }
  return `${dueDescription(values.frequency, day, values.startDate)}.`;
}

function Label({
  htmlFor,
  required,
  children,
}: {
  htmlFor: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1 block text-sm font-medium text-gray-700"
    >
      {children}
      {required && (
        <span className="ml-1 text-red-700" aria-hidden>
          *
        </span>
      )}
    </label>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-xs text-red-600">
      {message}
    </p>
  );
}
