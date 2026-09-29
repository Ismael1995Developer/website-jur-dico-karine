/**
 * Garante o tenant legado "karine" no banco LOCAL (ver local-dev-tenant.ts):
 * Tenant + TenantUnit + TenantMembership + tenantId das linhas legadas.
 * Compatibilidade local apenas — não é arquitetura de tenant.
 *
 * Executado por: `npm run db:seed-local-tenant` (também no fim de
 * `npm run dev:setup`) ou `make seed-local-tenant`. Recusa rodar fora do
 * banco local de desenvolvimento ANTES de abrir qualquer conexão.
 */
import { PrismaClient } from "@prisma/client";
import {
  assertLocalDevDatabaseUrl,
  ensureLocalKarineTenant,
} from "./local-dev-tenant";

async function main(): Promise<void> {
  // Valida e conecta na MESMA URL — nunca em outra lida depois.
  const url = assertLocalDevDatabaseUrl();
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    const report = await ensureLocalKarineTenant(prisma);
    console.log(`✅ Tenant legado local pronto: ${report.tenantId}`);
    console.log(
      `   Unidade principal: ${report.unitCreated ? "criada" : "já existia"}`,
    );
    console.log(
      `   Memberships: ${report.membershipsCreated} criada(s), ${report.membershipsReactivated} reativada(s)`,
    );
    const backfilled = Object.entries(report.backfilled);
    console.log(
      backfilled.length
        ? `   tenantId preenchido: ${backfilled.map(([model, n]) => `${model}=${n}`).join(", ")}`
        : "   Nenhuma linha legada com tenantId nulo.",
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
