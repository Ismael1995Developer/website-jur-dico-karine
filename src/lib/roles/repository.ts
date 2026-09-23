/**
 * CRUD de Cargos (Épico 52-54) — cargos são TEMPLATES de permissão (regra
 * arquitetural principal do prompt), não a permissão em si. Editar o
 * template não toca em `UserPermissionOverride` de ninguém (Épico 28: nunca
 * sobrescreve personalização individual).
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { countActiveUsersManagersExcludingRole } from "@/lib/permissions/repository";
import { resolvePermissionIds } from "@/lib/permissions/resolve";
import type { CreateRoleInput, UpdateRoleInput } from "./validation";
import type { RoleDTO, RoleSummaryDTO } from "./types";

export class RoleError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const include = {
  permissions: { include: { permission: true } },
  _count: { select: { users: true } },
} satisfies Prisma.RoleInclude;

type RoleWithRelations = Prisma.RoleGetPayload<{ include: typeof include }>;

function toDTO(row: RoleWithRelations): RoleDTO {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isSystem: row.isSystem,
    isActive: row.isActive,
    userCount: row._count.users,
    permissions: row.permissions.map((p) => ({
      resource: p.permission.resource,
      action: p.permission.action,
      scope: p.scope,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listRoles(): Promise<RoleSummaryDTO[]> {
  const rows = await prisma.role.findMany({
    include: { _count: { select: { users: true } } },
    orderBy: [{ isSystem: "desc" }, { name: "asc" }],
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    isActive: r.isActive,
    isSystem: r.isSystem,
    userCount: r._count.users,
  }));
}

export async function getRole(id: number): Promise<RoleDTO | null> {
  const row = await prisma.role.findUnique({ where: { id }, include });
  return row ? toDTO(row) : null;
}

/**
 * BUG-021: recebe o `tx` de fora em vez de abrir a própria transação — antes,
 * `role.create`/`role.update`, esta sincronização e o `recordAudit` eram TRÊS
 * operações independentes; uma falha no meio deixava o cargo com nome/status
 * novos mas permissões antigas (ou vice-versa), sem nenhum log do ocorrido.
 * Agora tudo entra na mesma transação de `createRole`/`updateRole` — falha em
 * qualquer parte desfaz tudo.
 */
async function syncPermissions(
  tx: Prisma.TransactionClient,
  roleId: number,
  grants: CreateRoleInput["permissions"],
): Promise<void> {
  if (grants.length === 0) {
    await tx.rolePermission.deleteMany({ where: { roleId } });
    return;
  }

  // Cria no banco os `Permission` do catálogo que ainda não existirem — sem
  // isso, num banco onde o seed-rbac não rodou (ou rodou antes de o
  // catálogo crescer), os grants correspondentes eram descartados EM
  // SILÊNCIO e a permissão marcada pelo admin simplesmente não salvava.
  const permissionIdByKey = await resolvePermissionIds(grants, tx);

  await tx.rolePermission.deleteMany({ where: { roleId } });
  const rows = grants
    .map((g) => {
      const permissionId = permissionIdByKey.get(`${g.resource}:${g.action}`);
      return permissionId
        ? {
            roleId,
            permissionId,
            scope: (g.scope ?? "ALL") as
              | "SELF"
              | "ASSIGNED"
              | "DEPARTMENT"
              | "ALL",
          }
        : null;
    })
    .filter(
      (
        r,
      ): r is {
        roleId: number;
        permissionId: number;
        scope: "SELF" | "ASSIGNED" | "DEPARTMENT" | "ALL";
      } => r !== null,
    );
  if (rows.length > 0) {
    await tx.rolePermission.createMany({ data: rows, skipDuplicates: true });
  }
}

export async function createRole(
  input: CreateRoleInput,
  actorId: number,
): Promise<RoleDTO> {
  const existing = await prisma.role.findFirst({
    where: { name: input.name },
  });
  if (existing) throw new RoleError("Já existe um cargo com este nome.", 409);

  // BUG-021/022: criação do cargo, sincronização de permissões e audit numa
  // única transação — falha em qualquer parte desfaz tudo, nunca fica cargo
  // meio criado nem mutação sem trilha.
  const roleId = await prisma.$transaction(async (tx) => {
    const role = await tx.role.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        isActive: input.isActive ?? true,
        isSystem: false,
        createdById: actorId,
      },
    });
    await syncPermissions(tx, role.id, input.permissions);
    await recordAudit(
      {
        actorId,
        action: "ROLE_CREATED",
        entityType: "Role",
        entityId: role.id,
        changes: { name: role.name, permissionCount: input.permissions.length },
      },
      tx,
    );
    return role.id;
  });

  const full = await getRole(roleId);
  if (!full) throw new RoleError("Falha ao criar cargo.", 500);
  return full;
}

