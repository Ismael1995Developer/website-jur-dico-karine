"use client";

import { memo, type HTMLAttributes } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Menu,
  MenuButton,
  MenuItem,
  MenuItems,
  MenuSeparator,
} from "@headlessui/react";
import {
  ArrowLeft,
  ArrowRight,
  GripVertical,
  Lock,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import type { LegalActionDTO, LegalActionStageDTO } from "@/lib/acoes/types";
import { ActionKanbanCard } from "./ActionKanbanCard";
import { stageDragId } from "./kanban-utils";
import { stageColorClasses } from "./stage-colors";

export interface StageMenuHandlers {
  onEdit: (stage: LegalActionStageDTO) => void;
  onShift: (stage: LegalActionStageDTO, delta: -1 | 1) => void;
  onDelete: (stage: LegalActionStageDTO) => void;
}

interface HeaderProps {
  stage: LegalActionStageDTO;
  count: number;
  index: number;
  total: number;
  canManage: boolean;
  handlers?: StageMenuHandlers;
  handleProps?: HTMLAttributes<HTMLButtonElement>;
  handleRef?: (element: HTMLElement | null) => void;
}

const itemClass =
  "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-gray-700 data-[focus]:bg-gray-100 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40";

export function StageColumnHeader({
  stage,
  count,
  index,
  total,
  canManage,
  handlers,
  handleProps,
  handleRef,
}: HeaderProps) {
  const color = stageColorClasses(stage.color);
  return (
    <div className="flex shrink-0 items-center gap-1.5 px-2.5 pb-2 pt-2.5">
      {canManage && handleProps && (
        <button
          type="button"
          ref={handleRef}
          {...handleProps}
          className="-ml-1 cursor-grab touch-none rounded p-0.5 text-gray-400 hover:bg-gray-200/70 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing"
          aria-label={`Reordenar etapa ${stage.name}. Setas esquerda e direita movem; Enter solta.`}
        >
          <GripVertical className="h-4 w-4" />
        </button>
      )}
      <span
        className={`h-2.5 w-2.5 shrink-0 rounded-full ${color.dot}`}
        aria-hidden
      />
      <h2
        className="min-w-0 flex-1 truncate text-xs font-bold uppercase tracking-wide text-gray-700"
        title={stage.name}
      >
        {stage.name}
      </h2>
      <span
        className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold tabular-nums text-gray-500 shadow-sm"
        aria-label={`${count} ${count === 1 ? "ação" : "ações"}`}
      >
        {count}
      </span>
      {stage.protected && (
        <Lock
          className="h-3 w-3 shrink-0 text-gray-400"
          aria-label="Etapa usada pelas regras do sistema"
        />
      )}
      {canManage && handlers && (
        <Menu>
          <MenuButton
            className="shrink-0 rounded p-0.5 text-gray-400 hover:bg-gray-200/70 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={`Configurar etapa ${stage.name}`}
          >
            <MoreHorizontal className="h-4 w-4" />
          </MenuButton>
          <MenuItems
            anchor="bottom end"
            className="z-50 w-52 rounded-lg border border-gray-200 bg-white p-1 text-sm shadow-lg [--anchor-gap:4px] focus:outline-none"
          >
            <MenuItem>
              <button
                type="button"
                className={itemClass}
                onClick={() => handlers.onEdit(stage)}
              >
                <Pencil className="h-3.5 w-3.5" /> Renomear / alterar cor
              </button>
            </MenuItem>
            <MenuItem disabled={index === 0}>
              <button
                type="button"
                className={itemClass}
                onClick={() => handlers.onShift(stage, -1)}
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Mover para a esquerda
              </button>
            </MenuItem>
            <MenuItem disabled={index === total - 1}>
              <button
                type="button"
                className={itemClass}
                onClick={() => handlers.onShift(stage, 1)}
              >
                <ArrowRight className="h-3.5 w-3.5" /> Mover para a direita
              </button>
            </MenuItem>
            <MenuSeparator className="my-1 h-px bg-gray-100" />
            <MenuItem disabled={stage.protected}>
              <button
                type="button"
                className={`${itemClass} text-rose-700`}
                onClick={() => handlers.onDelete(stage)}
                title={
                  stage.protected
                    ? "Etapa usada pelas regras do sistema — não pode ser excluída"
                    : undefined
                }
              >
                <Trash2 className="h-3.5 w-3.5" /> Excluir etapa
              </button>
            </MenuItem>
          </MenuItems>
        </Menu>
      )}
    </div>
  );
}

interface ColumnProps {
  stage: LegalActionStageDTO;
  actions: LegalActionDTO[];
  stages: readonly LegalActionStageDTO[];
  index: number;
  canManage: boolean;
  handlers: StageMenuHandlers;
  onMoveTo: (action: LegalActionDTO, stageId: number) => void;
  /** Um card está sendo arrastado (mostra a coluna como alvo). */
  cardDragging: boolean;
}

/** Largura fixa; altura = a do quadro. Cabeçalho fora da área rolável, então
 * fica sempre visível; só a lista de cards rola. A coluna usa
 * `[flex-direction:column]`, nunca `flex-col`: o globals.css força
 * `height:auto !important` em `.flex.flex-col` e a coluna cresceria. */
export const COLUMN_WIDTH = "w-[min(82vw,17rem)]";

function KanbanStageColumnImpl({
  stage,
  actions,
  stages,
  index,
  canManage,
  handlers,
  onMoveTo,
  cardDragging,
}: ColumnProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
    active,
  } = useSortable({
    id: stageDragId(stage.id),
    data: { type: "stage", stage },
    disabled: { draggable: !canManage, droppable: false },
  });
  const cardOver = isOver && active?.data.current?.type === "action";
  const color = stageColorClasses(stage.color);

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`flex h-full min-h-0 ${COLUMN_WIDTH} shrink-0 rounded-xl border-t-4 [flex-direction:column] bg-gray-100/80 ${color.bar} ${
        isDragging ? "opacity-40" : ""
      } ${cardOver ? "ring-2 ring-primary/40" : cardDragging ? "ring-1 ring-gray-200" : ""}`}
      aria-label={`Etapa ${stage.name}, ${actions.length} ${actions.length === 1 ? "ação" : "ações"}`}
    >
      <StageColumnHeader
        stage={stage}
        count={actions.length}
        index={index}
        total={stages.length}
        canManage={canManage}
        handlers={handlers}
        handleProps={{ ...attributes, ...listeners }}
        handleRef={setActivatorNodeRef}
      />
      <ul className="relative min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-2 pb-2">
        {actions.map((action) => (
          <ActionKanbanCard
            key={action.id}
            action={action}
            stages={stages}
            onMoveTo={onMoveTo}
          />
        ))}
        {actions.length === 0 && (
          <li className="list-none rounded-lg border border-dashed border-gray-300 p-4 text-center text-xs text-gray-400">
            {cardDragging ? "Solte a ação aqui" : "Nenhuma ação nesta etapa"}
          </li>
        )}
      </ul>
    </section>
  );
}

export const KanbanStageColumn = memo(KanbanStageColumnImpl);
