/**
 * CRUD de Usuários — Épicos 02-05/33-38. Desativar (`status`) continua sendo
 * o caminho recomendado para quem tem histórico; `deleteUser()` faz a
 * exclusão física de verdade, com as guardas documentadas nela (a principal:
 * `Post.author` é Cascade, então excluir levaria os artigos junto).
 */
import type { Prisma } from "@prisma/client";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { getEffectivePermissions } from "@/lib/permissions/repository";
import {
  RESOURCE_CATALOG,
  isAiBlockedResource,
  permissionKey,
} from "@/lib/permissions/catalog";
import { resolvePermissionIds } from "@/lib/permissions/resolve";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import type { CreateUserInput, UpdateUserInput } from "./validation";
import type {
  PendingItemsSummary,
  UserDetailDTO,
  UserListItemDTO,
} from "./types";

export class UserRepositoryError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** Deriva o `role` legado a partir do NOME do cargo novo — cargos
 * customizados (fora dos 8 semeados) caem no nível menos privilegiado
 * (AUTHOR); `requireStaff()` já foi ampliado para não depender só disso. */
function deriveLegacyRole(
  jobRoleName: string | null,
): "ADMIN" | "LAWYER" | "AUTHOR" {
  if (jobRoleName === "Administrador") return "ADMIN";
  if (jobRoleName === "Advogado") return "LAWYER";
  return "AUTHOR";
}

function generateTempPassword(): string {
  return crypto.randomBytes(9).toString("base64url"); // 12 chars, url-safe
}

/* ---------- Agente de IA (User.kind = AI) ---------- */
// Decisão do proprietário, 2026-10-07: a IA opera os módulos que o cargo
// dela liberar, pela API e com chave própria (src/lib/api-keys/), mas não
// tem senha, não entra pelo login e nunca administra o sistema.

/** Regras comuns a criar e editar um agente de IA. */
function assertAiAccountRules(
  input: { password?: string },
  jobRoleName: string | null,
): void {
  if (input.password) {
    throw new UserRepositoryError(
      "Agente de IA não tem senha — o acesso dele é por chave de API.",
      400,
    );
  }
  if (jobRoleName === "Administrador") {
    throw new UserRepositoryError(
      "Agente de IA não pode ter o cargo Administrador. Use um cargo com as permissões dos módulos que ele vai operar.",
      400,
    );
  }
}

/** IA não tem primeiro login para trocar senha: "convidado" vira ativo. */
function aiStatus<S extends string>(status: S): S | "ACTIVE" {
  return status === "INVITED" ? "ACTIVE" : status;
}

/** Tira da matriz desejada os recursos de administração — nunca viram
 * override de um agente de IA (`AI_BLOCKED_RESOURCES`). */
function withoutAiBlockedGrants<T extends { resource: string }>(
  permissions: T[],
): T[] {
  return permissions.filter((p) => !isAiBlockedResource(p.resource));
}

function toKind(kind: string): "HUMAN" | "AI" {
  return kind === "AI" ? "AI" : "HUMAN";
}

const listSelect = {
  id: true,
  kind: true,
  name: true,
  email: true,
  status: true,
  bookable: true,
  lastLoginAt: true,
  createdAt: true,
  jobRole: { select: { id: true, name: true } },
  primaryDepartment: { select: { name: true } },
  manager: { select: { name: true } },
  _count: { select: { permissionOverrides: true } },
} satisfies Prisma.UserSelect;

type ListRow = Prisma.UserGetPayload<{ select: typeof listSelect }>;

