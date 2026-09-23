/**
 * Escopo → filtro Prisma (Épico 41: o backend filtra na consulta, nunca
 * busca tudo para esconder no frontend depois). Cada recurso tem seu próprio
 * "dono" — não existe um filtro genérico universal.
 *
 * Implementado para os recursos que têm um campo de responsável/atribuído
 * REAL no schema: `processes`/`deadlines`/`hearings` (Rodada 6a),
 * `crm` (Lead.assignedToId), `reminders` (EntityReminder.assignedUserId),
 * `contracts` (Contract.responsibleLawyerId), `actions`
 * (LegalAction.responsibleId), `agenda` (AgendaEvent.responsibleId),
 * `appointments` (Booking.lawyerId) — Rodada RBAC AÇÃO+ESCOPO — e agora
 * `clients`/`attendances` (Client.responsibleLawyerId/
 * Attendance.responsibleLawyerId, adicionados na Fase 1.1 do LegisPro,
 * conectados ao RBAC nesta Fase 1.2 — fecha a pendência registrada acima).
 *
 * IMPORTANTE (Fase 1.2): filtro de escopo NUNCA substitui filtro de tenant —
 * sempre aplicado DEPOIS/JUNTO do `tenantId` da query
 * (docs/legispro/MULTITENANCY_SECURITY.md). Este arquivo continua sem saber
 * nada de tenant de propósito — é o chamador (rota/repository) que combina
 * `{ tenantId, ...scopeWhere }`.
 */

import type { Prisma } from "@prisma/client";
import type { PermissionScope } from "./catalog";

export interface ScopeContext {
  userId: number;
  departmentPeerIds: number[];
}

/** `undefined` = sem filtro adicional (ALL). */
export function processScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.ProcessWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { responsibleLawyerId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { responsibleLawyerId: ctx.userId };
    default:
      return { responsibleLawyerId: ctx.userId };
  }
}

/** `undefined` = sem filtro adicional (ALL). */
export function deadlineScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.DeadlineWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { responsibleId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { responsibleId: ctx.userId };
    default:
      return { responsibleId: ctx.userId };
  }
}

/** `undefined` = sem filtro adicional (ALL). */
export function hearingScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.HearingWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { responsibleId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { responsibleId: ctx.userId };
    default:
      return { responsibleId: ctx.userId };
  }
}

/** `undefined` = sem filtro adicional (ALL). */
export function clientScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.ClientWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { responsibleLawyerId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { responsibleLawyerId: ctx.userId };
    default:
      return { responsibleLawyerId: ctx.userId };
  }
}

/** `undefined` = sem filtro adicional (ALL). */
export function attendanceScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.AttendanceWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { responsibleLawyerId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { responsibleLawyerId: ctx.userId };
    default:
      return { responsibleLawyerId: ctx.userId };
  }
}

/** `undefined` = sem filtro adicional (ALL). */
export function leadScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.LeadWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { assignedToId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { assignedToId: ctx.userId };
    default:
      return { assignedToId: ctx.userId };
  }
}

/** `undefined` = sem filtro adicional (ALL). */
export function entityReminderScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.EntityReminderWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { assignedUserId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { assignedUserId: ctx.userId };
    default:
      return { assignedUserId: ctx.userId };
  }
}

/** `undefined` = sem filtro adicional (ALL). `Agreement.responsibleId` já
 * era usado como filtro manual em `AgreementFilters` antes desta rodada —
 * este é o mesmo campo, agora também usado pelo RBAC de escopo. */
export function agreementScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.AgreementWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { responsibleId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { responsibleId: ctx.userId };
    default:
      return { responsibleId: ctx.userId };
  }
}

/** `undefined` = sem filtro adicional (ALL). */
export function contractScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.ContractWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { responsibleLawyerId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { responsibleLawyerId: ctx.userId };
    default:
      return { responsibleLawyerId: ctx.userId };
  }
}

/** `undefined` = sem filtro adicional (ALL). */
export function legalActionScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.LegalActionWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { responsibleId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { responsibleId: ctx.userId };
    default:
      return { responsibleId: ctx.userId };
  }
}

/** `undefined` = sem filtro adicional (ALL). */
export function agendaEventScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.AgendaEventWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { responsibleId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { responsibleId: ctx.userId };
    default:
      return { responsibleId: ctx.userId };
  }
}

/** `undefined` = sem filtro adicional (ALL). Booking não tem `@relation`
 * declarada para `lawyerId` (é snapshot desacoplado, de propósito — ver
 * schema.prisma) mas o campo existe e funciona normalmente num `where`. */
export function bookingScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.BookingWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { lawyerId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { lawyerId: ctx.userId };
    default:
      return { lawyerId: ctx.userId };
  }
}

/**
 * `undefined` = sem filtro adicional (ALL). Documentos HERDAM o escopo do
 * Processo pai (Rodada RBAC AÇÃO+ESCOPO — "documents:VIEW + acesso ao
 * processo correspondente", não um campo de dono próprio). Documentos sem
 * `process` vinculado (só `clientId`, ou nenhum dos dois) não têm dono
 * herdável — o filtro de relação nega por padrão para escopo não-ALL,
 * mesma regra usada em `isOwnerInScope` com `ownerId: null`. Consequência
 * conhecida e documentada, não um efeito colateral escondido.
 */
export function documentScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.GeneratedDocumentWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return {
        process: { responsibleLawyerId: { in: ctx.departmentPeerIds } },
      };
    case "ASSIGNED":
    case "SELF":
      return { process: { responsibleLawyerId: ctx.userId } };
    default:
      return { process: { responsibleLawyerId: ctx.userId } };
  }
}

/**
 * Versão "ponto único" da mesma regra de `processScopeWhere`/
 * `deadlineScopeWhere`/`hearingScopeWhere` — usada em rotas de registro
 * único (GET/PATCH/DELETE por id) depois de já ter buscado o registro, em
 * vez de montar um `where` pra buscar de novo. `ownerId` nulo (registro sem
 * responsável) nunca satisfaz escopo não-ALL — nega por padrão.
 */
export function isOwnerInScope(
  scope: PermissionScope,
  ownerId: number | null,
  ctx: ScopeContext,
): boolean {
  switch (scope) {
    case "ALL":
      return true;
    case "DEPARTMENT":
      return ownerId !== null && ctx.departmentPeerIds.includes(ownerId);
    case "ASSIGNED":
    case "SELF":
      return ownerId === ctx.userId;
    default:
      return ownerId === ctx.userId;
  }
}
