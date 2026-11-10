"use client";

import { memo, type HTMLAttributes } from "react";
import Link from "next/link";
import { useDraggable } from "@dnd-kit/core";
import {
  Menu,
  MenuButton,
  MenuHeading,
  MenuItem,
  MenuItems,
  MenuSection,
  MenuSeparator,
} from "@headlessui/react";
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  GripVertical,
  Inbox,
  MoreHorizontal,
  Scale,
  UserRound,
} from "lucide-react";
import type { LegalActionDTO, LegalActionStageDTO } from "@/lib/acoes/types";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import { formatDateBR } from "@/lib/datas";
import { formatCnj } from "@/lib/processos/cnj";
import { actionDragId, dueStatus, type DueStatus } from "./kanban-utils";
import { stageColorClasses } from "./stage-colors";

const TERMINAL: readonly string[] = TERMINAL_ACTION_STAGE_KEYS;

const priorityDot: Record<string, string> = {
  baixa: "bg-gray-300",
  normal: "bg-blue-400",
  alta: "bg-orange-500",
  urgente: "bg-red-600",
};

const dueChip: Record<DueStatus, { className: string; label: string }> = {
  late: {
    className: "border-rose-200 bg-rose-50 text-rose-700",
    label: "Prazo vencido",
  },
  soon: {
    className: "border-amber-200 bg-amber-50 text-amber-800",
    label: "Prazo próximo",
  },
  ok: { className: "border-gray-200 bg-white text-gray-600", label: "Prazo" },
  none: {
    className: "border-dashed border-gray-200 bg-white text-gray-400",
    label: "Sem prazo",
  },
};

function DueIcon({ status }: { status: DueStatus }) {
  const className = "h-3 w-3 shrink-0";
  if (status === "late") return <AlertTriangle className={className} />;
  if (status === "soon") return <CalendarClock className={className} />;
  if (status === "none") return <CalendarOff className={className} />;
  return <CalendarDays className={className} />;
}

interface CardBodyProps {
  action: LegalActionDTO;
  stages: readonly LegalActionStageDTO[];
  onMoveTo?: (action: LegalActionDTO, stageId: number) => void;
  handleProps?: HTMLAttributes<HTMLButtonElement>;
  dragging?: boolean;
  overlay?: boolean;
}

