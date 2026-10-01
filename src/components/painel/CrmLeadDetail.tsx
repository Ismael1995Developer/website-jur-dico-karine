"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  MessageCircle,
  CalendarPlus,
  Calculator,
  Bot,
  Mail,
  FileText,
  CheckCircle2,
  Clock,
  UserPlus,
} from "lucide-react";
import { Select } from "@/components/ui/Select";
import { marketingChannelLabel } from "@/lib/marketing/channels";
import { formatDateTimeBR } from "@/lib/datas";

interface LeadEvent {
  id: number;
  type: string;
  page: string | null;
  payload: string | null;
  occurredAt: string;
}

interface LeadNote {
  id: number;
  body: string;
  author: string;
  createdAt: string;
}

export interface LeadDetailData {
  id: number;
  trackingCode: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  temperature: "cold" | "warm" | "hot";
  score: number;
  probability: number;
  scoreBreakdown: string | null;
  inferredArea: string | null;
  declaredArea: string | null;
  intent: string | null;
  situation: string | null;
  context: string | null;
  firstReferrer: string | null;
  landingPage: string | null;
  utm: string | null;
  source: string | null;
  lastSource: string | null;
  totalVisits: number;
  totalTimeSec: number;
  topPages: string | null;
  interactions: string | null;
  isBot: boolean;
  botScore: number;
  consent: boolean;
  consentAt: string | null;
  status: string;
  assignedToId: number | null;
  convertedBookingId: number | null;
  firstSeenAt: string;
  lastSeenAt: string;
  events: LeadEvent[];
  notes: LeadNote[];
}

interface UserOption {
  id: number;
  name: string;
}

const TEMP_LABEL: Record<string, string> = {
  cold: "Frio",
  warm: "Morno",
  hot: "Quente",
};
const TEMP_CLASS: Record<string, string> = {
  cold: "bg-sky-100 text-sky-700",
  warm: "bg-amber-100 text-amber-700",
  hot: "bg-red-100 text-red-700",
};
const STATUS_OPTIONS = [
  "NOVO",
  "EM_CONTATO",
  "QUALIFICADO",
  "GANHO",
  "PERDIDO",
] as const;
const STATUS_LABEL: Record<string, string> = {
  NOVO: "Novo",
  EM_CONTATO: "Em contato",
  QUALIFICADO: "Qualificado",
  GANHO: "Ganho",
  PERDIDO: "Perdido",
};
const BREAKDOWN_LABEL: Record<string, string> = {
  visits: "Visitas a serviços",
  time: "Tempo de navegação",
  scroll: "Profundidade de leitura",
  calculator: "Usou calculadora",
  assistant: "Concluiu assistente",
  whatsapp: "Clique no WhatsApp",
  appointment: "Clique em agendar",
  newsletter: "Newsletter",
  dataProvided: "Forneceu contato",
  multipleVisits: "Múltiplas páginas",
};
const EVENT_META: Record<string, { label: string; icon: typeof Bot }> = {
  whatsapp: { label: "Clique no WhatsApp", icon: MessageCircle },
  appointment: { label: "Clique em agendar", icon: CalendarPlus },
  calculator: { label: "Usou a calculadora", icon: Calculator },
  assistant: { label: "Interagiu com a assistente", icon: Bot },
  newsletter: { label: "Assinou a newsletter", icon: Mail },
  form: { label: "Enviou formulário", icon: FileText },
  conversion: { label: "Converteu (agendou)", icon: CheckCircle2 },
};

function parseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m}min ${s}s` : `${m}min`;
}

export default function CrmLeadDetail({
  lead,
  users,
}: {
  lead: LeadDetailData;
  users: UserOption[];
}) {
  const [status, setStatus] = useState(lead.status);
  const [assignedToId, setAssignedToId] = useState<number | null>(
    lead.assignedToId,
  );
  const [notes, setNotes] = useState<LeadNote[]>(lead.notes);
  const [newNote, setNewNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [converting, setConverting] = useState(false);
  const router = useRouter();

  // Converte o lead em cliente do escritório (idempotente) e abre a ficha.
  async function convertToClient() {
    setConverting(true);
    try {
      const res = await fetch(`/api/painel/clientes/converter`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: lead.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.client) {
        router.push(`/painel/clientes/${data.client.id}`);
      } else {
        alert(data.error || "Não foi possível converter em cliente.");
      }
    } finally {
      setConverting(false);
    }
  }

  const breakdown =
    parseJson<Record<string, number>>(lead.scoreBreakdown) ?? {};
  const interactions =
    parseJson<{
      calculatorUsed: boolean;
      assistantUsed: boolean;
      whatsappClicks: number;
      schedulingClicks: number;
      newsletter: boolean;
    }>(lead.interactions) ?? null;
  const topPages =
    parseJson<Array<{ page: string; count: number }>>(lead.topPages) ?? [];

  async function patch(data: Record<string, unknown>) {
    setSaving(true);
    try {
      await fetch(`/api/painel/crm/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    } finally {
      setSaving(false);
    }
  }

  async function addNote() {
    const body = newNote.trim();
    if (!body) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/painel/crm/${lead.id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (res.ok) {
        const { note } = await res.json();
        setNotes((prev) => [note, ...prev]);
        setNewNote("");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/painel/crm"
        className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800"
      >
        <ArrowLeft className="w-4 h-4" /> Voltar para a lista
      </Link>

      {/* Cabeçalho */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 flex items-start justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-gray-900">
              {lead.name || "Visitante anônimo"}
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${TEMP_CLASS[lead.temperature]}`}
            >
              {TEMP_LABEL[lead.temperature]}
            </span>
            {lead.isBot && (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700 flex items-center gap-1">
                <Bot className="w-3 h-3" /> bot ({lead.botScore})
              </span>
            )}
            {lead.convertedBookingId && (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">
                Convertido
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500 mt-1">
            Código {lead.trackingCode}
          </p>
        </div>
        <div className="text-right">
          <div className="text-3xl font-bold text-primary-dark">
            {lead.score}
            <span className="text-base text-gray-400">/100</span>
          </div>
          <p className="text-xs text-gray-400">
            prob. de conversão {lead.probability}%
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6">
        <div className="space-y-6">
          {/* Contato + Área */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 grid sm:grid-cols-2 gap-4 text-sm">
            <Field label="E-mail" value={lead.email} />
            <Field label="Telefone" value={lead.phone} />
            <Field
              label="Área declarada (assistente)"
              value={lead.declaredArea}
            />
            <Field
              label="Área inferida (navegação)"
              value={lead.inferredArea}
            />
            <Field
              label="Intenção"
              value={
                lead.intent === "appointment"
                  ? "Agendamento"
                  : lead.intent === "doubt"
                    ? "Dúvida"
                    : null
              }
            />
            <Field label="Situação" value={lead.situation} />
            {lead.context && (
              <div className="sm:col-span-2">
                <p className="text-gray-400 text-xs mb-1">Contexto</p>
                <p className="text-gray-700 whitespace-pre-wrap">
                  {lead.context}
                </p>
              </div>
            )}
          </div>

          {/* Comportamento */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Comportamento</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center mb-4">
              <Stat label="Visitas" value={String(lead.totalVisits)} />
              <Stat
                label="Tempo total"
                value={formatDuration(lead.totalTimeSec)}
              />
              <Stat
                label="WhatsApp"
                value={String(interactions?.whatsappClicks ?? 0)}
              />
              <Stat
                label="Agendamento"
                value={String(interactions?.schedulingClicks ?? 0)}
              />
            </div>
            {topPages.length > 0 && (
              <div className="text-sm">
                <p className="text-gray-400 text-xs mb-1">
                  Páginas mais vistas
                </p>
                <ul className="text-gray-700 space-y-0.5">
                  {topPages.map((p) => (
                    <li key={p.page} className="flex justify-between">
                      <span className="truncate">{p.page}</span>
                      <span className="text-gray-400">{p.count}x</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Composição do score */}
          {Object.values(breakdown).some((v) => v > 0) && (
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="font-semibold text-gray-900 mb-3">
                Como o score foi formado
              </h2>
              <ul className="text-sm divide-y divide-gray-100">
                {Object.entries(breakdown)
                  .filter(([, v]) => v > 0)
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, v]) => (
                    <li key={k} className="flex justify-between py-1.5">
                      <span className="text-gray-600">
                        {BREAKDOWN_LABEL[k] || k}
                      </span>
                      <span className="font-medium text-gray-900">+{v}</span>
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {/* Linha do tempo */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Linha do tempo</h2>
            {lead.events.length === 0 ? (
              <p className="text-sm text-gray-400">
                Nenhum evento de conversão registrado ainda.
              </p>
            ) : (
              <ul className="space-y-3">
                {lead.events.map((ev) => {
                  const meta = EVENT_META[ev.type] || {
                    label: ev.type,
                    icon: Clock,
                  };
                  const Icon = meta.icon;
                  return (
                    <li key={ev.id} className="flex items-start gap-3 text-sm">
                      <span className="mt-0.5 p-1.5 rounded-lg bg-gray-100 text-gray-600">
                        <Icon className="w-4 h-4" />
                      </span>
                      <div>
                        <p className="text-gray-800">{meta.label}</p>
                        <p className="text-gray-400 text-xs">
                          {formatDateTimeBR(ev.occurredAt)}
                          {ev.page ? ` · ${ev.page}` : ""}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Anotações */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Anotações</h2>
            <div className="flex gap-2 mb-4">
              <textarea
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                rows={2}
                placeholder="Registrar contato, observação…"
                className="flex-1 px-3 py-2 rounded-lg border border-gray-200 text-sm resize-none"
              />
              <button
                onClick={addNote}
                disabled={saving || !newNote.trim()}
                className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium disabled:opacity-40 self-end"
              >
                Adicionar
              </button>
            </div>
            {notes.length === 0 ? (
              <p className="text-sm text-gray-400">Nenhuma anotação.</p>
            ) : (
              <ul className="space-y-3">
                {notes.map((n) => (
                  <li
                    key={n.id}
                    className="text-sm border-l-2 border-gray-200 pl-3"
                  >
                    <p className="text-gray-800 whitespace-pre-wrap">
                      {n.body}
                    </p>
                    <p className="text-gray-400 text-xs mt-0.5">
                      {n.author} · {formatDateTimeBR(n.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Gestão (sidebar) */}
        <aside className="space-y-4">
          <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4 lg:sticky lg:top-24">
            <button
              onClick={convertToClient}
              disabled={converting}
              title="Criar um cliente do escritório a partir deste lead"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-60"
            >
              <UserPlus className="w-4 h-4" /> Converter em cliente
            </button>

            <div>
              <label className="text-xs text-gray-400">Status</label>
              <Select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  void patch({ status: e.target.value });
                }}
                className="mt-1"
                placeholder=""
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="text-xs text-gray-400">Responsável</label>
              <Select
                value={assignedToId ?? ""}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : null;
                  setAssignedToId(val);
                  void patch({ assignedToId: val });
                }}
                className="mt-1"
                placeholder="— ninguém —"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </div>

            {saving && <p className="text-xs text-gray-400">Salvando…</p>}

            <div className="pt-3 border-t border-gray-100 text-xs text-gray-500 space-y-1">
              <p className="font-medium text-gray-600">Origem</p>
              <p>
                Canal:{" "}
                <span className="font-medium text-gray-700">
                  {lead.source
                    ? marketingChannelLabel(lead.source)
                    : "Não classificado"}
                </span>
              </p>
              {(() => {
                if (!lead.utm) return null;
                try {
                  const utm = JSON.parse(lead.utm) as Record<string, string>;
                  return utm.utm_campaign ? (
                    <p>Campanha: {utm.utm_campaign}</p>
                  ) : null;
                } catch {
                  return null;
                }
              })()}
              {lead.firstReferrer && <p>Referrer: {lead.firstReferrer}</p>}
              {lead.landingPage && <p>Entrada: {lead.landingPage}</p>}
            </div>

            <div className="pt-3 border-t border-gray-100 text-xs text-gray-500 space-y-1">
              <p>Primeiro acesso: {formatDateTimeBR(lead.firstSeenAt)}</p>
              <p>Última visita: {formatDateTimeBR(lead.lastSeenAt)}</p>
              <p>
                Consentimento:{" "}
                {lead.consent
                  ? lead.consentAt
                    ? formatDateTimeBR(lead.consentAt)
                    : "sim"
                  : "não"}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="text-gray-400 text-xs mb-0.5">{label}</p>
      <p className="text-gray-800">{value || "—"}</p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-gray-50 py-3">
      <div className="text-lg font-bold text-gray-900">{value}</div>
      <div className="text-xs text-gray-400">{label}</div>
    </div>
  );
}
