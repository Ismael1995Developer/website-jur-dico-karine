"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, RotateCcw, Save, Sparkles } from "lucide-react";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { fetchClientOptions, fetchProcessOptions } from "./agenda/pickers";
import { createAgreementSchema } from "@/lib/acordos/validation";
import { buildUniformInstallments } from "@/lib/acordos/status";
import { formatBRL } from "@/lib/financeiro/labels";
import { fetchWithConfirmation } from "@/lib/financeiro/confirm-client";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { cn } from "@/lib/utils";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { formatDateBR } from "@/lib/datas";

const inputClass =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

/** Múltiplos de 5, de 0% a 100% — cobre os percentuais mais comuns sem
 * exigir digitação. */
const PERCENT_OPTIONS = Array.from({ length: 21 }, (_, index) => index * 5);

interface Row {
  key: string;
  dueDate: string;
  baseAmount: number;
  adjustmentAmount: number;
  discountAmount: number;
  customNote: string;
  /** Honorários contratuais (parte do escritório). Nasce igual ao valor
   * final da parcela — comportamento padrão (acordo 100% honorário). */
  feeAmount: number;
  /** Honorários sucumbenciais (parte do escritório). */
  succumbencyFeeAmount: number;
  /** Obrigatória quando o honorário passa do valor final da parcela. */
  feeOverrideReason?: string;
}

type FeeMode = "percent" | "fixed";

interface FeeConfig {
  mode: FeeMode;
  /** 0–100. */
  percent: number;
  /** Valor fixo por parcela, em reais. */
  fixed: number;
}

