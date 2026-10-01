"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  Trash2,
  Mail,
  Phone,
  User,
  Scale,
  Clock,
  CalendarDays,
  CalendarClock,
  MapPin,
  UserPlus,
  X,
} from "lucide-react";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, FilterSelect } from "@/components/ui/Select";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { formatDateBR, formatDateTimeBR } from "@/lib/datas";

export interface PanelBooking {
  id: number;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientCpf: string | null;
  lawyerName: string;
  lawyerEmail: string;
  area: string | null;
  caseDescription: string | null;
  notes: string | null;
  urgency: string;
  preferredDate: string;
  preferredTime: string;
  consultationType: string;
  status: string;
  createdAt: string;
}

const STATUS_META: Record<
  string,
  { label: string; badge: string; dot: string }
> = {
  NOVO: {
    label: "Novo",
    badge: "bg-blue-100 text-blue-700",
    dot: "bg-blue-500",
  },
  CONFIRMADO: {
    label: "Confirmado",
    badge: "bg-green-100 text-green-700",
    dot: "bg-green-500",
  },
  CONCLUIDO: {
    label: "Concluído",
    badge: "bg-gray-200 text-gray-600",
    dot: "bg-gray-400",
  },
  CANCELADO: {
    label: "Cancelado",
    badge: "bg-red-100 text-red-700",
    dot: "bg-red-500",
  },
};

const URGENCY_LABEL: Record<string, string> = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
};

const FILTERS = ["TODOS", "NOVO", "CONFIRMADO", "CONCLUIDO", "CANCELADO"];

