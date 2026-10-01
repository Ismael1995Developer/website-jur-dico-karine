/** Regras puras de lembrete (sem I/O) — isoladas para testar sem banco. */

import type { ReminderStatus, ReminderTargetType } from "./types";

/** Vencido = não resolvido e a data efetiva (snoozedUntil, se adiado; senão
 * dueAt) já passou. Nunca considera "visto" como "resolvido" (Épico 16). */
export function isReminderOverdue(
  status: ReminderStatus,
  dueAt: Date,
  snoozedUntil: Date | null,
  now: Date,
): boolean {
  if (status === "RESOLVED") return false;
  const effective = status === "SNOOZED" && snoozedUntil ? snoozedUntil : dueAt;
  return effective.getTime() <= now.getTime();
}

/** Início do dia local (São Paulo) — usado para o throttle "uma vez por dia"
 * do popup consolidado (Épico 17): `lastShownAt` antes de hoje conta como
 * "ainda não mostrado hoje". */
export function startOfSaoPauloDay(now: Date): Date {
  // eslint-disable-next-line no-restricted-syntax -- técnico: início do dia em São Paulo para o aviso diário, não é data exibida.
  const key = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(now);
  return new Date(`${key}T00:00:00-03:00`);
}

/** Um lembrete "precisa aparecer no popup hoje" quando está vencido e ainda
 * não foi mostrado desde o início do dia de hoje — reaparece diariamente
 * até ser resolvido (nunca porque foi só "visto"). */
export function needsShowingToday(
  status: ReminderStatus,
  dueAt: Date,
  snoozedUntil: Date | null,
  lastShownAt: Date | null,
  now: Date,
): boolean {
  if (!isReminderOverdue(status, dueAt, snoozedUntil, now)) return false;
  if (!lastShownAt) return true;
  return lastShownAt.getTime() < startOfSaoPauloDay(now).getTime();
}

/** Link para abrir a entidade-alvo a partir do sino/central/popup. `null`
 * quando o tipo ainda não tem página própria — o card renderiza sem link
 * em vez de apontar para uma rota inexistente. */
export function reminderTargetHref(
  targetType: ReminderTargetType,
  targetId: number,
): string | null {
  switch (targetType) {
    case "LEGAL_ACTION":
      return `/painel/acoes/${targetId}`;
    case "PROCESS":
      return `/painel/processos/${targetId}`;
    default:
      return null;
  }
}
