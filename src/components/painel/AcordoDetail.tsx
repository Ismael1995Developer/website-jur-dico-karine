"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Loader2,
  Pencil,
  Save,
  Trash2,
  X,
} from "lucide-react";
import type {
  AgreementDTO,
  AgreementInstallmentDTO,
} from "@/lib/acordos/types";
import type { AgreementStatus } from "@/lib/acordos/status";
import type { ParticipationType } from "@/lib/parceiros/types";
import { PARTICIPATION_LABELS } from "@/lib/parceiros/labels";
import { formatBRL } from "@/lib/financeiro/labels";
import { fetchWithConfirmation } from "@/lib/financeiro/confirm-client";
import { parseMoneyInput } from "@/lib/money";
import { Select } from "@/components/ui/Select";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { Button } from "@/components/ui/button";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { fetchProcessOptions } from "./agenda/pickers";
import { formatCnj } from "@/lib/processos/cnj";
import { BrDateInput } from "@/components/ui/BrDateInput";
import {
  dateOnlyKey,
  formatDateBR,
  formatInstantDateBR,
  saoPauloDateKey,
} from "@/lib/datas";

const inputClass =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
const statusMeta: Record<
  AgreementStatus,
  { label: string; className: string }
> = {
  previsto: { label: "Previsto", className: "bg-blue-50 text-blue-700" },
  pendente: { label: "Pendente", className: "bg-amber-50 text-amber-700" },
  parcial: { label: "Parcial", className: "bg-orange-50 text-orange-700" },
  pago: { label: "Pago", className: "bg-emerald-50 text-emerald-700" },
  atrasado: { label: "Atrasado", className: "bg-red-50 text-red-700" },
  cancelado: { label: "Cancelado", className: "bg-gray-100 text-gray-600" },
};