export default function BookingManager({
  bookings,
}: {
  bookings: PanelBooking[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState("TODOS");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<PanelBooking | null>(null);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("status");
    if (requested && FILTERS.includes(requested)) setFilter(requested);
  }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = {
      TODOS: bookings.length,
      NOVO: 0,
      CONFIRMADO: 0,
      CONCLUIDO: 0,
      CANCELADO: 0,
    };
    for (const b of bookings) c[b.status] = (c[b.status] || 0) + 1;
    return c;
  }, [bookings]);

  const visible =
    filter === "TODOS" ? bookings : bookings.filter((b) => b.status === filter);

  const changeStatus = async (id: number, status: string) => {
    setBusyId(id);
    const res = await fetch(`/api/painel/agendamentos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setBusyId(null);
    if (res.ok) router.refresh();
    else {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "Não foi possível atualizar o status.");
    }
  };

  const remove = async (b: PanelBooking) => {
    if (
      !confirm(
        `Excluir o agendamento de "${b.clientName}"? Esta ação não pode ser desfeita.`,
      )
    )
      return;
    setBusyId(b.id);
    const res = await fetch(`/api/painel/agendamentos/${b.id}`, {
      method: "DELETE",
    });
    setBusyId(null);
    if (res.ok) router.refresh();
    else {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "Não foi possível excluir o agendamento.");
    }
  };

  // Converte o agendamento em cliente do escritório (idempotente) e abre a ficha.
  const convertToClient = async (b: PanelBooking) => {
    setBusyId(b.id);
    try {
      const res = await fetch(`/api/painel/clientes/converter`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: b.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.client) {
        router.push(`/painel/clientes/${data.client.id}`);
      } else {
        alert(data.error || "Não foi possível converter em cliente.");
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-end mb-6">
        <span className="text-sm text-gray-500">
          {bookings.length} no total
        </span>
      </div>

      {/* Filtros */}
      <SegmentedControl
        ariaLabel="Status do agendamento"
        className="mb-6"
        value={filter}
        onChange={setFilter}
        options={FILTERS.map((value) => ({
          value,
          label:
            value === "TODOS" ? "Todos" : STATUS_META[value]?.label || value,
          count: counts[value] ?? 0,
        }))}
      />

      {visible.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
          <CalendarDays className="w-10 h-10 mx-auto mb-3 text-gray-300" />
          Nenhum agendamento {filter !== "TODOS" ? "neste status" : "ainda"}.
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((b) => {
            const meta = STATUS_META[b.status] || STATUS_META.NOVO;
            const busy = busyId === b.id;
            return (
              <div
                key={b.id}
                className="bg-white rounded-xl border border-gray-200 p-5"
              >
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-gray-400" />
                      <p className="font-semibold text-gray-900">
                        {b.clientName}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${meta.badge}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${meta.dot}`}
                        />
                        {meta.label}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-1">
                      Recebido em {formatDateTimeBR(b.createdAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setConfirming(b)}
                      disabled={busy}
                      title="Confirmar / ajustar horário e avisar o cliente por e-mail"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-sm font-medium bg-primary text-white hover:bg-primary-dark disabled:opacity-50"
                    >
                      <CalendarClock className="w-4 h-4" />
                      <span className="hidden sm:inline">Confirmar</span>
                    </button>
                    <button
                      onClick={() => convertToClient(b)}
                      disabled={busy}
                      title="Converter em cliente do escritório"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-sm font-medium border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span className="hidden sm:inline">Cliente</span>
                    </button>
                    <FilterSelect
                      value={b.status}
                      disabled={busy}
                      onChange={(e) => changeStatus(b.id, e.target.value)}
                      aria-label="Status do agendamento"
                      placeholder=""
                    >
                      <option value="NOVO">Novo</option>
                      <option value="CONFIRMADO">Confirmado</option>
                      <option value="CONCLUIDO">Concluído</option>
                      <option value="CANCELADO">Cancelado</option>
                    </FilterSelect>
                    <button
                      onClick={() => remove(b)}
                      disabled={busy}
                      title="Excluir"
                      className="p-2 text-gray-400 hover:text-red-600 rounded-lg hover:bg-gray-100 disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 mt-4 text-sm text-gray-700">
                  <p className="flex items-center gap-2">
                    <Scale className="w-4 h-4 text-gray-400" />
                    <span>
                      <strong>{b.lawyerName}</strong>
                      {b.area ? ` · ${b.area}` : ""}
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-gray-400" />
                    {formatDateBR(b.preferredDate)} às {b.preferredTime}
                  </p>
                  <p className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-gray-400" />
                    {b.consultationType === "online" ? "Online" : "Presencial"}
                    <span className="text-gray-400">
                      · urgência {URGENCY_LABEL[b.urgency] || b.urgency}
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-gray-400" />
                    {b.clientCpf ? `CPF ${b.clientCpf}` : "CPF não informado"}
                  </p>
                  <a
                    href={`mailto:${b.clientEmail}`}
                    className="flex items-center gap-2 text-primary hover:underline"
                  >
                    <Mail className="w-4 h-4 text-gray-400" />
                    {b.clientEmail}
                  </a>
                  <a
                    href={`https://wa.me/55${b.clientPhone}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-primary hover:underline"
                  >
                    <Phone className="w-4 h-4 text-gray-400" />
                    {b.clientPhone}
                  </a>
                </div>

                {(b.caseDescription || b.notes) && (
                  <div className="mt-4 rounded-lg bg-gray-50 border border-gray-100 p-3 text-sm text-gray-600 space-y-2">
                    {b.caseDescription && (
                      <p>
                        <strong className="text-gray-700">Caso:</strong>{" "}
                        {b.caseDescription}
                      </p>
                    )}
                    {b.notes && (
                      <p>
                        <strong className="text-gray-700">Observações:</strong>{" "}
                        {b.notes}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {confirming && (
        <ConfirmScheduleModal
          booking={confirming}
          onClose={() => setConfirming(null)}
          onDone={(emailSent) => {
            setConfirming(null);
            router.refresh();
            if (!emailSent) {
              alert(
                "Horário confirmado, mas o e-mail ao cliente não foi enviado (verifique o SMTP).",
              );
            }
          }}
        />
      )}
    </div>
  );
}

/* ---------------- Modal: confirmar / ajustar horário ---------------- */

const modalInputCls =
  "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent text-sm";

function ConfirmScheduleModal({
  booking,
  onClose,
  onDone,
}: {
  booking: PanelBooking;
  onClose: () => void;
  onDone: (emailSent: boolean) => void;
}) {
  const [date, setDate] = useState(booking.preferredDate);
  const [time, setTime] = useState(booking.preferredTime);
  const [type, setType] = useState(booking.consultationType);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    const res = await fetch(`/api/painel/agendamentos/${booking.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        preferredDate: date,
        preferredTime: time,
        consultationType: type,
        status: "CONFIRMADO",
        notifyClient: true,
      }),
    });
    setSaving(false);
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      onDone(Boolean(data.emailSent));
    } else {
      setError(data.error || "Não foi possível confirmar o agendamento.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <h2 className="text-lg font-bold text-gray-900">Confirmar horário</h2>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2">
              {error}
            </div>
          )}

          <p className="text-sm text-gray-600">
            Cliente <strong>{booking.clientName}</strong> solicitou{" "}
            {formatDateBR(booking.preferredDate)} às {booking.preferredTime}.
            Ajuste abaixo se necessário.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Data
              </label>
              <BrDateInput
                value={date}
                onChange={(value) => setDate(value)}
                required
                className={modalInputCls}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Horário
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
                className={modalInputCls}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Atendimento
            </label>
            <Select
              value={type}
              onChange={(e) => setType(e.target.value)}
              placeholder=""
            >
              <option value="presencial">Presencial</option>
              <option value="online">Online</option>
            </Select>
          </div>

          <div className="rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs px-3 py-2">
            Ao confirmar, o status muda para <strong>Confirmado</strong> e o
            cliente recebe um e-mail com este horário e a orientação de cancelar
            ou remarcar pelo WhatsApp.
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-primary text-white py-2.5 rounded-lg font-semibold hover:bg-primary-dark hover:scale-105 active:scale-95 transition-all duration-150"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 bg-primary text-white py-2.5 rounded-lg font-semibold hover:bg-primary-dark transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Confirmar e avisar cliente
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
