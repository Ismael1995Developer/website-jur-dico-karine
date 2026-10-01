"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save } from "lucide-react";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { fetchClientOptions } from "./agenda/pickers";
import { signContractSchema } from "@/lib/contracts/validation";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { AREA_LABELS, PRIORITY_LABELS } from "@/lib/processos/labels";
import {
  PROCESS_AREAS,
  PROCESS_PRIORITIES,
  type ProcessArea,
  type ProcessPriority,
} from "@/lib/processos/types";
import { cn } from "@/lib/utils";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { saoPauloDateKey } from "@/lib/datas";

const inputClass =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

const REMINDER_PRESETS = [2, 7, 15, 30];

export default function ContratoForm({
  initialClientId,
}: {
  initialClientId?: number;
}) {
  const router = useRouter();
  const [client, setClient] = useState<ComboboxOption | null>(null);
  const [area, setArea] = useState<ProcessArea>("civil");
  const [description, setDescription] = useState("");
  const [opposingParty, setOpposingParty] = useState("");
  const [claimValue, setClaimValue] = useState(0);
  const [priority, setPriority] = useState<ProcessPriority>("normal");
  const [responsibleId, setResponsibleId] = useState("");
  const [signedAt, setSignedAt] = useState(() => saoPauloDateKey());
  const [notes, setNotes] = useState("");
  const [reminderMode, setReminderMode] = useState<"preset" | "date">("preset");
  const [reminderDays, setReminderDays] = useState(7);
  const [reminderDate, setReminderDate] = useState("");
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!client) {
      setError("Selecione o cliente");
      return;
    }
    const payload = {
      clientId: client.id,
      area,
      description: description || undefined,
      opposingParty: opposingParty || undefined,
      claimValue: claimValue || undefined,
      priority,
      responsibleLawyerId: responsibleId || undefined,
      signedAt,
      notes: notes || undefined,
      reminderDays: reminderMode === "preset" ? reminderDays : undefined,
      reminderDate: reminderMode === "date" ? reminderDate : undefined,
    };
    const parsed = signContractSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Revise os campos");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch("/api/painel/contratos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error || "Não foi possível registrar o contrato",
        );
      router.push(`/painel/processos/${result.contract.processId}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao salvar");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            Novo contrato assinado
          </h1>
          <p className="text-sm text-gray-500">
            Registra o contrato e já cria a Ação &quot;Protocolar inicial&quot;,
            o pré-processo (sem CNJ) e o lembrete — automaticamente.
          </p>
        </div>
        <Link
          href="/painel/processos"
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

      <form onSubmit={onSubmit} className="space-y-5">
        <section className="grid grid-cols-1 gap-4 rounded-xl border border-gray-200 bg-white p-5 sm:grid-cols-2">
          <h2 className="sm:col-span-2 text-sm font-semibold text-gray-900">
            Cliente e demanda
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
          <label>
            <span className="mb-1 block text-sm font-medium text-gray-700">
              Área *
            </span>
            <Select
              value={area}
              onChange={(e) => setArea(e.target.value as ProcessArea)}
              placeholder=""
            >
              {PROCESS_AREAS.map((a) => (
                <option key={a} value={a}>
                  {AREA_LABELS[a]}
                </option>
              ))}
            </Select>
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium text-gray-700">
              Advogado responsável
            </span>
            <Select
              value={responsibleId}
              onChange={(e) => setResponsibleId(e.target.value)}
              placeholder="Sem responsável"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1 block text-sm font-medium text-gray-700">
              Descrição / objeto
            </span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={2000}
              className={inputClass}
            />
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium text-gray-700">
              Parte contrária
            </span>
            <input
              value={opposingParty}
              onChange={(e) => setOpposingParty(e.target.value)}
              maxLength={180}
              className={inputClass}
            />
          </label>
          <CurrencyInput
            label="Valor da causa"
            value={claimValue}
            onChange={setClaimValue}
          />
          <label>
            <span className="mb-1 block text-sm font-medium text-gray-700">
              Prioridade
            </span>
            <Select
              value={priority}
              onChange={(e) => setPriority(e.target.value as ProcessPriority)}
              placeholder=""
            >
              {PROCESS_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </option>
              ))}
            </Select>
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium text-gray-700">
              Data da assinatura *
            </span>
            <BrDateInput
              value={signedAt}
              onChange={(value) => setSignedAt(value)}
              className={inputClass}
            />
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1 block text-sm font-medium text-gray-700">
              Observações
            </span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              maxLength={2000}
              className={inputClass}
            />
          </label>
        </section>

        <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-5">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">
              Lembrete de &quot;Protocolar inicial&quot;
            </h2>
            <p className="text-xs text-gray-500">
              Cria a Ação e o lembrete automaticamente — o lembrete reaparece
              diariamente até você protocolar a inicial e informar o CNJ.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {REMINDER_PRESETS.map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => {
                  setReminderMode("preset");
                  setReminderDays(days);
                }}
                aria-pressed={
                  reminderMode === "preset" && reminderDays === days
                }
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                  reminderMode === "preset" && reminderDays === days
                    ? "border-brand-primary bg-brand-primary text-white"
                    : "border-gray-200 text-gray-600 hover:bg-gray-50",
                )}
              >
                {days} dias
              </button>
            ))}
            <button
              type="button"
              onClick={() => setReminderMode("date")}
              aria-pressed={reminderMode === "date"}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                reminderMode === "date"
                  ? "border-brand-primary bg-brand-primary text-white"
                  : "border-gray-200 text-gray-600 hover:bg-gray-50",
              )}
            >
              Escolher data
            </button>
            {reminderMode === "date" && (
              <BrDateInput
                aria-label="Data do lembrete"
                value={reminderDate}
                onChange={(value) => setReminderDate(value)}
                className={cn(inputClass, "w-auto")}
              />
            )}
          </div>
        </section>

        <div className="flex justify-end gap-2">
          <Button
            type="submit"
            loading={submitting}
            leftIcon={<Save className="h-4 w-4" />}
          >
            Assinar contrato e iniciar fluxo
          </Button>
        </div>
      </form>
    </div>
  );
}
