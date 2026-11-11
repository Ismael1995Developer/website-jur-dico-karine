"use client";

import { notifyDataChanged } from "@/lib/painel-events";
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type Modifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import type {
  LegalActionDTO,
  LegalActionListResult,
  LegalActionStageDTO,
} from "@/lib/acoes/types";
import { ActionCardBody } from "./ActionKanbanCard";
import {
  COLUMN_WIDTH,
  KanbanStageColumn,
  StageColumnHeader,
  type StageMenuHandlers,
} from "./KanbanStageColumn";
import { DeleteStageDialog, StageFormDialog } from "./StageDialogs";
import { moveItem, parseDragId, stageDragId } from "./kanban-utils";

type BoardData = LegalActionListResult;

interface AcoesKanbanProps {
  data: BoardData;
  setData: Dispatch<SetStateAction<BoardData | null>>;
  canManageStages: boolean;
  onError: (message: string | null) => void;
  /** Recarrega o quadro mantendo os filtros (usado só em conflito). */
  onReload: () => void;
  creatingStage: boolean;
  onCreatingStageChange: (open: boolean) => void;
}

type Dragging =
  | { type: "stage"; stage: LegalActionStageDTO }
  | { type: "action"; action: LegalActionDTO }
  | null;

type Dialog =
  | { kind: "edit"; stage: LegalActionStageDTO }
  | { kind: "delete"; stage: LegalActionStageDTO }
  | null;

async function errorMessage(response: Response, fallback: string) {
  try {
    const body = await response.json();
    return typeof body?.error === "string" ? body.error : fallback;
  } catch {
    return fallback;
  }
}

/** Colunas só disputam com colunas; cards caem na coluna sob o ponteiro (ou,
 * no teclado, a que o card mais cobre). */
const collisionDetection: CollisionDetection = (args) => {
  const droppableContainers = args.droppableContainers.filter(
    (container) => container.data.current?.type === "stage",
  );
  const scoped = { ...args, droppableContainers };
  if (args.active.data.current?.type === "stage") return closestCenter(scoped);
  const within = pointerWithin(scoped);
  return within.length > 0 ? within : rectIntersection(scoped);
};

/** Teclado: coluna usa o padrão do sortable; card pula de coluna em coluna
 * com ←/→ (a ordem dentro da coluna é por prazo, então ↑/↓ não fazem nada). */
const coordinateGetter: KeyboardCoordinateGetter = (event, args) => {
  const { active, collisionRect, droppableContainers, droppableRects } =
    args.context;
  if (active?.data.current?.type === "stage")
    return sortableKeyboardCoordinates(event, args);
  if (!collisionRect) return undefined;
  if (event.code !== "ArrowRight" && event.code !== "ArrowLeft")
    return undefined;
  event.preventDefault();
  const columns = droppableContainers
    .getEnabled()
    .filter((container) => container.data.current?.type === "stage")
    .map((container) => droppableRects.get(container.id))
    .filter((rect): rect is NonNullable<typeof rect> => Boolean(rect))
    .sort((a, b) => a.left - b.left);
  const center = collisionRect.left + collisionRect.width / 2;
  const target =
    event.code === "ArrowRight"
      ? columns.find((rect) => rect.left > center)
      : [...columns].reverse().find((rect) => rect.right < center);
  if (!target) return undefined;
  return {
    x: target.left + (target.width - collisionRect.width) / 2,
    y: args.currentCoordinates.y,
  };
};

/** Coluna arrastada só anda na horizontal. */
const horizontalForStages: Modifier = ({ transform, active }) =>
  active?.data.current?.type === "stage" ? { ...transform, y: 0 } : transform;

