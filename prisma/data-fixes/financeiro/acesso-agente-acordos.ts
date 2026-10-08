/**
 * Item 11 — por que a chave do agente recebe 403 em alguns acordos.
 *
 * Como a API decide (GET /api/painel/acordos/[id]):
 * 1. a chave resolve o usuário AI e o tenant DA CHAVE (membership ativa);
 * 2. `agreements:VIEW` vem do cargo do agente e/ou de override individual;
 * 3. o acordo é buscado no tenant da chave — de outro tenant (ou com
 *    `tenantId` nulo, sem backfill) é 404, nunca 403;
 * 4. 403 = escopo: `isOwnerInScope(scope, Agreement.responsibleId)`. Com
 *    escopo SELF/ASSIGNED só passa acordo cujo responsável é o próprio
 *    agente; com DEPARTMENT, responsável do mesmo departamento. Acordo SEM
 *    responsável nunca passa fora do escopo ALL.
 * Não existe "flag" de sigilo no acordo; o segredo de justiça do processo é
 * listado só para conferência (a rota de acordos não o consulta).
 *
 * Dry-run (diagnóstico, padrão):
 *   npx tsx prisma/data-fixes/financeiro/acesso-agente-acordos.ts --tenant=<id>
 *     [--clientes="Rossoni,Fernanda,Maria Gabriela,Joel,Maicon,Ryan,Indara"]
 *
 * Aplicar — concede SÓ leitura (`agreements:VIEW`, escopo ALL) ao agente,
 * por override individual. Escrita (EDIT/CREATE/DELETE) não é tocada:
 *   ... --apply --agentes=<userIds>
 */

import { computeEffectivePermissions } from "@/lib/permissions/engine";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import type { PermissionScope } from "@/lib/permissions/catalog";
import { dataFixAudit, prisma, requireIds, runScript } from "./_shared";

const SCRIPT = "acesso-agente-acordos";
const DEFAULT_CLIENTS = [
  "Rossoni",
  "Fernanda",
  "Maria Gabriela",
  "Joel",
  "Maicon",
  "Ryan",
  "Indara",
];

async function departmentPeers(userId: number): Promise<number[]> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      primaryDepartmentId: true,
      additionalDepartments: { select: { departmentId: true } },
    },
  });
  const departments = [
    ...(user?.primaryDepartmentId ? [user.primaryDepartmentId] : []),
    ...(user?.additionalDepartments.map((d) => d.departmentId) ?? []),
  ];
  if (departments.length === 0) return [userId];
  const peers = await prisma.user.findMany({
    where: {
      OR: [
        { primaryDepartmentId: { in: departments } },
        {
          additionalDepartments: {
            some: { departmentId: { in: departments } },
          },
        },
      ],
    },
    select: { id: true },
  });
  return peers.map((peer) => peer.id);
}

