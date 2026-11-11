/**
 * "Acompanhamento processual" (Fase D) contra PostgreSQL REAL. Usa o prisma
 * global: WORKFLOW_DB_TEST_URL e DATABASE_URL apontam para o MESMO banco
 * descartável `*_test`. Isolamento: uma ÁREA exclusiva do teste (processos,
 * fluxo e acordos só dela) — as contagens filtradas não veem outros testes.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dbUrl, isLocalDb } from "@/lib/workflow/runtime/test-support";
import { prisma } from "@/lib/prisma";
import { computeProcessTracking } from "./processual-repository";
import { resolveDashboardPeriod } from "./period";

const sameDb =
  isLocalDb &&
  /_test$/.test(new URL(dbUrl).pathname) &&
  process.env.DATABASE_URL === dbUrl;

const DAY = 24 * 60 * 60 * 1000;

describe.skipIf(!sameDb)("acompanhamento processual (PostgreSQL)", () => {
  const tag = randomUUID()
    .slice(0, 8)
    .replace(/[^a-f]/g, "x");
  const area = `teste_${tag}`;
  const now = new Date();
  const ids = {
    tenant: "",
    client: 0,
    processes: [] as number[],
    pipeline: 0,
    stages: [] as number[],
    action: 0,
    publications: [] as number[],
    agreement: 0,
    entries: [] as number[],
  };

  beforeAll(async () => {
    ids.tenant = (
      await prisma.tenant.create({ data: { slug: `proc-${tag}`, name: tag } })
    ).id;
    ids.client = (
      await prisma.client.create({
        data: { name: `Cliente ${tag}`, tenantId: ids.tenant },
      })
    ).id;
    const proc = (status: string) =>
      prisma.process.create({
        data: { clientId: ids.client, area, status, tenantId: ids.tenant },
      });
    const ativo = await proc("em_andamento"); // com publicação recente
    const parado = await proc("em_andamento"); // sem publicação ⇒ sem atualização
    const arquivado = await proc("arquivado");
    ids.processes = [ativo.id, parado.id, arquivado.id];

    const pipeline = await prisma.legalActionPipeline.create({
      data: {
        key: `T_${tag}`.toUpperCase(),
        name: `Fluxo ${tag}`,
        area,
        kind: "JUDICIAL",
      },
    });
    ids.pipeline = pipeline.id;
    const s1 = await prisma.legalActionStage.create({
      data: {
        pipelineId: pipeline.id,
        key: "NOVA",
        name: "Entrada",
        sortOrder: 10,
      },
    });
    const s2 = await prisma.legalActionStage.create({
      data: {
        pipelineId: pipeline.id,
        key: "PASSO",
        name: "Passo",
        sortOrder: 20,
      },
    });
    ids.stages = [s1.id, s2.id];
    ids.action = (
      await prisma.legalAction.create({
        data: {
          title: `Ação ${tag}`,
          actionType: "Teste",
          clientId: ids.client,
          processId: ativo.id,
          stageId: s1.id,
        },
      })
    ).id;

    const pub = (status: string, availableDaysAgo: number) =>
      prisma.courtPublication.create({
        data: {
          provider: "SIJ",
          externalId: `${tag}-${status}-${availableDaysAgo}`,
          processId: ativo.id,
          status,
          availableAt: new Date(now.getTime() - availableDaysAgo * DAY),
          text: "texto",
          textHash: "h",
          payload: {},
          category: "INTIMACAO",
        },
      });
    const aberta = await pub("VINCULADA", 10);
    const tratada = await pub("TRATADA", 12);
    ids.publications = [aberta.id, tratada.id];
    await prisma.publicationSuggestion.create({
      data: {
        publicationId: aberta.id,
        actionId: ids.action,
        fromStageId: s1.id,
        toStageId: s2.id,
        ruleKey: "INTIMACAO",
        status: "PENDENTE",
      },
    });
    await prisma.publicationSuggestion.create({
      data: {
        publicationId: tratada.id,
        actionId: ids.action,
        fromStageId: s1.id,
        toStageId: s2.id,
        ruleKey: "INTIMACAO",
        mode: "AUTOMATICO",
        status: "APLICADA",
        appliedAt: now,
      },
    });

    ids.agreement = (
      await prisma.agreement.create({
        data: {
          agreementNumber: `AC-${tag}`,
          type: "judicial",
          clientId: ids.client,
          processId: ativo.id,
          tenantId: ids.tenant,
        },
      })
    ).id;
    const parcela = async (n: number, dueInDays: number) => {
      const entry = await prisma.financialEntry.create({
        data: {
          type: "receita",
          description: `Parcela ${n} ${tag}`,
          amount: 100,
          dueDate: new Date(now.getTime() + dueInDays * DAY),
          tenantId: ids.tenant,
        },
      });
      ids.entries.push(entry.id);
      await prisma.agreementInstallment.create({
        data: {
          agreementId: ids.agreement,
          financialEntryId: entry.id,
          installmentNumber: n,
          baseAmount: 100,
        },
      });
    };
    await parcela(1, 10); // vence em 10 dias ⇒ conta
    await parcela(2, 60); // fora dos 30 dias
  }, 60_000);

  afterAll(async () => {
    await prisma.agreementInstallment.deleteMany({
      where: { agreementId: ids.agreement },
    });
    await prisma.financialEntry.deleteMany({
      where: { id: { in: ids.entries } },
    });
    await prisma.agreement.deleteMany({ where: { id: ids.agreement } });
    await prisma.publicationSuggestion.deleteMany({
      where: { actionId: ids.action },
    });
    await prisma.courtPublication.deleteMany({
      where: { id: { in: ids.publications } },
    });
    await prisma.legalAction.deleteMany({ where: { id: ids.action } });
    await prisma.legalActionStage.deleteMany({
      where: { id: { in: ids.stages } },
    });
    await prisma.legalActionPipeline.deleteMany({
      where: { id: ids.pipeline },
    });
    await prisma.process.deleteMany({ where: { id: { in: ids.processes } } });
    await prisma.client.deleteMany({ where: { id: ids.client } });
    await prisma.tenant.deleteMany({ where: { id: ids.tenant } });
    await prisma.$disconnect();
  });

  it("estoque × atividade, filtrado pela área", async () => {
    const month = resolveDashboardPeriod({ kind: "month" }, now);
    const result = await computeProcessTracking(month, ids.tenant, area, now);
    expect(result).toMatchObject({
      area,
      processosAtivos: 2, // arquivado não conta
      novasPublicacoes: 2, // importadas agora (firstSeenAt no período)
      publicacoesAbertas: 1, // TRATADA não conta
      sugestoesPendentes: 1,
      movidasAutomaticamente: 1,
      acordosAtivos: 1,
      parcelasAVencer: 1, // a de 60 dias fica fora
      processosSemAtualizacao: 1, // o "parado"
    });

    // Período que não contém hoje: ATIVIDADE zera, ESTOQUE não muda.
    const past = resolveDashboardPeriod({ kind: "year", year: 2020 }, now);
    const old = await computeProcessTracking(past, ids.tenant, area, now);
    expect(old).toMatchObject({
      novasPublicacoes: 0,
      movidasAutomaticamente: 0,
      processosAtivos: 2,
      publicacoesAbertas: 1,
      sugestoesPendentes: 1,
      parcelasAVencer: 1,
    });
  }, 60_000);
});
