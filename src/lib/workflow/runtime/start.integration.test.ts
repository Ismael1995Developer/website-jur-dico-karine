/**
 * Runtime 2B — idempotência do START do caso raiz (requestKey) contra
 * PostgreSQL REAL (ver test-support.ts). A corrida de dois STARTs
 * simultâneos com a mesma chave precisa de commit real e fica em
 * transactions.integration.test.ts.
 */
import { afterAll, describe, expect, it } from "vitest";
import type { WorkflowSignalInput } from "../engine/signals";
import { dispatchWorkflow } from "./dispatch";
import { readTransitionMetadata } from "./metadata";
import { startWorkflowInstance } from "./start";
import {
  DB_TEST_OPTIONS,
  NOW,
  at,
  createCaseParties,
  createDefinition,
  createTestPrisma,
  exameJson,
  fakeHandlers,
  inRollback,
  isLocalDb,
  newRequestKey,
  rootJson,
  signals,
  started,
} from "./test-support";
import type { StartWorkflowInput, Tx } from "./types";

describe.skipIf(!isLocalDb)(
  "runtime — START idempotente por requestKey (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    /** Definitions + cliente + atendimento; o caso ainda NÃO tem processo. */
    async function setup(tx: Tx) {
      const definition = await createDefinition(tx, {
        key: "st-root",
        version: 1,
        json: rootJson("st-exame"),
      });
      await createDefinition(tx, {
        key: "st-exame",
        version: 1,
        json: exameJson(),
      });
      const parties = await createCaseParties(tx);
      const attendance = await tx.attendance.create({
        data: { clientId: parties.client.id, area: "trabalhista" },
      });
      const fakes = fakeHandlers();
      const requestKey = newRequestKey();
      const input = (
        extra: Partial<StartWorkflowInput> = {},
      ): StartWorkflowInput => ({
        requestKey,
        definitionId: definition.id,
        clientId: parties.client.id,
        attendanceId: attendance.id,
        startedVia: "ATTENDANCE",
        context: { prioridade: "ALTA" },
        ...extra,
      });
      const start = (value: StartWorkflowInput, now = NOW) =>
        startWorkflowInstance(tx, value, { now, handlers: fakes.registry });
      const casesOfClient = () =>
        tx.workflowInstance.count({
          where: { clientId: parties.client.id, parentInstanceId: null },
        });
      return {
        definition,
        parties,
        attendance,
        fakes,
        requestKey,
        input,
        start,
        casesOfClient,
      };
    }

    it("1. a primeira requestKey cria o caso; a chave fica na instância e o hash no START", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        const first = started(await s.start(s.input()));

        expect(first.instance).toMatchObject({
          startRequestKey: s.requestKey,
          attendanceId: s.attendance.id,
          processId: null,
          rootProcessId: null,
          currentNodeKey: "COLETAR",
        });
        const [startRow] = first.transitions;
        expect(startRow.signalKey).toBe("start");
        expect(readTransitionMetadata(startRow.payload)).toMatchObject({
          stepIndex: 0,
          startRequestHash: expect.stringMatching(/^sha256:/),
        });
        expect(first.subflowEnds).toEqual([]);
      });
    });

    it("2. mesma chave + mesmo input ⇒ ALREADY_STARTED, sem nada novo (mesmo com o caso já andando)", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        const first = started(await s.start(s.input()));
        await dispatchWorkflow(
          tx,
          {
            instanceId: first.instance.id,
            signal: signals.taskDone(first.instance),
          },
          { now: NOW, handlers: s.fakes.registry },
        );
        const calls = s.fakes.calls.length;
        const history = await tx.workflowTransition.count({
          where: { instanceId: first.instance.id },
        });

        // Retry em outro instante, com a chave vinda com espaços da borda.
        const retry = await s.start(
          s.input({ requestKey: `  ${s.requestKey} ` }),
          at(30),
        );
        expect(retry).toMatchObject({
          status: "ALREADY_STARTED",
          originalTransitionId: first.transitions[0].id,
          // Estado ATUAL, não o do START.
          instance: {
            id: first.instance.id,
            currentNodeKey: "AVALIAR",
            lockVersion: 2,
          },
        });
        expect(await s.casesOfClient()).toBe(1);
        expect(s.fakes.calls).toHaveLength(calls);
        expect(
          await tx.workflowTransition.count({
            where: { instanceId: first.instance.id },
          }),
        ).toBe(history);

        // A chave é resolvida ANTES das regras de criação: retirar a versão
        // depois não transforma o retry em erro.
        await tx.workflowDefinition.update({
          where: { id: s.definition.id },
          data: { status: "RETIRED" },
        });
        expect((await s.start(s.input())).status).toBe("ALREADY_STARTED");
      });
    });

    it("3. mesma chave + intenção diferente ⇒ START_REQUEST_KEY_REUSED (409), nada criado", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        const other = await createDefinition(tx, {
          key: "st-root-outra",
          version: 1,
          json: rootJson("st-exame"),
        });
        const otherAttendance = await tx.attendance.create({
          data: { clientId: s.parties.client.id, area: "civil" },
        });
        const first = started(await s.start(s.input()));

        for (const variant of [
          { definitionId: other.id },
          { attendanceId: otherAttendance.id },
          { attendanceId: null },
          { processId: s.parties.process.id },
          { startedVia: "MANUAL" as const },
          { context: { prioridade: "BAIXA" } },
          { payload: { canal: "telefone" } },
          { source: "MIGRATION" as const },
        ]) {
          await expect(s.start(s.input(variant))).rejects.toMatchObject({
            code: "START_REQUEST_KEY_REUSED",
            status: 409,
            details: { instanceId: first.instance.id },
          });
        }
        expect(await s.casesOfClient()).toBe(1);
      });
    });

    it("5. o mesmo atendimento com DUAS requestKeys ⇒ dois casos válidos e independentes", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        const a = started(await s.start(s.input()));
        const b = started(
          await s.start(s.input({ requestKey: newRequestKey() })),
        );

        expect(a.instance.id).not.toBe(b.instance.id);
        for (const created of [a, b]) {
          expect(created.instance).toMatchObject({
            attendanceId: s.attendance.id,
            status: "ACTIVE",
            currentNodeKey: "COLETAR",
          });
        }
        expect(await s.casesOfClient()).toBe(2);
      });
    });

    it("6. processId ainda nulo não prejudica: o retry segue idempotente depois que o caso ganha processo", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        const first = started(await s.start(s.input()));
        // Rodada 4: contrato assinado ⇒ pré-processo ligado ao caso.
        await tx.workflowInstance.update({
          where: { id: first.instance.id },
          data: {
            processId: s.parties.process.id,
            rootProcessId: s.parties.process.id,
          },
        });

        const retry = await s.start(s.input());
        expect(retry).toMatchObject({
          status: "ALREADY_STARTED",
          instance: { rootProcessId: s.parties.process.id },
        });
        // Outra intenção para o mesmo processo continua barrada pelo UNIQUE
        // do caso raiz.
        await expect(
          s.start(
            s.input({
              requestKey: newRequestKey(),
              processId: s.parties.process.id,
            }),
          ),
        ).rejects.toMatchObject({ code: "ROOT_ALREADY_EXISTS" });
        expect(await s.casesOfClient()).toBe(1);
      });
    });

    it("7. subfluxo não depende de startRequestKey (fica NULL; vários convivem)", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        const root = started(await s.start(s.input())).instance;
        const send = (instanceId: number, signal: WorkflowSignalInput) =>
          dispatchWorkflow(
            tx,
            { instanceId, signal },
            { now: NOW, handlers: s.fakes.registry },
          );
        const current = () =>
          tx.workflowInstance.findUniqueOrThrow({ where: { id: root.id } });
        await send(root.id, signals.taskDone(await current()));
        await send(root.id, signals.answer(await current(), "SIM"));
        await send(root.id, signals.domain("EXAME_SOLICITADO", 1)); // 1º filho
        const [first] = await tx.workflowInstance.findMany({
          where: { parentInstanceId: root.id },
        });
        // Filho termina com REFAZER ⇒ o pai abre o 2º filho.
        await send(first.id, signals.judicial("LAUDO_IMPUGNADO", 7001));

        const children = await tx.workflowInstance.findMany({
          where: { parentInstanceId: root.id },
          orderBy: { id: "asc" },
        });
        expect(children.map((c) => [c.sequence, c.startRequestKey])).toEqual([
          [1, null],
          [2, null],
        ]);
        expect((await current()).startRequestKey).toBe(s.requestKey);
      });
    });

    it("requestKey ausente ou vazia ⇒ INVALID_START_REQUEST (400) antes de gravar", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        for (const requestKey of ["", "   ", "x".repeat(201)]) {
          await expect(s.start(s.input({ requestKey }))).rejects.toMatchObject({
            code: "INVALID_START_REQUEST",
            status: 400,
          });
        }
        expect(await s.casesOfClient()).toBe(0);
      });
    });
  },
);
