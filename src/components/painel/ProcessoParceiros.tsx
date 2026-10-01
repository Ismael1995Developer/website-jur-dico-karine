"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Trash2, HandCoins } from "lucide-react";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { Select } from "@/components/ui/Select";
import { formatBRL } from "@/lib/financeiro/labels";
import type {
  ParticipationType,
  PartnerFinancialSummary,
  ProcessPartnerLawyerDTO,
} from "@/lib/parceiros/types";
import { PARTICIPATION_LABELS } from "@/lib/parceiros/labels";
import { BrDateInput } from "@/components/ui/BrDateInput";

const inputClass =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

async function fetchLawyerOptions(q: string): Promise<ComboboxOption[]> {
  const res = await fetch(
    `/api/painel/advogados-parceiros?q=${encodeURIComponent(q)}`,
  );
  if (!res.ok) return [];
  const data = await res.json();
  return (data.lawyers ?? []).map(
    (l: { id: number; name: string; oab?: string | null }) => ({
      id: l.id,
      label: l.name,
      sublabel: l.oab ? `OAB ${l.oab}` : null,
    }),
  );
}

export default function ProcessoParceiros({
  processId,
}: {
  processId: number;
}) {
  const [partners, setPartners] = useState<ProcessPartnerLawyerDTO[] | null>(
    null,
  );
  const [summary, setSummary] = useState<PartnerFinancialSummary | null>(null);
  const [adding, setAdding] = useState(false);
  const [lawyer, setLawyer] = useState<ComboboxOption | null>(null);
  const [participationType, setParticipationType] = useState<ParticipationType>(
    "percentual_contratual",
  );
  const [percentage, setPercentage] = useState("20");
  const [fixedAmount, setFixedAmount] = useState(0);
  const [includeSuccumbency, setIncludeSuccumbency] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payoutFor, setPayoutFor] = useState<ProcessPartnerLawyerDTO | null>(
    null,
  );
  const [payoutAmount, setPayoutAmount] = useState(0);
  const [payoutDate, setPayoutDate] = useState("");

  function load() {
    fetch(`/api/painel/processos/${processId}/parceiros`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setPartners(d?.partners ?? []);
        setSummary(d?.summary ?? null);
      })
      .catch(() => setPartners([]));
  }

  useEffect(load, [processId]);

  async function add() {
    if (!lawyer) {
      setError("Selecione o advogado parceiro");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/painel/processos/${processId}/parceiros`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lawyerId: lawyer.id,
          participationType,
          percentage: participationType !== "fixo" ? percentage : undefined,
          fixedAmount: participationType === "fixo" ? fixedAmount : undefined,
          includeSuccumbency,
          notes: notes || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Não foi possível vincular");
      setAdding(false);
      setLawyer(null);
      setNotes("");
      load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao vincular");
    } finally {
      setBusy(false);
    }
  }

  async function remove(partner: ProcessPartnerLawyerDTO) {
    if (!confirm(`Remover ${partner.lawyerName} deste processo?`)) return;
    const res = await fetch(
      `/api/painel/processos/${processId}/parceiros/${partner.id}`,
      { method: "DELETE" },
    );
    if (res.ok) load();
  }

  function openPayout(partner: ProcessPartnerLawyerDTO) {
    setPayoutFor(partner);
    setPayoutAmount(Math.max(0, partner.estimatedShare - partner.paidOut));
    setPayoutDate("");
  }

  async function submitPayout() {
    if (!payoutFor || !payoutDate) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/painel/processos/${processId}/parceiros/${payoutFor.id}/repasses`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount: payoutAmount, dueDate: payoutDate }),
        },
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Não foi possível criar o repasse");
      }
      setPayoutFor(null);
      load();
    } catch (cause) {
      alert(cause instanceof Error ? cause.message : "Erro ao criar repasse");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-900">
          Advogados parceiros
        </h2>
        <button
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1 text-sm text-primary-dark hover:underline"
        >
          <Plus className="h-4 w-4" /> Adicionar parceiro
        </button>
      </div>

      {summary && (
        <div className="space-y-2 rounded-lg bg-gray-50 p-3 text-xs">
          {summary.replacedByAgreement && (
            <p className="rounded-md bg-blue-50 px-2 py-1.5 text-[11px] leading-snug text-blue-800">
              Há acordo vigente neste processo: os honorários do acordo (
              {formatBRL(summary.agreementFees)}) passaram a ser a base
              financeira efetiva. A previsão original do cadastro de honorários
              ({formatBRL(summary.estimatedFees)}) foi preservada para
              histórico, mas não compõe mais nenhuma expectativa de receita —
              evita somar previsão e acordo em duplicidade.
            </p>
          )}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <p className="text-gray-400">
                {summary.replacedByAgreement
                  ? "Honorários brutos (do acordo)"
                  : "Honorários brutos (estimado)"}
              </p>
              <p className="text-sm font-semibold text-gray-800">
                {formatBRL(summary.grossFees)}
              </p>
            </div>
            <div>
              <p className="text-gray-400">Participação dos parceiros</p>
              <p className="text-sm font-semibold text-gray-800">
                {formatBRL(summary.partnerShare)}
              </p>
            </div>
            <div>
              <p className="text-gray-400">Honorários líquidos</p>
              <p className="text-sm font-semibold text-gray-800">
                {formatBRL(summary.netFees)}
              </p>
            </div>
          </div>
        </div>
      )}

      {adding && (
        <div className="space-y-3 rounded-lg border border-gray-100 bg-gray-50 p-3">
          {error && <p className="text-xs text-danger">{error}</p>}
          <div>
            <span className="mb-1 block text-xs text-gray-500">
              Advogado parceiro
            </span>
            <EntityCombobox
              value={lawyer}
              onChange={setLawyer}
              fetchOptions={fetchLawyerOptions}
              placeholder="Buscar por nome ou OAB"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label>
              <span className="mb-1 block text-xs text-gray-500">
                Forma de participação
              </span>
              <Select
                value={participationType}
                onChange={(e) =>
                  setParticipationType(e.target.value as ParticipationType)
                }
                placeholder=""
              >
                {Object.entries(PARTICIPATION_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </label>
            {participationType === "fixo" ? (
              <CurrencyInput
                label="Valor fixo"
                value={fixedAmount}
                onChange={setFixedAmount}
              />
            ) : (
              <label>
                <span className="mb-1 block text-xs text-gray-500">
                  Percentual (0 a 100)
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={percentage}
                  onChange={(e) => setPercentage(e.target.value)}
                  className={inputClass}
                />
              </label>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={includeSuccumbency}
              onChange={(e) => setIncludeSuccumbency(e.target.checked)}
              className="rounded border-gray-300 text-brand-primary focus:ring-brand-primary/30"
            />
            Incluir sucumbência na divisão
          </label>
          <label>
            <span className="mb-1 block text-xs text-gray-500">
              Observações
            </span>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputClass}
            />
          </label>
          <button
            onClick={add}
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
          </button>
        </div>
      )}

      {partners === null ? (
        <div className="flex items-center gap-2 py-4 text-sm text-gray-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </div>
      ) : partners.length === 0 ? (
        <p className="text-sm text-gray-400">
          Nenhum advogado parceiro vinculado.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {partners.map((partner) => (
            <li key={partner.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-800">
                  {partner.lawyerName}
                  {partner.lawyerOab ? ` — OAB ${partner.lawyerOab}` : ""}
                </p>
                <p className="text-xs text-gray-500">
                  {PARTICIPATION_LABELS[partner.participationType]}
                  {partner.participationType === "fixo"
                    ? ` — ${formatBRL(partner.fixedAmount ?? 0)}`
                    : ` — ${partner.percentage}%`}
                  {" · previsto "}
                  {formatBRL(partner.estimatedShare)}
                  {partner.paidOut > 0 &&
                    ` · repassado ${formatBRL(partner.paidOut)}`}
                </p>
              </div>
              <button
                onClick={() => openPayout(partner)}
                title="Registrar repasse"
                className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-brand-primary hover:underline"
              >
                <HandCoins className="h-3.5 w-3.5" /> Repasse
              </button>
              <button
                onClick={() => remove(partner)}
                title="Remover"
                className="shrink-0 text-gray-300 hover:text-danger"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {payoutFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
            <h3 className="mb-3 font-semibold text-gray-900">
              Repasse — {payoutFor.lawyerName}
            </h3>
            <div className="space-y-3">
              <CurrencyInput
                label="Valor do repasse"
                value={payoutAmount}
                onChange={setPayoutAmount}
              />
              <label>
                <span className="mb-1 block text-sm font-medium">
                  Vencimento
                </span>
                <BrDateInput
                  value={payoutDate}
                  onChange={(value) => setPayoutDate(value)}
                  className={inputClass}
                />
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setPayoutFor(null)}
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm"
              >
                Cancelar
              </button>
              <button
                onClick={submitPayout}
                disabled={busy || !payoutDate}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} Criar
                lançamento a pagar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