/** Corpo do card — usado na coluna e no DragOverlay (sem hooks de dnd). */
export function ActionCardBody({
  action,
  stages,
  onMoveTo,
  handleProps,
  dragging,
  overlay,
}: CardBodyProps) {
  const status = dueStatus(action.dueDate, action.isLate, {
    terminal: TERMINAL.includes(action.stage.key),
  });
  const chip = dueChip[status];
  const process = action.processNumber ? formatCnj(action.processNumber) : null;
  const moveTargets = stages.filter((stage) => stage.id !== action.stage.id);

  return (
    <article
      className={`group rounded-lg border bg-white p-2.5 text-left shadow-sm transition-shadow ${
        overlay
          ? "rotate-1 border-primary/40 shadow-lg ring-2 ring-primary/20"
          : "border-gray-200 hover:shadow"
      } ${dragging ? "opacity-40" : ""}`}
      aria-label={`${action.clientName} — ${action.title}`}
    >
      <div className="flex items-center gap-1.5">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${priorityDot[action.priority] ?? priorityDot.normal}`}
          title={`Prioridade ${action.priority}`}
          aria-label={`Prioridade ${action.priority}`}
          role="img"
        />
        <span
          className="min-w-0 flex-1 truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500"
          title={action.actionType}
        >
          {action.actionType}
        </span>
        {onMoveTo && (
          <Menu>
            <MenuButton
              className="rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={`Opções da ação ${action.title}`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </MenuButton>
            <MenuItems
              anchor="bottom end"
              className="z-50 max-h-72 w-56 overflow-y-auto rounded-lg border border-gray-200 bg-white p-1 text-sm shadow-lg [--anchor-gap:4px] focus:outline-none"
            >
              <MenuItem>
                <Link
                  href={`/painel/acoes/${action.id}`}
                  className="block rounded px-2 py-1.5 text-gray-700 data-[focus]:bg-gray-100"
                >
                  Abrir ação
                </Link>
              </MenuItem>
              {moveTargets.length > 0 && (
                <>
                  <MenuSeparator className="my-1 h-px bg-gray-100" />
                  <MenuSection>
                    <MenuHeading className="px-2 py-1 text-[11px] font-semibold uppercase text-gray-400">
                      Mover para
                    </MenuHeading>
                    {moveTargets.map((stage) => (
                      <MenuItem key={stage.id}>
                        <button
                          type="button"
                          onClick={() => onMoveTo(action, stage.id)}
                          className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-gray-700 data-[focus]:bg-gray-100"
                        >
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${stageColorClasses(stage.color).dot}`}
                          />
                          <span className="truncate">{stage.name}</span>
                        </button>
                      </MenuItem>
                    ))}
                  </MenuSection>
                </>
              )}
            </MenuItems>
          </Menu>
        )}
        {handleProps && (
          <button
            type="button"
            {...handleProps}
            className="cursor-grab touch-none rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing"
            aria-label={`Arrastar ação ${action.title}. Setas esquerda e direita trocam de etapa; Enter solta.`}
          >
            <GripVertical className="h-4 w-4" />
          </button>
        )}
      </div>

      <Link
        href={`/painel/acoes/${action.id}`}
        className="mt-1.5 block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        title={`${action.clientName}${action.company ? ` · ${action.company}` : ""}\n${action.title}`}
      >
        {/* <strong>: o globals.css força peso 400 em span/div/a. */}
        <strong className="block truncate text-sm font-semibold text-gray-900 group-hover:text-primary-dark">
          {action.clientName}
        </strong>
        <span className="line-clamp-2 text-xs text-gray-600">
          {action.title}
        </span>
      </Link>

      {action.processId && (
        <Link
          href={`/painel/processos/${action.processId}`}
          className={`mt-1 flex items-center gap-1 truncate text-[11px] hover:underline ${
            process ? "text-primary-dark" : "text-rose-700"
          }`}
          title={process ? `Processo ${process}` : "Pré-processo"}
        >
          <Scale className="h-3 w-3 shrink-0" />
          <span className="truncate font-mono tabular-nums">
            {process ?? "Pré-processo — aguardando protocolo"}
          </span>
        </Link>
      )}

      {(action.pendingSuggestions ?? 0) > 0 && (
        <Link
          href={`/painel/atualizacoes?processo=${action.processId}`}
          className="mt-1.5 inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-1.5 py-[3px] text-[11px] text-sky-800 hover:bg-sky-100"
          title="Publicação do SIJ sugere mudar esta ação de etapa — decida na caixa de publicações"
        >
          <Inbox className="h-3 w-3 shrink-0" />
          {action.pendingSuggestions === 1
            ? "1 sugestão de etapa"
            : `${action.pendingSuggestions} sugestões de etapa`}
        </Link>
      )}

      <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
        {/* `py-[3px]`, não `py-0.5`: o globals.css pinta de cinza todo
            `.inline-flex.items-center.px-1.5.py-0.5` e a cor do prazo sumia. */}
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-[3px] font-medium ${chip.className}`}
          title={chip.label}
        >
          <DueIcon status={status} />
          {status === "none" ? "Sem prazo" : formatDateBR(action.dueDate)}
          <span className="sr-only"> — {chip.label}</span>
        </span>
        {action.responsibleName && (
          <span
            className="flex min-w-0 items-center gap-1 text-gray-500"
            title={`Responsável: ${action.responsibleName}`}
          >
            <UserRound className="h-3 w-3 shrink-0" />
            <span className="truncate">{action.responsibleName}</span>
          </span>
        )}
      </div>
    </article>
  );
}

interface ActionKanbanCardProps {
  action: LegalActionDTO;
  stages: readonly LegalActionStageDTO[];
  onMoveTo: (action: LegalActionDTO, stageId: number) => void;
}

function ActionKanbanCardImpl({
  action,
  stages,
  onMoveTo,
}: ActionKanbanCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: actionDragId(action.id),
    data: { type: "action", action },
  });
  return (
    <li ref={setNodeRef} className="list-none">
      <ActionCardBody
        action={action}
        stages={stages}
        onMoveTo={onMoveTo}
        handleProps={{ ...attributes, ...listeners }}
        dragging={isDragging}
      />
    </li>
  );
}

/** Memo: arrastar um card não re-renderiza os outros 499. */
export const ActionKanbanCard = memo(ActionKanbanCardImpl);
