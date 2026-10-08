"use client";

import { useEffect, useState } from "react";
import { Download, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { formatBRL } from "@/lib/financeiro/labels";
import {
  MARKETING_CHANNELS,
  MARKETING_CHANNEL_LABELS,
} from "@/lib/marketing/channels";
import type { ChannelPerformanceRow } from "@/lib/rentabilidade/types";
import {
  apiErrorMessage,
  formatBRLOrNA,
  formatMultiplierOrNA,
  formatPercentOrNA,
} from "./format";
import MetaCampaignsPanel from "./MetaCampaignsPanel";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { formatDateBR, saoPauloDateKey } from "@/lib/datas";

const inputClass =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

interface InvestmentRow {
  id: number;
  channel: string;
  campaign: string | null;
  startDate: string;
  endDate: string;
  amount: number;
  createdByName: string | null;
}

export default function MarketingTab({ query }: { query: string }) {
  const [investments, setInvestments] = useState<InvestmentRow[]>([]);
  const [channels, setChannels] = useState<ChannelPerformanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [channel, setChannel] = useState<string>(MARKETING_CHANNELS[2]);
  const [campaign, setCampaign] = useState("");
  const [startDate, setStartDate] = useState(() => saoPauloDateKey());
  const [endDate, setEndDate] = useState(() => saoPauloDateKey());
  const [amount, setAmount] = useState(0);
  const [notes, setNotes] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [invRes, chanRes] = await Promise.all([
        fetch(`/api/painel/rentabilidade/marketing`),
        fetch(`/api/painel/rentabilidade/canais?${query}`),
      ]);
      const invData = invRes.ok ? await invRes.json() : null;
      const chanData = chanRes.ok ? await chanRes.json() : null;
      setInvestments(invData?.investments ?? []);
      setChannels(chanData?.channels ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/painel/rentabilidade/marketing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          campaign: campaign || undefined,
          startDate,
          endDate,
          amount,
          notes: notes || undefined,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Não foi possível salvar");
      setFormOpen(false);
      setCampaign("");
      setAmount(0);
      setNotes("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: number) {
    if (!confirm("Excluir este investimento?")) return;
    const res = await fetch(`/api/painel/rentabilidade/marketing/${id}`, {
      method: "DELETE",
    });
    if (res.ok) await load();
    else alert(await apiErrorMessage(res, "Não foi possível excluir."));
  }

  async function handleExport() {
    setExporting(true);
    try {
      const res = await fetch(
        `/api/painel/rentabilidade/exportar/marketing?${query}`,
      );
      if (!res.ok) {
        alert(await apiErrorMessage(res, "Não foi possível exportar."));
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "rentabilidade-marketing.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  const metaChannel = channels.find((c) => c.channel === "META_ADS") ?? null;

  return (
    <div className="space-y-5">
      <MetaCampaignsPanel query={query} metaChannel={metaChannel} />

      <section className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">
            Investimento em marketing
          </h3>
          <Button size="sm" onClick={() => setFormOpen((v) => !v)}>
            <Plus className="h-4 w-4" /> Novo investimento
          </Button>
        </div>

        {formOpen && (
          <form
            onSubmit={submit}
            className="mt-4 space-y-3 border-t border-gray-100 pt-4"
          >
            {error && (
              <p className="rounded-lg border border-danger/30 bg-red-50 p-2 text-sm text-danger">
                {error}
              </p>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label>
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Canal *
                </span>
                <Select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  placeholder=""
                >
                  {MARKETING_CHANNELS.map((c) => (
                    <option key={c} value={c}>
                      {MARKETING_CHANNEL_LABELS[c]}
                    </option>
                  ))}
                </Select>
              </label>
              <label>
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Campanha
                </span>
                <input
                  value={campaign}
                  onChange={(e) => setCampaign(e.target.value)}
                  className={inputClass}
                  maxLength={200}
                />
              </label>
              <CurrencyInput
                label="Valor investido *"
                value={amount}
                onChange={setAmount}
              />
              <label>
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Data inicial *
                </span>
                <BrDateInput
                  required
                  value={startDate}
                  onChange={(value) => setStartDate(value)}
                  className={inputClass}
                />
              </label>
              <label>
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Data final *
                </span>
                <BrDateInput
                  required
                  value={endDate}
                  onChange={(value) => setEndDate(value)}
                  className={inputClass}
                />
              </label>
              <label className="sm:col-span-2 lg:col-span-3">
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Observações
                </span>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className={inputClass}
                  maxLength={2000}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setFormOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" loading={saving}>
                Salvar
              </Button>
            </div>
          </form>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-[700px] w-full text-sm">
            <thead className="text-left text-xs uppercase text-gray-500">
              <tr>
                {[
                  "Canal",
                  "Campanha",
                  "Período",
                  "Valor",
                  "Lançado por",
                  "",
                ].map((h) => (
                  <th key={h} className="px-3 py-2">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-8 text-center text-gray-400"
                  >
                    <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                  </td>
                </tr>
              ) : investments.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-8 text-center text-gray-400"
                  >
                    Nenhum investimento lançado ainda.
                  </td>
                </tr>
              ) : (
                investments.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-3 py-2">
                      {MARKETING_CHANNEL_LABELS[
                        inv.channel as keyof typeof MARKETING_CHANNEL_LABELS
                      ] ?? inv.channel}
                    </td>
                    <td className="px-3 py-2">{inv.campaign ?? "—"}</td>
                    <td className="px-3 py-2 text-gray-500">
                      {formatDateBR(inv.startDate)} →{" "}
                      {formatDateBR(inv.endDate)}
                    </td>
                    <td className="px-3 py-2 font-medium">
                      {formatBRL(inv.amount)}
                    </td>
                    <td className="px-3 py-2 text-gray-500">
                      {inv.createdByName ?? "—"}
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => remove(inv.id)}
                        className="text-gray-400 hover:text-danger"
                        aria-label="Excluir"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <h3 className="text-sm font-semibold text-gray-900">
            Performance por canal
          </h3>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleExport}
            loading={exporting}
          >
            <Download className="h-4 w-4" /> Exportar Excel
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-[1100px] w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                {[
                  "Canal",
                  "Investimento",
                  "Leads",
                  "CPL",
                  "Clientes",
                  "CAC",
                  "Contratos",
                  "Conversão",
                  "Receita",
                  "ROAS",
                  "LTV médio",
                ].map((h) => (
                  <th key={h} className="px-4 py-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={11}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                  </td>
                </tr>
              ) : channels.length === 0 ? (
                <tr>
                  <td
                    colSpan={11}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhum canal com atividade neste período.
                  </td>
                </tr>
              ) : (
                channels.map((c) => (
                  <tr key={c.channel} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium">
                      {MARKETING_CHANNEL_LABELS[c.channel]}
                    </td>
                    <td className="px-4 py-3">{formatBRL(c.investimento)}</td>
                    <td className="px-4 py-3">{c.leads}</td>
                    <td className="px-4 py-3">{formatBRLOrNA(c.cpl)}</td>
                    <td className="px-4 py-3">{c.clientes}</td>
                    <td className="px-4 py-3">{formatBRLOrNA(c.cac)}</td>
                    <td className="px-4 py-3">{c.contratos}</td>
                    <td className="px-4 py-3">
                      {formatPercentOrNA(c.conversao)}
                    </td>
                    <td className="px-4 py-3 font-medium text-emerald-700">
                      {formatBRL(c.receita)}
                    </td>
                    <td className="px-4 py-3">
                      {formatMultiplierOrNA(c.roas)}
                    </td>
                    <td className="px-4 py-3">{formatBRLOrNA(c.ltvMedio)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
