/**
 * Runtime — contexto inicial de subfluxo (`subflow.context`) contra
 * PostgreSQL REAL (ver test-support.ts): o que a definition do pai declara
 * vira o WorkflowInstance.context do filho; nada além disso.
 */
import { afterAll, describe, expect, it } from "vitest";
import { dispatchWorkflow } from "./dispatch";
import { startWorkflowInstance } from "./start";
import {
  DB_TEST_OPTIONS,
  NOW,
  contextoJson,
  createCaseParties,
  createDefinition,
  createTestPrisma,
  exameJson,
  fakeHandlers,
  inRollback,
  isLocalDb,
  newRequestKey,
  signals,
  started,
} from "./test-support";
import type { Tx } from "./types";

const PARENT_CONTEXT = {
  cliente: { id: 42, nome: "Fulana" },
  segredo: { nota: "não pode vazar para o filho" },
};

describe.skipIf(!isLocalDb)(
  "runtime — contexto inicial de subfluxo (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    async function setup(tx: Tx) {
      const root = await createDefinition(tx, {
        key: "sc-root",
        version: 1,
        json: contextoJson("sc-filho"),
      });
      await createDefinition(tx, {
        key: "sc-filho",
        version: 1,
        json: exameJson(),
      });
      const parties = await createCaseParties(tx);
      const fakes = fakeHandlers();
      const { instance } = started(
        await startWorkflowInstance(
          tx,
          {
            requestKey: newRequestKey(),
            definitionId: root.id,
            clientId: parties.client.id,
            processId: parties.process.id,
            startedVia: "ATTENDANCE",
            context: PARENT_CONTEXT,
          },
          { now: NOW, handlers: fakes.registry },
        ),
      );
      const send = (signal: Parameters<typeof signals.domain>) =>
        dispatchWorkflow(
          tx,
          { instanceId: instance.id, signal: signals.domain(...signal) },
          { now: NOW, handlers: fakes.registry },
        );
      const children = (subflowKey: string) =>
        tx.workflowInstance.findMany({
          where: { parentInstanceId: instance.id, subflowKey },
          orderBy: { id: "asc" },
        });
      const reloadRoot = () =>
        tx.workflowInstance.findUniqueOrThrow({ where: { id: instance.id } });
      return { root: instance, send, children, reloadRoot };
    }

    it("9. SPAWN 'dispara e segue': o contexto declarado é persistido no filho — e só ele", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        await s.send(["PERICIA", 1, { tipo: "MEDICA" }]);

        const [child] = await s.children("PERICIA");
        expect(child.context).toEqual({
          pericia: { origem: "EVENTO", tipo: "MEDICA" },
          cliente: { id: 42 },
        });
        // O pai segue intacto (o spawn não copia nem altera nada nele).
        expect((await s.reloadRoot()).context).toEqual(PARENT_CONTEXT);
        // Ledger técnico: nenhum parâmetro/contexto guardado na linha.
        const ledger = await tx.workflowEffect.findFirstOrThrow({
          where: { instanceId: s.root.id, kind: "SPAWN_SUBFLOW" },
        });
        expect(Object.keys(ledger).sort()).toEqual(
          [
            "createdAt",
            "effectKey",
            "id",
            "instanceId",
            "kind",
            "targetId",
            "targetType",
            "transitionId",
          ].sort(),
        );
        expect(ledger.targetId).toBe(child.id);
      });
    });

    it("9. nó SUBFLOW (aguarda): o filho nasce com o contexto declarado no nó", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        await s.send(["EXAME", 1, { solicitante: "Dra. Beltrana" }]);

        const [child] = await s.children("EXAME");
        expect(child.context).toEqual({
          exame: { solicitante: "Dra. Beltrana" },
        });
      });
    });

    it("6. filhos diferentes recebem contextos independentes", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        await s.send(["PERICIA", 1, { tipo: "MEDICA" }]);
        await s.send(["PERICIA", 2, { tipo: "INSALUBRIDADE" }]);

        const children = await s.children("PERICIA");
        expect(
          children.map((c) => [
            c.sequence,
            (c.context as Record<string, unknown>).pericia,
          ]),
        ).toEqual([
          [1, { origem: "EVENTO", tipo: "MEDICA" }],
          [2, { origem: "EVENTO", tipo: "INSALUBRIDADE" }],
        ]);
      });
    });

    it("10. retry do spawn não cria outro filho nem troca o contexto", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        await s.send(["PERICIA", 1, { tipo: "MEDICA" }]);

        // Mesmo sinal: ALREADY_APPLIED, nada roda de novo.
        expect((await s.send(["PERICIA", 1, { tipo: "MEDICA" }])).status).toBe(
          "ALREADY_APPLIED",
        );
        // Mesma chave com outro conteúdo: recusado, nenhum filho novo.
        await expect(
          s.send(["PERICIA", 1, { tipo: "PERICULOSIDADE" }]),
        ).rejects.toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });

        const children = await s.children("PERICIA");
        expect(children).toHaveLength(1);
        expect(children[0].context).toMatchObject({
          pericia: { tipo: "MEDICA" },
        });
      });
    });
  },
);
