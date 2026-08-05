/**
 * Diff tri-estado entre o registro atual e o input de atualização já
 * validado: chave AUSENTE (`undefined`) = não mexe; `null` = limpar;
 * qualquer outro valor = novo valor. Só entram no resultado mudanças reais
 * (evita registrar/aplicar uma "atualização" que não muda nada — linha vira
 * SKIPPED_NO_CHANGE no pipeline).
 */
import type { FieldChange } from "./types";

function valuesEqual(a: unknown, b: unknown): boolean {
  const an = a ?? null;
  const bn = b ?? null;
  if (an === null && bn === null) return true;
  if (an === null || bn === null) return false;

  if (an instanceof Date || bn instanceof Date) {
    const at =
      an instanceof Date ? an.getTime() : new Date(String(an)).getTime();
    const bt =
      bn instanceof Date ? bn.getTime() : new Date(String(bn)).getTime();
    return at === bt;
  }
  if (typeof an === "number" && typeof bn === "number") {
    return Math.abs(an - bn) < 0.005; // tolerância de meio-centavo (valores monetários)
  }
  return an === bn;
}

/**
 * @param existing registro atual (campos simples, já "achatados")
 * @param input input de atualização validado (Zod) — `undefined` = ausente
 * @param labels rótulo humano por campo, para exibir no resumo de alterações
 */
export function computeFieldChanges(
  existing: Record<string, unknown>,
  input: Record<string, unknown>,
  labels: Record<string, string>,
): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const [field, afterRaw] of Object.entries(input)) {
    if (afterRaw === undefined) continue;
    const before = existing[field] ?? null;
    const after = afterRaw === null ? null : afterRaw;
    if (!valuesEqual(before, after)) {
      changes.push({ field, label: labels[field] ?? field, before, after });
    }
  }
  return changes;
}