function toListDTO(row: ListRow): UserListItemDTO {
  return {
    id: row.id,
    kind: toKind(row.kind),
    name: row.name,
    email: row.email,
    jobRoleId: row.jobRole?.id ?? null,
    jobRoleName: row.jobRole?.name ?? null,
    primaryDepartmentName: row.primaryDepartment?.name ?? null,
    managerName: row.manager?.name ?? null,
    status: row.status,
    bookable: row.bookable,
    hasCustomPermissions: row._count.permissionOverrides > 0,
    lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listUsers(): Promise<UserListItemDTO[]> {
  const rows = await prisma.user.findMany({
    select: listSelect,
    orderBy: { createdAt: "asc" },
  });
  return rows.map(toListDTO);
}

export async function getPendingItemsSummary(
  userId: number,
): Promise<PendingItemsSummary> {
  const [actions, processes, deadlines, hearings, agreements, attendances] =
    await Promise.all([
      prisma.legalAction.count({
        where: {
          responsibleId: userId,
          stage: { key: { notIn: [...TERMINAL_ACTION_STAGE_KEYS] } },
        },
      }),
      prisma.process.count({ where: { responsibleLawyerId: userId } }),
      prisma.deadline.count({
        where: { responsibleId: userId, completedAt: null },
      }),
      prisma.hearing.count({
        where: { responsibleId: userId, status: "agendada" },
      }),
      prisma.agreement.count({
        where: {
          responsibleId: userId,
          installments: { some: { financialEntry: { canceledAt: null } } },
        },
      }),
      prisma.attendance.count({ where: { createdById: userId } }),
    ]);
  return { actions, processes, deadlines, hearings, agreements, attendances };
}

export async function getUserDetail(id: number): Promise<UserDetailDTO | null> {
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      kind: true,
      name: true,
      email: true,
      phone: true,
      status: true,
      bookable: true,
      adminNotes: true,
      managerId: true,
      manager: { select: { name: true } },
      primaryDepartmentId: true,
      primaryDepartment: { select: { name: true } },
      additionalDepartments: { select: { departmentId: true } },
      jobRole: { select: { id: true, name: true } },
      mustChangePassword: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { posts: true } },
    },
  });
  if (!user) return null;

  const [effective, pendingItems] = await Promise.all([
    getEffectivePermissions(id),
    getPendingItemsSummary(id),
  ]);

  const permissions: UserDetailDTO["permissions"] = {};
  for (const resourceDef of RESOURCE_CATALOG) {
    for (const action of resourceDef.actions) {
      const key = permissionKey(resourceDef.resource, action);
      const grant = effective.get(key);
      permissions[key] = {
        granted: Boolean(grant),
        scope: grant?.scope ?? "ALL",
        isOverride: grant?.isOverride ?? false,
      };
    }
  }

  return {
    id: user.id,
    kind: toKind(user.kind),
    name: user.name,
    email: user.email,
    phone: user.phone,
    status: user.status,
    bookable: user.bookable,
    adminNotes: user.adminNotes,
    jobRoleId: user.jobRole?.id ?? null,
    jobRoleName: user.jobRole?.name ?? null,
    primaryDepartmentId: user.primaryDepartmentId,
    primaryDepartmentName: user.primaryDepartment?.name ?? null,
    additionalDepartmentIds: user.additionalDepartments.map(
      (d) => d.departmentId,
    ),
    managerId: user.managerId,
    managerName: user.manager?.name ?? null,
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    postCount: user._count.posts,
    permissions,
    pendingItems,
  };
}

/** Sincroniza `UserPermissionOverride` a partir do estado DESEJADO completo
 * (Épico 25/27): só cria override onde o desejado diverge do template do
 * cargo — nunca grava "ruído" idêntico ao template (isso é o que faz
 * `hasCustomizations` funcionar como indicador confiável, Épico 29). */
