/**
 * Fase 1.2 — Tenant Context. Resolve QUAL tenant um usuário autenticado está
 * operando, sempre a partir de `TenantMembership` no servidor — nunca de
 * `tenantId` vindo do corpo/query/header da requisição (ver
 * docs/legispro/MULTITENANCY_SECURITY.md, regra nº 1).
 *
 * EVOLUI `requireAuth`/`requirePermission` (src/lib/auth.ts), não os
 * substitui — este módulo importa e reaproveita os dois, mais
 * `getDepartmentPeerIds`/`ScopeContext` já existentes em `permissions/**`.
 * Nenhum segundo sistema de autenticação.
 *
 * AVISO DE SEQUENCIAMENTO: `resolveTenantContext` só encontra alguma coisa
 * depois que a migration da Fase 1.1 + o backfill (scripts/legispro-
 * migration/**) rodarem contra o banco de verdade. Hoje isso só aconteceu no
 * banco PARALELO — em produção/dev normal, `TenantMembership` está vazia, e
 * qualquer rota que passe a exigir `requireTenant()`/`requireTenantPermission`
 * vai negar acesso a todo mundo até essa migration ser aplicada lá. Por isso
 * nenhuma rota deve ser migrada para essas funções antes desse pré-requisito
 * (ver docs/legispro/FASE_1_2_EXECUCAO.md).
 */

import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  requireAuth,
  requirePermission,
  AuthError,
  type CurrentUser,
} from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import type { ScopeContext } from "@/lib/permissions/scope-filters";
import type {
  PermissionAction,
  PermissionScope,
} from "@/lib/permissions/catalog";

const ACTIVE_TENANT_COOKIE = "active_tenant_id";

export interface TenantContext {
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  membershipId: string;
  /** "owner" | "member" — administra a CONTA do tenant (billing/membros),
   * não confundir com RBAC granular (Role/RolePermission) — ver
   * docs/legispro/MULTITENANCY_SECURITY.md, seção 4. */
  membershipRole: string;
}

export interface MembershipOption {
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
}

/** Lançado quando o usuário pertence a >1 tenant ativo e nenhum cookie de
 * seleção válido foi encontrado — o cliente precisa chamar
 * POST /api/auth/switch-tenant antes de repetir a requisição original. */
export class TenantSelectionRequiredError extends AuthError {
  memberships: MembershipOption[];
  constructor(memberships: MembershipOption[]) {
    super("Selecione um workspace (tenant) para continuar.", 409);
    this.memberships = memberships;
  }
}

type MembershipRow = {
  id: string;
  tenantId: string;
  role: string;
  tenant: { id: string; slug: string; name: string };
};

function toTenantContext(m: MembershipRow): TenantContext {
  return {
    tenantId: m.tenant.id,
    tenantSlug: m.tenant.slug,
    tenantName: m.tenant.name,
    membershipId: m.id,
    membershipRole: m.role,
  };
}

/** Busca sempre fresca no banco (mesmo princípio de `getCurrentUser()` em
 * auth.ts) — sem cache, para nunca operar com uma membership já revogada. */
async function findActiveMemberships(userId: number): Promise<MembershipRow[]> {
  return prisma.tenantMembership.findMany({
    where: { userId, active: true, tenant: { status: "ACTIVE" } },
    select: {
      id: true,
      tenantId: true,
      role: true,
      tenant: { select: { id: true, slug: true, name: true } },
    },
  });
}

/**
 * Resolve o tenant ativo do usuário. Regra (Fase 1.2B):
 * - 0 memberships ativos → 403 (usuário sem workspace).
 * - 1 membership ativo → seleciona automaticamente.
 * - >1 → usa o cookie `active_tenant_id` como DICA, mas só aceita se ele
 *   corresponder a uma membership REAL do usuário; sem cookie válido, exige
 *   seleção explícita (`TenantSelectionRequiredError`).
 *
 * `pinnedTenantId` (chamada por chave de API de agente de IA): o tenant é o
 * DA CHAVE, sem auto-seleção nem cookie — membership ativa nele ou 403.
 */
