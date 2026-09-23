/**
 * Núcleo do seed de RBAC — as mesmas funções usadas pelo CLI
 * (`npm run db:seed-rbac`, ver `seed-rbac.ts`) e pelo seed do usuário master
 * local (`seed-master.ts`), que precisa do cargo "Administrador" existindo
 * antes de associá-lo ao usuário.
 *
 * Extraído para cá justamente para NÃO existirem duas implementações da
 * mesma regra de cargos/permissões. Comportamento idêntico ao de antes — só
 * mudou o arquivo onde as funções moram.
 */
import type { PrismaClient } from "@prisma/client";
import { allPermissionPairs } from "../src/lib/permissions/catalog";
import { ROLE_TEMPLATES } from "../src/lib/permissions/role-templates";

/** Nome do cargo com acesso total — semeado por `seedRoles` com TODAS as
 * permissões do catálogo, escopo ALL. Não é um cargo especial no código:
 * é um preset normal de `role-templates.ts`. */
export const ADMIN_ROLE_NAME = "Administrador";

const INITIAL_DEPARTMENTS = [
  { name: "Advocacia", code: "ADVOCACIA" },
  { name: "Financeiro", code: "FINANCEIRO" },
  { name: "Comercial", code: "COMERCIAL" },
  { name: "Administrativo", code: "ADMINISTRATIVO" },
  { name: "Atendimento", code: "ATENDIMENTO" },
];

export async function seedPermissions(prisma: PrismaClient): Promise<void> {
  const pairs = allPermissionPairs();
  for (const { resource, action } of pairs) {
    await prisma.permission.upsert({
      where: { resource_action: { resource, action } },
      update: {},
      create: { resource, action },
    });
  }
  console.log(`✅ Permissões: ${pairs.length} semeadas/confirmadas.`);
}

export async function seedRoles(prisma: PrismaClient): Promise<void> {
  const allPermissions = await prisma.permission.findMany();
  const permissionIdByKey = new Map(
    allPermissions.map((p) => [`${p.resource}:${p.action}`, p.id]),
  );

  for (const template of ROLE_TEMPLATES) {
    // `Role.name` era `@unique` sozinho — virou composto com `tenantId`
    // (LegisPro Fase 1.1: cada tenant terá seus próprios cargos). Os
    // presets seguem semeados com `tenantId: null` — nenhum tenant real
    // existe ainda em produção/dev normal, então `findFirst` sem tenantId
    // continua encontrando o cargo global de sempre.
    const existing = await prisma.role.findFirst({
      where: { name: template.name },
    });
    if (existing) {
      console.log(
        `↷ Cargo "${template.name}" já existe (id ${existing.id}) — preservado sem alterações.`,
      );
      continue;
    }

    const role = await prisma.role.create({
      data: {
        name: template.name,
        description: template.description,
        isSystem: true,
      },
    });

    // Administrador: acesso total — todas as permissões, escopo ALL.
    const grants =
      template.name === ADMIN_ROLE_NAME
        ? allPermissionPairs().map((p) => ({
            resource: p.resource,
            actions: [p.action],
            scope: "ALL" as const,
          }))
        : template.grants;

    for (const grant of grants) {
      for (const action of grant.actions) {
        const permissionId = permissionIdByKey.get(
          `${grant.resource}:${action}`,
        );
        if (!permissionId) continue;
        await prisma.rolePermission.create({
          data: {
            roleId: role.id,
            permissionId,
            scope: grant.scope ?? "ALL",
          },
        });
      }
    }
    console.log(
      `✅ Cargo "${template.name}" criado (id ${role.id}) com permissões padrão.`,
    );
  }
}

export async function seedDepartments(prisma: PrismaClient): Promise<void> {
  // `code`/`name` eram `@unique` sozinhos — mesma mudança do Role acima
  // (viram compostos com `tenantId`), por isso `findFirst`+`create` em vez
  // de `upsert` (que precisaria da chave composta completa).
  for (const dept of INITIAL_DEPARTMENTS) {
    const existing = await prisma.department.findFirst({
      where: { code: dept.code },
    });
    if (!existing) {
      await prisma.department.create({ data: dept });
    }
  }
  console.log(
    `✅ Departamentos: ${INITIAL_DEPARTMENTS.length} semeados/confirmados.`,
  );
}

/** Preenche roleId/status dos usuários existentes a partir do role/active
 * legados — nunca altera role/active em si (ver auth.ts sobre a sincronia). */
export async function backfillExistingUsers(
  prisma: PrismaClient,
): Promise<void> {
  const roles = await prisma.role.findMany({
    where: { isSystem: true },
    select: { id: true, name: true },
  });
  const roleIdByName = new Map(roles.map((r) => [r.name, r.id]));

  const adminRoleId = roleIdByName.get(ADMIN_ROLE_NAME);
  const lawyerRoleId = roleIdByName.get("Advogado");
  const authorBackfillRoleId = roleIdByName.get("Editor do Blog");

  const users = await prisma.user.findMany({
    where: { roleId: null },
    select: { id: true, role: true, active: true },
  });

  let updated = 0;
  for (const user of users) {
    const roleId =
      user.role === "ADMIN"
        ? adminRoleId
        : user.role === "LAWYER"
          ? lawyerRoleId
          : authorBackfillRoleId;
    if (!roleId) continue;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        roleId,
        status: user.active ? "ACTIVE" : "INACTIVE",
      },
    });
    updated++;
  }
  console.log(
    `✅ Backfill: ${updated} usuário(s) existente(s) associados a um cargo.`,
  );
}

/** Permissões + cargos + departamentos + backfill, na ordem correta. */
export async function seedRbac(prisma: PrismaClient): Promise<void> {
  await seedPermissions(prisma);
  await seedRoles(prisma);
  await seedDepartments(prisma);
  await backfillExistingUsers(prisma);
}
