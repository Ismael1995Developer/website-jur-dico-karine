"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Loader2,
  Search,
  X,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileSignature,
  UserPlus,
  Percent,
} from "lucide-react";
import { PROCESS_AREAS } from "@/lib/processos/types";
import { AREA_LABELS } from "@/lib/processos/labels";
import { useSystemOptions } from "@/hooks/useSystemOptions";
import { getChecklist } from "@/data/atendimento-checklists";
import { fetchAddressByCep, cepDigits } from "@/lib/cep";
import { parseMoneyInput } from "@/lib/money";
import { formatBRL } from "@/lib/financeiro/labels";
import AdversePartyPicker, { type AdversePartyRef } from "./AdversePartyPicker";
import type { AttendanceAnswers } from "@/lib/atendimentos/types";
import { Select } from "@/components/ui/Select";
import { BrDateInput } from "@/components/ui/BrDateInput";

const inputClass =
  "w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";
const primaryBtn =
  "inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-60 transition-colors";
const ghostBtn =
  "inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50";

const STEPS = ["Cliente", "Caso", "Processo", "Honorários", "Conclusão"];

/** Mensagem de erro da API — inclui o motivo específico do primeiro campo
 *  inválido (Zod) quando disponível, em vez do genérico "Dados inválidos."
 *  sozinho, que não dizia qual campo/passo causou a falha. */
function apiErrorMessage(
  d: { error?: string; issues?: { message?: string }[] } | null | undefined,
  fallback: string,
): string {
  const detail = d?.issues?.[0]?.message;
  if (detail) return `${d?.error ?? "Dados inválidos."} ${detail}`;
  return d?.error ?? fallback;
}

interface NewClient {
  type: "PF" | "PJ";
  name: string;
  cpf: string;
  cnpj: string;
  phone: string;
  email: string;
  zipCode: string;
  address: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
}
const EMPTY_CLIENT: NewClient = {
  type: "PF",
  name: "",
  cpf: "",
  cnpj: "",
  phone: "",
  email: "",
  zipCode: "",
  address: "",
  number: "",
  neighborhood: "",
  city: "",
  state: "",
};

