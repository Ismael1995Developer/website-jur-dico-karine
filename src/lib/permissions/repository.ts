/**
 * Acesso a banco para o sistema de permissões — sempre busca fresco
 * (nenhum cache: `getCurrentUser()` já faz lookup por requisição, e mudança
 * crítica de permissão precisa refletir imediatamente — Épico 62/63).
 */

import { prisma } from "@/lib/prisma";
import { isAiBlockedResource } from "./catalog";
import {
  computeEffectivePermissions,
  type EffectivePermissionSet,
} from "./engine";

/** Permissões efetivas de um usuário (template do cargo + overrides). Para
 * agente de IA, os recursos de administração (`AI_BLOCKED_RESOURCES`) somem
 * do conjunto, venha a concessão do cargo ou de override. */
export async function getEffectivePermissions(
  userId: number,
): Promise<EffectivePermissionSet> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { roleId: true, kind: true },
  });
  const isAi = user?.kind === "AI";
  const keep = (g: { permission: { resource: string } }) =>
    !isAi || !isAiBlockedResource(g.permission.resource);

  const [roleGrants, overrides] = await Promise.all([
    user?.roleId
      ? prisma.rolePermission.findMany({
          where: { roleId: user.roleId, role: { isActive: true } },
          select: {
            scope: true,
            permission: { select: { resource: true, action: true } },
          },
        })
      : Promise.resolve([]),
    prisma.userPermissionOverride.findMany({
      where: { userId },
      select: {
        effect: true,
        scope: true,
        permission: { select: { resource: true, action: true } },
      },
    }),
  ]);

  return computeEffectivePermissions(
    roleGrants.filter(keep).map((g) => ({
      resource: g.permission.resource,
      action: g.permission.action,
      scope: g.scope,
    })),
    overrides.filter(keep).map((o) => ({
      resource: o.permission.resource,
      action: o.permission.action,
      effect: o.effect as "ALLOW" | "DENY",
      scope: o.scope,
    })),
  );
}

/** IDs de todos os usuários do mesmo departamento (principal OU adicional) —
 * base do escopo DEPARTMENT. Inclui o próprio usuário. */
export async function getDepartmentPeerIds(userId: number): Promise<number[]> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      primaryDepartmentId: true,
      additionalDepartments: { select: { departmentId: true } },
    },
  });
  const departmentIds = [
    ...(user?.primaryDepartmentId ? [user.primaryDepartmentId] : []),
    ...(user?.additionalDepartments.map((d) => d.departmentId) ?? []),
  ];
  if (departmentIds.length === 0) return [userId];

  const peers = await prisma.user.findMany({
    where: {
      OR: [
        { primaryDepartmentId: { in: departmentIds } },
        {
          additionalDepartments: {
            some: { departmentId: { in: departmentIds } },
          },
        },
      ],
    },
    select: { id: true },
  });
  const ids = new Set(peers.map((p) => p.id));
  ids.add(userId);
  return Array.from(ids);
}

/**
 * BUG-011: conta quantos usuários ATIVOS têm `resource:action` de fato —
 * considerando OVERRIDES individuais (ALLOW/DENY), não só o template do
 * cargo. Reimplementa em lote a MESMA regra de precedência do motor de
 * permissões (`engine.ts`: override, quando existe, sempre vence o
 * template) em vez de um `prisma.user.count` que só olhava o cargo — esse
 * count antigo contava como "gestor" quem tinha DENY pessoal (falso
 * positivo, o perigoso: podia deixar remover o último gestor de verdade
 * pensando que sobrava um) e deixava de contar quem tinha ALLOW pessoal
 * sem o cargo conceder (falso negativo).
 *
 * `roleIdsGranting` já vem filtrado por quem concede a permissão (e por
 * `isActive`/exclusões de cargo) — mantém a decisão de QUAIS cargos contam
 * fora desta função, que só aplica a regra de override por cima.
 */
async function countActiveUsersWithEffectivePermission(
  resource: string,
  action: string,
  roleIdsGranting: number[],
  excludeUserId?: number,
): Promise<number> {
  // Só pessoas: agente de IA nunca tem `users:manage` efetivo
  // (`AI_BLOCKED_RESOURCES`), então não pode contar como "último gestor".
  const users = await prisma.user.findMany({
    where: {
      status: "ACTIVE",
      kind: "HUMAN",
      ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
    },
    select: { id: true, roleId: true },
  });
  if (users.length === 0) return 0;

  const roleGrantSet = new Set(roleIdsGranting);
  const overrides = await prisma.userPermissionOverride.findMany({
    where: {
      userId: { in: users.map((u) => u.id) },
      permission: { resource, action },
    },
    select: { userId: true, effect: true },
  });
  const overrideByUserId = new Map(overrides.map((o) => [o.userId, o.effect]));

  let count = 0;
  for (const u of users) {
    const effect = overrideByUserId.get(u.id);
    const hasViaRole = u.roleId != null && roleGrantSet.has(u.roleId);
    // Override (quando existe) sempre vence o template — mesma regra de
    // engine.ts: DENY sempre remove, ALLOW sempre concede.
    const grants = effect ? effect === "ALLOW" : hasViaRole;
    if (grants) count++;
  }
  return count;
}

async function roleIdsGrantingUsersManage(
  excludeRoleId?: number,
): Promise<number[]> {
  const roles = await prisma.role.findMany({
    where: {
      isActive: true,
      ...(excludeRoleId ? { id: { not: excludeRoleId } } : {}),
      permissions: {
        some: { permission: { resource: "users", action: "MANAGE" } },
      },
    },
    select: { id: true },
  });
  return roles.map((r) => r.id);
}

/** Último administrador ativo — usado tanto pela proteção de auto-remoção
 * quanto para impedir o sistema de ficar sem ninguém que gerencie usuários.
 * "Admin" aqui é definido por PERMISSÃO efetiva (`users:manage`), não pelo
 * nome do cargo nem só pelo template — um cargo customizado com essa
 * permissão também conta, e um override individual pode alterar o
 * resultado para mais ou para menos (BUG-011). */
export async function countActiveUsersManagers(
  excludeUserId?: number,
): Promise<number> {
  const roleIdsWithManage = await roleIdsGrantingUsersManage();
  return countActiveUsersWithEffectivePermission(
    "users",
    "MANAGE",
    roleIdsWithManage,
    excludeUserId,
  );
}

/** Mesma contagem de `countActiveUsersManagers`, mas ignorando um CARGO
 * específico ao decidir quem ainda concede `users:manage` — usado por
 * `updateRole()` (Épico 12) para checar, ANTES de salvar, se editar/desativar
 * este cargo deixaria o sistema sem nenhum administrador ativo, mesmo que o
 * cargo em edição não seja literalmente chamado "Administrador" (cargo
 * customizado com essa permissão conta igual). Overrides pessoais continuam
 * contando normalmente (BUG-011) — só o TEMPLATE do cargo em edição é
 * ignorado. */
export async function countActiveUsersManagersExcludingRole(
  excludeRoleId: number,
): Promise<number> {
  const roleIdsWithManage = await roleIdsGrantingUsersManage(excludeRoleId);
  return countActiveUsersWithEffectivePermission(
    "users",
    "MANAGE",
    roleIdsWithManage,
  );
}