runScript("Acesso da chave de agente aos acordos", async (args) => {
  if (!args.tenantId)
    throw new Error("Informe --tenant=<id> (o tenant da chave).");
  const tenantId = args.tenantId;

  const agents = await prisma.user.findMany({
    where: { kind: "AI", apiKeys: { some: { tenantId } } },
    select: {
      id: true,
      name: true,
      status: true,
      primaryDepartmentId: true,
      jobRole: {
        select: {
          name: true,
          isActive: true,
          permissions: {
            select: {
              scope: true,
              permission: { select: { resource: true, action: true } },
            },
          },
        },
      },
      permissionOverrides: {
        select: {
          id: true,
          effect: true,
          scope: true,
          permission: { select: { resource: true, action: true } },
        },
      },
      apiKeys: {
        where: { tenantId },
        select: {
          prefix: true,
          revokedAt: true,
          expiresAt: true,
          lastUsedAt: true,
        },
      },
      tenantMemberships: { where: { tenantId }, select: { active: true } },
    },
  });
  if (agents.length === 0) {
    console.log("Nenhum usuário AI com chave neste tenant.");
    return;
  }

  const clientNames = (args.get("clientes")?.split(",") ?? DEFAULT_CLIENTS)
    .map((name) => name.trim())
    .filter(Boolean);
  const agreements = await prisma.agreement.findMany({
    where: {
      OR: clientNames.map((name) => ({
        client: { name: { contains: name, mode: "insensitive" as const } },
      })),
    },
    select: {
      id: true,
      agreementNumber: true,
      tenantId: true,
      responsibleId: true,
      responsible: { select: { name: true } },
      client: { select: { name: true } },
      process: { select: { segredoJustica: true } },
    },
    orderBy: { id: "asc" },
  });

  for (const agent of agents) {
    console.log(`\nAgente #${agent.id} ${agent.name} (${agent.status})`);
    console.log(
      `  membership no tenant: ${agent.tenantMemberships[0]?.active ? "ativa" : "AUSENTE/inativa"}`,
    );
    for (const key of agent.apiKeys)
      console.log(
        `  chave ${key.prefix}… ${key.revokedAt ? "REVOGADA" : "ativa"}${key.expiresAt ? ` expira ${key.expiresAt.toISOString().slice(0, 10)}` : ""}`,
      );
    const roleGrants = agent.jobRole?.isActive
      ? agent.jobRole.permissions.map((grant) => ({
          resource: grant.permission.resource,
          action: grant.permission.action,
          scope: grant.scope,
        }))
      : [];
    const overrides = agent.permissionOverrides.map((override) => ({
      resource: override.permission.resource,
      action: override.permission.action,
      effect: override.effect as "ALLOW" | "DENY",
      scope: override.scope,
    }));
    const effective = computeEffectivePermissions(roleGrants, overrides);
    const view = effective.get("agreements:VIEW") ?? null;
    console.log(
      `  cargo: ${agent.jobRole ? `${agent.jobRole.name}${agent.jobRole.isActive ? "" : " (INATIVO)"}` : "nenhum"}`,
    );
    for (const action of ["VIEW", "EDIT", "CREATE", "DELETE"]) {
      const grant = effective.get(`agreements:${action}`);
      console.log(
        `  agreements:${action} → ${grant ? `${grant.scope}${grant.isOverride ? " (override)" : " (cargo)"}` : "negado"}`,
      );
    }
    if (!view) {
      console.log("  Sem agreements:VIEW — o 403 seria em TODOS os acordos.");
      continue;
    }

    const scope = view.scope as PermissionScope;
    const peers = scope === "DEPARTMENT" ? await departmentPeers(agent.id) : [];
    console.log(`\n  Acordos dos clientes ${clientNames.join(", ")}:`);
    for (const agreement of agreements) {
      const reason =
        agreement.tenantId !== tenantId
          ? `404 — espaço: tenant ${agreement.tenantId ?? "NULO (sem backfill)"}`
          : isOwnerInScope(scope, agreement.responsibleId, {
                userId: agent.id,
                departmentPeerIds: peers,
              })
            ? "200 — permitido"
            : `403 — dono: escopo ${scope} e responsável ${agreement.responsible?.name ?? "NENHUM"}`;
      console.log(
        `   #${agreement.id} ${agreement.agreementNumber} ${agreement.client.name}: ${reason}${agreement.process?.segredoJustica ? " [processo em segredo de justiça]" : ""}`,
      );
    }
  }

  if (!args.apply) return;
  const permission = await prisma.permission.findUnique({
    where: { resource_action: { resource: "agreements", action: "VIEW" } },
    select: { id: true },
  });
  if (!permission)
    throw new Error(
      "Permissão agreements:VIEW não existe no catálogo do banco.",
    );

  for (const userId of requireIds(args, "agentes")) {
    const agent = agents.find((item) => item.id === userId);
    if (!agent)
      throw new Error(`Usuário ${userId} não é agente com chave neste tenant.`);
    const existing = agent.permissionOverrides.find(
      (override) =>
        override.permission.resource === "agreements" &&
        override.permission.action === "VIEW",
    );
    await prisma.$transaction(async (tx) => {
      await tx.userPermissionOverride.upsert({
        where: { userId_permissionId: { userId, permissionId: permission.id } },
        create: {
          userId,
          permissionId: permission.id,
          effect: "ALLOW",
          scope: "ALL",
          reason:
            "Item 11: leitura de todos os acordos do tenant pela chave de agente",
        },
        update: { effect: "ALLOW", scope: "ALL" },
      });
      await dataFixAudit(tx, {
        tenantId,
        entityType: "UserPermissionOverride",
        entityId: `${userId}:agreements:VIEW`,
        script: SCRIPT,
        before: existing
          ? { effect: existing.effect, scope: existing.scope }
          : { override: null },
        after: { effect: "ALLOW", scope: "ALL" },
      });
    });
    console.log(
      `OK: agente ${userId} lê todos os acordos do tenant (escrita inalterada).`,
    );
  }
});
