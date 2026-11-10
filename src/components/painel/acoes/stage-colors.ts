import type { ActionStageColor } from "@/lib/acoes/constants";

/**
 * Classes por cor de etapa. Nada de `bg-red-*` atrás de texto: o globals.css
 * força texto branco em qualquer elemento com `bg-red-` na classe (e nos
 * descendentes). A bolinha (`dot`) não tem texto, então pode.
 */
export const STAGE_COLOR_CLASSES: Record<
  ActionStageColor,
  { dot: string; bar: string; label: string }
> = {
  slate: { dot: "bg-slate-500", bar: "border-t-slate-400", label: "Ardósia" },
  gray: { dot: "bg-gray-400", bar: "border-t-gray-300", label: "Cinza" },
  blue: { dot: "bg-blue-500", bar: "border-t-blue-400", label: "Azul" },
  indigo: { dot: "bg-indigo-500", bar: "border-t-indigo-400", label: "Anil" },
  violet: {
    dot: "bg-violet-500",
    bar: "border-t-violet-400",
    label: "Violeta",
  },
  cyan: { dot: "bg-cyan-500", bar: "border-t-cyan-400", label: "Ciano" },
  green: { dot: "bg-emerald-500", bar: "border-t-emerald-400", label: "Verde" },
  amber: { dot: "bg-amber-400", bar: "border-t-amber-400", label: "Âmbar" },
  orange: {
    dot: "bg-orange-500",
    bar: "border-t-orange-400",
    label: "Laranja",
  },
  red: { dot: "bg-red-500", bar: "border-t-red-400", label: "Vermelho" },
  rose: { dot: "bg-rose-500", bar: "border-t-rose-400", label: "Rosa" },
};

export function stageColorClasses(color: string) {
  return (
    STAGE_COLOR_CLASSES[color as ActionStageColor] ?? STAGE_COLOR_CLASSES.gray
  );
}