export async function resolveTenantContext(
  userId: number,
  opts: { pinnedTenantId?: string | null } = {},
): Promise<TenantContext> {
  const memberships = await findActiveMemberships(userId);

  if (opts.pinnedTenantId) {
    const pinned = memberships.find((m) => m.tenantId === opts.pinnedTenantId);
    if (!pinned) {
      throw new AuthError("Chave sem acesso a este workspace (tenant).", 403);
    }
    return toTenantContext(pinned);
  }

  if (memberships.length === 0) {
    throw new AuthError("Usuário sem nenhum workspace (tenant) ativo.", 403);
  }
  if (memberships.length === 1) {
    return toTenantContext(memberships[0]);
  }

  const cookieStore = await cookies();
  const hint = cookieStore.get(ACTIVE_TENANT_COOKIE)?.value;
  const match = hint && memberships.find((m) => m.tenantId === hint);
  if (match) return toTenantContext(match);

  throw new TenantSelectionRequiredError(
    memberships.map((m) => ({
      tenantId: m.tenant.id,
      tenantSlug: m.tenant.slug,
      tenantName: m.tenant.name,
    })),
  );
}

/** Grava a escolha de tenant ativo (só chamado depois de validar a
 * membership no servidor — nunca a partir de um tenantId não verificado). */
export async function setActiveTenantCookie(tenantId: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_TENANT_COOKIE, tenantId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearActiveTenantCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_TENANT_COOKIE);
}

/** `requireAuth()` + resolução de tenant — para rotas que precisam de tenant
 * mas não de uma permissão de recurso específica. */
export async function requireTenant(): Promise<{
  user: CurrentUser;
  tenant: TenantContext;
}> {
  const user = await requireAuth();
  const tenant = await resolveTenantContext(user.id, {
    pinnedTenantId: user.apiKeyTenantId,
  });
  return { user, tenant };
}

/**
 * Ponto de entrada único para rotas de recurso tenant-aware — substitui o
 * padrão repetido em ~40 rotas de:
 *   const { user, scope } = await requirePermission(resource, action);
 *   const ctx: ScopeContext = { userId: user.id, departmentPeerIds: ... };
 * por uma única chamada que também resolve o tenant. `requirePermission`
 * (RBAC) não é alterado — só reaproveitado.
 */
export async function requireTenantPermission(
  resource: string,
  action: PermissionAction,
): Promise<{
  user: CurrentUser;
  scope: PermissionScope;
  tenant: TenantContext;
  scopeCtx: ScopeContext;
}> {
  const { user, scope } = await requirePermission(resource, action);
  const tenant = await resolveTenantContext(user.id, {
    pinnedTenantId: user.apiKeyTenantId,
  });
  const scopeCtx: ScopeContext = {
    userId: user.id,
    departmentPeerIds:
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [],
  };
  return { user, scope, tenant, scopeCtx };
}

/**
 * PLATFORM_ADMIN — Fase 1.2D/1.2T. Projeto mínimo, NENHUMA rota usa isto
 * ainda. Nunca um bypass tipo `role === "ADMIN"`: allowlist explícita por id
 * de usuário, fora do banco (variável de ambiente), auditável por quem tem
 * acesso ao deploy — não uma coluna que qualquer TENANT_ADMIN possa alterar
 * em si mesmo. Distinto de `TenantMembership.role === "owner"` (que é
 * "administra A CONTA DESTE tenant", nunca acesso entre tenants).
 */
export function isPlatformAdmin(userId: number): boolean {
  const raw = process.env.PLATFORM_ADMIN_USER_IDS ?? "";
  const ids = raw
    .split(",")
    .map((v) => Number(v.trim()))
    .filter((v) => Number.isInteger(v) && v > 0);
  return ids.includes(userId);
}
