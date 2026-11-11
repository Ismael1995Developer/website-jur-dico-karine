/**
 * Integração SIJ contra PostgreSQL REAL (banco descartável `*_test`).
 * Rodar com WORKFLOW_DB_TEST_URL e DATABASE_URL apontando para o MESMO banco
 * de teste (ver memória db-scripts-explicit-database-url). Cada teste roda em
 * transação sempre desfeita (inRollback). O fetch do SIJ é mockado com o
 * fixture sintético da Fase 0.
 */
import { randomUUID } from "node:crypto";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { Prisma } from "@prisma/client";
import {
  createTestPrisma,
  DB_TEST_OPTIONS,
  inRollback,
  isLocalDb,
} from "@/lib/workflow/runtime/test-support";
import fixture from "@/lib/sij/__fixtures__/cases-sample.json";

// Interruptores (Setting lida pelo prisma global) — aqui, controlados.
const settings = vi.hoisted(() => ({ values: {} as Record<string, string> }));
vi.mock("@/lib/integracoes/settings", () => ({
  getSetting: vi.fn(async (key: string) => settings.values[key] ?? null),
  setSetting: vi.fn(async (key: string, value: string) => {
    settings.values[key] = value;
  }),
  getSettings: vi.fn(async () => ({})),
}));

const { syncSijPublications } = await import("./sync");
const repo = await import("./repository");

type Tx = Prisma.TransactionClient;

const TOKEN = "tok-sij-integracao-0123456789abcdef";
const CONFIG = { token: TOKEN, baseUrl: "https://sij.exemplo" };
const NOW = new Date("2026-11-10T12:00:00.000Z");
const CNJ_TRT = "00012345620265040401"; // itens 0 (AUDIENCIA) e 1 (ACORDO)
const CNJ_TJ = "50000022320268210002"; // item 4 (ALVARA)

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const prisma = isLocalDb ? createTestPrisma() : null;
const fetchMock = vi.fn();

async function seed(tx: Tx) {
  const tag = randomUUID().slice(0, 8);
  const user = await tx.user.create({
    data: {
      name: `Advogada ${tag}`,
      email: `sij-${tag}@teste.local`,
      passwordHash: "x",
      status: "ACTIVE",
      active: true,
      role: "ADMIN",
    },
  });
  const client = await tx.client.create({ data: { name: `Cliente ${tag}` } });
  const stage = (key: string, sortOrder: number) =>
    tx.legalActionStage.create({
      data: {
        key: `${key}_${tag}`,
        name: key,
        sortOrder,
        pipeline: { connect: { key: "GERAL" } },
      },
    });
  const analise = await stage("ANALISE", 900);
  const audiencia = await stage("AUDIENCIA", 901);
  const process = await tx.process.create({
    data: { clientId: client.id, area: "trabalhista", processNumber: CNJ_TRT },
  });
  const action = await tx.legalAction.create({
    data: {
      title: `Ação ${tag}`,
      actionType: "trabalhista",
      clientId: client.id,
      processId: process.id,
      stageId: analise.id,
      responsibleId: user.id,
    },
  });
  return { tag, user, client, analise, audiencia, process, action };
}

/** Regra no pipeline Geral (onde o seed cria as etapas). */
async function rule(
  tx: Tx,
  category: string,
  targetStageId: number,
  mode: "OBSERVAR" | "SUGERIR" | "AUTOMATICO" = "SUGERIR",
) {
  const geral = await tx.legalActionPipeline.findUniqueOrThrow({
    where: { key: "GERAL" },
  });
  return tx.pipelineRule.upsert({
    where: { pipelineId_category: { pipelineId: geral.id, category } },
    update: { targetStageId, mode },
    create: { pipelineId: geral.id, category, targetStageId, mode },
  });
}

const run = (
  tx: Tx,
  extra: Partial<Parameters<typeof syncSijPublications>[0]> = {},
) =>
  syncSijPublications({
    trigger: "MANUAL",
    db: tx,
    config: CONFIG,
    now: NOW,
    retryBaseMs: 0,
    ...extra,
  });

