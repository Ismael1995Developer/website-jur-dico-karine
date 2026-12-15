/**
 * Fase 1.1 — LegisPro. Backfill do tenant piloto (Karine Paulino Advocacia).
 *
 * IDEMPOTENTE por construção: cada passo usa `upsert`/`updateMany({where:
 * {tenantId: null}})` — rodar 2x não duplica nem sobrescreve nada que já
 * tenha um tenantId. Não tenta "adivinhar" responsibleLawyerId de Client/
 * Attendance para registros antigos (fica null, conforme
 * docs/legispro/MIGRACAO_KARINE.md — "não inventar responsável").
 *
 * NUNCA rodar contra produção nesta fase. Uso pretendido: só contra o banco
 * paralelo (DATABASE_URL apontando para legispro_paralelo), para provar que
 * o backfill funciona antes de qualquer decisão sobre produção.
 *
 *   DATABASE_URL="postgresql://legispro:legispro_paralelo_pw@localhost:5434/legispro_paralelo?schema=public" \
 *     npx tsx scripts/legispro-migration/backfill-karine-tenant.ts
 */

import { createPrismaClient } from "../../src/lib/prisma-client";

const prisma = createPrismaClient();

const KARINE_TENANT_ID = "karine";
const KARINE_TENANT_SLUG = "karine";
const KARINE_TENANT_NAME = "Karine Paulino Advocacia";

// Os 25 models TENANT DIRETO (docs/legispro/MODELO_DE_DADOS_ATUAL.md) — cada
// um vira um `updateMany` idempotente. Tipado frouxo de propósito: é um
// script de migração pontual, não código de aplicação — evita duplicar 25
// blocos idênticos manualmente.
const TENANT_DIRECT_MODELS = [
  "role",
  "department",
  "booking",
  "lead",
  "client",
  "process",
  "contract",
  "adverseParty",
  "legalAction",
  "legalActionStage",
  "financialEntry",
  "agreement",
  "lawyer",
  "agendaEvent",
  "entityReminder",
  "attendance",
  "documentTemplate",
  "systemOption",
  "setting",
  "tag",
  "auditLog",
  "dataImportBatch",
  "dataExportBatch",
  "marketingInvestment",
  "marketingAdAccount",
] as const;

async function main() {
  console.log(
    `[backfill] Iniciando — alvo: ${process.env.DATABASE_URL?.replace(/:[^:@]+@/, ":***@")}`,
  );

  // Trava de segurança: nunca rodar sem um DATABASE_URL que aponte para algo
  // com "paralelo" ou "legispro" no nome — evita rodar sem querer contra o
  // banco de dev normal (karine_dev) ou produção por engano de shell.
  const dbUrl = process.env.DATABASE_URL ?? "";
  if (!/legispro|paralelo/i.test(dbUrl)) {
    throw new Error(
      "[backfill] DATABASE_URL não parece ser o banco paralelo (não contém " +
        '"legispro"/"paralelo" no nome). Abortando por segurança — este ' +
        "script nunca deve rodar contra o banco de dev normal nem produção.",
    );
  }

  // 1) Tenant piloto (upsert — idempotente)
  const tenant = await prisma.tenant.upsert({
    where: { id: KARINE_TENANT_ID },
    update: {},
    create: {
      id: KARINE_TENANT_ID,
      slug: KARINE_TENANT_SLUG,
      name: KARINE_TENANT_NAME,
      status: "ACTIVE",
    },
  });
  console.log(`[backfill] Tenant pronto: ${tenant.id} (${tenant.name})`);

  // 2) TenantUnit principal (upsert por uma constraint natural: 1 unidade
  // "isPrimary" por tenant — como não há @@unique nisso no schema, usamos
  // findFirst+create para manter idempotência sem precisar de migration
  // extra só para essa constraint).
  const existingUnit = await prisma.tenantUnit.findFirst({
    where: { tenantId: tenant.id, isPrimary: true },
  });
  const unit =
    existingUnit ??
    (await prisma.tenantUnit.create({
      data: {
        tenantId: tenant.id,
        name: KARINE_TENANT_NAME,
        isPrimary: true,
        active: true,
      },
    }));
  console.log(`[backfill] TenantUnit pronto: ${unit.id} (${unit.name})`);

  // 3) TenantMembership — todo User atual vira membro do tenant Karine.
  //    role: ADMIN legado vira "owner", resto vira "member" (mesmo critério
  //    já usado pelo LeadForge na migration equivalente).
  const users = await prisma.user.findMany({
    select: { id: true, role: true },
  });
  let membershipsCreated = 0;
  for (const user of users) {
    const membership = await prisma.tenantMembership.upsert({
      where: { tenantId_userId: { tenantId: tenant.id, userId: user.id } },
      update: {},
      create: {
        tenantId: tenant.id,
        userId: user.id,
        role: user.role === "ADMIN" ? "owner" : "member",
        active: true,
      },
    });
    if (membership) membershipsCreated++;
  }
  console.log(
    `[backfill] TenantMembership verificado/criado para ${membershipsCreated} usuário(s).`,
  );

  // 4) Backfill de tenantId nos 25 models TENANT DIRETO — só linhas com
  //    tenantId ainda null (idempotente: rodar de novo não teria mais
  //    linhas para atualizar).
  const results: Record<string, number> = {};
  for (const modelName of TENANT_DIRECT_MODELS) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const model = (prisma as any)[modelName];
    const result = await model.updateMany({
      where: { tenantId: null },
      data: { tenantId: tenant.id },
    });
    results[modelName] = result.count;
  }

  console.log("[backfill] Linhas atualizadas por model:");
  for (const [model, count] of Object.entries(results)) {
    console.log(`  ${model}: ${count}`);
  }

  const totalUpdated = Object.values(results).reduce((a, b) => a + b, 0);
  console.log(
    `[backfill] Concluído. Total de linhas com tenantId preenchido: ${totalUpdated}.`,
  );
}

main()
  .catch((error) => {
    console.error("[backfill] Falhou:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