async function syncUserPermissionOverrides(
  userId: number,
  jobRoleId: number | null,
  desired: CreateUserInput["permissions"],
  actorId: number,
  tx: Prisma.TransactionClient,
): Promise<void> {
  if (desired.length === 0) return;

  const [templateGrants, resolvedIds] = await Promise.all([
    jobRoleId
      ? tx.rolePermission.findMany({
          where: { roleId: jobRoleId },
          select: {
            scope: true,
            permission: { select: { resource: true, action: true } },
          },
        })
      : Promise.resolve([]),
    // Cria as linhas de `Permission` que faltarem (mesmo bug do
    // `syncPermissions` de Cargos): sem isso, permissão marcada para o
    // usuário era descartada em silêncio quando o seed não tinha rodado.
    resolvePermissionIds(desired, tx),
  ]);
  const templateByKey = new Map(
    templateGrants.map((g) => [
      permissionKey(g.permission.resource, g.permission.action),
      g.scope,
    ]),
  );
  const permissionIdByKey = new Map(
    Array.from(resolvedIds.entries()).map(([key, id]) => {
      const [resource, action] = key.split(":");
      return [permissionKey(resource, action), id];
    }),
  );

  await tx.userPermissionOverride.deleteMany({ where: { userId } });

  const rows: Prisma.UserPermissionOverrideCreateManyInput[] = [];
  for (const item of desired) {
    const key = permissionKey(item.resource, item.action);
    const permissionId = permissionIdByKey.get(key);
    if (!permissionId) continue;

    const templateScope = templateByKey.get(key);
    const templateGrants2 = templateScope !== undefined;

    if (item.granted && !templateGrants2) {
      rows.push({
        userId,
        permissionId,
        effect: "ALLOW",
        scope: item.scope,
        grantedById: actorId,
      });
    } else if (
      item.granted &&
      templateGrants2 &&
      templateScope !== item.scope
    ) {
      // Mesma permissão, escopo diferente do template — ainda é uma
      // personalização (ex.: cargo dá DEPARTMENT, admin restringe a SELF).
      rows.push({
        userId,
        permissionId,
        effect: "ALLOW",
        scope: item.scope,
        grantedById: actorId,
      });
    } else if (!item.granted && templateGrants2) {
      rows.push({
        userId,
        permissionId,
        effect: "DENY",
        scope: null,
        grantedById: actorId,
      });
    }
    // !item.granted && !templateGrants2 → já é negado por padrão, sem override.
  }

  if (rows.length > 0) {
    await tx.userPermissionOverride.createMany({ data: rows });
  }
}

/**
 * `options.tenantId`: obrigatório para agente de IA — ele nasce vinculado
 * (TenantMembership) ao tenant de quem o criou, porque a chave de API dele
 * só vale dentro desse tenant.
 */
export async function createUser(
  input: CreateUserInput,
  actorId: number,
  options: { tenantId?: string } = {},
): Promise<{ userId: number; tempPassword: string | null }> {
  const isAi = input.kind === "AI";
  if (isAi && !options.tenantId) {
    throw new UserRepositoryError(
      "Não foi possível identificar o workspace (tenant) do agente de IA.",
      400,
    );
  }

  const exists = await prisma.user.findUnique({
    where: { email: input.email.toLowerCase() },
  });
  if (exists)
    throw new UserRepositoryError("Já existe um usuário com este e-mail.", 409);

  const jobRole = input.jobRoleId
    ? await prisma.role.findUnique({ where: { id: input.jobRoleId } })
    : null;
  if (isAi) assertAiAccountRules(input, jobRole?.name ?? null);
  const legacyRole = isAi ? "AUTHOR" : deriveLegacyRole(jobRole?.name ?? null);
  const status = isAi ? aiStatus(input.status) : input.status;
  const permissions = isAi
    ? withoutAiBlockedGrants(input.permissions)
    : input.permissions;

  // IA: hash de um segredo aleatório descartado — ninguém conhece a "senha"
  // (e o login recusa a conta antes de comparar).
  const usesTempPassword = !isAi && !input.password;
  const rawPassword = isAi
    ? crypto.randomBytes(32).toString("base64url")
    : input.password || generateTempPassword();
  if (rawPassword.length < 8) {
    throw new UserRepositoryError(
      "A senha deve ter ao menos 8 caracteres.",
      400,
    );
  }
  const passwordHash = await hashPassword(rawPassword);

  const bookable = isAi
    ? false
    : input.bookable !== undefined
      ? input.bookable
      : jobRole?.name === "Advogado";

  const userId = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        kind: input.kind,
        name: input.name,
        email: input.email.toLowerCase(),
        phone: input.phone ?? null,
        passwordHash,
        role: legacyRole,
        active: status === "ACTIVE",
        status,
        roleId: input.jobRoleId ?? null,
        primaryDepartmentId: input.primaryDepartmentId ?? null,
        managerId: input.managerId ?? null,
        bookable,
        adminNotes: input.adminNotes ?? null,
        mustChangePassword:
          !isAi && (usesTempPassword || input.status === "INVITED"),
      },
      select: { id: true },
    });

    if (isAi) {
      await tx.tenantMembership.create({
        data: { tenantId: options.tenantId!, userId: user.id, role: "member" },
      });
    }

    if (input.additionalDepartmentIds.length > 0) {
      await tx.userDepartment.createMany({
        data: input.additionalDepartmentIds.map((departmentId) => ({
          userId: user.id,
          departmentId,
        })),
      });
    }

    await syncUserPermissionOverrides(
      user.id,
      input.jobRoleId ?? null,
      permissions,
      actorId,
      tx,
    );
    // BUG-022: audit dentro da MESMA transação — antes rodava depois dela
    // fechar; uma falha aqui não deve deixar o usuário criado sem trilha.
    await recordAudit(
      {
        actorId,
        tenantId: options.tenantId ?? null,
        action: "USER_CREATED",
        entityType: "User",
        entityId: user.id,
        changes: {
          kind: input.kind,
          name: input.name,
          email: input.email,
          jobRoleId: input.jobRoleId ?? null,
        },
      },
      tx,
    );
    return user.id;
  });

  return { userId, tempPassword: usesTempPassword ? rawPassword : null };
}

