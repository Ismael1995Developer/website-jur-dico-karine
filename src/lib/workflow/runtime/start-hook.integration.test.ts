/**
 * Gancho `beforeStartEffects` do START de caso raiz (Rodada 4A), contra
 * PostgreSQL REAL (ver test-support.ts): roda só para a instância que a
 * chamada criou, antes de histórico e efeitos do START, na mesma transação;
 * nunca no ALREADY_STARTED; se falhar, nada do START fica gravado.
 *
 * A fixture da 2A começa numa TASK (COLETAR) — o START já pede CREATE_TASK,
 * então dá para provar que o gancho roda ANTES do primeiro efeito.
 */
import type { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { computeDefinitionChecksum } from "../definition/versioning";
import { startWorkflowInstance } from "./start";
import {
  DB_TEST_OPTIONS,
  NOW,
  createCaseParties,
  createDefinition,
  createTestPrisma,
  exameJson,
  fakeHandlers,
  inRollback,
  isLocalDb,
  newRequestKey,
  rootJson,
  started,
} from "./test-support";
import type { StartWorkflowInput, Tx } from "./types";

describe.skipIf(!isLocalDb)(
  "runtime — beforeStartEffects (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    /** Definitions reaproveitadas entre execuções (key derivada do conteúdo:
     * PUBLISHED não se apaga). */
    async function definitions(db: Tx | PrismaClient) {
      const child = exameJson();
      const childKey = `hook-exame-${computeDefinitionChecksum(child).slice(7, 19)}`;
      const root = rootJson(childKey);
      const rootKey = `hook-root-${computeDefinitionChecksum(root).slice(7, 19)}`;
      for (const [key, json] of [
        [childKey, child],
        [rootKey, root],
      ] as const) {
        const existing = await db.workflowDefinition.findUnique({
          where: { key_version: { key, version: 1 } },
        });
        if (!existing) await createDefinition(db, { key, version: 1, json });
      }
      return db.workflowDefinition.findUniqueOrThrow({
        where: { key_version: { key: rootKey, version: 1 } },
      });
    }

    async function setup(db: Tx | PrismaClient) {
      const definition = await definitions(db);
      const parties = await createCaseParties(db);
      const input: StartWorkflowInput = {
        requestKey: newRequestKey(),
        definitionId: definition.id,
        clientId: parties.client.id,
        startedVia: "ATTENDANCE",
      };
      return { parties, input, fakes: fakeHandlers() };
    }

    it("roda UMA vez, com a instância já criada e ANTES de histórico e do primeiro efeito (CREATE_TASK do START)", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        const seen: {
          instanceId: number;
          transitions: number;
          effects: number;
          handlerCalls: number;
        }[] = [];

        const result = started(
          await startWorkflowInstance(tx, s.input, {
            now: NOW,
            handlers: s.fakes.registry,
            beforeStartEffects: async (hookTx, instance) => {
              seen.push({
                instanceId: (
                  await hookTx.workflowInstance.findUniqueOrThrow({
                    where: { id: instance.id },
                  })
                ).id,
                transitions: await hookTx.workflowTransition.count({
                  where: { instanceId: instance.id },
                }),
                effects: await hookTx.workflowEffect.count({
                  where: { instanceId: instance.id },
                }),
                handlerCalls: s.fakes.calls.length,
              });
            },
          }),
        );

        expect(seen).toEqual([
          {
            instanceId: result.instance.id,
            transitions: 0,
            effects: 0,
            handlerCalls: 0,
          },
        ]);
        // O START pediu CREATE_TASK — rodou depois do gancho.
        expect(s.fakes.calls.map((call) => call.kind)).toContain("CREATE_TASK");
      });
    });

    it("ALREADY_STARTED (retry com a mesma requestKey) não executa o gancho de novo", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        let calls = 0;
        const options = {
          now: NOW,
          handlers: s.fakes.registry,
          beforeStartEffects: async () => {
            calls++;
          },
        };
        started(await startWorkflowInstance(tx, s.input, options));
        const retry = await startWorkflowInstance(tx, s.input, options);

        expect(retry.status).toBe("ALREADY_STARTED");
        expect(calls).toBe(1);
      });
    });

    it("gancho falhou ⇒ rollback completo: nenhuma instância, histórico ou efeito (COMMIT real)", async () => {
      const s = await setup(prisma);
      try {
        await expect(
          startWorkflowInstance(prisma, s.input, {
            now: NOW,
            handlers: s.fakes.registry,
            beforeStartEffects: async () => {
              throw new Error("falha proposital no gancho");
            },
          }),
        ).rejects.toThrow(/falha proposital/);

        expect(s.fakes.calls).toEqual([]);
        expect(
          await prisma.workflowInstance.count({
            where: { startRequestKey: s.input.requestKey },
          }),
        ).toBe(0);
        expect(
          await prisma.workflowInstance.count({
            where: { clientId: s.parties.client.id },
          }),
        ).toBe(0);
      } finally {
        await prisma.process.delete({ where: { id: s.parties.process.id } });
        await prisma.client.delete({ where: { id: s.parties.client.id } });
      }
    });
  },
);