interface SuccumbencyConfig extends FeeConfig {
  enabled: boolean;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Honorário/sucumbência de UMA parcela a partir da configuração de geração
 * — percentual incide sobre o valor final da parcela (base+reforço-desconto). */
function computeFeeFromConfig(finalAmount: number, config: FeeConfig): number {
  return config.mode === "percent"
    ? round2(finalAmount * (config.percent / 100))
    : config.fixed;
}

function buildRows(
  count: number,
  amount: number,
  firstDueDate: string,
  frequency: "weekly" | "fortnightly" | "monthly",
  fee: FeeConfig,
  succumbency: SuccumbencyConfig,
): Row[] {
  if (!count || !amount || !firstDueDate) return [];
  return buildUniformInstallments(count, amount, firstDueDate, frequency).map(
    (item, index) => {
      const final =
        item.baseAmount + item.adjustmentAmount - item.discountAmount;
      return {
        key: `${Date.now()}-${index}`,
        dueDate: item.dueDate,
        baseAmount: item.baseAmount,
        adjustmentAmount: item.adjustmentAmount,
        discountAmount: item.discountAmount,
        customNote: "",
        feeAmount: computeFeeFromConfig(final, fee),
        succumbencyFeeAmount: succumbency.enabled
          ? computeFeeFromConfig(final, succumbency)
          : 0,
      };
    },
  );
}

export default function AcordoForm({
  initialClientId,
}: {
  initialClientId?: number;
}) {
  const router = useRouter();
  const [client, setClient] = useState<ComboboxOption | null>(null);
  const [noProcess, setNoProcess] = useState(false);
  const [linkedProcess, setLinkedProcess] = useState<ComboboxOption | null>(
    null,
  );
  const [responsibleId, setResponsibleId] = useState("");
  const [notes, setNotes] = useState("");

  const [planCount, setPlanCount] = useState("1");
  const [planAmount, setPlanAmount] = useState(0);
  const [planFirstDueDate, setPlanFirstDueDate] = useState("");
  const [planFrequency, setPlanFrequency] = useState<
    "weekly" | "fortnightly" | "monthly"
  >("monthly");

  const [rows, setRows] = useState<Row[]>([]);
  // Por padrão o acordo inteiro é honorário do escritório (comportamento de
  // sempre). Ativar este modo revela honorários/sucumbência editáveis por
  // parcela e o valor destinado ao cliente deixa de ser zero.
  const [hasClientSplit, setHasClientSplit] = useState(false);
  // Configuração usada só na hora de GERAR as parcelas (pré-preenche
  // feeAmount/succumbencyFeeAmount de cada linha) — depois de geradas, cada
  // parcela continua editável individualmente em valor absoluto (R$), como
  // já era. 100%/desativado reproduz o comportamento padrão de sempre.
  // 30% honorários contratuais / 10% sucumbenciais já pré-selecionados —
  // é a divisão mais comum na prática do escritório; continua editável.
  const [feeConfig, setFeeConfig] = useState<FeeConfig>({
    mode: "percent",
    percent: 30,
    fixed: 0,
  });
  const [succumbencyConfig, setSuccumbencyConfig] = useState<SuccumbencyConfig>(
    {
      enabled: true,
      mode: "percent",
      percent: 10,
      fixed: 0,
    },
  );
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  // Guarda síncrona contra duplo clique/duplo submit — `submitting` (estado)
  // só reflete no próximo render, o que não é rápido o suficiente para
  // bloquear dois cliques quase simultâneos no botão de confirmar.
  const submittingRef = useRef(false);

  useEffect(() => {
    fetch("/api/painel/advogados")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUsers(d?.users ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!initialClientId) return;
    fetch(`/api/painel/clientes/${initialClientId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (d) =>
          d?.client &&
          setClient({
            id: d.client.id,
            label: d.client.name,
            sublabel: d.client.company,
          }),
      )
      .catch(() => {});
  }, [initialClientId]);

  // Trocar de cliente invalida o processo escolhido — um acordo só pode
  // vincular a um processo do mesmo cliente.
  useEffect(() => {
    setLinkedProcess(null);
  }, [client]);

  function regenerateRows() {
    if (
      rows.length > 0 &&
      rows.some(
        (r) => r.adjustmentAmount || r.discountAmount || r.customNote,
      ) &&
      !confirm(
        "Já existem parcelas personalizadas nesta tabela. Gerar novamente vai substituir todas elas. Continuar?",
      )
    ) {
      return;
    }
    setRows(
      buildRows(
        Number(planCount) || 0,
        planAmount,
        planFirstDueDate,
        planFrequency,
        feeConfig,
        succumbencyConfig,
      ),
    );
  }

  function updateRow(key: string, patch: Partial<Row>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  function restoreRow(key: string) {
    updateRow(key, {
      baseAmount: planAmount,
      adjustmentAmount: 0,
      discountAmount: 0,
      customNote: "",
      feeAmount: computeFeeFromConfig(planAmount, feeConfig),
      succumbencyFeeAmount: succumbencyConfig.enabled
        ? computeFeeFromConfig(planAmount, succumbencyConfig)
        : 0,
    });
  }

  const totals = useMemo(() => {
    const base = rows.reduce((sum, r) => sum + r.baseAmount, 0);
    const adjustments = rows.reduce((sum, r) => sum + r.adjustmentAmount, 0);
    const discounts = rows.reduce((sum, r) => sum + r.discountAmount, 0);
    const final = base + adjustments - discounts;
    const fees = rows.reduce((sum, r) => sum + r.feeAmount, 0);
    const succumbencyFees = rows.reduce(
      (sum, r) => sum + r.succumbencyFeeAmount,
      0,
    );
    // Sucumbência é valor adicional pago pela parte contrária, não sai do
    // valor acordado — só o honorário contratual reduz o repasse ao cliente.
    const clientTotal = rows.reduce(
      (sum, r) =>
        sum +
        Math.max(
          0,
          r.baseAmount + r.adjustmentAmount - r.discountAmount - r.feeAmount,
        ),
      0,
    );
    const customized = rows.filter(
      (r) => r.adjustmentAmount || r.discountAmount || r.customNote,
    );
    return {
      base,
      adjustments,
      discounts,
      final,
      fees,
      succumbencyFees,
      clientTotal,
      customized,
    };
  }, [rows]);

  function validate(): string | null {
    if (!client) return "Selecione o cliente";
    if (!noProcess && !linkedProcess)
      return 'Selecione um processo ou marque "Acordo sem processo vinculado"';
    if (rows.length === 0)
      return "Gere ao menos uma parcela antes de continuar";
    if (hasClientSplit) {
      for (const [index, row] of rows.entries()) {
        const final =
          row.baseAmount + row.adjustmentAmount - row.discountAmount;
        if (
          row.feeAmount > final + 0.005 &&
          (row.feeOverrideReason?.trim().length ?? 0) < 10
        ) {
          return `Parcela ${index + 1}: honorário maior que a parcela — informe a justificativa (mínimo 10 caracteres).`;
        }
      }
    }
    for (const row of rows) {
      if (!row.dueDate) return "Toda parcela precisa de um vencimento";
      if (row.baseAmount + row.adjustmentAmount - row.discountAmount <= 0)
        return "O valor final de cada parcela deve ser maior que zero";
    }
    return null;
  }

  function goToReview(event: React.FormEvent) {
    event.preventDefault();
    const message = validate();
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    setReviewing(true);
  }

  async function confirmCreate() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setError(null);
    const payload = {
      clientId: client?.id,
      processId: noProcess ? undefined : linkedProcess?.id,
      responsibleId: responsibleId || undefined,
      notes,
      installments: rows.map((row) => ({
        dueDate: row.dueDate,
        baseAmount: row.baseAmount,
        adjustmentAmount: row.adjustmentAmount,
        discountAmount: row.discountAmount,
        customNote: row.customNote || undefined,
        // Fora do modo de repasse, omite os dois campos — o backend assume
        // feeAmount = valor final (100% honorário, comportamento de sempre).
        feeAmount: hasClientSplit ? row.feeAmount : undefined,
        succumbencyFeeAmount: hasClientSplit
          ? row.succumbencyFeeAmount
          : undefined,
        feeOverrideReason:
          hasClientSplit &&
          row.feeAmount >
            row.baseAmount + row.adjustmentAmount - row.discountAmount + 0.005
            ? row.feeOverrideReason?.trim()
            : undefined,
      })),
    };
    const parsed = createAgreementSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Revise os campos");
      setReviewing(false);
      submittingRef.current = false;
      return;
    }
    setSubmitting(true);
    try {
      const { res, data, declined } = await fetchWithConfirmation(
        "/api/painel/acordos",
        { method: "POST", body: parsed.data as Record<string, unknown> },
      );
      if (declined) {
        setReviewing(false);
        submittingRef.current = false;
        return;
      }
      if (!res.ok)
        throw new Error(
          (data.error as string) || "Não foi possível criar o acordo",
        );
      const agreement = data.agreement as { id: number };
      router.push(`/painel/acordos/${agreement.id}`);
      router.refresh();
      // Não reseta submittingRef: a navegação já está em curso.
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao salvar");
      setReviewing(false);
      submittingRef.current = false;
    } finally {
      setSubmitting(false);
    }
  }

  const responsibleName = users.find(
    (u) => String(u.id) === responsibleId,
  )?.name;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Novo acordo</h1>
          <p className="text-sm text-gray-500">
            Acordo jurídico é sempre uma receita a receber — as parcelas geram
            lançamentos no Financeiro automaticamente.
          </p>
        </div>
        <Link
          href="/painel/acordos"
          className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-danger/30 bg-red-50 p-3 text-sm text-danger">
          {error}
        </div>
      )}

      {!reviewing ? (
        <form onSubmit={goToReview} className="space-y-5">
          <section className="grid grid-cols-1 gap-4 rounded-xl border border-gray-200 bg-white p-5 sm:grid-cols-2">
            <h2 className="sm:col-span-2 text-sm font-semibold text-gray-900">
              Cliente e processo
            </h2>
            <label className="sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-gray-700">
                Cliente *
              </span>
              <EntityCombobox
                value={client}
                onChange={setClient}
                fetchOptions={fetchClientOptions}
                placeholder="Buscar cliente por nome"
              />
            </label>

            <div className="sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-gray-700">
                Processo vinculado
              </span>
              {!client ? (
                <p className="text-sm text-gray-400">
                  Selecione um cliente para buscar os processos dele.
                </p>
              ) : noProcess ? (
                <p className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-500">
                  Este acordo não será vinculado a nenhum processo.
                </p>
              ) : (
                <EntityCombobox
                  value={linkedProcess}
                  onChange={setLinkedProcess}
                  fetchOptions={(q) => fetchProcessOptions(q, client.id)}
                  placeholder="Buscar por número, parte contrária ou descrição"
                />
              )}
              <label className="mt-2 flex items-center gap-2 text-sm text-gray-600">
                <input
                  type="checkbox"
                  checked={noProcess}
                  onChange={(e) => {
                    setNoProcess(e.target.checked);
                    if (e.target.checked) setLinkedProcess(null);
                  }}
                  className="rounded border-gray-300 text-brand-primary focus:ring-brand-primary/30"
                />
                Acordo sem processo vinculado
              </label>
            </div>

            <label>
              <span className="mb-1 block text-sm font-medium text-gray-700">
                Responsável
              </span>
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
            <label className="sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-gray-700">
                Observações
              </span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                maxLength={2000}
                className={inputClass}
              />
            </label>
          </section>

          <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">
                Plano de parcelas
              </h2>
              <label className="mt-2 flex items-start gap-2 text-sm text-gray-600">
                <input
                  type="checkbox"
                  checked={hasClientSplit}
                  onChange={(e) => setHasClientSplit(e.target.checked)}
                  className="mt-0.5 rounded border-gray-300 text-brand-primary focus:ring-brand-primary/30"
                />
                <span>
                  Este acordo inclui valor destinado ao cliente (o valor da
                  parcela não é 100% honorário do escritório)
                </span>
              </label>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <label>
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Quantidade de parcelas *
                </span>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={planCount}
                  onChange={(e) => setPlanCount(e.target.value)}
                  className={inputClass}
                />
              </label>
              <CurrencyInput
                label="Valor de cada parcela *"
                value={planAmount}
                onChange={setPlanAmount}
              />
              <label>
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Primeiro vencimento *
                </span>
                <BrDateInput
                  value={planFirstDueDate}
                  onChange={(value) => setPlanFirstDueDate(value)}
                  className={inputClass}
                />
              </label>
              <label>
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Periodicidade *
                </span>
                <Select
                  value={planFrequency}
                  onChange={(e) =>
                    setPlanFrequency(e.target.value as typeof planFrequency)
                  }
                  placeholder=""
                >
                  <option value="monthly">Mensal</option>
                  <option value="fortnightly">Quinzenal</option>
                  <option value="weekly">Semanal</option>
                </Select>
              </label>
            </div>

            {hasClientSplit && (
              <div className="grid grid-cols-1 gap-4 rounded-lg bg-gray-50 p-4 sm:grid-cols-2">
                <FeeModeField
                  label="Honorários contratuais"
                  config={feeConfig}
                  onChange={setFeeConfig}
                />
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm text-gray-600">
                    <input
                      type="checkbox"
                      checked={succumbencyConfig.enabled}
                      onChange={(e) =>
                        setSuccumbencyConfig((current) => ({
                          ...current,
                          enabled: e.target.checked,
                        }))
                      }
                      className="rounded border-gray-300 text-brand-primary focus:ring-brand-primary/30"
                    />
                    Este acordo tem honorários sucumbenciais
                  </label>
                  {succumbencyConfig.enabled && (
                    <FeeModeField
                      label="Honorários sucumbenciais"
                      config={succumbencyConfig}
                      onChange={(config) =>
                        setSuccumbencyConfig({
                          ...config,
                          enabled: succumbencyConfig.enabled,
                        })
                      }
                    />
                  )}
                </div>
                <p className="text-xs text-gray-500 sm:col-span-2">
                  Usado só para pré-preencher as parcelas ao gerar — o
                  percentual incide sobre o valor final de cada parcela. Cada
                  parcela continua editável individualmente depois.
                </p>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={regenerateRows}
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              {rows.length > 0 ? "Gerar parcelas novamente" : "Gerar parcelas"}
            </Button>

            {rows.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="min-w-[900px] w-full text-sm">
                  <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                    <tr>
                      {[
                        "Parcela",
                        "Vencimento",
                        "Valor base",
                        "Reforço",
                        "Desconto",
                        "Valor final (acordo)",
                        ...(hasClientSplit
                          ? ["Honorários", "Sucumbência", "Valor do cliente"]
                          : []),
                        "Observação",
                        "",
                      ].map((label) => (
                        <th key={label} className="px-3 py-2">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {rows.map((row, index) => {
                      const final =
                        row.baseAmount +
                        row.adjustmentAmount -
                        row.discountAmount;
                      const customized = Boolean(
                        row.adjustmentAmount ||
                          row.discountAmount ||
                          row.customNote,
                      );
                      return (
                        <tr
                          key={row.key}
                          className={cn(customized && "bg-brand-primary-light")}
                        >
                          <td className="px-3 py-2 font-medium text-gray-700">
                            {index + 1}/{rows.length}
                            {customized && (
                              <span className="ml-1 rounded-full bg-brand-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-brand-primary-active">
                                personalizada
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <BrDateInput
                              value={row.dueDate}
                              onChange={(value) =>
                                updateRow(row.key, { dueDate: value })
                              }
                              className={cn(inputClass, "min-w-[9.5rem]")}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <CurrencyInput
                              value={row.baseAmount}
                              onChange={(v) =>
                                updateRow(row.key, { baseAmount: v })
                              }
                            />
                          </td>
                          <td className="px-3 py-2">
                            <CurrencyInput
                              value={row.adjustmentAmount}
                              onChange={(v) =>
                                updateRow(row.key, { adjustmentAmount: v })
                              }
                            />
                          </td>
                          <td className="px-3 py-2">
                            <CurrencyInput
                              value={row.discountAmount}
                              onChange={(v) =>
                                updateRow(row.key, { discountAmount: v })
                              }
                            />
                          </td>
                          <td className="px-3 py-2 font-semibold text-gray-900">
                            {formatBRL(final)}
                          </td>
                          {hasClientSplit && (
                            <>
                              <td className="px-3 py-2">
                                <CurrencyInput
                                  value={row.feeAmount}
                                  onChange={(v) =>
                                    updateRow(row.key, { feeAmount: v })
                                  }
                                />
                              </td>
                              <td className="px-3 py-2">
                                <CurrencyInput
                                  value={row.succumbencyFeeAmount}
                                  onChange={(v) =>
                                    updateRow(row.key, {
                                      succumbencyFeeAmount: v,
                                    })
                                  }
                                />
                              </td>
                              <td
                                className={cn(
                                  "px-3 py-2 font-semibold",
                                  row.feeAmount > final + 0.005
                                    ? "text-danger"
                                    : "text-emerald-700",
                                )}
                              >
                                {formatBRL(Math.max(0, final - row.feeAmount))}
                                {row.feeAmount > final + 0.005 && (
                                  <input
                                    value={row.feeOverrideReason ?? ""}
                                    onChange={(e) =>
                                      updateRow(row.key, {
                                        feeOverrideReason: e.target.value,
                                      })
                                    }
                                    maxLength={500}
                                    placeholder="Justificativa do honorário acima da parcela"
                                    aria-label="Justificativa do honorário acima da parcela"
                                    className="mt-1 block w-full min-w-[12rem] rounded border border-red-200 px-2 py-1 text-xs font-normal text-gray-800"
                                  />
                                )}
                              </td>
                            </>
                          )}
                          <td className="px-3 py-2">
                            <input
                              value={row.customNote}
                              onChange={(e) =>
                                updateRow(row.key, {
                                  customNote: e.target.value,
                                })
                              }
                              placeholder="Ex.: reforço contratual"
                              maxLength={300}
                              className={cn(inputClass, "min-w-[10rem]")}
                            />
                          </td>
                          <td className="px-3 py-2">
                            {customized && (
                              <button
                                type="button"
                                onClick={() => restoreRow(row.key)}
                                aria-label="Restaurar valor padrão"
                                title="Restaurar valor padrão"
                                className="text-gray-400 hover:text-brand-primary"
                              >
                                <RotateCcw className="h-4 w-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex flex-wrap gap-6">
              <div>
                <p className="text-xs uppercase tracking-wide text-gray-400">
                  Valor do acordo
                </p>
                <p className="text-xl font-bold text-gray-900">
                  {formatBRL(totals.final)}
                </p>
              </div>
              {hasClientSplit && (
                <>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-gray-400">
                      Honorários (escritório)
                    </p>
                    <p className="text-xl font-bold text-brand-primary-active">
                      {formatBRL(totals.fees + totals.succumbencyFees)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-gray-400">
                      Valor do cliente
                    </p>
                    <p className="text-xl font-bold text-emerald-700">
                      {formatBRL(totals.clientTotal)}
                    </p>
                  </div>
                </>
              )}
            </div>
            <Button type="submit" leftIcon={<Save className="h-4 w-4" />}>
              Revisar acordo
            </Button>
          </div>
        </form>
      ) : (
        <section className="space-y-5 rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-gray-900">
            Resumo do acordo
          </h2>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            <SummaryItem label="Cliente" value={client?.label ?? "—"} />
            <SummaryItem
              label="Processo"
              value={
                noProcess
                  ? "Sem processo vinculado"
                  : (linkedProcess?.label ?? "—")
              }
            />
            <SummaryItem
              label="Quantidade de parcelas"
              value={String(rows.length)}
            />
            <SummaryItem
              label="Primeiro vencimento"
              value={rows[0] ? formatDateBR(rows[0].dueDate) : "—"}
            />
            <SummaryItem
              label="Periodicidade"
              value={
                {
                  monthly: "Mensal",
                  fortnightly: "Quinzenal",
                  weekly: "Semanal",
                }[planFrequency]
              }
            />
            <SummaryItem
              label="Responsável"
              value={responsibleName ?? "Não definido"}
            />
            <SummaryItem
              label="Total previsto (base)"
              value={formatBRL(totals.base)}
            />
            <SummaryItem
              label="Total de reforços"
              value={formatBRL(totals.adjustments)}
            />
            <SummaryItem
              label="Total de descontos"
              value={formatBRL(totals.discounts)}
            />
            <SummaryItem
              label="Valor do acordo"
              value={formatBRL(totals.final)}
              emphasis
            />
            {hasClientSplit && (
              <>
                <SummaryItem
                  label="Honorários contratuais"
                  value={formatBRL(totals.fees)}
                />
                <SummaryItem
                  label="Honorários sucumbenciais"
                  value={formatBRL(totals.succumbencyFees)}
                />
                <SummaryItem
                  label="Valor do cliente"
                  value={formatBRL(totals.clientTotal)}
                  emphasis
                />
              </>
            )}
          </dl>
          {totals.customized.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-medium text-gray-700">
                Parcelas personalizadas ({totals.customized.length})
              </p>
              <ul className="space-y-1 text-sm text-gray-600">
                {totals.customized.map((row) => (
                  <li key={row.key}>
                    Parcela {rows.indexOf(row) + 1}/{rows.length} —{" "}
                    {formatBRL(
                      row.baseAmount +
                        row.adjustmentAmount -
                        row.discountAmount,
                    )}
                    {row.customNote ? ` — ${row.customNote}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setReviewing(false)}
              disabled={submitting}
            >
              Voltar e editar
            </Button>
            <Button
              type="button"
              onClick={confirmCreate}
              loading={submitting}
              leftIcon={<Save className="h-4 w-4" />}
            >
              Confirmar e criar acordo
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

/** Campo "% ou R$" reutilizado para honorários e sucumbência na hora de
 * gerar as parcelas — alterna entre percentual (incide sobre o valor final
 * de cada parcela) e valor fixo por parcela. */
function FeeModeField({
  label,
  config,
  onChange,
}: {
  label: string;
  config: FeeConfig;
  onChange: (config: FeeConfig) => void;
}) {
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-gray-700">
        {label}
      </span>
      <div className="flex gap-2">
        <div className="flex shrink-0 rounded-lg border border-gray-200 p-0.5">
          {(
            [
              { value: "percent", label: "%" },
              { value: "fixed", label: "R$" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange({ ...config, mode: option.value })}
              aria-pressed={config.mode === option.value}
              className={cn(
                "rounded px-2.5 py-1.5 text-xs font-semibold transition-colors",
                config.mode === option.value
                  ? "bg-brand-primary text-white"
                  : "text-gray-500 hover:bg-gray-50",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        {config.mode === "percent" ? (
          <div className="w-24 shrink-0">
            <Select
              compact
              placeholder=""
              value={String(config.percent)}
              onChange={(e) =>
                onChange({ ...config, percent: Number(e.target.value) })
              }
            >
              {PERCENT_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value}%
                </option>
              ))}
            </Select>
          </div>
        ) : (
          <div className="w-36 shrink-0">
            <CurrencyInput
              value={config.fixed}
              onChange={(value) => onChange({ ...config, fixed: value })}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryItem({
  label,
  value,
  emphasis,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-gray-400">{label}</dt>
      <dd
        className={cn("text-sm text-gray-900", emphasis && "text-lg font-bold")}
      >
        {value}
      </dd>
    </div>
  );
}