export async function updateUser(
  id: number,
  input: UpdateUserInput,
  actorId: number,
  actorRole: string,
): Promise<void> {
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw new UserRepositoryError("Usuário não encontrado.", 404);

  if (input.email.toLowerCase() !== existing.email) {
    const conflict = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
    });
    if (conflict)
      throw new UserRepositoryError(
        "Já existe um usuário com este e-mail.",
        409,
      );
  }

  const isSelf = actorId === id;
  if (isSelf && input.status !== "ACTIVE") {
    throw new UserRepositoryError(
      "Você não pode desativar/suspender a si mesmo.",
      400,
    );
  }

  const jobRole = input.jobRoleId
    ? await prisma.role.findUnique({ where: { id: input.jobRoleId } })
    : null;
  if (isSelf && jobRole?.name !== "Administrador" && actorRole === "ADMIN") {
    throw new UserRepositoryError(
      "Você não pode rebaixar o seu próprio cargo.",
      400,
    );
  }
  // Tipo da conta nunca muda (não está no schema de edição): vale o do banco.
  const isAi = existing.kind === "AI";
  if (isAi) assertAiAccountRules(input, jobRole?.name ?? null);
  const legacyRole = isAi ? "AUTHOR" : deriveLegacyRole(jobRole?.name ?? null);
  input = isAi
    ? {
        ...input,
        status: aiStatus(input.status),
        bookable: false,
        permissions: withoutAiBlockedGrants(input.permissions),
      }
    : input;

  // Agente de IA nunca é gestor de usuários efetivo (AI_BLOCKED_RESOURCES).
  const wasActiveManager =
    !isAi &&
    existing.status === "ACTIVE" &&
    (await prisma.role.findFirst({
      where: {
        id: existing.roleId ?? -1,
        permissions: {
          some: { permission: { resource: "users", action: "MANAGE" } },
        },
      },
    })) !== null;
  const willBeActiveManager =
    input.status === "ACTIVE" &&
    Boolean(
      jobRole &&
        (await prisma.rolePermission.findFirst({
          where: {
            roleId: jobRole.id,
            permission: { resource: "users", action: "MANAGE" },
          },
        })),
    );
  if (wasActiveManager && !willBeActiveManager) {
    const { countActiveUsersManagers } = await import(
      "@/lib/permissions/repository"
    );
    const remaining = await countActiveUsersManagers(id);
    if (remaining < 1) {
      throw new UserRepositoryError(
        "Não é possível remover o último usuário com permissão de gerenciar usuários.",
        400,
      );
    }
  }

  const passwordChanged = Boolean(input.password && input.password.length > 0);
  if (passwordChanged && input.password!.length < 8) {
    throw new UserRepositoryError(
      "A nova senha deve ter ao menos 8 caracteres.",
      400,
    );
  }

  const statusChanged = existing.status !== input.status;

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: {
        name: input.name,
        email: input.email.toLowerCase(),
        phone: input.phone ?? null,
        role: legacyRole,
        active: input.status === "ACTIVE",
        status: input.status,
        roleId: input.jobRoleId ?? null,
        primaryDepartmentId: input.primaryDepartmentId ?? null,
        managerId: input.managerId ?? null,
        bookable: input.bookable ?? existing.bookable,
        adminNotes: input.adminNotes ?? null,
        ...(passwordChanged
          ? { passwordHash: await hashPassword(input.password!) }
          : {}),
        // Suspender/desativar revoga sessões abertas imediatamente (Épico 04).
        ...(statusChanged && input.status !== "ACTIVE"
          ? { sessionsInvalidatedAt: new Date() }
          : {}),
      },
    });

    await tx.userDepartment.deleteMany({ where: { userId: id } });
    if (input.additionalDepartmentIds.length > 0) {
      await tx.userDepartment.createMany({
        data: input.additionalDepartmentIds.map((departmentId) => ({
          userId: id,
          departmentId,
        })),
      });
    }

    await syncUserPermissionOverrides(
      id,
      input.jobRoleId ?? null,
      input.permissions,
      actorId,
      tx,
    );
    // BUG-022: audit dentro da MESMA transação (antes rodava depois dela).
    await recordAudit(
      {
        actorId,
        action: statusChanged ? "USER_STATUS_CHANGED" : "USER_UPDATED",
        entityType: "User",
        entityId: id,
        changes: {
          before: {
            role: existing.role,
            status: existing.status,
            roleId: existing.roleId,
          },
          after: {
            role: legacyRole,
            status: input.status,
            roleId: input.jobRoleId ?? null,
          },
        },
      },
      tx,
    );
  });
}