export default function AcoesKanban({
  data,
  setData,
  canManageStages,
  onError,
  onReload,
  creatingStage,
  onCreatingStageChange,
}: AcoesKanbanProps) {
  const [dragging, setDragging] = useState<Dragging>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  // Callbacks estáveis (cards/colunas memoizados) leem o estado por ref.
  const dataRef = useRef(data);
  dataRef.current = data;

  const sensors = useSensors(
    // 6px antes de começar: clique e rolagem não viram arraste acidental.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter }),
  );

  const stages = data.stages;
  const columns = useMemo(() => {
    const byStage = new Map<number, LegalActionDTO[]>(
      stages.map((stage) => [stage.id, []]),
    );
    for (const action of data.actions)
      byStage.get(action.stage.id)?.push(action);
    return stages.map((stage) => ({
      stage,
      actions: byStage.get(stage.id) ?? [],
    }));
  }, [data.actions, stages]);
  const stageIds = useMemo(
    () => stages.map((stage) => stageDragId(stage.id)),
    [stages],
  );

  // ---------- Etapas ----------

  const saveStageOrder = useCallback(
    async (next: LegalActionStageDTO[]) => {
      const previous = dataRef.current.stages;
      onError(null);
      setData((current) => (current ? { ...current, stages: next } : current));
      try {
        const response = await fetch("/api/painel/acoes/etapas/ordem", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            // Quadro = um pipeline: a ordem vale só para as etapas dele.
            pipelineId: next[0]?.pipelineId,
            stageIds: next.map((stage) => stage.id),
          }),
        });
        if (!response.ok) {
          const message = await errorMessage(
            response,
            "Não foi possível salvar a nova ordem das etapas",
          );
          if (response.status === 409) onReload();
          throw new Error(message);
        }
        const result = (await response.json()) as {
          stages: LegalActionStageDTO[];
        };
        setData((current) =>
          current ? { ...current, stages: result.stages } : current,
        );
      } catch (cause) {
        setData((current) =>
          current ? { ...current, stages: previous } : current,
        );
        onError(
          cause instanceof Error ? cause.message : "Falha ao reordenar etapas",
        );
      }
    },
    [onError, onReload, setData],
  );

  const stageHandlers = useMemo<StageMenuHandlers>(
    () => ({
      onEdit: (stage) => setDialog({ kind: "edit", stage }),
      onDelete: (stage) => setDialog({ kind: "delete", stage }),
      onShift: (stage, delta) => {
        const list = dataRef.current.stages;
        const from = list.findIndex((item) => item.id === stage.id);
        const to = from + delta;
        if (from < 0 || to < 0 || to >= list.length) return;
        void saveStageOrder(moveItem(list, from, to));
      },
    }),
    [saveStageOrder],
  );

  async function refreshStages() {
    const pipelineId = dataRef.current.stages[0]?.pipelineId;
    const response = await fetch(
      `/api/painel/acoes/etapas${pipelineId ? `?pipelineId=${pipelineId}` : ""}`,
      { cache: "no-store" },
    );
    if (!response.ok) return onReload();
    const result = (await response.json()) as {
      stages: LegalActionStageDTO[];
    };
    setData((current) =>
      current
        ? { ...current, stages: result.stages.filter((stage) => stage.active) }
        : current,
    );
  }

  function onStageSaved(stage: LegalActionStageDTO, created: boolean) {
    onCreatingStageChange(false);
    setDialog(null);
    if (created) {
      void refreshStages();
      return;
    }
    setData((current) =>
      current
        ? {
            ...current,
            stages: current.stages.map((item) =>
              item.id === stage.id ? stage : item,
            ),
            actions: current.actions.map((action) =>
              action.stage.id === stage.id ? { ...action, stage } : action,
            ),
          }
        : current,
    );
  }

  function onStageDeleted(stageId: number, transferTo: number | null) {
    setDialog(null);
    setData((current) => {
      if (!current) return current;
      const target = current.stages.find((stage) => stage.id === transferTo);
      return {
        ...current,
        stages: current.stages.filter((stage) => stage.id !== stageId),
        actions: current.actions.map((action) =>
          action.stage.id === stageId && target
            ? { ...action, stage: target }
            : action,
        ),
      };
    });
  }

  // ---------- Cards ----------

  const moveAction = useCallback(
    async (action: LegalActionDTO, stageId: number) => {
      const fromStage = action.stage;
      const stage = dataRef.current.stages.find((item) => item.id === stageId);
      if (!stage || fromStage.id === stageId) return;
      onError(null);
      // Otimista só na ação movida: o rollback não desfaz movimentos
      // paralelos de outros cards.
      const patch = (target: LegalActionStageDTO) =>
        setData((current) =>
          current
            ? {
                ...current,
                actions: current.actions.map((item) =>
                  item.id === action.id ? { ...item, stage: target } : item,
                ),
              }
            : current,
        );
      patch(stage);
      try {
        const response = await fetch(`/api/painel/acoes/${action.id}/mover`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stageId, fromStageId: fromStage.id }),
        });
        if (!response.ok) {
          const message = await errorMessage(
            response,
            "Não foi possível mover a ação",
          );
          if (response.status === 409) onReload();
          throw new Error(message);
        }
        const result = (await response.json()) as { action: LegalActionDTO };
        notifyDataChanged("acoes:mover");
        setData((current) =>
          current
            ? {
                ...current,
                actions: current.actions.map((item) =>
                  item.id === action.id ? result.action : item,
                ),
              }
            : current,
        );
      } catch (cause) {
        patch(fromStage);
        onError(
          cause instanceof Error ? cause.message : "Falha ao mover a ação",
        );
      }
    },
    [onError, onReload, setData],
  );

  // ---------- Arraste ----------

  function onDragStart(event: DragStartEvent) {
    const current = event.active.data.current;
    if (current?.type === "stage")
      setDragging({ type: "stage", stage: current.stage });
    else if (current?.type === "action")
      setDragging({ type: "action", action: current.action });
  }

  function onDragEnd(event: DragEndEvent) {
    setDragging(null);
    const over = event.over ? parseDragId(event.over.id) : null;
    const active = parseDragId(event.active.id);
    if (!over || !active || over.type !== "stage") return;
    if (active.type === "stage") {
      if (active.id === over.id) return;
      const list = dataRef.current.stages;
      const from = list.findIndex((stage) => stage.id === active.id);
      const to = list.findIndex((stage) => stage.id === over.id);
      if (from < 0 || to < 0) return;
      void saveStageOrder(moveItem(list, from, to));
      return;
    }
    const action = event.active.data.current?.action as
      | LegalActionDTO
      | undefined;
    if (action) void moveAction(action, over.id);
  }

  const stageName = (id: string | number) => {
    const parsed = parseDragId(id);
    return (
      dataRef.current.stages.find((stage) => stage.id === parsed?.id)?.name ??
      "etapa"
    );
  };
  const describe = (id: string | number) => {
    const parsed = parseDragId(id);
    if (parsed?.type === "stage") return `a etapa ${stageName(id)}`;
    const action = dataRef.current.actions.find(
      (item) => item.id === parsed?.id,
    );
    return action
      ? `a ação ${action.title}, de ${action.clientName}`
      : "o item";
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Você pegou ${describe(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${describe(active.id)} está sobre ${
            parseDragId(active.id)?.type === "stage" ? "a posição de " : ""
          }${stageName(over.id)}.`
        : `${describe(active.id)} está fora do quadro.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `${describe(active.id)} foi solta em ${stageName(over.id)}.`
        : `${describe(active.id)} foi solta fora do quadro.`,
    onDragCancel: ({ active }) =>
      `Movimento cancelado. ${describe(active.id)} voltou ao lugar.`,
  };

  const cardDragging = dragging?.type === "action";

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        modifiers={[horizontalForStages]}
        // Padrão do dnd-kit rola o quadro a 20% da borda — praticamente a
        // coluna inteira da ponta; soltar nela fazia o quadro "fugir" e o
        // card caía na coluna vizinha.
        autoScroll={{ threshold: { x: 0.08, y: 0.15 } }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable:
              "Para pegar, pressione espaço ou Enter. Use as setas esquerda e direita para escolher a etapa, Enter para soltar e Esc para cancelar.",
          },
        }}
      >
        <div
          className="h-full min-h-0 overflow-x-auto overflow-y-hidden overscroll-x-contain rounded-xl"
          role="region"
          aria-label="Quadro de ações por etapa"
        >
          <div className="flex h-full w-max gap-3 pb-2">
            <SortableContext
              items={stageIds}
              strategy={horizontalListSortingStrategy}
            >
              {columns.map(({ stage, actions }, index) => (
                <KanbanStageColumn
                  key={stage.id}
                  stage={stage}
                  actions={actions}
                  stages={stages}
                  index={index}
                  canManage={canManageStages}
                  handlers={stageHandlers}
                  onMoveTo={moveAction}
                  cardDragging={cardDragging}
                />
              ))}
            </SortableContext>
            {canManageStages && (
              <button
                type="button"
                onClick={() => onCreatingStageChange(true)}
                className={`flex h-12 ${COLUMN_WIDTH} shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 text-sm font-medium text-gray-500 hover:border-primary/50 hover:bg-white hover:text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
              >
                <Plus className="h-4 w-4" /> Nova etapa
              </button>
            )}
          </div>
        </div>

        <DragOverlay dropAnimation={null}>
          {dragging?.type === "action" ? (
            <div className={COLUMN_WIDTH + " px-2"}>
              <ActionCardBody action={dragging.action} stages={[]} overlay />
            </div>
          ) : dragging?.type === "stage" ? (
            <div
              className={`${COLUMN_WIDTH} rounded-xl border-t-4 border-t-primary bg-gray-100 shadow-xl ring-2 ring-primary/30`}
            >
              <StageColumnHeader
                stage={dragging.stage}
                count={
                  columns.find(
                    (column) => column.stage.id === dragging.stage.id,
                  )?.actions.length ?? 0
                }
                index={0}
                total={1}
                canManage={false}
              />
              <div className="h-24" />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {creatingStage && (
        <StageFormDialog
          stages={stages}
          onClose={() => onCreatingStageChange(false)}
          onSaved={onStageSaved}
        />
      )}
      {dialog?.kind === "edit" && (
        <StageFormDialog
          stage={dialog.stage}
          stages={stages}
          onClose={() => setDialog(null)}
          onSaved={onStageSaved}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteStageDialog
          stage={dialog.stage}
          stages={stages}
          onClose={() => setDialog(null)}
          onDeleted={onStageDeleted}
        />
      )}
    </>
  );
}
