"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Trash2, HandCoins, Pencil } from "lucide-react";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { Select } from "@/components/ui/Select";
import { formatBRL } from "@/lib/financeiro/labels";
import type {
  LawyerDTO,
  ParticipationType,
  PartnerFinancialSummary,
  ProcessPartnerLawyerDTO,
} from "@/lib/parceiros/types";
import { PARTNER_HISTORY_LOCKED } from "@/lib/parceiros/history-lock";
import { PARTICIPATION_LABELS } from "@/lib/parceiros/labels";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

const inputClass =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

type LawyerDefaults = Pick<
  LawyerDTO,
  "defaultPercentage" | "defaultIncludeSuccumbency"
>;

/** Padrões do cadastro de cada advogado buscado, para pré-preencher o
 * vínculo ao selecioná-lo. */
const lawyerDefaults = new Map<number, LawyerDefaults>();

async function fetchLawyerOptions(q: string): Promise<ComboboxOption[]> {
  const res = await fetch(
    `/api/painel/advogados-parceiros?q=${encodeURIComponent(q)}`,
  );
  if (!res.ok) return [];
  const data = await res.json();
  return (data.lawyers ?? []).map((l: LawyerDTO) => {
    lawyerDefaults.set(l.id, {
      defaultPercentage: l.defaultPercentage,
      defaultIncludeSuccumbency: l.defaultIncludeSuccumbency,
    });
    return {
      id: l.id,
      label: l.name,
      sublabel: [
        l.oab ? `OAB ${l.oab}` : null,
        l.defaultPercentage != null ? `padrão ${l.defaultPercentage}%` : null,
      ]
        .filter(Boolean)
        .join(" · "),
    };
  });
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
  const [percentage, setPercentage] = useState("");
  const [fixedAmount, setFixedAmount] = useState(0);
  const [includeSuccumbency, setIncludeSuccumbency] = useState(true);
  const [notes, setNotes] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editPercentage, setEditPercentage] = useState("");
  const [editIncludeSuccumbency, setEditIncludeSuccumbency] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payoutFor, setPayoutFor] = useState<ProcessPartnerLawyerDTO | null>(
    null,
  );
  const [payoutAmount, setPayoutAmount] = useState(0);
  const [payoutDate, setPayoutDate] = useState("");
  /** Erro de editar/remover/repassar, mostrado no topo do card. */
  const [actionError, setActionError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ProcessPartnerLawyerDTO | null>(
    null,
  );
  /** Edição bloqueada pelo histórico (409): pede o motivo e reenvia. */
  const [historyEdit, setHistoryEdit] = useState<{
    partner: ProcessPartnerLawyerDTO;
    message: string;
    body: Record<string, unknown>;
  } | null>(null);
  const [historyReason, setHistoryReason] = useState("");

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

  function selectLawyer(option: ComboboxOption | null) {
    setLawyer(option);
    const defaults = option ? lawyerDefaults.get(option.id) : undefined;
    if (!defaults) return;
    setPercentage(
      defaults.defaultPercentage != null
        ? String(defaults.defaultPercentage)
        : "",
    );
    setIncludeSuccumbency(defaults.defaultIncludeSuccumbency);
  }

  function startEdit(partner: ProcessPartnerLawyerDTO) {
    setEditingId(partner.id);
    setEditPercentage(
      partner.percentage != null ? String(partner.percentage) : "",
    );
    setEditIncludeSuccumbency(partner.includeSuccumbency);
  }

  async function sendEdit(
    partner: ProcessPartnerLawyerDTO,
    body: Record<string, unknown>,
  ) {
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(
        `/api/painel/processos/${processId}/parceiros/${partner.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.code === PARTNER_HISTORY_LOCKED) {
        setHistoryReason("");
        setHistoryEdit({ partner, message: data.error, body });
        return;
      }
      if (!res.ok) throw new Error(data.error || "Não foi possível salvar");
      setHistoryEdit(null);
      setEditingId(null);
      load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  }

  function saveEdit(partner: ProcessPartnerLawyerDTO) {
    // Só o que mudou: campo igual ao atual não conta como correção.
    const percentageValue =
      partner.participationType !== "fixo" && editPercentage
        ? Number(editPercentage)
        : null;
    void sendEdit(partner, {
      ...(percentageValue !== null && percentageValue !== partner.percentage
        ? { percentage: percentageValue }
        : {}),
      ...(editIncludeSuccumbency !== partner.includeSuccumbency
        ? { includeSuccumbency: editIncludeSuccumbency }
        : {}),
    });
  }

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
          // Vazio => o servidor usa o percentual padrão do advogado.
          percentage:
            participationType !== "fixo" && percentage
              ? Number(percentage)
              : undefined,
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

  async function confirmRemove() {
    if (!removing) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(
        `/api/painel/processos/${processId}/parceiros/${removing.id}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Não foi possível remover o parceiro");
      }
      load();
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "Erro ao remover",
      );
    } finally {
      setRemoving(null);
      setBusy(false);
    }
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
      setPayoutFor(null);
      setActionError(
        cause instanceof Error ? cause.message : "Erro ao criar repasse",
      );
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

      {actionError && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          {actionError}
        </p>
      )}

      <ConfirmDialog
        isOpen={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={confirmRemove}
        loading={busy}
        title="Remover parceiro do processo"
        message={`Remover ${removing?.lawyerName ?? "este parceiro"} deste processo? Só é possível enquanto não houver parcelas recebidas nem repasses — depois disso, os meses já fechados dependem deste vínculo.`}
        confirmText="Remover"
      />

      <ConfirmDialog
        isOpen={historyEdit !== null}
        onClose={() => setHistoryEdit(null)}
        onConfirm={() =>
          historyEdit &&
          void sendEdit(historyEdit.partner, {
            ...historyEdit.body,
            historyRewriteReason: historyReason.trim(),
          })
        }
        loading={busy}
        variant="warning"
        title="Correção que altera meses fechados"
        message={historyEdit?.message ?? ""}
        confirmText="Salvar correção"
        confirmDisabled={historyReason.trim().length < 10}
      >
        <label className="mt-3 block text-left text-sm">
          <span className="font-medium text-gray-800">
            Motivo da correção{" "}
            <span className="font-normal text-gray-500">
              (obrigatório, fica no histórico)
            </span>
          </span>
          <textarea
            value={historyReason}
            onChange={(event) => setHistoryReason(event.target.value)}
            rows={3}
            maxLength={500}
            className={`${inputClass} mt-1`}
            placeholder="Ex.: percentual cadastrado errado; o contrato com o parceiro prevê 40%."
          />
          <span className="mt-1 block text-xs text-gray-500">
            {historyReason.trim().length < 10
              ? `Mínimo de 10 caracteres (${historyReason.trim().length}/10).`
              : "Pronto para salvar."}
          </span>
        </label>
      </ConfirmDialog>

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
              onChange={selectLawyer}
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
                  placeholder="Padrão do advogado"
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
                  {partner.includeSuccumbency
                    ? " · com sucumbência"
                    : " · sem sucumbência"}
                  {" · previsto "}
                  {formatBRL(partner.estimatedShare)}
                  {partner.paidOut > 0 &&
                    ` · repassado ${formatBRL(partner.paidOut)}`}
                </p>
                {editingId === partner.id && (
                  <div className="mt-2 flex flex-wrap items-center gap-3 rounded-lg bg-gray-50 p-2">
                    {partner.participationType !== "fixo" && (
                      <label className="flex items-center gap-1 text-xs text-gray-600">
                        Percentual
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.01"
                          value={editPercentage}
                          onChange={(e) => setEditPercentage(e.target.value)}
                          className="w-20 rounded border border-gray-200 px-2 py-1 text-sm"
                        />
                        %
                      </label>
                    )}
                    <label className="flex items-center gap-1 text-xs text-gray-600">
                      <input
                        type="checkbox"
                        checked={editIncludeSuccumbency}
                        onChange={(e) =>
                          setEditIncludeSuccumbency(e.target.checked)
                        }
                        className="rounded border-gray-300"
                      />
                      Incluir sucumbência
                    </label>
                    <button
                      onClick={() => saveEdit(partner)}
                      disabled={busy}
                      className="rounded bg-primary px-2 py-1 text-xs font-medium text-white disabled:opacity-50"
                    >
                      Salvar
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="text-xs text-gray-500 hover:underline"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => startEdit(partner)}
                title="Editar percentual e sucumbência"
                aria-label={`Editar percentual e sucumbência de ${partner.lawyerName}`}
                className="shrink-0 rounded p-1 text-gray-500 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <Pencil className="h-4 w-4" aria-hidden />
              </button>
              <button
                onClick={() => openPayout(partner)}
                title="Registrar repasse"
                className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-brand-primary hover:underline"
              >
                <HandCoins className="h-3.5 w-3.5" /> Repasse
              </button>
              <button
                type="button"
                onClick={() => setRemoving(partner)}
                title="Remover"
                aria-label={`Remover ${partner.lawyerName} deste processo`}
                className="shrink-0 rounded p-1 text-gray-500 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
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