/** Senha e sessões são de pessoa: para agente de IA, o equivalente é gerar
 * ou revogar as chaves de API dele. */
async function assertHumanAccount(id: number): Promise<void> {
  const target = await prisma.user.findUnique({
    where: { id },
    select: { kind: true },
  });
  if (!target) throw new UserRepositoryError("Usuário não encontrado.", 404);
  if (target.kind === "AI") {
    throw new UserRepositoryError(
      "Agente de IA não tem senha nem sessão — gerencie as chaves de API dele.",
      400,
    );
  }
}

export async function resetUserPassword(
  id: number,
  actorId: number,
): Promise<string> {
  await assertHumanAccount(id);
  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);
  // BUG-022: update + audit na mesma transação.
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: {
        passwordHash,
        mustChangePassword: true,
        sessionsInvalidatedAt: new Date(),
      },
    });
    await recordAudit(
      { actorId, action: "PASSWORD_RESET", entityType: "User", entityId: id },
      tx,
    );
  });
  return tempPassword;
}

/**
 * Troca de senha pelo PRÓPRIO usuário (BUG-009) — sempre exige a senha
 * atual (mesmo quando é a temporária gerada por convite/reset), nunca
 * confia só na sessão. Ao concluir, limpa `mustChangePassword` (a flag só
 * era gravada; nada a consumia até este endpoint existir) e revoga
 * sessões antigas — a rota reemite o cookie do dispositivo atual por
 * cima, para não derrubar quem acabou de trocar.
 */
export async function changeOwnPassword(
  userId: number,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });
  if (!user) throw new UserRepositoryError("Usuário não encontrado.", 404);

  const ok = await verifyPassword(currentPassword, user.passwordHash);
  if (!ok) throw new UserRepositoryError("Senha atual incorreta.", 401);

  if (newPassword.length < 8) {
    throw new UserRepositoryError(
      "A nova senha deve ter ao menos 8 caracteres.",
      400,
    );
  }

  const passwordHash = await hashPassword(newPassword);
  // BUG-022: update + audit na mesma transação.
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        mustChangePassword: false,
        sessionsInvalidatedAt: new Date(),
      },
    });
    await recordAudit(
      {
        actorId: userId,
        action: "PASSWORD_CHANGED_SELF",
        entityType: "User",
        entityId: userId,
      },
      tx,
    );
  });
}

export async function revokeUserSessions(
  id: number,
  actorId: number,
): Promise<void> {
  await assertHumanAccount(id);
  // BUG-022: update + audit na mesma transação.
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: { sessionsInvalidatedAt: new Date() },
    });
    await recordAudit(
      { actorId, action: "SESSIONS_REVOKED", entityType: "User", entityId: id },
      tx,
    );
  });
}

/** Conteúdo que o Postgres apagaria em CASCATA junto com o usuário —
 * `Post.author` e `LeadNote.author` são `onDelete: Cascade` no schema. Só
 * esses dois; o resto das relações é `SetNull` e sobrevive. */
export interface CascadeContentSummary {
  posts: number;
  leadNotes: number;
}

/** Erro específico de "tem conteúdo que seria apagado junto" — carrega as
 * contagens para a UI oferecer a transferência ao invés de só barrar. */