export async function updateRole(
  id: number,
  input: UpdateRoleInput,
  actorId: number,
): Promise<RoleDTO> {
  const existing = await prisma.role.findUnique({ where: { id } });
  if (!existing) throw new RoleError("Cargo não encontrado.", 404);

  // `deriveLegacyRole()` (users/repository.ts) mapeia ADMIN/LAWYER pelo NOME
  // exato do cargo — renomear um cargo de sistema rebaixaria silenciosamente
  // todo mundo que o possui para o nível legado menos privilegiado (AUTHOR)
  // nas rotas ainda não migradas para o RBAC novo.
  if (existing.isSystem && input.name !== existing.name) {
    throw new RoleError(
      "Cargos padrão do sistema não podem ser renomeados (o nome é usado para mapear o nível de acesso legado).",
      400,
    );
  }

  const conflict = await prisma.role.findFirst({
    where: { id: { not: id }, name: input.name },
  });
  if (conflict) throw new RoleError("Já existe um cargo com este nome.", 409);

  // Épico 12: nunca deixar o sistema sem NENHUM cargo ativo que conceda
  // `users:manage` — não é só o cargo "Administrador" por nome, qualquer
  // cargo (inclusive customizado) que hoje concede essa permissão conta.
  // Só verifica quando a mudança de fato tira essa capacidade DESTE cargo
  // (perder a permissão ou ser desativado); se ela continuar concedida
  // depois de salvar, não há risco e a query cara é evitada.
  const willBeActive = input.isActive ?? existing.isActive;
  const willGrantUsersManage = input.permissions.some(
    (p) => p.resource === "users" && p.action === "MANAGE",
  );
  if (!(willBeActive && willGrantUsersManage)) {
    const currentlyGrantsUsersManage = await prisma.rolePermission.findFirst({
      where: {
        roleId: id,
        permission: { resource: "users", action: "MANAGE" },
      },
    });
    if (existing.isActive && currentlyGrantsUsersManage) {
      const remaining = await countActiveUsersManagersExcludingRole(id);
      if (remaining < 1) {
        throw new RoleError(
          "Esta é a última fonte de acesso administrativo ativa (permissão de gerenciar usuários). Não é possível remover essa permissão ou desativar este cargo sem que outro cargo ativo já conceda `users:manage`.",
          400,
        );
      }
    }
  }

  // BUG-021/022: update + sincronização de permissões + audit numa única
  // transação (mesma razão de createRole acima).
  await prisma.$transaction(async (tx) => {
    await tx.role.update({
      where: { id },
      data: {
        name: input.name,
        description: input.description ?? null,
        isActive: input.isActive ?? existing.isActive,
      },
    });
    await syncPermissions(tx, id, input.permissions);
    await recordAudit(
      {
        actorId,
        action: "ROLE_CHANGED",
        entityType: "Role",
        entityId: id,
        changes: {
          before: { name: existing.name, isActive: existing.isActive },
          after: {
            name: input.name,
            isActive: input.isActive ?? existing.isActive,
          },
          permissionCount: input.permissions.length,
        },
      },
      tx,
    );
  });

  const full = await getRole(id);
  if (!full) throw new RoleError("Falha ao atualizar cargo.", 500);
  return full;
}

/** Só cargos customizados (não-sistema) e sem usuário nenhum podem ser
 * excluídos de verdade (Épico 53) — o resto só desativa. */
export async function deleteRole(id: number, actorId: number): Promise<void> {
  const role = await prisma.role.findUnique({
    where: { id },
    include: { _count: { select: { users: true } } },
  });
  if (!role) throw new RoleError("Cargo não encontrado.", 404);
  if (role.isSystem) {
    throw new RoleError(
      "Cargos padrão do sistema não podem ser excluídos — só desativados.",
      400,
    );
  }
  if (role._count.users > 0) {
    throw new RoleError(
      `Este cargo tem ${role._count.users} usuário(s). Reatribua-os a outro cargo antes de excluir.`,
      409,
    );
  }

  // BUG-022: delete + audit na mesma transação — nunca um cargo apagado sem
  // trilha, nem um log de exclusão de um cargo que na verdade não foi apagado.
  await prisma.$transaction(async (tx) => {
    await tx.role.delete({ where: { id } });
    await recordAudit(
      {
        actorId,
        action: "ROLE_DELETED",
        entityType: "Role",
        entityId: id,
        changes: { name: role.name },
      },
      tx,
    );
  });
}
