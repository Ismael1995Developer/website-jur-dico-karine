"use client";

import { useDraggable } from "@dnd-kit/core";
import { AlertTriangle, Scale, UserRound } from "lucide-react";
import {
  AGENDA_CATEGORY_CLASS,
  AGENDA_CATEGORY_LABELS,
  PRIORITY_DOT_CLASS,
  type AgendaCategory,
} from "@/lib/agenda/labels";
import type { KanbanCardItem } from "@/lib/agenda/kanban-repository";
import { formatDateBR, formatInstantDateBR } from "@/lib/datas";

export function KanbanCard({ item }: { item: KanbanCardItem }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: `${item.kind}-${item.id}`, data: item });

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: 50,
      }
    : undefined;

  const categoryClass = item.category
    ? (AGENDA_CATEGORY_CLASS[item.category as AgendaCategory] ??
      "bg-gray-100 text-gray-600")
    : "bg-gray-100 text-gray-600";
  const categoryLabel = item.category
    ? (AGENDA_CATEGORY_LABELS[item.category as AgendaCategory] ?? item.category)
    : "";

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={`rounded-lg border border-gray-200 bg-white p-3 shadow-sm cursor-grab active:cursor-grabbing space-y-1.5 ${
        isDragging ? "opacity-40" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded ${categoryClass}`}
        >
          {categoryLabel}
        </span>
        <div className="flex items-center gap-1">
          {item.origin === "GOOGLE" && (
            <span
              className="h-2 w-2 rounded-full bg-sky-500"
              title="Origem: Google Agenda"
            />
          )}
          {item.isLate && (
            <AlertTriangle
              className="w-3.5 h-3.5 text-red-500"
              aria-label="Atrasado"
            />
          )}
        </div>
      </div>

      <p className="text-sm font-medium text-gray-800 line-clamp-2">
        {item.title}
      </p>

      <div className="flex items-center justify-between text-xs text-gray-400">
        <span>
          {item.kind === "prazo"
            ? formatDateBR(item.date)
            : formatInstantDateBR(item.date)}
        </span>
        <span
          className={`h-2 w-2 rounded-full ${PRIORITY_DOT_CLASS[item.priority] ?? "bg-gray-300"}`}
          title={`Prioridade: ${item.priority}`}
        />
      </div>

      {(item.responsibleName || item.clientName || item.processNumber) && (
        <div className="flex flex-col gap-0.5 text-[11px] text-gray-500 pt-1 border-t border-gray-50">
          {item.responsibleName && (
            <span className="inline-flex items-center gap-1 truncate">
              <UserRound className="w-3 h-3 shrink-0" /> {item.responsibleName}
            </span>
          )}
          {(item.clientName || item.processNumber) && (
            <span className="inline-flex items-center gap-1 truncate">
              <Scale className="w-3 h-3 shrink-0" />
              {item.processNumber ?? item.clientName}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