describe.skipIf(!isLocalDb)("sync SIJ (PostgreSQL)", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => json(fixture));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    settings.values = {};
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  afterAll(async () => prisma?.$disconnect());

  it(
    "importa, vincula por CNJ, sugere etapa e é idempotente ao repetir",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        await rule(tx, "AUDIENCIA", s.audiencia.id);

        const first = await run(tx);
        expect(first.status).toBe("OK");
        expect(first.counters).toMatchObject({
          fetched: 6,
          created: 6,
          linked: 2, // itens 0 e 1 têm o CNJ do processo semeado
          suggested: 1, // só AUDIENCIA tem regra
        });
        expect(first.windowFrom).toBe("2026-10-11");

        const pubs = await tx.courtPublication.findMany({
          where: { externalId: { in: fixture.cases.map((c) => c.id) } },
        });
        expect(pubs).toHaveLength(6);
        const linked = pubs.filter((p) => p.processId === s.process.id);
        expect(linked.map((p) => p.status)).toEqual(["VINCULADA", "VINCULADA"]);
        expect(pubs.filter((p) => p.status === "NOVA")).toHaveLength(4);

        const suggestions = await tx.publicationSuggestion.findMany({
          where: { actionId: s.action.id },
        });
        expect(suggestions).toHaveLength(1);
        expect(suggestions[0]).toMatchObject({
          status: "PENDENTE",
          fromStageId: s.analise.id,
          toStageId: s.audiencia.id,
          ruleKey: "AUDIENCIA",
        });
        // Nenhuma ação foi movida pela importação.
        expect(
          (
            await tx.legalAction.findUniqueOrThrow({
              where: { id: s.action.id },
            })
          ).stageId,
        ).toBe(s.analise.id);

        // Triagem humana antes da 2ª execução não pode ser desfeita.
        const handled = linked.find((p) => p.category === "ACORDO")!;
        await repo.closePublication(
          handled.id,
          "TRATADA",
          "lançado",
          s.user.id,
          tx,
        );

        const second = await run(tx, { now: new Date("2026-11-10T18:00:00Z") });
        expect(second.status).toBe("OK");
        expect(second.windowFrom).toBe("2026-11-07"); // fim anterior − 3 dias
        expect(second.counters).toMatchObject({
          created: 0,
          updated: 0,
          suggested: 0,
        });
        expect(
          await tx.courtPublication.count({
            where: { externalId: { in: fixture.cases.map((c) => c.id) } },
          }),
        ).toBe(6);
        expect(
          await tx.publicationSuggestion.count({
            where: { actionId: s.action.id },
          }),
        ).toBe(1);
        expect(
          (
            await tx.courtPublication.findUniqueOrThrow({
              where: { id: handled.id },
            })
          ).status,
        ).toBe("TRATADA");

        const runs = await tx.integrationSyncRun.findMany({
          where: { id: { in: [first.runId!, second.runId!] } },
        });
        expect(runs.every((r) => r.status === "OK" && r.finishedAt)).toBe(true);
        expect(
          await tx.auditLog.count({
            where: {
              action: "SIJ_PUBLICATIONS_SYNC",
              entityId: String(first.runId),
            },
          }),
        ).toBe(1);
        // O token só foi no header.
        for (const [url] of fetchMock.mock.calls) {
          expect(String(url)).not.toContain(TOKEN);
        }
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "texto alterado atualiza conteúdo/categoria sem mexer no status; CNJ novo vincula NOVA",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        await run(tx);

        // Processo do item 4 é cadastrado depois da 1ª importação.
        const later = await tx.process.create({
          data: { clientId: s.client.id, area: "civil", processNumber: CNJ_TJ },
        });
        const changed = structuredClone(fixture);
        changed.cases[5].texto = "Ato ordinatório. Arquivem-se os autos.";
        fetchMock.mockImplementation(async () => json(changed));

        const second = await run(tx, { now: new Date("2026-11-10T18:00:00Z") });
        expect(second.counters).toMatchObject({
          created: 0,
          updated: 1,
          linked: 1,
        });

        const item5 = await tx.courtPublication.findFirstOrThrow({
          where: { externalId: fixture.cases[5].id },
        });
        expect(item5).toMatchObject({
          category: "ARQUIVAMENTO",
          status: "NOVA",
        });
        const item4 = await tx.courtPublication.findFirstOrThrow({
          where: { externalId: fixture.cases[4].id },
        });
        expect(item4).toMatchObject({
          processId: later.id,
          status: "VINCULADA",
        });
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "CNJ ambíguo (dois processos) não vincula",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        await tx.process.create({
          data: {
            clientId: s.client.id,
            area: "trabalhista",
            processNumber: CNJ_TRT,
          },
        });
        const result = await run(tx);
        expect(result.counters.linked).toBe(0);
        expect(
          await tx.courtPublication.count({
            where: { processNumber: CNJ_TRT, processId: null, status: "NOVA" },
          }),
        ).toBe(2);
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "aceitar sugestão move a ação (histórico + auditoria); decidir de novo dá 409",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        await rule(tx, "AUDIENCIA", s.audiencia.id);
        await run(tx);
        const suggestion = await tx.publicationSuggestion.findFirstOrThrow({
          where: { actionId: s.action.id },
        });

        await repo.acceptSuggestion(suggestion.id, s.user.id, tx);

        const action = await tx.legalAction.findUniqueOrThrow({
          where: { id: s.action.id },
        });
        expect(action.stageId).toBe(s.audiencia.id);
        expect(
          await tx.legalActionStageHistory.count({
            where: { actionId: s.action.id, toStageId: s.audiencia.id },
          }),
        ).toBe(1);
        expect(
          await tx.publicationSuggestion.findUniqueOrThrow({
            where: { id: suggestion.id },
          }),
        ).toMatchObject({ status: "ACEITA", decidedById: s.user.id });
        expect(
          await tx.auditLog.count({
            where: {
              action: "ACCEPT_PUBLICATION_SUGGESTION",
              entityId: String(suggestion.id),
            },
          }),
        ).toBe(1);

        await expect(
          repo.rejectSuggestion(suggestion.id, s.user.id, tx),
        ).rejects.toMatchObject({ status: 409 });
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "ação movida por outra pessoa: aceitar dá 409 e a sugestão fica OBSOLETA",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        await rule(tx, "AUDIENCIA", s.audiencia.id);
        await run(tx);
        const suggestion = await tx.publicationSuggestion.findFirstOrThrow({
          where: { actionId: s.action.id },
        });
        const other = await tx.legalActionStage.create({
          data: {
            key: `OUTRA_${s.tag}`,
            name: "Outra",
            sortOrder: 902,
            pipeline: { connect: { key: "GERAL" } },
          },
        });
        await tx.legalAction.update({
          where: { id: s.action.id },
          data: { stageId: other.id },
        });

        await expect(
          repo.acceptSuggestion(suggestion.id, s.user.id, tx),
        ).rejects.toMatchObject({ status: 409 });
        expect(
          (
            await tx.publicationSuggestion.findUniqueOrThrow({
              where: { id: suggestion.id },
            })
          ).status,
        ).toBe("OBSOLETA");
        expect(
          (
            await tx.legalAction.findUniqueOrThrow({
              where: { id: s.action.id },
            })
          ).stageId,
        ).toBe(other.id);
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "regras: não sugere a etapa atual; vincular manualmente gera a sugestão",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        // Ação já está em ANALISE → regra para ANALISE não sugere nada.
        await rule(tx, "AUDIENCIA", s.analise.id);
        await rule(tx, "ALVARA", s.audiencia.id);
        const result = await run(tx);
        expect(result.counters.suggested).toBe(0);

        // Item 4 (ALVARA) vinculado à mão ao processo da ação.
        const item4 = await tx.courtPublication.findFirstOrThrow({
          where: { externalId: fixture.cases[4].id },
        });
        const dto = await repo.linkPublication(
          item4.id,
          s.process.id,
          s.user.id,
          tx,
        );
        expect(dto.status).toBe("VINCULADA");
        expect(dto.suggestions).toHaveLength(1);
        expect(dto.suggestions[0]).toMatchObject({
          status: "PENDENTE",
          toStage: { id: s.audiencia.id },
        });

        // Desvincular torna a sugestão obsoleta.
        const unlinked = await repo.unlinkPublication(item4.id, s.user.id, tx);
        expect(unlinked.status).toBe("NOVA");
        expect(unlinked.suggestions[0].status).toBe("OBSOLETA");
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "SIJ recusa o token: execução FAILED, nada importado, sem vazar o token",
    async () => {
      await inRollback(prisma!, async (tx) => {
        fetchMock.mockImplementation(async () =>
          json({ message: `token ${TOKEN} inválido` }, 401),
        );
        const result = await run(tx);
        expect(result).toMatchObject({ status: "FAILED", errorCode: "AUTH" });
        expect(result.errorMessage).not.toContain(TOKEN);
        const stored = await tx.integrationSyncRun.findUniqueOrThrow({
          where: { id: result.runId! },
        });
        expect(stored.status).toBe("FAILED");
        expect(stored.errorMessage ?? "").not.toContain(TOKEN);
        expect(
          await tx.courtPublication.count({
            where: { externalId: { in: fixture.cases.map((c) => c.id) } },
          }),
        ).toBe(0);
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "uma execução por vez: com outra RUNNING recente, volta SKIPPED sem chamar o SIJ",
    async () => {
      await inRollback(prisma!, async (tx) => {
        await tx.integrationSyncRun.create({
          data: {
            provider: "SIJ",
            trigger: "CRON",
            status: "RUNNING",
            startedAt: NOW,
          },
        });
        const result = await run(tx);
        expect(result).toMatchObject({
          status: "SKIPPED",
          skippedReason: "RUNNING",
        });
        expect(fetchMock).not.toHaveBeenCalled();
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "execução RUNNING abandonada (> 15 min) é encerrada e não trava a próxima",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const stale = await tx.integrationSyncRun.create({
          data: {
            provider: "SIJ",
            trigger: "CRON",
            status: "RUNNING",
            startedAt: new Date(NOW.getTime() - 60 * 60 * 1000),
          },
        });
        const result = await run(tx);
        expect(result.status).toBe("OK");
        expect(
          await tx.integrationSyncRun.findUniqueOrThrow({
            where: { id: stale.id },
          }),
        ).toMatchObject({ status: "FAILED", errorCode: "ABANDONED" });
      });
    },
    DB_TEST_OPTIONS.timeout,
  );
  /* ------------------ Fase C: modos da regra e automação ------------------ */

  const auditCount = (tx: Tx, action: string, entityId: number) =>
    tx.auditLog.count({ where: { action, entityId: String(entityId) } });

  it(
    "OBSERVAR só registra (OBSERVADA), não sugere nem move",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        await rule(tx, "AUDIENCIA", s.audiencia.id, "OBSERVAR");
        const result = await run(tx);
        expect(result.counters).toMatchObject({ suggested: 0, applied: 0 });
        const rows = await tx.publicationSuggestion.findMany({
          where: { actionId: s.action.id },
        });
        expect(rows.map((r) => [r.status, r.mode])).toEqual([
          ["OBSERVADA", "OBSERVAR"],
        ]);
        expect(
          (
            await tx.legalAction.findUniqueOrThrow({
              where: { id: s.action.id },
            })
          ).stageId,
        ).toBe(s.analise.id);
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "AUTOMATICO com o interruptor desligado vira sugestão com o motivo",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        await rule(tx, "AUDIENCIA", s.audiencia.id, "AUTOMATICO");
        const result = await run(tx);
        expect(result.counters).toMatchObject({ suggested: 1, applied: 0 });
        const row = await tx.publicationSuggestion.findFirstOrThrow({
          where: { actionId: s.action.id },
        });
        expect(row).toMatchObject({ status: "PENDENTE", mode: "AUTOMATICO" });
        expect(row.reason).toMatch(/Automação desligada/);
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "AUTOMATICO ligado move na hora (auditado), não repete, e o Desfazer volta",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        settings.values.sij_automacao_ativa = "true";
        await rule(tx, "AUDIENCIA", s.audiencia.id, "AUTOMATICO");
        const first = await run(tx);
        expect(first.counters).toMatchObject({ applied: 1, suggested: 0 });
        expect(
          (
            await tx.legalAction.findUniqueOrThrow({
              where: { id: s.action.id },
            })
          ).stageId,
        ).toBe(s.audiencia.id);
        const applied = await tx.publicationSuggestion.findFirstOrThrow({
          where: { actionId: s.action.id },
        });
        expect(applied).toMatchObject({ status: "APLICADA" });
        expect(applied.appliedAt).not.toBeNull();
        expect(await auditCount(tx, "AUTO_MOVE_STAGE", s.action.id)).toBe(1);

        const again = await run(tx, { now: new Date("2026-11-10T18:00:00Z") });
        expect(again.counters).toMatchObject({ applied: 0, suggested: 0 });

        await repo.revertSuggestion(applied.id, s.user.id, tx);
        expect(
          (
            await tx.legalAction.findUniqueOrThrow({
              where: { id: s.action.id },
            })
          ).stageId,
        ).toBe(s.analise.id);
        expect(
          await tx.publicationSuggestion.findUniqueOrThrow({
            where: { id: applied.id },
          }),
        ).toMatchObject({ status: "DESFEITA", revertedById: s.user.id });
        await expect(
          repo.revertSuggestion(applied.id, s.user.id, tx),
        ).rejects.toMatchObject({ status: 409 });
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "Desfazer depois que alguém moveu a ação: 409 e nada muda",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        settings.values.sij_automacao_ativa = "true";
        await rule(tx, "AUDIENCIA", s.audiencia.id, "AUTOMATICO");
        await run(tx);
        const applied = await tx.publicationSuggestion.findFirstOrThrow({
          where: { actionId: s.action.id },
        });
        const other = await tx.legalActionStage.create({
          data: {
            key: `OUTRA_C_${s.tag}`,
            name: "Outra",
            sortOrder: 950,
            pipeline: { connect: { key: "GERAL" } },
          },
        });
        await tx.legalAction.update({
          where: { id: s.action.id },
          data: { stageId: other.id },
        });
        await expect(
          repo.revertSuggestion(applied.id, s.user.id, tx),
        ).rejects.toMatchObject({ status: 409 });
        expect(
          (
            await tx.publicationSuggestion.findUniqueOrThrow({
              where: { id: applied.id },
            })
          ).status,
        ).toBe("APLICADA");
        expect(
          (
            await tx.legalAction.findUniqueOrThrow({
              where: { id: s.action.id },
            })
          ).stageId,
        ).toBe(other.id);
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "guardas: destino atrás da etapa atual ou publicação antiga → sugestão",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        settings.values.sij_automacao_ativa = "true";
        const before = await tx.legalActionStage.create({
          data: {
            key: `ANTES_${s.tag}`,
            name: "Antes",
            sortOrder: 800,
            pipeline: { connect: { key: "GERAL" } },
          },
        });
        // AUDIENCIA (item 0) → etapa ANTERIOR: retrocesso.
        await rule(tx, "AUDIENCIA", before.id, "AUTOMATICO");
        // Mudança de etapa DEPOIS da publicação do ACORDO (item 1, 05/11).
        await tx.legalActionStageHistory.create({
          data: {
            actionId: s.action.id,
            toStageId: s.analise.id,
            createdAt: new Date("2026-11-08T12:00:00Z"),
          },
        });
        await rule(tx, "ACORDO", s.audiencia.id, "AUTOMATICO");
        const result = await run(tx);
        expect(result.counters).toMatchObject({ applied: 0, suggested: 2 });
        const reasons = (
          await tx.publicationSuggestion.findMany({
            where: { actionId: s.action.id },
            orderBy: { ruleKey: "asc" },
          })
        ).map((row) => [row.ruleKey, row.reason]);
        expect(reasons[0][0]).toBe("ACORDO");
        expect(reasons[0][1]).toMatch(/anterior à última mudança/);
        expect(reasons[1][0]).toBe("AUDIENCIA");
        expect(reasons[1][1]).toMatch(/retrocesso/);
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "regra AUTOMATICO para etapa de encerramento é recusada ao salvar",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        const { savePipelineRules } = await import("./rules");
        const geral = await tx.legalActionPipeline.findUniqueOrThrow({
          where: { key: "GERAL" },
          include: { stages: true },
        });
        const concluida = geral.stages.find(
          (stage) => stage.key === "CONCLUIDA",
        )!;
        await expect(
          savePipelineRules(
            geral.id,
            [
              {
                category: "ARQUIVAMENTO",
                targetStageId: concluida.id,
                mode: "AUTOMATICO",
              },
            ],
            s.user.id,
            tx,
          ),
        ).rejects.toMatchObject({ status: 400 });
        const saved = await savePipelineRules(
          geral.id,
          [
            {
              category: "ARQUIVAMENTO",
              targetStageId: concluida.id,
              mode: "SUGERIR",
            },
          ],
          s.user.id,
          tx,
        );
        expect(saved).toEqual([
          {
            category: "ARQUIVAMENTO",
            targetStageId: concluida.id,
            mode: "SUGERIR",
          },
        ]);
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "sincronização pausada: SKIPPED sem chamar o SIJ",
    async () => {
      await inRollback(prisma!, async (tx) => {
        settings.values.sij_sync_pausado = "true";
        const result = await run(tx);
        expect(result).toMatchObject({
          status: "SKIPPED",
          skippedReason: "PAUSED",
        });
        expect(fetchMock).not.toHaveBeenCalled();
      });
    },
    DB_TEST_OPTIONS.timeout,
  );
});