async function assertNoCaseAssignments(
  db: Pick<Prisma.TransactionClient, "caseAssignment">,
  userId: number,
): Promise<void> {
  const count = await db.caseAssignment.count({ where: { userId } });
  if (count > 0) {
    throw new UserRepositoryError(
      "Este usuário já foi responsável (titular, processual ou executor) em casos jurídicos — esse histórico não pode ser apagado. Desative o usuário em vez de excluí-lo.",
      409,
    );
  }
}

export class UserHasContentError extends UserRepositoryError {
  constructor(public content: CascadeContentSummary) {
    super(
      "Este usuário tem conteúdo que seria apagado junto. Escolha para quem transferir antes de excluir.",
      409,
    );
  }
}

/** Artigos + anotações de CRM de um usuário (o que morre em cascata). */
export async function getCascadeContentSummary(
  userId: number,
): Promise<CascadeContentSummary> {
  const [posts, leadNotes] = await Promise.all([
    prisma.post.count({ where: { authorId: userId } }),
    prisma.leadNote.count({ where: { authorId: userId } }),
  ]);
  return { posts, leadNotes };
}

/**
 * Exclusão FÍSICA de um usuário. Diferente de desativar (`status`), aqui a
 * linha some do banco de vez — irreversível.
 *
 * Guardas obrigatórias, na ordem em que barram:
 *  1. Não pode excluir a si mesmo (mesmo motivo de não poder se desativar).
 *  2. Não pode excluir o último com `users:manage` ativo — deixaria o sistema
 *     sem ninguém capaz de administrar usuários/cargos.
 *  3. Artigos do blog e anotações de CRM são `onDelete: Cascade` no schema,
 *     ou seja, sumiriam junto silenciosamente. Quando existem, é obrigatório
 *     informar `transferContentToUserId` — a transferência e o delete rodam
 *     na MESMA transação, então ou os dois acontecem ou nenhum (nunca sobra
 *     conteúdo órfão nem some artigo por engano). Sem o destino informado,
 *     lança `UserHasContentError` com as contagens, para a UI perguntar.
 *
 * O resto das relações do usuário é `onDelete: SetNull` (processos, ações,
 * acordos, prazos, audiências, auditoria...): os registros SOBREVIVEM e só
 * ficam sem responsável. Por isso as pendências não bloqueiam a exclusão —
 * mas a UI mostra a contagem no aviso de confirmação, e a tela de
 * "Transferir responsabilidades" continua sendo o caminho recomendado antes
 * de excluir.
 */
export async function deleteUser(
  id: number,
  actorId: number,
  transferContentToUserId?: number,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      roleId: true,
    },
  });
  if (!user) throw new UserRepositoryError("Usuário não encontrado.", 404);

  if (id === actorId) {
    throw new UserRepositoryError("Você não pode excluir a si mesmo.", 400);
  }

  const wasActiveManager =
    user.status === "ACTIVE" &&
    (await prisma.role.findFirst({
      where: {
        id: user.roleId ?? -1,
        permissions: {
          some: { permission: { resource: "users", action: "MANAGE" } },
        },
      },
    })) !== null;
  if (wasActiveManager) {
    const { countActiveUsersManagers } = await import(
      "@/lib/permissions/repository"
    );
    if ((await countActiveUsersManagers(id)) < 1) {
      throw new UserRepositoryError(
        "Não é possível excluir o último usuário com permissão de gerenciar usuários.",
        400,
      );
    }
  }

  // Workflow jurídico: CaseAssignment.userId é RESTRICT de propósito — o
  // histórico de responsáveis dos casos nunca é apagado. Quem já foi
  // TITULAR/PROCESSUAL/EXECUTOR (vigente ou não) só pode ser desativado.
  // Checado antes (mensagem clara) e de novo na transação (corrida).
  await assertNoCaseAssignments(prisma, id);

  const content = await getCascadeContentSummary(id);
  const hasContent = content.posts + content.leadNotes > 0;

  if (hasContent && !transferContentToUserId) {
    throw new UserHasContentError(content);
  }

  if (transferContentToUserId) {
    if (transferContentToUserId === id) {
      throw new UserRepositoryError(
        "Escolha um usuário diferente para receber o conteúdo.",
        400,
      );
    }
    const target = await prisma.user.findUnique({
      where: { id: transferContentToUserId },
      select: { id: true, status: true },
    });
    if (!target || target.status !== "ACTIVE") {
      throw new UserRepositoryError(
        "O usuário que vai receber o conteúdo precisa estar ativo.",
        400,
      );
    }
  }

  // BUG-022: auditoria estava sendo gravada ANTES da transação de exclusão —
  // se a transação falhasse depois, sobrava um log dizendo "usuário
  // excluído" para um usuário que continuava existindo (audit fantasma).
  // `user.name`/`user.email` já foram lidos em memória acima, então mover a
  // auditoria para DENTRO da transação (depois do delete) não perde nenhum
  // dado — só passa a exigir que o delete tenha realmente acontecido antes
  // de registrar que aconteceu.
  await prisma.$transaction(async (tx) => {
    await assertNoCaseAssignments(tx, id);
    if (transferContentToUserId && hasContent) {
      await tx.post.updateMany({
        where: { authorId: id },
        data: { authorId: transferContentToUserId },
      });
      await tx.leadNote.updateMany({
        where: { authorId: id },
        data: { authorId: transferContentToUserId },
      });
    }
    await tx.user.delete({ where: { id } });
    await recordAudit(
      {
        actorId,
        action: "USER_DELETED",
        entityType: "User",
        entityId: id,
        changes: {
          name: user.name,
          email: user.email,
          status: user.status,
          transferredContentTo: transferContentToUserId ?? null,
          transferredPosts: content.posts,
          transferredLeadNotes: content.leadNotes,
        },
      },
      tx,
    );
  });
}

