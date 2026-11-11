/**
 * Reprodução do "92 ações no Kanban × 0 ações cadastradas no Dashboard"
 * contra PostgreSQL REAL. As funções do Dashboard usam o `prisma` global,
 * então WORKFLOW_DB_TEST_URL e DATABASE_URL devem apontar para o MESMO banco
 * descartável `*_test`. Os dados são gravados de verdade (sem rollback) e
 * apagados no fim.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dbUrl, isLocalDb } from "@/lib/workflow/runtime/test-support";
import { prisma } from "@/lib/prisma";
import { createLegalAction } from "@/lib/acoes/repository";
import { computeExecutiveCommercial } from "./executive-repository";
import { resolveDashboardPeriod } from "./period";

const sameDb =
  isLocalDb &&
  /_test(\?|$)/.test(new URL(dbUrl).pathname + "?") &&
  process.env.DATABASE_URL === dbUrl;

describe.skipIf(!sameDb)("Dashboard × tenant das ações (PostgreSQL)", () => {
  const tag = randomUUID().slice(0, 8);
  let tenantId = "";
  let otherTenantId = "";
  let clientId = 0;
  const actionIds: number[] = [];

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { slug: `dash-${tag}`, name: `Escritório ${tag}` },
    });
    const other = await prisma.tenant.create({
      data: { slug: `dash-outro-${tag}`, name: `Outro ${tag}` },
    });
    tenantId = tenant.id;
    otherTenantId = other.id;
    clientId = (
      await prisma.client.create({ data: { name: `Cliente ${tag}`, tenantId } })
    ).id;
  });

  afterAll(async () => {
    await prisma.legalActionStageHistory.deleteMany({
      where: { actionId: { in: actionIds } },
    });
    await prisma.auditLog.deleteMany({
      where: {
        entityType: "LegalAction",
        entityId: { in: actionIds.map(String) },
      },
    });
    await prisma.legalAction.deleteMany({ where: { id: { in: actionIds } } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await prisma.tenant.deleteMany({
      where: { id: { in: [tenantId, otherTenantId] } },
    });
    await prisma.$disconnect();
  });

  const create = async (tenant: string | null) => {
    const action = await createLegalAction(
      {
        title: `Ação ${tag}`,
        actionType: "Reclamatória trabalhista",
        clientId,
        priority: "normal",
        checklist: [],
        documentIds: [],
      },
      null,
      prisma,
      { tenantId: tenant },
    );
    actionIds.push(action.id);
    return action;
  };

  it("ação sem tenant (legado) e ação com tenant contam; a de outro escritório não", async () => {
    // Mês exclusivo no passado: outros testes em paralelo criam ações sem
    // tenant "agora" — uma contagem no mês corrente oscilaria.
    const range = resolveDashboardPeriod(
      { kind: "month", year: 2001, month: 3 },
      new Date(),
    );
    const before = (await computeExecutiveCommercial(range, tenantId))
      .acoesCriadas;

    await create(null); // como a tela de Ações gravava antes da correção
    await create(tenantId); // como grava agora
    await create(otherTenantId);
    await prisma.legalAction.updateMany({
      where: { id: { in: actionIds } },
      data: { createdAt: new Date("2001-03-15T15:00:00.000Z") },
    });

    const after = (await computeExecutiveCommercial(range, tenantId))
      .acoesCriadas;
    expect(after - before).toBe(2);

    const stored = await prisma.legalAction.findMany({
      where: { id: { in: actionIds } },
      select: { tenantId: true },
      orderBy: { id: "asc" },
    });
    expect(stored.map((row) => row.tenantId)).toEqual([
      null,
      tenantId,
      otherTenantId,
    ]);
  }, 60_000);
});
