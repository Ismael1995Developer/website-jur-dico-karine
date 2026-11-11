"use client";

/**
 * Detalhe do processo → "Valores do processo" (Fase E). Cada valor tem tipo,
 * ORIGEM (manual ou publicação, com o trecho) e SITUAÇÃO (a conferir,
 * confirmado, descartado). Nada aqui cria lançamento, acordo ou pagamento —
 * o resumo à direita só LÊ os módulos donos.
 */

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, Plus, RotateCcw, X } from "lucide-react";
import { formatDateBR } from "@/lib/datas";
import { formatBRL } from "@/lib/financeiro/labels";
import type {
  ProcessValueDTO,
  ProcessValuesSummary,
} from "@/lib/processos/value-repository";
import { PROCESS_VALUE_KIND_LABELS } from "@/lib/publicacoes/values";
import { BrDateInput } from "@/components/ui/BrDateInput";

const STATUS: Record<
  ProcessValueDTO["status"],
  { label: string; className: string }
> = {
  A_CONFERIR: { label: "A conferir", className: "bg-amber-50 text-amber-800" },
  CONFIRMADO: {
    label: "Confirmado",
    className: "bg-emerald-50 text-emerald-800",
  },
  DESCARTADO: { label: "Descartado", className: "bg-gray-100 text-gray-600" },
};

const money = (value: string | null) =>
  value === null ? "—" : formatBRL(Number(value));

export default function ProcessoValores({ processId }: { processId: number }) {
  const [data, setData] = useState<ProcessValuesSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState("CONDENACAO");
  const [amount, setAmount] = useState("");
  const [referenceDate, setReferenceDate] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/painel/processos/${processId}/valores`, {
      cache: "no-store",
    });
    if (res.ok) setData(await res.json());
  }, [processId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(value: ProcessValueDTO, body: Record<string, unknown>) {
    setBusy(value.id);
    setError(null);
    const res = await fetch(
      `/api/painel/processos/${processId}/valores/${value.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    setBusy(null);
    if (!res.ok) {
      const result = await res.json().catch(() => ({}));
      setError(result.error ?? "Não foi possível salvar.");
      return;
    }
    void load();
  }

  async function confirmValue(value: ProcessValueDTO) {
    const updateClaimValue =
      value.kind === "CAUSA" &&
      confirm(
        `Atualizar também o "Valor da causa" do processo para ${money(value.amount)}?`,
      );
    await act(value, { action: "confirm", updateClaimValue });
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const res = await fetch(`/api/painel/processos/${processId}/valores`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind,
        amount,
        referenceDate: referenceDate || null,
        note: note || null,
      }),
    });
    if (!res.ok) {
      const result = await res.json().catch(() => ({}));
      setError(result.error ?? "Não foi possível salvar.");
      return;
    }
    setAdding(false);
    setAmount("");
    setReferenceDate("");
    setNote("");
    void load();
  }

  if (!data) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando valores…
      </div>
    );
  }

  const pending = data.values.filter(
    (value) => value.status === "A_CONFERIR",
  ).length;

  return (
    <section
      id="valores"
      className="scroll-mt-20 rounded-xl border border-gray-200 bg-white p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-gray-900">
          Valores do processo
          {pending > 0 && (
            <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800">
              {pending} a conferir
            </span>
          )}
        </h2>
        <button
          type="button"
          onClick={() => setAdding((value) => !value)}
          className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50"
        >
          <Plus className="h-3.5 w-3.5" /> Lançar valor
        </button>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-3 text-xs text-gray-600 sm:grid-cols-4">
        <span>
          Valor da causa (cadastro)
          <strong className="block text-sm text-gray-900">
            {money(data.related.claimValue)}
          </strong>
        </span>
        <span>
          Acordos ({data.related.agreements})
          <strong className="block text-sm text-gray-900">
            {money(data.related.agreementInstallmentsTotal)}
          </strong>
        </span>
        <span>
          Recebido (financeiro)
          <strong className="block text-sm text-gray-900">
            {money(data.related.receivedTotal)}
          </strong>
        </span>
        <span className="self-center">
          Honorários e sucumbência: seções abaixo, neste processo.
        </span>
      </div>

      {adding && (
        <form
          onSubmit={add}
          className="mb-3 flex flex-wrap items-end gap-2 rounded-lg border border-gray-200 p-3"
        >
          <label className="text-xs text-gray-700">
            Tipo
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value)}
              className="mt-1 block rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
            >
              {Object.entries(PROCESS_VALUE_KIND_LABELS).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="text-xs text-gray-700">
            Valor (R$)
            <input
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="20.000,00"
              inputMode="decimal"
              className="mt-1 block w-32 rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-gray-700">
            Data de referência
            <BrDateInput
              value={referenceDate}
              onChange={setReferenceDate}
              className="mt-1 block w-36 rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
            />
          </label>
          <label className="min-w-[12rem] flex-1 text-xs text-gray-700">
            Observação
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={!amount.trim()}
            className="rounded-lg bg-primary px-3 py-1.5 text-sm text-white disabled:opacity-50"
          >
            Salvar
          </button>
        </form>
      )}

      {data.values.length === 0 ? (
        <p className="text-sm text-gray-400">
          Nenhum valor ainda. Valores citados em publicações vinculadas aparecem
          aqui para conferência.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {data.values.map((value) => (
            <li
              key={value.id}
              className="flex flex-wrap items-start gap-3 py-2 text-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="text-gray-800">
                  <strong className="font-semibold">{value.kindLabel}</strong>{" "}
                  {money(value.amount)}
                  <span
                    className={`ml-2 rounded-full px-2 py-[3px] text-[11px] ${STATUS[value.status].className}`}
                  >
                    {STATUS[value.status].label}
                  </span>
                </p>
                <p className="text-xs text-gray-500">
                  {value.source === "PUBLICACAO"
                    ? "Extraído de publicação"
                    : "Lançado à mão"}
                  {value.referenceDate
                    ? ` · ${formatDateBR(value.referenceDate)}`
                    : ""}
                  {value.confirmedBy
                    ? ` · conferido por ${value.confirmedBy}`
                    : ""}
                  {value.note ? ` · ${value.note}` : ""}
                </p>
                {value.excerpt && (
                  <p className="mt-1 rounded bg-gray-50 px-2 py-1 text-xs italic text-gray-600">
                    {value.excerpt}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 gap-1.5 text-xs">
                {value.status === "A_CONFERIR" && (
                  <>
                    <button
                      type="button"
                      disabled={busy === value.id}
                      onClick={() => void confirmValue(value)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-50"
                    >
                      <Check className="h-3.5 w-3.5" /> Confirmar
                    </button>
                    <button
                      type="button"
                      disabled={busy === value.id}
                      onClick={() => void act(value, { action: "discard" })}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-gray-500 hover:text-gray-800"
                    >
                      <X className="h-3.5 w-3.5" /> Descartar
                    </button>
                  </>
                )}
                {value.status !== "A_CONFERIR" && (
                  <button
                    type="button"
                    disabled={busy === value.id}
                    onClick={() => void act(value, { action: "reopen" })}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-gray-500 hover:text-gray-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reabrir
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-2 text-xs text-rose-700">{error}</p>}
    </section>
  );
}
