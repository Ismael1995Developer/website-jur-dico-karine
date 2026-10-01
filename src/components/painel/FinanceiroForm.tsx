"use client";

import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Search, X } from "lucide-react";
import {
  createEntrySchema,
  updateEntrySchema,
} from "@/lib/financeiro/validation";
import {
  CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  formatBRL,
} from "@/lib/financeiro/labels";
import { parseMoneyInput } from "@/lib/money";
import {
  RECEITA_CATEGORIES,
  DESPESA_CATEGORIES,
  PAYMENT_METHODS,
  type EntryType,
} from "@/lib/financeiro/types";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import { BrDateInput } from "@/components/ui/BrDateInput";

interface FormValues {
  type: EntryType;
  description: string;
  amount: string;
  dueDate: string;
  category: string;
  paymentMethod: string;
  notes: string;
  installmentCount: string;
}

const EMPTY: FormValues = {
  type: "receita",
  description: "",
  amount: "",
  dueDate: "",
  category: "",
  paymentMethod: "",
  notes: "",
  installmentCount: "",
};

interface ClientOption {
  id: number;
  name: string;
}
interface ProcessOption {
  id: number;
  processNumber: string;
}

const inputClass =
  "w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

export default function FinanceiroForm({
  entryId,
  initialClientId,
}: {
  entryId?: number;
  initialClientId?: number;
}) {
  const router = useRouter();
  const isEdit = entryId != null;

  const {
    register,
    control,
    handleSubmit,
    watch,
    setError,
    clearErrors,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ defaultValues: EMPTY });

  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);

  // Cliente (combobox) — só no modo criar
  const [clientId, setClientId] = useState<number | null>(null);
  const [clientName, setClientName] = useState("");
  const [clientQuery, setClientQuery] = useState("");
  const [clientResults, setClientResults] = useState<ClientOption[]>([]);
  const [processes, setProcesses] = useState<ProcessOption[]>([]);
  const [processId, setProcessId] = useState("");
  const [parcelar, setParcelar] = useState(false);

  const type = watch("type");
  const amount = watch("amount");
  const installmentCount = watch("installmentCount");
  const categories =
    type === "despesa" ? DESPESA_CATEGORIES : RECEITA_CATEGORIES;

  // Listas configuráveis (Configurações). Usa as do banco quando houver;
  // senão, cai nas listas internas (fallback p/ ambientes sem seed).
  const [dbCats, setDbCats] = useState<{ value: string; label: string }[]>([]);
  const [dbPays, setDbPays] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    fetch("/api/painel/config/opcoes?kind=financial_category&active=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.options && setDbCats(d.options))
      .catch(() => {});
    fetch("/api/painel/config/opcoes?kind=payment_method&active=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.options && setDbPays(d.options))
      .catch(() => {});
  }, []);
  // A lista do banco (Configurações) é única para receita+despesa; filtramos
  // pelas chaves válidas do tipo selecionado para não misturar categorias.
  const dbCatsForType = dbCats.filter((c) =>
    (categories as readonly string[]).includes(c.value),
  );
  const categoryOptions =
    dbCatsForType.length > 0
      ? dbCatsForType
      : categories.map((c) => ({ value: c, label: CATEGORY_LABELS[c] ?? c }));
  const paymentOptions =
    dbPays.length > 0
      ? dbPays
      : PAYMENT_METHODS.map((m) => ({
          value: m,
          label: PAYMENT_METHOD_LABELS[m] ?? m,
        }));

  // Edição: carrega o lançamento
  useEffect(() => {
    if (!isEdit) {
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/painel/financeiro/${entryId}`);
        if (res.ok && active) {
          const { entry } = await res.json();
          reset({
            type: entry.type,
            description: entry.description,
            amount: String(entry.amount),
            dueDate: entry.dueDate.slice(0, 10),
            category: entry.category ?? "",
            paymentMethod: entry.paymentMethod ?? "",
            notes: entry.notes ?? "",
            installmentCount: "",
          });
          if (entry.clientId && entry.clientName) {
            setClientId(entry.clientId);
            setClientName(entry.clientName);
          }
          setProcessId(entry.processId ? String(entry.processId) : "");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [entryId, isEdit, reset]);

  // Pré-vínculo de cliente (a partir da ficha do cliente)
  useEffect(() => {
    if (isEdit || !initialClientId) return;
    fetch(`/api/painel/clientes/${initialClientId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.client) {
          setClientId(d.client.id);
          setClientName(d.client.name);
        }
      })
      .catch(() => {});
  }, [initialClientId, isEdit]);

  // Busca de clientes (combobox)
  useEffect(() => {
    if (clientId) return;
    const term = clientQuery.trim();
    if (!term) {
      setClientResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await fetch(
        `/api/painel/clientes?status=active&q=${encodeURIComponent(term)}`,
      );
      if (res.ok) {
        const d = await res.json();
        setClientResults(
          d.clients.map((c: { id: number; name: string }) => ({
            id: c.id,
            name: c.name,
          })),
        );
      }
    }, 250);
    return () => clearTimeout(t);
  }, [clientQuery, clientId]);

  // Processos do cliente selecionado (para vincular, opcional)
  useEffect(() => {
    if (!clientId) {
      setProcesses([]);
      setProcessId("");
      return;
    }
    fetch(`/api/painel/processos?clientId=${clientId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d)
          setProcesses(
            d.processes.map((p: { id: number; processNumber: string }) => ({
              id: p.id,
              processNumber: p.processNumber,
            })),
          );
      })
      .catch(() => {});
  }, [clientId]);

  const onSubmit = async (values: FormValues) => {
    clearErrors();
    setSubmitError(null);
    setClientError(null);
    // Receita sempre precisa de cliente; despesa administrativa não (Épico 01).
    if (values.type === "receita" && !clientId) {
      setClientError("Selecione o cliente vinculado ao lançamento.");
      return;
    }

    const schema = isEdit ? updateEntrySchema : createEntrySchema;
    const payload = isEdit
      ? {
          description: values.description,
          amount: values.amount,
          dueDate: values.dueDate,
          category: values.category,
          paymentMethod: values.paymentMethod,
          notes: values.notes,
          clientId,
          processId: processId || null,
        }
      : {
          ...values,
          clientId: clientId ?? undefined,
          processId: processId || undefined,
          installmentCount: parcelar ? values.installmentCount : undefined,
        };

    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && key in EMPTY) {
          setError(key as keyof FormValues, { message: issue.message });
        }
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        isEdit ? `/api/painel/financeiro/${entryId}` : "/api/painel/financeiro",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "Não foi possível salvar o lançamento.");
        return;
      }
      const id = isEdit ? entryId : data.entries?.[0]?.id;
      router.push(id ? `/painel/financeiro/${id}` : "/painel/financeiro");
      router.refresh();
    } catch {
      setSubmitError("Erro de rede ao salvar o lançamento.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-gray-400 py-20 justify-center">
        <Loader2 className="w-5 h-5 animate-spin" /> Carregando lançamento…
      </div>
    );
  }

  const amountNum = parseMoneyInput(amount || "");
  const countNum = Number(installmentCount);
  const showPreview =
    parcelar && countNum > 1 && Number.isFinite(amountNum) && amountNum > 0;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {isEdit ? "Editar lançamento" : "Novo lançamento"}
          </h1>
          <p className="text-sm text-gray-500">
            Receita (honorários/cobranças) ou despesa do escritório.
          </p>
        </div>
        <Link
          href={isEdit ? `/painel/financeiro/${entryId}` : "/painel/financeiro"}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          Cancelar
        </Link>
      </div>

      {/* Tipo */}
      {!isEdit && (
        <div className="flex gap-2">
          {(["receita", "despesa"] as const).map((t) => (
            <label
              key={t}
              className={`flex-1 cursor-pointer rounded-xl border px-4 py-3 text-sm font-medium transition-colors ${
                type === t
                  ? "border-brand-primary bg-brand-primary-light text-brand-primary-active"
                  : "border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}
            >
              <input
                type="radio"
                value={t}
                {...register("type")}
                className="sr-only"
              />
              {t === "receita" ? "Receita" : "Despesa"}
            </label>
          ))}
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Cliente: obrigatório para receita; opcional para despesa
            administrativa do escritório (Épico 01/03). */}
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Cliente{type === "receita" ? " *" : " (opcional)"}
          </label>
          {clientId ? (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-gray-50">
              <span className="text-sm text-gray-800">{clientName}</span>
              <button
                type="button"
                onClick={() => {
                  setClientId(null);
                  setClientName("");
                }}
                className="text-gray-400 hover:text-gray-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={clientQuery}
                onChange={(e) => setClientQuery(e.target.value)}
                placeholder={
                  type === "despesa"
                    ? "Buscar cliente… (deixe em branco para despesa do escritório)"
                    : "Buscar cliente…"
                }
                className={`${inputClass} pl-9`}
              />
              {clientResults.length > 0 && (
                <ul className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-56 overflow-auto">
                  {clientResults.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setClientId(c.id);
                          setClientName(c.name);
                          setClientQuery("");
                          setClientResults([]);
                        }}
                        className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                      >
                        {c.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {clientError && (
            <p className="mt-1 text-xs text-red-600">{clientError}</p>
          )}
        </div>

        {/* Processo (opcional, se há cliente e processos) */}
        {clientId != null && processes.length > 0 && (
          <Field full label="Processo vinculado (opcional)">
            <Select
              value={processId}
              onChange={(e) => setProcessId(e.target.value)}
              placeholder="—"
            >
              {processes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.processNumber}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field full label="Descrição" error={errors.description?.message}>
          <input
            {...register("description")}
            className={inputClass}
            placeholder={
              type === "despesa"
                ? "Ex.: Pró-labore, Aluguel, Internet"
                : "Ex.: Honorários contratuais"
            }
          />
        </Field>

        <Field
          label={parcelar ? "Valor total (R$)" : "Valor (R$)"}
          error={errors.amount?.message}
        >
          <input
            {...register("amount")}
            inputMode="decimal"
            className={inputClass}
            placeholder="0,00"
          />
        </Field>
        <Field
          label={parcelar ? "Vencimento da 1ª parcela" : "Vencimento"}
          error={errors.dueDate?.message}
        >
          {/* DD/MM/AAAA na tela; o formulário guarda YYYY-MM-DD. */}
          <Controller
            control={control}
            name="dueDate"
            render={({ field }) => (
              <BrDateInput
                name={field.name}
                value={field.value ?? ""}
                onChange={field.onChange}
                onBlur={field.onBlur}
                aria-label={
                  parcelar ? "Vencimento da 1ª parcela" : "Vencimento"
                }
                className={inputClass}
              />
            )}
          />
        </Field>

        <Field label="Categoria" error={errors.category?.message}>
          <Select {...register("category")} placeholder="—">
            {categoryOptions.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Forma de pagamento" error={errors.paymentMethod?.message}>
          <Select {...register("paymentMethod")} placeholder="—">
            {paymentOptions.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </Select>
        </Field>

        {/* Parcelamento (só criar) */}
        {!isEdit && (
          <div className="sm:col-span-2">
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={parcelar}
                onChange={(e) => setParcelar(e.target.checked)}
              />
              Parcelar (gera um título com várias parcelas mensais)
            </label>
            {parcelar && (
              <div className="mt-2 flex items-center gap-3">
                <input
                  {...register("installmentCount")}
                  inputMode="numeric"
                  className={`${inputClass} max-w-[120px]`}
                  placeholder="Nº parcelas"
                />
                {showPreview && (
                  <span className="text-sm text-gray-500">
                    {countNum}× de {formatBRL(amountNum / countNum)}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <Field full label="Observações" error={errors.notes?.message}>
          <textarea {...register("notes")} rows={2} className={inputClass} />
        </Field>
      </div>

      {submitError && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
          {submitError}
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit" loading={submitting}>
          {isEdit ? "Salvar alterações" : "Cadastrar lançamento"}
        </Button>
        <Button asChild variant="ghost">
          <Link
            href={
              isEdit ? `/painel/financeiro/${entryId}` : "/painel/financeiro"
            }
          >
            Cancelar
          </Link>
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  error,
  children,
  full,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label}
      </label>
      {children}
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}
