/**
 * Pipelines por área (Fase B) contra PostgreSQL REAL. A distribuição usa o
 * `prisma` global: WORKFLOW_DB_TEST_URL e DATABASE_URL apontam para o MESMO
 * banco descartável `*_test` (migrado — a migration semeia os pipelines).
 * Dados gravados de verdade e apagados no fim.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dbUrl, isLocalDb } from "@/lib/workflow/runtime/test-support";
import { prisma } from "@/lib/prisma";
import {
  changeLegalActionPipeline,
  createLegalAction,
  moveLegalAction,
} from "./repository";
import {
  createLegalActionStage,
  reorderLegalActionStages,
} from "./stage-repository";
import {
  applyPipelineDistribution,
  planPipelineDistribution,
  undoPipelineDistribution,
} from "./pipeline-distribution";
import { findStageForArea } from "./pipelines";

const sameDb =
  isLocalDb &&
  /_test$/.test(new URL(dbUrl).pathname) &&
  process.env.DATABASE_URL === dbUrl;

describe.skipIf(!sameDb)("pipelines por área (PostgreSQL)", () => {
  const tag = randomUUID().slice(0, 8);
  let userId = 0;
  let clientId = 0;
  let trabalhistaProcessId = 0;
  const actionIds: number[] = [];
  const stageIds: number[] = [];

  const pipeline = (key: string) =>
    prisma.legalActionPipeline.findUniqueOrThrow({
      where: { key },
      include: { stages: true },
    });
  const stageOf = async (pipelineKey: string, key: string) =>
    (await pipeline(pipelineKey)).stages.find((stage) => stage.key === key)!;

  beforeAll(async () => {
    userId = (
      await prisma.user.create({
        data: {
          name: `Admin ${tag}`,
          email: `pipe-${tag}@teste.local`,
          passwordHash: "x",
          status: "ACTIVE",
          active: true,
          role: "ADMIN",
        },
      })
    ).id;
    clientId = (
      await prisma.client.create({ data: { name: `Cliente ${tag}` } })
    ).id;
    trabalhistaProcessId = (
      await prisma.process.create({
        data: { clientId, area: "trabalhista", status: "em_andamento" },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.legalActionStageHistory.deleteMany({
      where: { actionId: { in: actionIds } },
    });
    await prisma.auditLog.deleteMany({
      where: {
        OR: [
          {
            entityType: "LegalAction",
            entityId: { in: actionIds.map(String) },
          },
          { actorId: userId },
        ],
      },
    });
    await prisma.legalAction.deleteMany({ where: { id: { in: actionIds } } });
    await prisma.legalActionStage.deleteMany({
      where: { id: { in: stageIds } },
    });
    await prisma.process.deleteMany({ where: { clientId } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  const create = async (
    input: { actionType?: string; processId?: number; stageId?: number },
    internal = {},
  ) => {
    const action = await createLegalAction(
      {
        title: `Ação ${tag}`,
        actionType: input.actionType ?? "Tipo livre",
        clientId,
        processId: input.processId,
        stageId: input.stageId,
        priority: "normal",
        checklist: [],
        documentIds: [],
      },
      userId,
      prisma,
      internal,
    );
    actionIds.push(action.id);
    return action;
  };

  it("a migration semeia os pipelines com as keys reservadas", async () => {
    const trabalhista = await pipeline("TRABALHISTA_JUDICIAL");
    expect(trabalhista).toMatchObject({
      area: "trabalhista",
      isDefaultForArea: true,
    });
    const keys = trabalhista.stages.map((stage) => stage.key);
    for (const key of [
      "NOVA",
      "PROTOCOLAR_INICIAL",
      "PROTOCOLADA",
      "CONCLUIDA",
      "CANCELADA",
    ]) {
      expect(keys).toContain(key);
    }
    expect(
      trabalhista.stages.find((s) => s.key === "CONCLUIDA")?.isClosing,
    ).toBe(true);
  });

  it("ação nova cai no pipeline da área do processo, do tipo ou no Geral", async () => {
    const byProcess = await create({ processId: trabalhistaProcessId });
    expect(byProcess.pipeline?.key).toBe("TRABALHISTA_JUDICIAL");
    expect(byProcess.stage.key).toBe("NOVA");

    const byType = await create({ actionType: "Aposentadoria por idade" });
    expect(byType.pipeline?.key).toBe("PREVIDENCIARIO_ADMINISTRATIVO");

    const generic = await create({ actionType: "Algo sem área" });
    expect(generic.pipeline?.key).toBe("GERAL");

    const workflowLike = await create(
      { processId: trabalhistaProcessId },
      { pipelineKey: "GERAL" },
    );
    expect(workflowLike.pipeline?.key).toBe("GERAL");
  }, 60_000);

  it("mover só dentro do pipeline; mudar de pipeline mapeia a key ou pede a etapa", async () => {
    const action = await create({ processId: trabalhistaProcessId }); // TRAB/NOVA
    const geralNova = await stageOf("GERAL", "NOVA");
    await expect(
      moveLegalAction(action.id, geralNova.id, userId, prisma),
    ).rejects.toMatchObject({ status: 400 });

    const moved = await changeLegalActionPipeline(
      action.id,
      { pipelineId: geralNova.pipelineId },
      userId,
      prisma,
    );
    expect(moved.stage.id).toBe(geralNova.id); // NOVA → NOVA

    const conhecimento = await stageOf("TRABALHISTA_JUDICIAL", "CONHECIMENTO");
    const analise = await stageOf("GERAL", "ANALISE");
    await moveLegalAction(action.id, analise.id, userId, prisma);
    await expect(
      changeLegalActionPipeline(
        action.id,
        { pipelineId: conhecimento.pipelineId },
        userId,
        prisma,
      ),
    ).rejects.toMatchObject({ status: 409, payload: { needsStage: true } });
    const chosen = await changeLegalActionPipeline(
      action.id,
      { pipelineId: conhecimento.pipelineId, stageId: conhecimento.id },
      userId,
      prisma,
    );
    expect(chosen.stage.key).toBe("CONHECIMENTO");
    expect(
      await prisma.auditLog.count({
        where: { action: "CHANGE_PIPELINE", entityId: String(action.id) },
      }),
    ).toBe(2);
  }, 60_000);

  it("etapas: nome repetido em outro pipeline é permitido; reordenar é por pipeline", async () => {
    const criminal = await pipeline("CRIMINAL");
    const civel = await pipeline("CIVEL_JUDICIAL");
    const a = await createLegalActionStage(
      { pipelineId: criminal.id, name: `Perícia ${tag}`, color: "blue" },
      userId,
      prisma,
    );
    const b = await createLegalActionStage(
      { pipelineId: civel.id, name: `Perícia ${tag}`, color: "blue" },
      userId,
      prisma,
    );
    stageIds.push(a.id, b.id);
    expect(a.pipelineId).toBe(criminal.id);
    expect(b.pipelineId).toBe(civel.id);

    const criminalIds = (
      await prisma.legalActionStage.findMany({
        where: { pipelineId: criminal.id, active: true },
        orderBy: { sortOrder: "asc" },
        select: { id: true },
      })
    ).map((row) => row.id);
    // Lista completa SÓ do criminal basta; a do cível não entra.
    const reordered = await reorderLegalActionStages(
      [...criminalIds].reverse(),
      userId,
      prisma,
      criminal.id,
    );
    expect(reordered.every((stage) => stage.pipelineId === criminal.id)).toBe(
      true,
    );
    await reorderLegalActionStages(criminalIds, userId, prisma, criminal.id);
  }, 60_000);

  it("contrato: etapa 'Protocolar inicial' do pipeline padrão da área", async () => {
    const stage = await findStageForArea(prisma, {
      key: "PROTOCOLAR_INICIAL",
      area: "trabalhista",
    });
    expect(stage?.pipelineId).toBe((await pipeline("TRABALHISTA_JUDICIAL")).id);
    const fallback = await findStageForArea(prisma, {
      key: "PROTOCOLAR_INICIAL",
      area: "empresarial", // sem pipeline próprio ⇒ Geral
    });
    expect(fallback?.pipelineId).toBe((await pipeline("GERAL")).id);
  });

  it("distribuição: prévia, aplicar só o confirmado, desfazer o que não mexeu", async () => {
    const geral = async (key: string) => (await stageOf("GERAL", key)).id;
    const analise = await create({
      processId: trabalhistaProcessId,
      stageId: await geral("ANALISE"),
    });
    const andamento = await create({
      processId: trabalhistaProcessId,
      stageId: await geral("EM_ANDAMENTO"),
    });
    const aguardando = await create({
      processId: trabalhistaProcessId,
      stageId: await geral("AGUARDANDO_CLIENTE"),
    });
    const semArea = await create({
      actionType: "Algo sem área",
      stageId: await geral("NOVA"),
    });
    // Tarefa de caso (workflowInstanceId) também fica no Geral — não testada
    // aqui: exigiria uma instância própria (pegar a de outro teste paralelo
    // quebra a limpeza dele por FK).
    const plan = await planPipelineDistribution();
    const item = (id: number) => plan.items.find((row) => row.actionId === id)!;
    expect(item(analise.id)).toMatchObject({
      area: "trabalhista",
      areaSource: "PROCESSO",
      toPipeline: { name: "Trabalhista — Judicial" },
      toStage: { name: "Atendimento e análise" },
      reason: null,
    });
    expect(item(andamento.id).toStage?.name).toBe("Conhecimento"); // 1ª após Ajuizamento
    expect(item(aguardando.id).reason).toMatch(/sem equivalente/);
    expect(item(semArea.id).reason).toMatch(/Sem área/);

    // Aplica só duas; outra pessoa move uma delas antes do "desfazer".
    const result = await applyPipelineDistribution(
      [analise.id, andamento.id],
      userId,
    );
    expect(result).toMatchObject({ moved: 2, skipped: 0 });
    const after = await prisma.legalAction.findMany({
      where: { id: { in: [analise.id, andamento.id, aguardando.id] } },
      select: {
        id: true,
        stage: { select: { pipeline: { select: { key: true } } } },
      },
      orderBy: { id: "asc" },
    });
    expect(after.map((row) => row.stage.pipeline.key)).toEqual([
      "TRABALHISTA_JUDICIAL",
      "TRABALHISTA_JUDICIAL",
      "GERAL",
    ]);

    const sentenca = await stageOf("TRABALHISTA_JUDICIAL", "SENTENCA");
    await moveLegalAction(andamento.id, sentenca.id, userId, prisma);
    const undo = await undoPipelineDistribution(result.batchId, userId);
    expect(undo).toEqual({ reverted: 1, skipped: 1 });
    const back = await prisma.legalAction.findUniqueOrThrow({
      where: { id: analise.id },
      select: { stageId: true },
    });
    expect(back.stageId).toBe(await geral("ANALISE"));
  }, 120_000);
});