const TRANSFERABLE: Record<
  | "actions"
  | "processes"
  | "deadlines"
  | "hearings"
  | "agreements"
  | "attendances",
  {
    model:
      | "legalAction"
      | "process"
      | "deadline"
      | "hearing"
      | "agreement"
      | "attendance";
    field: string;
  }
> = {
  actions: { model: "legalAction", field: "responsibleId" },
  processes: { model: "process", field: "responsibleLawyerId" },
  deadlines: { model: "deadline", field: "responsibleId" },
  hearings: { model: "hearing", field: "responsibleId" },
  agreements: { model: "agreement", field: "responsibleId" },
  attendances: { model: "attendance", field: "createdById" },
};

/**
 * Filtro extra por item. `actions`: só ações AVULSAS — tarefa do workflow
 * (workflowInstanceId preenchido) segue o CaseAssignment do caso, e
 * transferir caso é operação própria da camada de casos (não mexe em
 * CaseAssignment aqui).
 */
const TRANSFER_EXTRA_WHERE: Partial<
  Record<keyof typeof TRANSFERABLE, Record<string, unknown>>
> = {
  actions: { workflowInstanceId: null },
};

/** Transferência de responsabilidade (Épico 37/38) — transacional. */
export async function transferResponsibilities(
  fromUserId: number,
  toUserId: number,
  items: Array<keyof typeof TRANSFERABLE>,
  actorId: number,
): Promise<Record<string, number>> {
  if (fromUserId === toUserId) {
    throw new UserRepositoryError(
      "Escolha um usuário diferente para transferir.",
      400,
    );
  }
  const target = await prisma.user.findUnique({ where: { id: toUserId } });
  if (!target || target.status !== "ACTIVE") {
    throw new UserRepositoryError(
      "O usuário de destino precisa estar ativo.",
      400,
    );
  }

  const result: Record<string, number> = {};
  await prisma.$transaction(async (tx) => {
    for (const item of items) {
      const { model, field } = TRANSFERABLE[item];
      const updateResult = await (
        tx[model] as unknown as {
          updateMany: (args: {
            where: Record<string, unknown>;
            data: Record<string, unknown>;
          }) => Promise<{ count: number }>;
        }
      ).updateMany({
        where: { [field]: fromUserId, ...TRANSFER_EXTRA_WHERE[item] },
        data: { [field]: toUserId },
      });
      result[item] = updateResult.count;
    }
    // BUG-022: audit dentro da MESMA transação (antes rodava depois dela).
    await recordAudit(
      {
        actorId,
        action: "RESPONSIBILITIES_TRANSFERRED",
        entityType: "User",
        entityId: fromUserId,
        changes: { toUserId, items, result },
      },
      tx,
    );
  });

  return result;
}
