"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ExternalLink, Clock } from "lucide-react";
import type { EntityReminderDTO } from "@/lib/reminders/types";
import { reminderTargetHref } from "@/lib/reminders/logic";
import { formatInstantDateBR } from "@/lib/datas";
import { parseBrazilDate } from "@/lib/acordos/status";
import { BrDateInput } from "@/components/ui/BrDateInput";

const SNOOZE_PRESETS = [
  { label: "Amanhã", days: 1 },
  { label: "Em 2 dias", days: 2 },
  { label: "Em 3 dias", days: 3 },
  { label: "Em 7 dias", days: 7 },
  { label: "Em 15 dias", days: 15 },
  { label: "Em 30 dias", days: 30 },
];

export function ReminderRow({
  reminder,
  onResolve,
  onSnooze,
  busy = false,
}: {
  reminder: EntityReminderDTO;
  onResolve: (id: number) => void;
  onSnooze: (id: number, snoozedUntil: string) => void;
  busy?: boolean;
}) {
  const [customOpen, setCustomOpen] = useState(false);
  const [customDate, setCustomDate] = useState("");
  const href = reminderTargetHref(reminder.targetType, reminder.targetId);
  const effectiveDue =
    reminder.status === "SNOOZED" && reminder.snoozedUntil
      ? reminder.snoozedUntil
      : reminder.dueAt;

  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-gray-900">
            {reminder.title}
          </p>
          {reminder.description && (
            <p className="mt-0.5 line-clamp-2 text-xs text-gray-500">
              {reminder.description}
            </p>
          )}
          <p
            className={`mt-1 text-xs font-medium ${reminder.isOverdue ? "text-danger" : "text-gray-500"}`}
          >
            {reminder.isOverdue ? "Vencido em " : "Previsto para "}
            {formatInstantDateBR(effectiveDue)}
            {reminder.assignedUserName ? ` · ${reminder.assignedUserName}` : ""}
          </p>
        </div>
        {href && (
          <Link
            href={href}
            className="shrink-0 rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-primary"
            aria-label="Abrir"
            title="Abrir"
          >
            <ExternalLink className="h-4 w-4" />
          </Link>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => onResolve(reminder.id)}
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" /> Concluir
        </button>
        <label className="inline-flex items-center gap-1 text-xs text-gray-500">
          <Clock className="h-3.5 w-3.5 text-gray-400" />
          <select
            disabled={busy}
            value=""
            onChange={(event) => {
              const value = event.target.value;
              if (!value) return;
              if (value === "custom") {
                setCustomOpen(true);
                return;
              }
              onSnooze(
                reminder.id,
                new Date(
                  Date.now() + Number(value) * 24 * 60 * 60 * 1000,
                ).toISOString(),
              );
            }}
            className="rounded-lg border border-gray-200 bg-white px-1.5 py-1 text-xs text-gray-600 focus:border-primary focus:outline-none"
          >
            <option value="">Adiar…</option>
            {SNOOZE_PRESETS.map((preset) => (
              <option key={preset.days} value={preset.days}>
                {preset.label}
              </option>
            ))}
            <option value="custom">Escolher data…</option>
          </select>
        </label>
        {customOpen && (
          <span className="inline-flex items-center gap-1">
            <BrDateInput
              autoFocus
              value={customDate}
              onChange={(value) => setCustomDate(value)}
              className="rounded-lg border border-gray-200 px-1.5 py-1 text-xs focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              disabled={!customDate || busy}
              onClick={() => {
                onSnooze(
                  reminder.id,
                  parseBrazilDate(customDate).toISOString(),
                );
                setCustomOpen(false);
                setCustomDate("");
              }}
              className="rounded-lg bg-primary px-2 py-1 text-xs font-medium text-white disabled:opacity-50"
            >
              OK
            </button>
          </span>
        )}
      </div>
    </li>
  );
}