export default function AtendimentoWizard() {
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ clientId: number } | null>(null);

  // Passo 1 — cliente
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [clientId, setClientId] = useState<number | null>(null);
  const [clientName, setClientName] = useState("");
  const [clientQuery, setClientQuery] = useState("");
  const [clientResults, setClientResults] = useState<
    { id: number; name: string }[]
  >([]);
  const [newClient, setNewClient] = useState<NewClient>(EMPTY_CLIENT);

  // Passo 2 — área + checklist
  const [area, setArea] = useState<string>("trabalhista");
  const [summary, setSummary] = useState("");
  const [answers, setAnswers] = useState<AttendanceAnswers>({});

  // Passo 3 — processo
  const [criarProcesso, setCriarProcesso] = useState(false);
  const [processNumber, setProcessNumber] = useState("");
  const [court, setCourt] = useState("");
  const [district, setDistrict] = useState("");
  const [claimValue, setClaimValue] = useState("");
  const [parties, setParties] = useState<AdversePartyRef[]>([]);

  // Passo 4 — honorários
  const [criarHonorarios, setCriarHonorarios] = useState(false);
  const [honorarioMode, setHonorarioMode] = useState<"fixo" | "percentual">(
    "fixo",
  );
  const [amount, setAmount] = useState("");
  const [percentual, setPercentual] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [installmentCount, setInstallmentCount] = useState("1");

  // Documentos a gerar ao final (checkboxes)
  const [templates, setTemplates] = useState<
    { id: number; name: string; type: string }[]
  >([]);
  const [selectedDocs, setSelectedDocs] = useState<number[]>([]);

  const areaLabel = AREA_LABELS[area] ?? area;
  const checklist = getChecklist(area);
  const areaOptions = useSystemOptions(
    "area",
    PROCESS_AREAS.map((a) => ({ value: a, label: AREA_LABELS[a] ?? a })),
  );

  // Honorários em percentual (só Trabalhista) — incide sobre o Valor da
  // causa informado no passo Processo. Pedido da Dra. Karine: ação
  // trabalhista costuma cobrar % em vez de valor fixo.
  const isTrabalhista = area === "trabalhista";
  const showPercentualUI = isTrabalhista && honorarioMode === "percentual";
  const claimValueNum = parseMoneyInput(claimValue);
  const percentualNum = parseMoneyInput(percentual);
  const percentualBaseDisponivel =
    criarProcesso &&
    claimValue.trim() !== "" &&
    Number.isFinite(claimValueNum) &&
    claimValueNum > 0;
  const computedAmount =
    showPercentualUI &&
    percentualBaseDisponivel &&
    percentual.trim() !== "" &&
    Number.isFinite(percentualNum) &&
    percentualNum > 0
      ? (claimValueNum * percentualNum) / 100
      : null;

  // Carrega modelos ativos (para os checkboxes de geração)
  useEffect(() => {
    fetch("/api/painel/documentos/modelos?onlyActive=true")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setTemplates(d.templates))
      .catch(() => {});
  }, []);

  function toggleDoc(id: number) {
    setSelectedDocs((s) =>
      s.includes(id) ? s.filter((x) => x !== id) : [...s, id],
    );
  }

  // Busca de clientes (combobox)
  useEffect(() => {
    if (mode !== "existing" || clientId) return;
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
  }, [clientQuery, clientId, mode]);

  function setAnswer(id: string, value: string | number | boolean) {
    setAnswers((a) => ({ ...a, [id]: value }));
  }

  function canAdvance(): boolean {
    if (step === 0) {
      return mode === "existing"
        ? clientId != null
        : newClient.name.trim().length >= 2;
    }
    if (step === 2 && criarProcesso) return processNumber.trim().length > 0;
    if (step === 3 && criarHonorarios) {
      if (showPercentualUI)
        return computedAmount != null && dueDate.trim() !== "";
      return amount.trim() !== "" && dueDate.trim() !== "";
    }
    return true;
  }

  /**
   * BUG-013: antes eram 4 requisições sequenciais e independentes (cliente
   * → processo → financeiro → atendimento) — se a última falhasse, as
   * anteriores já tinham sido persistidas, e repetir do zero duplicava
   * cliente/processo/lançamento. Agora é UMA chamada ao endpoint orquestrador
   * (src/lib/atendimentos/wizard.ts), que faz tudo numa única transação no
   * servidor: ou tudo é criado, ou nada é.
   */
  async function concluir() {
    setSubmitting(true);
    setError(null);
    try {
      if (mode === "existing" && !clientId) {
        throw new Error("Selecione ou cadastre um cliente.");
      }

      const finalAmount =
        criarHonorarios && showPercentualUI && computedAmount != null
          ? String(computedAmount)
          : amount;

      const res = await fetch("/api/painel/atendimentos/wizard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client:
            mode === "new"
              ? {
                  mode: "new",
                  data: {
                    type: newClient.type,
                    name: newClient.name,
                    cpf: newClient.cpf || undefined,
                    cnpj: newClient.cnpj || undefined,
                    phone: newClient.phone || undefined,
                    email: newClient.email || undefined,
                    zipCode: newClient.zipCode || undefined,
                    address: newClient.address || undefined,
                    number: newClient.number || undefined,
                    neighborhood: newClient.neighborhood || undefined,
                    city: newClient.city || undefined,
                    state: newClient.state || undefined,
                  },
                }
              : { mode: "existing", id: clientId },
          process: criarProcesso
            ? {
                processNumber,
                area,
                court: court || undefined,
                district: district || undefined,
                claimValue: claimValue || undefined,
                adversePartyIds: parties.map((p) => p.id),
              }
            : undefined,
          financialEntry: criarHonorarios
            ? {
                type: "receita",
                description: showPercentualUI
                  ? `Honorários — ${areaLabel} (${percentual}% sobre valor da causa)`
                  : `Honorários — ${areaLabel}`,
                amount: finalAmount,
                dueDate,
                category: "honorarios_contratuais",
                installmentCount: installmentCount || "1",
              }
            : undefined,
          attendance: {
            area,
            summary: summary || undefined,
            answers,
            estimatedValue: criarHonorarios ? finalAmount : undefined,
          },
        }),
      });
      const d = await res.json();
      if (!res.ok)
        throw new Error(apiErrorMessage(d, "Falha ao concluir o atendimento."));

      setResult({ clientId: d.clientId });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro inesperado.");
    } finally {
      setSubmitting(false);
    }
  }

  // ----- Tela de sucesso -----
  if (result) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
            <div>
              <h2 className="font-semibold text-emerald-900">
                Atendimento concluído
              </h2>
              <p className="text-sm text-emerald-800 mt-1">
                Cliente, {criarProcesso ? "processo, " : ""}
                {criarHonorarios ? "honorários " : ""}e o registro do
                atendimento foram salvos.
              </p>
            </div>
          </div>
          {/* Documentos selecionados — cada um abre o gerador em nova aba,
              pré-preenchido com o cliente, pedindo só os campos que faltam. */}
          {selectedDocs.length > 0 && (
            <div className="mt-4">
              <p className="text-sm font-medium text-emerald-900 mb-2">
                Gerar documentos selecionados
              </p>
              <div className="flex flex-wrap gap-2">
                {selectedDocs.map((id) => {
                  const t = templates.find((x) => x.id === id);
                  if (!t) return null;
                  return (
                    <a
                      key={id}
                      href={`/painel/documentos/gerar?clienteId=${result.clientId}&templateId=${id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={primaryBtn}
                    >
                      <FileSignature className="w-4 h-4" /> {t.name}
                    </a>
                  );
                })}
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2 mt-4">
            {selectedDocs.length === 0 && (
              <Link
                href={`/painel/documentos/gerar?clienteId=${result.clientId}`}
                className={primaryBtn}
              >
                <FileSignature className="w-4 h-4" /> Gerar documento
              </Link>
            )}
            <Link
              href={`/painel/clientes/${result.clientId}`}
              className={ghostBtn}
            >
              Ver cliente
            </Link>
            <Link href="/painel/atendimentos" className={ghostBtn}>
              Ver atendimentos
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <Link
        href="/painel/atendimentos"
        className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700 mb-4"
      >
        <ArrowLeft className="w-4 h-4" /> Atendimentos
      </Link>

      {/* Stepper */}
      <ol className="flex items-center gap-2 mb-6 text-xs">
        {STEPS.map((label, i) => (
          <li key={label} className="flex items-center gap-2">
            <span
              className={`flex items-center justify-center w-6 h-6 rounded-full font-semibold ${
                i === step
                  ? "bg-primary text-white"
                  : i < step
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-gray-100 text-gray-400"
              }`}
            >
              {i + 1}
            </span>
            <span className={i === step ? "text-gray-900" : "text-gray-400"}>
              {label}
            </span>
            {i < STEPS.length - 1 && <span className="text-gray-300">—</span>}
          </li>
        ))}
      </ol>

      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
        {/* Passo 1 — Cliente */}
        {step === 0 && (
          <>
            <h2 className="font-semibold text-gray-900">Cliente</h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMode("existing")}
                className={mode === "existing" ? primaryBtn : ghostBtn}
              >
                <Search className="w-4 h-4" /> Existente
              </button>
              <button
                type="button"
                onClick={() => setMode("new")}
                className={mode === "new" ? primaryBtn : ghostBtn}
              >
                <UserPlus className="w-4 h-4" /> Novo
              </button>
            </div>

            {mode === "existing" ? (
              clientId ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-gray-50">
                  <span className="text-sm text-gray-800">{clientName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setClientId(null);
                      setClientName("");
                      setClientQuery("");
                    }}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200">
                    <Search className="w-4 h-4 text-gray-400" />
                    <input
                      value={clientQuery}
                      onChange={(e) => setClientQuery(e.target.value)}
                      placeholder="Buscar cliente por nome…"
                      className="flex-1 text-sm focus:outline-none bg-transparent"
                    />
                  </div>
                  {clientResults.length > 0 && (
                    <ul className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-56 overflow-auto">
                      {clientResults.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setClientId(c.id);
                              setClientName(c.name);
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
              )
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  value={newClient.type}
                  onChange={(e) =>
                    setNewClient({
                      ...newClient,
                      type: e.target.value as "PF" | "PJ",
                    })
                  }
                  placeholder=""
                >
                  <option value="PF">Pessoa Física</option>
                  <option value="PJ">Pessoa Jurídica</option>
                </Select>
                <input
                  value={newClient.name}
                  onChange={(e) =>
                    setNewClient({ ...newClient, name: e.target.value })
                  }
                  placeholder={
                    newClient.type === "PF" ? "Nome completo" : "Razão social"
                  }
                  className={inputClass}
                />
                {newClient.type === "PF" ? (
                  <input
                    value={newClient.cpf}
                    onChange={(e) =>
                      setNewClient({ ...newClient, cpf: e.target.value })
                    }
                    placeholder="CPF"
                    className={inputClass}
                  />
                ) : (
                  <input
                    value={newClient.cnpj}
                    onChange={(e) =>
                      setNewClient({ ...newClient, cnpj: e.target.value })
                    }
                    placeholder="CNPJ"
                    className={inputClass}
                  />
                )}
                <input
                  value={newClient.phone}
                  onChange={(e) =>
                    setNewClient({ ...newClient, phone: e.target.value })
                  }
                  placeholder="Telefone / WhatsApp"
                  className={inputClass}
                />
                <input
                  value={newClient.email}
                  onChange={(e) =>
                    setNewClient({ ...newClient, email: e.target.value })
                  }
                  placeholder="E-mail"
                  className={`${inputClass} sm:col-span-2`}
                />
                <input
                  value={newClient.zipCode}
                  onChange={(e) => {
                    const cep = e.target.value;
                    setNewClient((c) => ({ ...c, zipCode: cep }));
                    if (cepDigits(cep).length === 8) {
                      void fetchAddressByCep(cep).then((addr) => {
                        if (!addr) return;
                        setNewClient((c) => ({
                          ...c,
                          address: addr.address || c.address,
                          neighborhood: addr.neighborhood || c.neighborhood,
                          city: addr.city || c.city,
                          state: addr.state || c.state,
                        }));
                      });
                    }
                  }}
                  placeholder="CEP (preenche o endereço)"
                  inputMode="numeric"
                  className={inputClass}
                />
                <input
                  value={newClient.address}
                  onChange={(e) =>
                    setNewClient({ ...newClient, address: e.target.value })
                  }
                  placeholder="Logradouro"
                  className={inputClass}
                />
                <input
                  value={newClient.number}
                  onChange={(e) =>
                    setNewClient({ ...newClient, number: e.target.value })
                  }
                  placeholder="Número"
                  className={inputClass}
                />
                <input
                  value={newClient.neighborhood}
                  onChange={(e) =>
                    setNewClient({ ...newClient, neighborhood: e.target.value })
                  }
                  placeholder="Bairro"
                  className={inputClass}
                />
                <input
                  value={newClient.city}
                  onChange={(e) =>
                    setNewClient({ ...newClient, city: e.target.value })
                  }
                  placeholder="Cidade"
                  className={inputClass}
                />
                <input
                  value={newClient.state}
                  onChange={(e) =>
                    setNewClient({ ...newClient, state: e.target.value })
                  }
                  placeholder="UF"
                  maxLength={2}
                  className={inputClass}
                />
              </div>
            )}
          </>
        )}

        {/* Passo 2 — Caso + checklist */}
        {step === 1 && (
          <>
            <h2 className="font-semibold text-gray-900">Caso</h2>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Área
              </label>
              <Select
                value={area}
                onChange={(e) => {
                  setArea(e.target.value);
                  setAnswers({});
                }}
                placeholder=""
              >
                {areaOptions.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Resumo do atendimento
              </label>
              <textarea
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                rows={3}
                placeholder="O que o cliente procura?"
                className={inputClass}
              />
            </div>

            <div className="space-y-3 border-t border-gray-100 pt-3">
              <p className="text-sm font-medium text-gray-700">
                Checklist — {areaLabel}
              </p>
              {checklist.map((q) => (
                <div key={q.id}>
                  <label className="block text-sm text-gray-700 mb-1">
                    {q.label}
                  </label>
                  {q.type === "boolean" ? (
                    <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        checked={Boolean(answers[q.id])}
                        onChange={(e) => setAnswer(q.id, e.target.checked)}
                        className="rounded border-gray-300"
                      />
                      Sim
                    </label>
                  ) : q.type === "select" ? (
                    <Select
                      value={String(answers[q.id] ?? "")}
                      onChange={(e) => setAnswer(q.id, e.target.value)}
                      placeholder="Selecione…"
                    >
                      {q.options?.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </Select>
                  ) : q.type === "textarea" ? (
                    <textarea
                      value={String(answers[q.id] ?? "")}
                      onChange={(e) => setAnswer(q.id, e.target.value)}
                      rows={2}
                      className={inputClass}
                    />
                  ) : (
                    <input
                      type={
                        q.type === "number"
                          ? "number"
                          : q.type === "date"
                            ? "date"
                            : "text"
                      }
                      value={String(answers[q.id] ?? "")}
                      onChange={(e) =>
                        setAnswer(
                          q.id,
                          q.type === "number"
                            ? Number(e.target.value)
                            : e.target.value,
                        )
                      }
                      className={inputClass}
                    />
                  )}
                  {q.help && (
                    <p className="text-xs text-gray-400 mt-1">{q.help}</p>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {/* Passo 3 — Processo */}
        {step === 2 && (
          <>
            <h2 className="font-semibold text-gray-900">Processo (opcional)</h2>
            <label className="inline-flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={criarProcesso}
                onChange={(e) => setCriarProcesso(e.target.checked)}
                className="rounded border-gray-300"
              />
              Cadastrar um processo para este cliente
            </label>
            {criarProcesso && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={processNumber}
                    onChange={(e) => setProcessNumber(e.target.value)}
                    placeholder="Número do processo (CNJ)"
                    className={`${inputClass} sm:col-span-2`}
                  />
                  <input
                    value={court}
                    onChange={(e) => setCourt(e.target.value)}
                    placeholder="Vara / tribunal"
                    className={inputClass}
                  />
                  <input
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="Comarca"
                    className={inputClass}
                  />
                  <input
                    value={claimValue}
                    onChange={(e) => setClaimValue(e.target.value)}
                    placeholder="Valor da causa (R$)"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-700 mb-1">
                    Partes contrárias (réus)
                  </label>
                  <AdversePartyPicker value={parties} onChange={setParties} />
                </div>
              </>
            )}
          </>
        )}

        {/* Passo 4 — Honorários */}
        {step === 3 && (
          <>
            <h2 className="font-semibold text-gray-900">
              Honorários (opcional)
            </h2>
            <label className="inline-flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={criarHonorarios}
                onChange={(e) => setCriarHonorarios(e.target.checked)}
                className="rounded border-gray-300"
              />
              Lançar honorários no Financeiro
            </label>
            {criarHonorarios && (
              <>
                {isTrabalhista && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setHonorarioMode("fixo")}
                      className={
                        honorarioMode === "fixo" ? primaryBtn : ghostBtn
                      }
                    >
                      Valor fixo
                    </button>
                    <button
                      type="button"
                      onClick={() => setHonorarioMode("percentual")}
                      className={
                        honorarioMode === "percentual" ? primaryBtn : ghostBtn
                      }
                    >
                      <Percent className="w-4 h-4" /> Percentual sobre a causa
                    </button>
                  </div>
                )}

                {showPercentualUI ? (
                  <>
                    {!percentualBaseDisponivel && (
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                        Para calcular por percentual, volte ao passo{" "}
                        <strong>Processo</strong> e informe o{" "}
                        <strong>Valor da causa</strong>.
                      </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={percentual}
                        onChange={(e) => setPercentual(e.target.value)}
                        placeholder="Percentual (%)"
                        disabled={!percentualBaseDisponivel}
                        className={`${inputClass} disabled:opacity-50`}
                      />
                      <BrDateInput
                        value={dueDate}
                        onChange={(value) => setDueDate(value)}
                        className={inputClass}
                      />
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={installmentCount}
                        onChange={(e) => setInstallmentCount(e.target.value)}
                        placeholder="Parcelas"
                        className={inputClass}
                      />
                    </div>
                    {computedAmount != null && (
                      <p className="text-sm text-gray-600">
                        {percentual}% sobre {formatBRL(claimValueNum)} ={" "}
                        <strong>{formatBRL(computedAmount)}</strong>
                      </p>
                    )}
                  </>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="Valor total (R$)"
                      className={inputClass}
                    />
                    <BrDateInput
                      value={dueDate}
                      onChange={(value) => setDueDate(value)}
                      className={inputClass}
                    />
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={installmentCount}
                      onChange={(e) => setInstallmentCount(e.target.value)}
                      placeholder="Parcelas"
                      className={inputClass}
                    />
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* Passo 5 — Revisão */}
        {step === 4 && (
          <>
            <h2 className="font-semibold text-gray-900">Conclusão</h2>
            <ul className="text-sm text-gray-700 space-y-1.5">
              <li>
                <strong>Cliente:</strong>{" "}
                {mode === "existing" ? clientName : newClient.name} (
                {mode === "existing" ? "existente" : "novo"})
              </li>
              <li>
                <strong>Área:</strong> {areaLabel}
              </li>
              {summary && (
                <li>
                  <strong>Resumo:</strong> {summary}
                </li>
              )}
              <li>
                <strong>Processo:</strong>{" "}
                {criarProcesso ? processNumber || "(sem número)" : "não"}
              </li>
              <li>
                <strong>Honorários:</strong>{" "}
                {criarHonorarios
                  ? showPercentualUI && computedAmount != null
                    ? `${percentual}% sobre ${formatBRL(claimValueNum)} = ${formatBRL(computedAmount)} em ${installmentCount}x`
                    : `R$ ${amount} em ${installmentCount}x`
                  : "não"}
              </li>
            </ul>
            <p className="text-xs text-gray-400">
              Ao concluir, o sistema cadastra o cliente
              {criarProcesso ? ", o processo" : ""}
              {criarHonorarios ? " e os honorários" : ""} e registra o
              atendimento.
            </p>

            {/* Documentos a gerar */}
            {templates.length > 0 && (
              <div className="border-t border-gray-100 pt-3">
                <p className="text-sm font-medium text-gray-700 mb-2">
                  Gerar documentos ao concluir
                </p>
                <div className="space-y-1.5">
                  {templates.map((t) => (
                    <label
                      key={t.id}
                      className="flex items-center gap-2 text-sm text-gray-700"
                    >
                      <input
                        type="checkbox"
                        checked={selectedDocs.includes(t.id)}
                        onChange={() => toggleDoc(t.id)}
                        className="rounded border-gray-300"
                      />
                      {t.name}
                    </label>
                  ))}
                </div>
                <p className="text-xs text-gray-400 mt-2">
                  Após concluir, cada documento abre em nova aba já com os dados
                  do cliente — você só preenche o que faltar.
                </p>
              </div>
            )}
          </>
        )}

        {error && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {/* Navegação */}
        <div className="flex items-center justify-between pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0 || submitting}
            className={`${ghostBtn} disabled:opacity-40`}
          >
            <ArrowLeft className="w-4 h-4" /> Voltar
          </button>
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              disabled={!canAdvance()}
              className={`${primaryBtn} disabled:opacity-40`}
            >
              Próximo <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={concluir}
              disabled={submitting}
              className={primaryBtn}
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Concluir atendimento
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
