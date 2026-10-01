/**
 * Status derivado de um prazo (Deadline) — função pura, sem banco.
 * O status NÃO é persistido; é calculado a partir de `dueDate`/`completedAt`,
 * evitando jobs de atualização. Usado na serialização do repositório e testado.
 */

import { dateOnlyKey, saoPauloDateKey } from "@/lib/datas";

export type DeadlineStatus =
  | "concluido"
  | "vencido"
  | "urgente"
  | "proximo"
  | "no_prazo";

/**
 * Diferença em dias inteiros entre HOJE e o vencimento, em dias CIVIS:
 * - hoje = dia civil em São Paulo — nunca os getters locais do processo
 *   Node (BUG-005): num container em UTC, `from.getDate()` podia ser o dia
 *   seguinte ao de São Paulo perto da meia-noite;
 * - vencimento = dia civil do prazo (date-only, src/lib/datas.ts), igual
 *   para o gravado ao meio-dia de SP e para o legado à 00:00Z — que, lido
 *   no fuso de SP, virava o dia ANTERIOR e vencia um dia antes.
 */
function daysUntil(todayKey: string, dueKey: string): number {
  const [ay, am, ad] = todayKey.split("-").map(Number);
  const [by, bm, bd] = dueKey.split("-").map(Number);
  const a = Date.UTC(ay, am - 1, ad);
  const b = Date.UTC(by, bm - 1, bd);
  return Math.round((b - a) / 86_400_000);
}

/**
 * Calcula o status de um prazo:
 * - `concluido` se houver `completedAt`;
 * - `vencido` se o dia do prazo já passou em São Paulo (vence hoje não é
 *   vencido, nem às 23:59);
 * - `urgente` se faltam ≤ 2 dias;
 * - `proximo` se faltam ≤ 7 dias;
 * - `no_prazo` caso contrário (inclusive data inválida, como antes).
 */
export function computeDeadlineStatus(
  dueDate: Date | string,
  completedAt?: Date | string | null,
  now: Date = new Date(),
): DeadlineStatus {
  if (completedAt) return "concluido";
  const dueKey = dateOnlyKey(dueDate);
  if (!dueKey) return "no_prazo";
  const days = daysUntil(saoPauloDateKey(now), dueKey);
  if (days < 0) return "vencido";
  if (days <= 2) return "urgente";
  if (days <= 7) return "proximo";
  return "no_prazo";
}