export default function AcordoDetail({ agreementId }: { agreementId: number }) {
  const router = useRouter();
  const [agreement, setAgreement] = useState<AgreementDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [linkedProcess, setLinkedProcess] = useState<ComboboxOption | null>(
    null,
  );
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const [modal, setModal] = useState<{
    kind: "pay" | "edit";
    installment: AgreementInstallmentDTO;
  } | null>(null);
  const [modalDate, setModalDate] = useState("");
  const [modalAmount, setModalAmount] = useState("");
  const [modalBase, setModalBase] = useState(0);
  const [modalAdjustment, setModalAdjustment] = useState(0);
  const [modalDiscount, setModalDiscount] = useState(0);
  const [modalNote, setModalNote] = useState("");
  const [modalFee, setModalFee] = useState(0);
  const [modalSuccumbencyFee, setModalSuccumbencyFee] = useState(0);
  const [modalFeeReason, setModalFeeReason] = useState("");
  const [payout, setPayout] = useState<{
    installment: AgreementInstallmentDTO;
  } | null>(null);
  const [payoutPartnerId, setPayoutPartnerId] = useState("");
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutDate, setPayoutDate] = useState("");
  const percentagePartners = (agreement?.partners ?? []).filter(
    (partner) => partner.participationType !== "fixo",
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/painel/acordos/${agreementId}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Acordo não encontrado");
      setAgreement(result.agreement);
      setNotes(result.agreement.notes ?? "");
      setResponsibleId(
        result.agreement.responsibleId
          ? String(result.agreement.responsibleId)
          : "",
      );
      setLinkedProcess(
        result.agreement.processId
          ? {
              id: result.agreement.processId,
              label: formatCnj(result.agreement.processNumber ?? ""),
            }
          : null,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao carregar");
    } finally {
      setLoading(false);
    }
  }, [agreementId]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    fetch("/api/painel/advogados")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUsers(d?.users ?? []))
      .catch(() => {});
  }, []);

  async function saveMetadata() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/painel/acordos/${agreementId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notes: notes || null,
          responsibleId: responsibleId || null,
          processId: linkedProcess?.id ?? null,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Não foi possível salvar");
      setAgreement(result.agreement);
      setEditing(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  }

  function openModal(
    kind: "pay" | "edit",
    installment: AgreementInstallmentDTO,
  ) {
    setModal({ kind, installment });
    setModalAmount(
      String(
        installment.isPartial
          ? installment.amount
          : (installment.paidAmount ?? installment.amount),
      ).replace(".", ","),
    );
    setModalBase(installment.baseAmount);
    setModalAdjustment(installment.adjustmentAmount);
    setModalDiscount(installment.discountAmount);
    setModalNote(installment.customNote ?? "");
    setModalFee(installment.feeAmount);
    setModalFeeReason(installment.feeOverrideReason ?? "");
    setModalSuccumbencyFee(installment.succumbencyFeeAmount);
    setModalDate(
      // Valor técnico YYYY-MM-DD: hoje em SP (baixa) ou o dia do vencimento.
      kind === "pay"
        ? saoPauloDateKey()
        : (dateOnlyKey(installment.dueDate) ?? ""),
    );
  }

  async function updateInstallment(
    payload: Record<string, unknown>,
    id: number,
    installment?: AgreementInstallmentDTO,
  ) {
    // Parcela já recebida: alteração de valor/vencimento exige confirmação
    // explícita (o backend também bloqueia — isto evita a ida e volta).
    const changesValueOrDate =
      "baseAmount" in payload ||
      "adjustmentAmount" in payload ||
      "discountAmount" in payload ||
      "dueDate" in payload;
    if (installment?.status === "pago" && changesValueOrDate) {
      if (
        !confirm(
          "Esta parcela já foi recebida. Confirma a alteração de valor ou vencimento?",
        )
      ) {
        return;
      }
      payload = { ...payload, confirmPaidEdit: true };
    }
    setBusy(true);
    setError(null);
    try {
      const { res, data, declined } = await fetchWithConfirmation(
        `/api/painel/acordos/${agreementId}/parcelas/${id}`,
        { method: "PATCH", body: payload },
      );
      if (declined) return;
      if (!res.ok)
        throw new Error(
          (data.error as string) || "Não foi possível atualizar a parcela",
        );
      setModal(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao atualizar");
    } finally {
      setBusy(false);
    }
  }

  async function submitModal(event: React.FormEvent) {
    event.preventDefault();
    if (!modal) return;
    const feeAboveInstallment =
      modalFee > modalBase + modalAdjustment - modalDiscount + 0.005;
    await updateInstallment(
      modal.kind === "pay"
        ? { paid: true, paidAt: modalDate, paidAmount: modalAmount }
        : {
            baseAmount: modalBase,
            adjustmentAmount: modalAdjustment,
            discountAmount: modalDiscount,
            customNote: modalNote || null,
            dueDate: modalDate,
            feeAmount: modalFee,
            succumbencyFeeAmount: modalSuccumbencyFee,
            ...(feeAboveInstallment
              ? { feeOverrideReason: modalFeeReason.trim() }
              : {}),
          },
      modal.installment.id,
      modal.installment,
    );
  }

  function openPayout(installment: AgreementInstallmentDTO) {
    const first = percentagePartners[0];
    setPayout({ installment });
    setPayoutPartnerId(first ? String(first.id) : "");
    setPayoutAmount("");
    setPayoutDate(saoPauloDateKey());
  }

  async function submitPayout(event: React.FormEvent) {
    event.preventDefault();
    if (!payout || !payoutPartnerId) return;
    setBusy(true);
    setError(null);
    try {
      const { res, data, declined } = await fetchWithConfirmation(
        `/api/painel/acordos/${agreementId}/parcelas/${payout.installment.id}/repasses`,
        {
          method: "POST",
          body: {
            partnerId: Number(payoutPartnerId),
            paidAt: payoutDate,
            ...(payoutAmount.trim()
              ? { amount: parseMoneyInput(payoutAmount) }
              : {}),
          },
        },
      );
      if (declined) return;
      if (!res.ok)
        throw new Error(
          (data.error as string) || "Não foi possível registrar o repasse",
        );
      setPayout(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro no repasse");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (
      !agreement ||
      !confirm(
        `Excluir o acordo ${agreement.agreementNumber || `#${agreement.id}`} e seus lançamentos financeiros? Só é possível quando nenhuma parcela foi recebida.`,
      )
    )
      return;
    setBusy(true);
    const response = await fetch(`/api/painel/acordos/${agreementId}`, {
      method: "DELETE",
    });
    if (response.ok) {
      router.push("/painel/acordos");
      router.refresh();
      return;
    }
    const result = await response.json().catch(() => ({}));
    setError(result.error || "Apenas administradores podem excluir acordos");
    setBusy(false);
  }

  async function cancelAgreementAction() {
    const reason = prompt(
      "Motivo do cancelamento do acordo (parcelas já recebidas serão preservadas):",
    );
    if (!reason || !reason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/painel/acordos/${agreementId}/cancelar`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reason.trim() }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Não foi possível cancelar o acordo");
      setAgreement(result.agreement);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao cancelar");
    } finally {
      setBusy(false);
    }
  }

  if (loading)
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-gray-500">
        <Loader2 className="h-5 w-5 animate-spin" /> Carregando acordo…
      </div>
    );
  if (!agreement)
    return (
      <div className="py-20 text-center text-sm text-gray-500">
        {error || "Acordo não encontrado"}
      </div>
    );

  const hasClientReceipt = agreement.installments.some(
    (item) => item.clientAmount > 0,
  );
  const activeInstallments = agreement.installments.filter(
    (item) => item.status !== "cancelado",
  );
  const grossTotal = activeInstallments.reduce((sum, i) => sum + i.amount, 0);
  const feeTotal = activeInstallments.reduce((sum, i) => sum + i.feeAmount, 0);
  const succumbencyTotal = activeInstallments.reduce(
    (sum, i) => sum + i.succumbencyFeeAmount,
    0,
  );
  // Participação dos parceiros vem do backend (regra do PROCESSO herdada
  // pelo acordo) — nunca é cadastrada aqui.
  const partnerShareTotal = activeInstallments.reduce(
    (sum, i) => sum + i.partnerShareAmount,
    0,
  );
  const officeGrossTotal = feeTotal + succumbencyTotal;
  const officeRevenueTotal = Math.max(0, officeGrossTotal - partnerShareTotal);
  const clientTotal = activeInstallments.reduce(
    (sum, i) => sum + i.clientAmount,
    0,
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Link
        href="/painel/acordos"
        className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800"
      >
        <ArrowLeft className="h-4 w-4" /> Acordos
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            Acordo {agreement.agreementNumber || `#${agreement.id}`}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {agreement.type === "receita" ? "A receber de" : "A pagar para"}{" "}
            <Link
              href={`/painel/clientes/${agreement.clientId}?tab=acordos`}
              className="font-medium text-gray-700 hover:text-primary hover:underline"
            >
              {agreement.clientName}
            </Link>
            {agreement.company ? ` · ${agreement.company}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => setEditing((value) => !value)}
            leftIcon={<Pencil className="h-4 w-4" />}
          >
            Editar
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={cancelAgreementAction}
            title="Cancela as parcelas ainda não recebidas; preserva as já pagas"
            leftIcon={<Ban className="h-4 w-4" />}
            className="border-amber-300 text-amber-700 hover:bg-amber-50 hover:text-amber-800"
          >
            Cancelar acordo
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={remove}
            title="Só é possível quando nenhuma parcela foi recebida"
            leftIcon={<Trash2 className="h-4 w-4" />}
          >
            Excluir
          </Button>
        </div>
      </div>
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {editing && (
        <section className="grid grid-cols-1 gap-4 rounded-xl border border-gray-200 bg-white p-5 sm:grid-cols-2">
          <label>
            <span className="mb-1 block text-sm font-medium">Responsável</span>
            <Select
              value={responsibleId}
              onChange={(e) => setResponsibleId(e.target.value)}
              placeholder="Sem responsável"
            >
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </Select>
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium">Processo</span>
            <EntityCombobox
              value={linkedProcess}
              onChange={setLinkedProcess}
              fetchOptions={(q) => fetchProcessOptions(q, agreement.clientId)}
              placeholder="Buscar por número, parte contrária ou descrição"
            />
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1 block text-sm font-medium">Observações</span>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputClass}
            />
          </label>
          <div className="sm:col-span-2 flex justify-end">
            <button
              disabled={busy}
              onClick={saveMetadata}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> Salvar dados
            </button>
          </div>
        </section>
      )}
      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Resumo financeiro
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-lg bg-gray-50 p-3">
            <p className="text-xs text-gray-500">Valor bruto do acordo</p>
            <p className="mt-1 text-lg font-bold text-gray-900">
              {formatBRL(grossTotal)}
            </p>
          </div>
          <div className="rounded-lg bg-blue-50 p-3">
            <p className="text-xs text-blue-700">Honorários contratuais</p>
            <p className="mt-1 text-lg font-bold text-blue-900">
              {formatBRL(feeTotal)}
            </p>
          </div>
          <div className="rounded-lg bg-violet-50 p-3">
            <p className="text-xs text-violet-700">Honorários sucumbenciais</p>
            <p className="mt-1 text-lg font-bold text-violet-900">
              {formatBRL(succumbencyTotal)}
            </p>
            <p className="mt-0.5 text-[11px] text-violet-500">
              Bônus — não desconta do cliente
            </p>
          </div>
          {partnerShareTotal > 0 && (
            <div className="rounded-lg bg-amber-50 p-3">
              <p className="text-xs text-amber-700">Advogados parceiros</p>
              <p className="mt-1 text-lg font-bold text-amber-900">
                {formatBRL(partnerShareTotal)}
              </p>
              <p className="mt-0.5 text-[11px] text-amber-600">
                Participação herdada do processo
              </p>
            </div>
          )}
          <div className="rounded-lg bg-brand-primary/10 p-3">
            <p className="text-xs text-brand-primary-active">
              Receita do escritório
            </p>
            <p className="mt-1 text-lg font-bold text-brand-primary-active">
              {formatBRL(officeRevenueTotal)}
            </p>
            {partnerShareTotal > 0 && (
              <p className="mt-0.5 text-[11px] text-brand-primary-active/70">
                Líquido — {formatBRL(officeGrossTotal)} bruto menos os parceiros
              </p>
            )}
          </div>
          <div className="rounded-lg bg-emerald-50 p-3">
            <p className="text-xs text-emerald-700">Valor do cliente</p>
            <p className="mt-1 text-lg font-bold text-emerald-800">
              {formatBRL(clientTotal)}
            </p>
          </div>
        </div>
      </section>

      {agreement.partners.length > 0 && (
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
              Advogados parceiros
            </h2>
            <p className="text-xs text-gray-400">
              Participação herdada do processo — para alterar percentuais ou a
              sucumbência,{" "}
              {agreement.processId ? (
                <Link
                  href={`/painel/processos/${agreement.processId}`}
                  className="text-brand-primary hover:underline"
                >
                  edite os parceiros no processo
                </Link>
              ) : (
                "edite os parceiros no processo"
              )}
              .
            </p>
          </div>
          <ul className="mt-3 divide-y divide-gray-100">
            {agreement.partners.map((partner) => (
              <li
                key={partner.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    {partner.lawyerName}
                    {partner.lawyerOab && (
                      <span className="ml-2 text-xs text-gray-400">
                        OAB {partner.lawyerOab}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-gray-500">
                    {PARTICIPATION_LABELS[
                      partner.participationType as ParticipationType
                    ] ?? partner.participationType}
                    {partner.percentage != null &&
                      ` · ${partner.percentage.toLocaleString("pt-BR")}%`}
                    {partner.participationType !== "fixo" &&
                      (partner.includeSuccumbency
                        ? " · com sucumbência"
                        : " · sem sucumbência")}
                  </p>
                </div>
                {partner.participationType === "fixo" ? (
                  <p className="max-w-[16rem] text-right text-xs text-gray-500">
                    Valor fixo do processo — não é rateado por parcela nem
                    deduzido automaticamente; lance o repasse no Financeiro.
                  </p>
                ) : (
                  <p className="text-sm font-semibold text-amber-800">
                    {formatBRL(partner.shareAmount)}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-sm">
            <span className="text-gray-500">
              Honorários brutos {formatBRL(officeGrossTotal)} − parceiros{" "}
              {formatBRL(partnerShareTotal)}
            </span>
            <span className="font-semibold text-brand-primary-active">
              Líquido do escritório: {formatBRL(officeRevenueTotal)}
            </span>
          </div>
        </section>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-gray-400">Tipo</p>
          <p className="mt-1 text-sm font-semibold text-gray-900">
            {agreement.type === "receita" ? "A receber" : "A pagar"}
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-gray-400">
            Processo
          </p>
          {agreement.processId ? (
            <Link
              href={`/painel/processos/${agreement.processId}`}
              className="mt-1 block text-sm font-semibold text-brand-primary hover:underline"
            >
              {formatCnj(agreement.processNumber ?? "")}
            </Link>
          ) : (
            <p className="mt-1 text-sm font-semibold text-gray-900">
              Sem vínculo
            </p>
          )}
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-gray-400">
            Responsável
          </p>
          <p className="mt-1 text-sm font-semibold text-gray-900">
            {agreement.responsibleName || "Não definido"}
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-gray-400">
            Atualizado em
          </p>
          <p className="mt-1 text-sm font-semibold text-gray-900">
            {formatInstantDateBR(agreement.updatedAt)}
          </p>
        </div>
      </div>
      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-4 py-3">
          <h2 className="font-semibold text-gray-900">Parcelas</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-[980px] w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                {[
                  "Parcela",
                  "Valor do acordo",
                  ...(hasClientReceipt
                    ? ["Honorários", "Sucumbência", "Valor do cliente"]
                    : []),
                  "Vencimento",
                  "Pagamento",
                  "Valor pago",
                  "Status",
                  "Financeiro",
                  "Ações",
                ].map((label) => (
                  <th key={label} className="px-4 py-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {agreement.installments.map((item) => (
                <tr
                  key={item.id}
                  className={item.isCustomized ? "bg-brand-primary-light" : ""}
                >
                  <td className="px-4 py-3 font-medium">
                    {item.installmentNumber}/{item.installmentTotal}
                  </td>
                  <td className="px-4 py-3">
                    {formatBRL(item.amount)}
                    {item.isCustomized && (
                      <span className="mt-1 block max-w-[14rem] text-xs text-gray-500">
                        <span className="mr-1 rounded-full bg-brand-primary/10 px-1.5 py-0.5 font-semibold text-brand-primary-active">
                          personalizada
                        </span>
                        {item.adjustmentAmount > 0 &&
                          `+${formatBRL(item.adjustmentAmount)} `}
                        {item.discountAmount > 0 &&
                          `−${formatBRL(item.discountAmount)} `}
                        {item.customNote && (
                          <span className="block">{item.customNote}</span>
                        )}
                      </span>
                    )}
                  </td>
                  {hasClientReceipt && (
                    <>
                      <td className="px-4 py-3 text-blue-700">
                        {item.feeAmount > 0 ? formatBRL(item.feeAmount) : "—"}
                      </td>
                      <td className="px-4 py-3 text-violet-700">
                        {item.succumbencyFeeAmount > 0
                          ? formatBRL(item.succumbencyFeeAmount)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 font-medium text-emerald-700">
                        {item.clientAmount > 0
                          ? formatBRL(item.clientAmount)
                          : "—"}
                      </td>
                    </>
                  )}
                  <td className="px-4 py-3">{formatDateBR(item.dueDate)}</td>
                  <td className="px-4 py-3">{formatDateBR(item.paidAt)}</td>
                  <td className="px-4 py-3">
                    {item.paidAmount != null ? formatBRL(item.paidAmount) : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {item.isPartial ? (
                      <span className="rounded-full bg-sky-100 px-2 py-1 text-xs font-medium text-sky-800">
                        Parcial
                      </span>
                    ) : (
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${statusMeta[item.status].className}`}
                      >
                        {statusMeta[item.status].label}
                      </span>
                    )}
                    {item.isPartial && (
                      <span className="mt-1 block text-[11px] text-gray-500">
                        falta {formatBRL(item.remainingAmount)}
                      </span>
                    )}
                    {item.canceledPaidAmount != null && (
                      <span className="mt-1 block text-[11px] text-gray-500">
                        tinha {formatBRL(item.canceledPaidAmount)} pago em{" "}
                        {formatDateBR(item.canceledPaidAt)}
                      </span>
                    )}
                    {(item.partnerPaidOut > 0 || item.partnerShareDue > 0) && (
                      <span className="mt-1 block text-[11px] text-amber-800">
                        repasse: {formatBRL(item.partnerPaidOut)} pago
                        {item.partnerShareDue > 0 &&
                          ` · ${formatBRL(item.partnerShareDue)} a repassar`}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/painel/financeiro/${item.financialEntryId}`}
                      className="text-primary-dark hover:underline"
                    >
                      Abrir
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      {item.isPartial && (
                        <button
                          onClick={() => openModal("pay", item)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Completar
                        </button>
                      )}
                      {item.partnerShareDue > 0 &&
                        percentagePartners.length > 0 && (
                          <button
                            onClick={() => openPayout(item)}
                            title="Registrar o repasse da parte do parceiro sobre esta parcela"
                            className="text-xs font-medium text-amber-800 hover:underline"
                          >
                            Repasse
                          </button>
                        )}
                      {item.status === "pago" ? (
                        <button
                          onClick={() =>
                            updateInstallment({ paid: false }, item.id)
                          }
                          className="text-xs font-medium text-gray-600 hover:underline"
                        >
                          Reabrir
                        </button>
                      ) : (
                        item.status !== "cancelado" && (
                          <button
                            onClick={() => openModal("pay", item)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Pagar
                          </button>
                        )
                      )}
                      <button
                        onClick={() => openModal("edit", item)}
                        className="text-xs font-medium text-primary-dark hover:underline"
                      >
                        Ajustar
                      </button>
                      {item.status === "cancelado" ? (
                        <button
                          onClick={() =>
                            updateInstallment({ canceled: false }, item.id)
                          }
                          className="text-xs text-gray-600 hover:underline"
                        >
                          Reativar
                        </button>
                      ) : (
                        item.status !== "pago" && (
                          <button
                            onClick={() => {
                              const reason = prompt("Motivo do cancelamento:");
                              if (reason && reason.trim())
                                updateInstallment(
                                  {
                                    canceled: true,
                                    cancelReason: reason.trim(),
                                  },
                                  item.id,
                                );
                            }}
                            className="text-xs text-danger hover:underline"
                          >
                            Cancelar
                          </button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={submitModal}
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl"
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="font-semibold text-gray-900">
                  {modal.kind === "pay"
                    ? "Registrar pagamento"
                    : "Ajustar parcela"}
                </h2>
                <p className="text-sm text-gray-500">
                  Parcela {modal.installment.installmentNumber}/
                  {modal.installment.installmentTotal}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Fechar"
              >
                <X className="h-5 w-5 text-gray-400" />
              </button>
            </div>
            <div className="space-y-4">
              <label>
                <span className="mb-1 block text-sm font-medium">
                  {modal.kind === "pay"
                    ? "Data efetiva do pagamento"
                    : "Vencimento"}
                </span>
                <BrDateInput
                  required
                  value={modalDate}
                  onChange={(value) => setModalDate(value)}
                  className={inputClass}
                />
              </label>
              {modal.kind === "pay" ? (
                <label>
                  <span className="mb-1 block text-sm font-medium">
                    Valor efetivamente pago (total)
                  </span>
                  <span className="mb-1 block text-xs text-gray-500">
                    Menor que {formatBRL(modal.installment.amount)} deixa a
                    parcela como parcial, com o saldo em aberto.
                  </span>
                  <input
                    required
                    inputMode="decimal"
                    value={modalAmount}
                    onChange={(e) => setModalAmount(e.target.value)}
                    className={inputClass}
                  />
                </label>
              ) : (
                <>
                  <CurrencyInput
                    label="Valor base"
                    value={modalBase}
                    onChange={setModalBase}
                  />
                  <CurrencyInput
                    label="Reforço"
                    value={modalAdjustment}
                    onChange={setModalAdjustment}
                  />
                  <CurrencyInput
                    label="Desconto"
                    value={modalDiscount}
                    onChange={setModalDiscount}
                  />
                  <p className="text-sm text-gray-500">
                    Valor do acordo:{" "}
                    <strong className="text-gray-900">
                      {formatBRL(modalBase + modalAdjustment - modalDiscount)}
                    </strong>
                  </p>
                  <CurrencyInput
                    label="Honorários (escritório)"
                    value={modalFee}
                    onChange={setModalFee}
                  />
                  <CurrencyInput
                    label="Honorários sucumbenciais (escritório)"
                    value={modalSuccumbencyFee}
                    onChange={setModalSuccumbencyFee}
                  />
                  <p className="text-xs text-gray-400">
                    Sucumbência é um bônus pago pela parte contrária — nunca é
                    descontada do valor do cliente.
                  </p>
                  <p className="text-sm text-gray-500">
                    Valor do cliente:{" "}
                    <strong
                      className={
                        modalFee >
                        modalBase + modalAdjustment - modalDiscount + 0.005
                          ? "text-danger"
                          : "text-emerald-700"
                      }
                    >
                      {formatBRL(
                        Math.max(
                          0,
                          modalBase +
                            modalAdjustment -
                            modalDiscount -
                            modalFee,
                        ),
                      )}
                    </strong>
                  </p>
                  {modalFee >
                    modalBase + modalAdjustment - modalDiscount + 0.005 && (
                    <label>
                      <span className="mb-1 block text-sm font-medium text-danger">
                        Honorário maior que a parcela — justifique
                      </span>
                      <textarea
                        required
                        minLength={10}
                        maxLength={500}
                        value={modalFeeReason}
                        onChange={(e) => setModalFeeReason(e.target.value)}
                        placeholder="Ex.: honorário de êxito integral cobrado nesta parcela, conforme contrato"
                        className={inputClass}
                      />
                    </label>
                  )}
                  <label>
                    <span className="mb-1 block text-sm font-medium">
                      Observação
                    </span>
                    <input
                      value={modalNote}
                      onChange={(e) => setModalNote(e.target.value)}
                      maxLength={300}
                      placeholder="Ex.: reforço contratual"
                      className={inputClass}
                    />
                  </label>
                  {modal.installment.status === "pago" && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
                      Esta parcela já foi recebida — alterar valor ou vencimento
                      vai pedir confirmação.
                    </p>
                  )}
                </>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm"
              >
                Cancelar
              </button>
              <button
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
              </button>
            </div>
          </form>
        </div>
      )}
      {payout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={submitPayout}
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl"
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="font-semibold text-gray-900">
                  Registrar repasse ao parceiro
                </h2>
                <p className="text-sm text-gray-500">
                  Parcela {payout.installment.installmentNumber}/
                  {payout.installment.installmentTotal} · a repassar{" "}
                  {formatBRL(payout.installment.partnerShareDue)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayout(null)}
                aria-label="Fechar"
              >
                <X className="h-5 w-5 text-gray-400" />
              </button>
            </div>
            <div className="space-y-4">
              <label>
                <span className="mb-1 block text-sm font-medium">Parceiro</span>
                <Select
                  value={payoutPartnerId}
                  onChange={(e) => setPayoutPartnerId(e.target.value)}
                  placeholder=""
                >
                  {percentagePartners.map((partner) => (
                    <option key={partner.id} value={partner.id}>
                      {partner.lawyerName}
                      {partner.percentage != null
                        ? ` (${partner.percentage}%)`
                        : ""}
                    </option>
                  ))}
                </Select>
              </label>
              <label>
                <span className="mb-1 block text-sm font-medium">
                  Data do repasse
                </span>
                <BrDateInput
                  required
                  value={payoutDate}
                  onChange={(value) => setPayoutDate(value)}
                  className={inputClass}
                />
              </label>
              <label>
                <span className="mb-1 block text-sm font-medium">
                  Valor{" "}
                  <span className="font-normal text-gray-400">
                    (vazio = todo o saldo devido a este parceiro)
                  </span>
                </span>
                <input
                  inputMode="decimal"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  className={inputClass}
                />
              </label>
              <p className="text-xs text-gray-500">
                O repasse é a baixa da parte do parceiro, que já é descontada da
                receita do escritório — não entra de novo como despesa.
              </p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayout(null)}
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm"
              >
                Cancelar
              </button>
              <button
                disabled={busy || !payoutPartnerId || !payoutDate}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} Registrar
                repasse
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
