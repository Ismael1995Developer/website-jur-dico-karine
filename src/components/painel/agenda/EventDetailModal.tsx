"use client";

import Link from "next/link";
import {
  X,
  Clock,
  MapPin,
  Video,
  ExternalLink,
  FileText,
  Scale,
  UserSquare2,
  Phone,
  Mail,
} from "lucide-react";
import type { AgendaItem } from "@/lib/agenda/repository";
import { agendaItemDayKey } from "@/lib/agenda/filters";
import { formatLongDateBR, formatTimeBR } from "@/lib/datas";

const KIND_LABEL: Record<AgendaItem["kind"], string> = {
  prazo: "Prazo",
  audiencia: "Audiência",
  agendamento: "Agendamento",
  google_event: "Evento do Google",
  agenda_event: "Evento",
};

const KIND_CHIP: Record<AgendaItem["kind"], string> = {
  prazo: "bg-amber-100 text-amber-700",
  audiencia: "bg-purple-100 text-purple-700",
  agendamento: "bg-emerald-100 text-emerald-700",
  google_event: "bg-sky-100 text-sky-700",
  agenda_event: "bg-indigo-100 text-indigo-700",
};

function Field({
  icon: Icon,
  children,
}: {
  icon: typeof Clock;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2 text-sm text-gray-700">
      <Icon className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
      <span className="min-w-0">{children}</span>
    </div>
  );
}

/** Detalhe completo de um item da agenda. */
export function EventDetailModal({
  item,
  onClose,
}: {
  item: AgendaItem;
  onClose: () => void;
}) {
  const allDay = "allDay" in item ? item.allDay : false;
  const endDate = "endDate" in item ? item.endDate : null;
  const description = "description" in item ? item.description : null;
  const meetLink = item.kind === "google_event" ? item.meetLink : null;

  const timeText = allDay
    ? "Dia inteiro"
    : endDate
      ? `${formatTimeBR(item.date)} – ${formatTimeBR(endDate)}`
      : formatTimeBR(item.date);

  const modality =
    item.kind === "agendamento" ? item.modality : meetLink ? "online" : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-gray-100 px-6 py-4">
          <div className="min-w-0">
            <span
              className={`inline-block text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full ${KIND_CHIP[item.kind]}`}
            >
              {KIND_LABEL[item.kind]}
            </span>
            <h2 className="mt-1.5 text-lg font-bold text-gray-900 break-words">
              {item.title}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-3">
          <Field icon={Clock}>
            <span className="capitalize">
              {formatLongDateBR(agendaItemDayKey(item))}
            </span>
            <span className="text-gray-400"> · {timeText}</span>
          </Field>

          {modality && (
            <Field icon={modality === "online" ? Video : MapPin}>
              <span className="capitalize">{modality}</span>
            </Field>
          )}

          {item.location && item.kind !== "agendamento" && (
            <Field icon={MapPin}>{item.location}</Field>
          )}

          {item.kind === "audiencia" && item.court && (
            <Field icon={Scale}>{item.court}</Field>
          )}

          {item.processNumber && (
            <Field icon={Scale}>
              Processo {item.processNumber}
              {item.clientName ? ` · ${item.clientName}` : ""}
            </Field>
          )}

          {item.kind === "agendamento" && (
            <>
              {item.phone && <Field icon={Phone}>{item.phone}</Field>}
              {item.email && <Field icon={Mail}>{item.email}</Field>}
            </>
          )}

          {description && (
            <Field icon={FileText}>
              <span className="whitespace-pre-wrap break-words text-gray-600">
                {description}
              </span>
            </Field>
          )}

          <div className="flex flex-wrap gap-2 pt-2">
            {meetLink && (
              <a
                href={meetLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-sm font-semibold hover:bg-emerald-700"
              >
                <Video className="w-4 h-4" /> Entrar no Meet
              </a>
            )}
            {item.kind === "google_event" && item.htmlLink && (
              <a
                href={item.htmlLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <ExternalLink className="w-4 h-4" /> Abrir no Google
              </a>
            )}
            {item.processId && (
              <Link
                href={`/painel/processos/${item.processId}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <Scale className="w-4 h-4" /> Ver processo
              </Link>
            )}
            {item.kind === "agendamento" && (
              <Link
                href="/painel/agendamentos"
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <UserSquare2 className="w-4 h-4" /> Ver agendamento
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
