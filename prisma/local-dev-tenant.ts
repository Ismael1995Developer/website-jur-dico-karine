/**
 * COMPATIBILIDADE LEGADA — só para o banco LOCAL de desenvolvimento.
 *
 * O Sistema Karine não é multi-tenant, mas o código herdado do LegisPro
 * ainda resolve o "workspace" pelo tenant "karine" (TenantMembership) e
 * filtra as listagens por `tenantId`. Sem isso o painel local responde 403
 * ("Usuário sem nenhum workspace (tenant) ativo"). Esta rotina deixa o
 * banco local no mesmo estado que o backfill aprovado da Fase 1.1
 * (scripts/legispro-migration/backfill-karine-tenant.ts) — que é travado
 * para o banco paralelo — sem criar nenhuma estrutura nova:
 *
 *   1. Tenant "karine" (ACTIVE) + TenantUnit principal;
 *   2. TenantMembership ativa para quem pode usar o painel (status ACTIVE
 *      ou INVITED — os mesmos que o login aceita);
 *   3. linhas legadas com `tenantId` NULL passam a "karine" (senão continuam
 *      invisíveis para listagens e lookups que filtram pelo tenant).
 *
 * Idempotente: rodar de novo não duplica nada nem sobrescreve tenantId já
 * preenchido. NUNCA mexe em usuário/senha. Tudo numa transação.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PrismaClient } from "@prisma/client";

// Trava de ambiente (agora compartilhada com a publicação de workflow).
export {
  LocalDevGuardError,
  assertLocalDevDatabaseUrl,
} from "./local-dev-guard";

export const LOCAL_KARINE_TENANT = {
  id: "karine",
  slug: "karine",
  name: "Karine Paulino Advocacia",
} as const;

/** Models com `tenantId String?` num texto de schema Prisma. */
export function modelsWithOptionalTenantId(schema: string): string[] {
  const models: string[] = [];
  for (const match of schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
    if (/^\s*tenantId\s+String\?(\s|$)/m.test(match[2])) models.push(match[1]);
  }
  return models;
}

/** Models legados com `tenantId` opcional — derivado do schema (hoje os
 * mesmos 25 do backfill da Fase 1.1), para a lista nunca ficar defasada.
 * Lido do schema.prisma: desde o Prisma 7 o DMMF de runtime não traz mais
 * `isRequired`, e o filtro antigo passava a incluir todo model com tenantId. */
export const LEGACY_TENANT_MODELS: string[] = modelsWithOptionalTenantId(
  readFileSync(join(__dirname, "schema.prisma"), "utf8"),
);

/** Quem o login aceita (src/app/api/auth/login/route.ts). */
const PANEL_USER_STATUSES = ["ACTIVE", "INVITED"];

export interface LocalTenantReport {
  tenantId: string;
  unitCreated: boolean;
  membershipsCreated: number;
  membershipsReactivated: number;
  /** Linhas com tenantId NULL que passaram a "karine", por model. */
  backfilled: Record<string, number>;
}

type TenantBackfillDelegate = {
  updateMany(args: {
    where: { tenantId: null };
    data: { tenantId: string };
  }): Promise<{ count: number }>;
};

export async function ensureLocalKarineTenant(
  prisma: PrismaClient,
): Promise<LocalTenantReport> {
  const { id, slug, name } = LOCAL_KARINE_TENANT;

  return prisma.$transaction(
    async (tx) => {
      await tx.tenant.upsert({
        where: { id },
        create: { id, slug, name, status: "ACTIVE" },
        update: { status: "ACTIVE" },
      });

      const unit = await tx.tenantUnit.findFirst({
        where: { tenantId: id, isPrimary: true },
        select: { id: true },
      });
      if (!unit) {
        await tx.tenantUnit.create({
          data: { tenantId: id, name, isPrimary: true, active: true },
        });
      }

      const users = await tx.user.findMany({
        where: { status: { in: PANEL_USER_STATUSES } },
        select: {
          id: true,
          role: true,
          tenantMemberships: {
            where: { tenantId: id },
            select: { id: true, active: true },
          },
        },
      });
      let membershipsCreated = 0;
      let membershipsReactivated = 0;
      for (const user of users) {
        const [membership] = user.tenantMemberships;
        if (!membership) {
          await tx.tenantMembership.create({
            data: {
              tenantId: id,
              userId: user.id,
              // Mesmo critério do backfill da Fase 1.1.
              role: user.role === "ADMIN" ? "owner" : "member",
              active: true,
            },
          });
          membershipsCreated++;
        } else if (!membership.active) {
          await tx.tenantMembership.update({
            where: { id: membership.id },
            data: { active: true },
          });
          membershipsReactivated++;
        }
      }

      const delegates = tx as unknown as Record<string, TenantBackfillDelegate>;
      const backfilled: Record<string, number> = {};
      for (const model of LEGACY_TENANT_MODELS) {
        const delegate = model.charAt(0).toLowerCase() + model.slice(1);
        const { count } = await delegates[delegate].updateMany({
          where: { tenantId: null },
          data: { tenantId: id },
        });
        if (count > 0) backfilled[model] = count;
      }

      return {
        tenantId: id,
        unitCreated: !unit,
        membershipsCreated,
        membershipsReactivated,
        backfilled,
      };
    },
    { timeout: 60_000 },
  );
}
