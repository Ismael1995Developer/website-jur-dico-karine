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
import { Prisma, type PrismaClient } from "@prisma/client";

export const LOCAL_KARINE_TENANT = {
  id: "karine",
  slug: "karine",
  name: "Karine Paulino Advocacia",
} as const;

/** Mesmos hosts aceitos por prisma/seed-master.ts. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "host.docker.internal"]);
/** docker-compose.dev.yml cria `karine_dev`; bancos descartáveis de teste
 * terminam em `_test`. Barra, por exemplo, um túnel SSH para produção
 * exposto em localhost. */
const DEV_DATABASE_NAME = /(^|_)(dev|test)$/i;

export class LocalDevGuardError extends Error {}

/**
 * Trava obrigatória — roda ANTES de qualquer conexão. Recusa se:
 * NODE_ENV=production; DATABASE_URL ausente/inválida ou não-PostgreSQL;
 * host não local; ou nome do banco que não termine em `_dev`/`_test`.
 * Sem "força" por variável de ambiente, de propósito (mesma política do
 * seed-master). Devolve a URL validada para o chamador conectar NELA.
 */
export function assertLocalDevDatabaseUrl(
  env: { NODE_ENV?: string; DATABASE_URL?: string } = process.env,
): string {
  const refuse = (reason: string) =>
    new LocalDevGuardError(`[local-tenant] Recusado: ${reason}`);

  if (env.NODE_ENV === "production") {
    throw refuse("NODE_ENV=production — rotina exclusiva do ambiente local.");
  }
  const url = env.DATABASE_URL ?? "";
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw refuse("DATABASE_URL ausente ou inválida.");
  }
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw refuse(`DATABASE_URL não é PostgreSQL (${parsed.protocol}).`);
  }
  if (!LOCAL_HOSTS.has(parsed.hostname)) {
    throw refuse(
      `DATABASE_URL aponta para "${parsed.hostname}", que não é um host local.`,
    );
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!DEV_DATABASE_NAME.test(database)) {
    throw refuse(
      `banco "${database}" não parece de desenvolvimento (esperado *_dev ou *_test).`,
    );
  }
  return url;
}

/** Models legados com `tenantId` opcional — derivado do schema (hoje os
 * mesmos 25 do backfill da Fase 1.1), para a lista nunca ficar defasada. */
export const LEGACY_TENANT_MODELS: string[] = Prisma.dmmf.datamodel.models
  .filter((model) =>
    model.fields.some(
      (field) => field.name === "tenantId" && !field.isRequired,
    ),
  )
  .map((model) => model.name);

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
