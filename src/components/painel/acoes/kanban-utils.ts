import {
  dateOnlyKey,
  diffDaysBetweenDateKeys,
  saoPauloDateKey,
} from "@/lib/datas";
import type { LegalActionStageDTO } from "@/lib/acoes/types";

/** Prazo "próximo": vence hoje ou nos próximos N dias corridos. */
export const DUE_SOON_DAYS = 3;

export type DueStatus = "none" | "late" | "soon" | "ok";

/**
 * Estado visual do prazo de um card. `isLate` vem do servidor (já considera
 * etapas terminais: ação concluída nunca aparece atrasada) e manda sobre o
 * cálculo local; "próximo" só vale para ação que ainda conta atraso.
 */
export function dueStatus(
  dueDate: string | null,
  isLate: boolean,
  options: { terminal?: boolean; today?: string } = {},
): DueStatus {
  const key = dateOnlyKey(dueDate);
  if (!key) return "none";
  if (isLate) return "late";
  if (options.terminal) return "ok";
  const days = diffDaysBetweenDateKeys(options.today ?? saoPauloDateKey(), key);
  return days >= 0 && days <= DUE_SOON_DAYS ? "soon" : "ok";
}

/** Move o item de `from` para `to` (índices), devolvendo um array novo. */
export function moveItem<T>(
  items: readonly T[],
  from: number,
  to: number,
): T[] {
  const next = [...items];
  if (from < 0 || from >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
  return next;
}

/** Comparação de nomes de etapa igual à do servidor (sem acento/caixa). */
export function sameStageName(a: string, b: string): boolean {
  const norm = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  return norm(a) === norm(b);
}

export function stageNameTaken(
  stages: readonly LegalActionStageDTO[],
  name: string,
  exceptId?: number,
): boolean {
  return stages.some(
    (stage) =>
      stage.active && stage.id !== exceptId && sameStageName(stage.name, name),
  );
}

/** Ids de arraste — colunas e cards dividem o mesmo DndContext. */
export const stageDragId = (id: number) => `stage-${id}`;
export const actionDragId = (id: number) => `action-${id}`;
export function parseDragId(
  id: string | number,
): { type: "stage" | "action"; id: number } | null {
  const match = /^(stage|action)-(\d+)$/.exec(String(id));
  return match
    ? { type: match[1] as "stage" | "action", id: Number(match[2]) }
    : null;
}
