"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import type { EntityReminderDTO } from "@/lib/reminders/types";
import { reminderTargetHref } from "@/lib/reminders/logic";
import { formatDateTimeBR } from "@/lib/datas";
import { cn } from "@/lib/utils";
import { ReminderRow } from "./ReminderRow";

type Tab = "atrasados" | "proximos" | "concluidos";

function ResolvedRow({ reminder }: { reminder: EntityReminderDTO }) {
  const href = reminderTargetHref(reminder.targetType, reminder.targetId);
  return (
    <li className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-gray-700 line-through decoration-gray-300">
          {reminder.title}
        </p>
        <p className="mt-1 text-xs text-gray-400">
          Concluído em {formatDateTimeBR(reminder.resolvedAt)}
          {reminder.resolvedByName ? ` por ${reminder.resolvedByName}` : ""}
        </p>
      </div>
      {href && (
        <Link
          href={href}
          className="shrink-0 text-xs text-primary hover:underline"
        >
          Abrir
        </Link>
      )}
    </li>
  );
}

export default function LembretesCentral() {
  const [tab, setTab] = useState<Tab>("atrasados");
  const [mine, setMine] = useState<EntityReminderDTO[] | null>(null);
  const [resolved, setResolved] = useState<EntityReminderDTO[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyIds, setBusyIds] = useState<Set<number>>(new Set());

  const loadMine = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/painel/lembretes?mode=mine");
      if (res.ok) setMine((await res.json()).reminders);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  useEffect(() => {
    if (tab !== "concluidos" || resolved !== null) return;
    fetch("/api/painel/lembretes?mode=resolved")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setResolved(data.reminders));
  }, [tab, resolved]);

  const withBusy = useCallback(
    async (id: number, action: () => Promise<void>) => {
      setBusyIds((current) => new Set(current).add(id));
      try {
        await action();
      } finally {
        setBusyIds((current) => {
          const next = new Set(current);
          next.delete(id);
          return next;
        });
      }
    },
    [],
  );

  const resolve = useCallback(
    (id: number) =>
      withBusy(id, async () => {
        const res = await fetch(`/api/painel/lembretes/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "resolve" }),
        });
        if (res.ok) {
          setMine(
            (current) => current?.filter((item) => item.id !== id) ?? current,
          );
          setResolved(null);
        }
      }),
    [withBusy],
  );

  const snooze = useCallback(
    (id: number, snoozedUntil: string) =>
      withBusy(id, async () => {
        const res = await fetch(`/api/painel/lembretes/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "snooze", snoozedUntil }),
        });
        if (res.ok) await loadMine();
      }),
    [withBusy, loadMine],
  );

  const overdueItems = mine?.filter((item) => item.isOverdue) ?? [];
  const upcomingItems = mine?.filter((item) => !item.isOverdue) ?? [];

  const tabs: { key: Tab; label: string; count: number | null }[] = [
    {
      key: "atrasados",
      label: "Atrasados",
      count: mine ? overdueItems.length : null,
    },
    {
      key: "proximos",
      label: "Próximos",
      count: mine ? upcomingItems.length : null,
    },
    {
      key: "concluidos",
      label: "Concluídos",
      count: resolved ? resolved.length : null,
    },
  ];

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <Link
          href="/painel"
          className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700"
        >
          <ArrowLeft className="h-4 w-4" /> Painel
        </Link>
        <h1 className="mt-2 text-xl font-bold text-gray-900">
          Central de lembretes
        </h1>
      </div>

      <div className="flex gap-1 rounded-lg border border-gray-200 bg-gray-50 p-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            aria-pressed={tab === t.key}
            className={cn(
              "flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              tab === t.key
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500 hover:text-gray-700",
            )}
          >
            {t.label}
            {t.count !== null ? ` (${t.count})` : ""}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        {tab !== "concluidos" && loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-400">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
          </div>
        ) : tab === "atrasados" ? (
          overdueItems.length === 0 ? (
            <p className="py-10 text-center text-sm text-gray-400">
              Nenhum lembrete atrasado.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {overdueItems.map((item) => (
                <ReminderRow
                  key={item.id}
                  reminder={item}
                  onResolve={resolve}
                  onSnooze={snooze}
                  busy={busyIds.has(item.id)}
                />
              ))}
            </ul>
          )
        ) : tab === "proximos" ? (
          upcomingItems.length === 0 ? (
            <p className="py-10 text-center text-sm text-gray-400">
              Nenhum lembrete futuro.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {upcomingItems.map((item) => (
                <ReminderRow
                  key={item.id}
                  reminder={item}
                  onResolve={resolve}
                  onSnooze={snooze}
                  busy={busyIds.has(item.id)}
                />
              ))}
            </ul>
          )
        ) : resolved === null ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-400">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
          </div>
        ) : resolved.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-400">
            Nenhum lembrete concluído ainda.
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {resolved.map((item) => (
              <ResolvedRow key={item.id} reminder={item} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
