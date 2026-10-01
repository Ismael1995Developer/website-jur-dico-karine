/**
 * openLegalCase contra PostgreSQL REAL (Rodada 4A): Atendimento → caso
 * trabalhista em ANALISE_VIABILIDADE, idempotência por requestKey, versão
 * (retry usa a ORIGINAL; caso novo usa a maior PUBLISHED) e responsáveis.
 * Tudo em `inRollback` — nada fica no banco.
 */
import { afterAll, describe, expect, it, vi } from "vitest";
import { readTransitionMetadata } from "@/lib/workflow/runtime/metadata";
import {
  DB_TEST_OPTIONS,
  createOffice,
  createTestPrisma,
  inRollback,
  isLocalDb,
  openCase,
  publishCaseBundle,
  tasksOf,
  type Db,
} from "./test-support";

// Rotinas legadas (Ações/Users/Lembretes) usam o `prisma` GLOBAL: aqui ele
// aponta para o MESMO banco descartável dos testes — nunca para o DATABASE_URL
// do .env (karine_dev). Sem WORKFLOW_DB_TEST_URL, uma porta sem servidor.
vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.WORKFLOW_DB_TEST_URL ||
            "postgresql://ninguem@127.0.0.1:1/sem_banco_test",
        },
      },
    }),
  };
});

const assignmentRows = (db: Db, instanceId: number) =>
  db.caseAssignment.findMany({
    where: { workflowInstanceId: instanceId },
    orderBy: { id: "asc" },
  });

describe.skipIf(!isLocalDb)(
  "casos — abrir caso a partir do Atendimento (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    it("1/7. primeiro caso do atendimento: ANALISE_VIABILIDADE, startedVia ATTENDANCE, TITULAR criado antes de qualquer efeito, nenhuma tarefa", async () => {
      await inRollback(prisma, async (tx) => {
        const bundle = await publishCaseBundle(tx);
        const office = await createOffice(tx);

        const result = await openCase(tx, office, {
          definitionKey: bundle.rootKey,
        });

        expect(result.status).toBe("OPENED");
        expect(result.instance).toMatchObject({
          definitionId: bundle.root.id,
          clientId: office.client.id,
          attendanceId: office.attendance.id,
          processId: null,
          parentInstanceId: null,
          startedVia: "ATTENDANCE",
          status: "ACTIVE",
          currentNodeKey: "ANALISE_VIABILIDADE",
          boardColumn: "ANALISE",
        });
        expect(result.definition).toEqual({
          id: bundle.root.id,
          key: bundle.rootKey,
          version: 1,
          name: "Caso Trabalhista",
        });
        const rows = await assignmentRows(tx, result.instance.id);
        expect(rows).toEqual([
          expect.objectContaining({
            role: "TITULAR",
            userId: office.titular.id,
            lawyerId: null,
            activeSlot: `${result.instance.id}:TITULAR`,
            endedAt: null,
            createdById: office.titular.id,
          }),
        ]);
        expect(result.assignments).toEqual(rows);
        // START ⇒ ENTRADA (AUTO) ⇒ decisão: nenhuma tarefa ainda.
        expect(await tasksOf(tx, result.instance.id)).toEqual([]);
        // Responsáveis normalizados vão no START (hash de idempotência).
        const start = await tx.workflowTransition.findFirstOrThrow({
          where: { instanceId: result.instance.id, signalType: "START" },
        });
        expect(start.payload).toMatchObject({
          signalPayload: {
            assignments: { TITULAR: { userId: office.titular.id } },
          },
        });
        expect(readTransitionMetadata(start.payload)?.startRequestHash).toMatch(
          /^sha256:/,
        );
        // Auditoria da atribuição.
        expect(
          await tx.auditLog.count({
            where: {
              action: "CASE_ASSIGN",
              entityType: "WorkflowInstance",
              entityId: String(result.instance.id),
            },
          }),
        ).toBe(1);
      });
    });

    it("2. o mesmo atendimento abre um SEGUNDO caso independente (requestKey própria)", async () => {
      await inRollback(prisma, async (tx) => {
        const bundle = await publishCaseBundle(tx);
        const office = await createOffice(tx);
        const first = await openCase(tx, office, {
          definitionKey: bundle.rootKey,
        });
        const second = await openCase(tx, office, {
          definitionKey: bundle.rootKey,
        });

        expect(first.status).toBe("OPENED");
        expect(second.status).toBe("OPENED");
        expect(second.instance.id).not.toBe(first.instance.id);
        expect(
          await tx.workflowInstance.count({
            where: {
              attendanceId: office.attendance.id,
              parentInstanceId: null,
            },
          }),
        ).toBe(2);
      });
    });

    it("3. retry com a mesma requestKey e a mesma intenção ⇒ ALREADY_OPENED, nada novo", async () => {
      await inRollback(prisma, async (tx) => {
        const bundle = await publishCaseBundle(tx);
        const office = await createOffice(tx);
        const requestKey = "abrir-caso:retry-1";
        const first = await openCase(tx, office, {
          definitionKey: bundle.rootKey,
          requestKey,
        });
        const again = await openCase(tx, office, {
          definitionKey: bundle.rootKey,
          requestKey,
        });

        expect(again).toMatchObject({
          status: "ALREADY_OPENED",
          instance: { id: first.instance.id },
          definition: { id: bundle.root.id },
        });
        expect(
          await tx.workflowInstance.count({
            where: { startRequestKey: requestKey },
          }),
        ).toBe(1);
        expect(await assignmentRows(tx, first.instance.id)).toHaveLength(1);
      });
    });

    it("4. mesma requestKey com responsáveis diferentes ⇒ START_REQUEST_KEY_REUSED, nada criado", async () => {
      await inRollback(prisma, async (tx) => {
        const bundle = await publishCaseBundle(tx);
        const office = await createOffice(tx);
        const requestKey = "abrir-caso:reuso";
        const first = await openCase(tx, office, {
          definitionKey: bundle.rootKey,
          requestKey,
        });

        await expect(
          openCase(tx, office, {
            definitionKey: bundle.rootKey,
            requestKey,
            assignments: {
              titular: { userId: office.titular.id },
              executor: { userId: office.executor.id },
            },
          }),
        ).rejects.toMatchObject({
          code: "START_REQUEST_KEY_REUSED",
          status: 409,
        });
        expect(await assignmentRows(tx, first.instance.id)).toHaveLength(1);
      });
    });

    it("5/6. caso na v1; v2 publicada depois: retry segue ALREADY_OPENED na v1, requestKey nova usa a v2", async () => {
      await inRollback(prisma, async (tx) => {
        const v1 = await publishCaseBundle(tx);
        const office = await createOffice(tx);
        const requestKey = "abrir-caso:antes-da-v2";
        const original = await openCase(tx, office, {
          definitionKey: v1.rootKey,
          requestKey,
        });
        expect(original.definition.version).toBe(1);

        const v2 = await publishCaseBundle(tx, {
          prefix: v1.prefix,
          version: 2,
        });
        expect(v2.root.version).toBe(2);

        const retry = await openCase(tx, office, {
          definitionKey: v1.rootKey,
          requestKey,
        });
        expect(retry).toMatchObject({
          status: "ALREADY_OPENED",
          instance: { id: original.instance.id, definitionId: v1.root.id },
          definition: { id: v1.root.id, version: 1 },
        });

        const fresh = await openCase(tx, office, { definitionKey: v1.rootKey });
        expect(fresh).toMatchObject({
          status: "OPENED",
          instance: { definitionId: v2.root.id },
          definition: { id: v2.root.id, version: 2 },
        });
      });
    });

    it("requestKey já usada com OUTRA definitionKey ⇒ START_REQUEST_KEY_REUSED", async () => {
      await inRollback(prisma, async (tx) => {
        const bundle = await publishCaseBundle(tx);
        const office = await createOffice(tx);
        const requestKey = "abrir-caso:outra-key";
        await openCase(tx, office, {
          definitionKey: bundle.rootKey,
          requestKey,
        });
        await expect(
          openCase(tx, office, {
            definitionKey: `${bundle.prefix}pericia`,
            requestKey,
          }),
        ).rejects.toMatchObject({ code: "START_REQUEST_KEY_REUSED" });
      });
    });

    it.each([
      [
        "8. TITULAR Lawyer externo",
        (o: Office) => ({ titular: { lawyerId: o.lawyer.id } }),
      ],
      ["9. TITULAR ausente", () => ({})],
      [
        "10. TITULAR inativo",
        (o: Office) => ({ titular: { userId: o.inactive.id } }),
      ],
      [
        "TITULAR de fora do escritório",
        (o: Office) => ({ titular: { userId: o.outsider.id } }),
      ],
      ["TITULAR inexistente", () => ({ titular: { userId: 999_999_999 } })],
      [
        "EXECUTOR Lawyer de outro escritório",
        (o: Office) => ({
          titular: { userId: o.titular.id },
          executor: { lawyerId: o.lawyer.id + 999_999 },
        }),
      ],
    ])(
      "%s ⇒ CASE_ASSIGNMENT_INVALID, nenhum caso criado",
      async (_label, build) => {
        await inRollback(prisma, async (tx) => {
          const bundle = await publishCaseBundle(tx);
          const office = await createOffice(tx);
          await expect(
            openCase(tx, office, {
              definitionKey: bundle.rootKey,
              assignments: build(office) as never,
            }),
          ).rejects.toMatchObject({
            code: "CASE_ASSIGNMENT_INVALID",
            status: 422,
          });
          expect(
            await tx.workflowInstance.count({
              where: { clientId: office.client.id },
            }),
          ).toBe(0);
        });
      },
    );

    it("11. o mesmo User nos três papéis", async () => {
      await inRollback(prisma, async (tx) => {
        const bundle = await publishCaseBundle(tx);
        const office = await createOffice(tx);
        const me = { userId: office.titular.id };
        const result = await openCase(tx, office, {
          definitionKey: bundle.rootKey,
          assignments: { titular: me, processual: me, executor: me },
        });
        expect(
          (await assignmentRows(tx, result.instance.id)).map((row) => [
            row.role,
            row.userId,
          ]),
        ).toEqual([
          ["TITULAR", office.titular.id],
          ["PROCESSUAL", office.titular.id],
          ["EXECUTOR", office.titular.id],
        ]);
      });
    });

    it("PROCESSUAL/EXECUTOR aceitam Lawyer externo do escritório", async () => {
      await inRollback(prisma, async (tx) => {
        const bundle = await publishCaseBundle(tx);
        const office = await createOffice(tx);
        const result = await openCase(tx, office, {
          definitionKey: bundle.rootKey,
          assignments: {
            titular: { userId: office.titular.id },
            processual: { lawyerId: office.lawyer.id },
            executor: { lawyerId: office.lawyer.id },
          },
        });
        expect(
          (await assignmentRows(tx, result.instance.id)).map((row) => [
            row.role,
            row.lawyerId,
          ]),
        ).toEqual([
          ["TITULAR", null],
          ["PROCESSUAL", office.lawyer.id],
          ["EXECUTOR", office.lawyer.id],
        ]);
      });
    });

    it("tenant: atendimento de outro escritório ⇒ não encontrado; a área do atendimento não é exigida", async () => {
      await inRollback(prisma, async (tx) => {
        const bundle = await publishCaseBundle(tx);
        const office = await createOffice(tx);
        const otherOffice = await createOffice(tx);
        await expect(
          openCase(tx, office, {
            definitionKey: bundle.rootKey,
            attendanceId: otherOffice.attendance.id,
          }),
        ).rejects.toMatchObject({ status: 404 });

        const familia = await tx.attendance.create({
          data: {
            clientId: office.client.id,
            area: "familia",
            tenantId: office.tenantId,
          },
        });
        const result = await openCase(tx, office, {
          definitionKey: bundle.rootKey,
          attendanceId: familia.id,
        });
        expect(result.status).toBe("OPENED");
      });
    });

    it("definition inexistente ⇒ CASE_DEFINITION_NOT_FOUND; só RETIRED ⇒ DEFINITION_NOT_STARTABLE", async () => {
      await inRollback(prisma, async (tx) => {
        const office = await createOffice(tx);
        await expect(
          openCase(tx, office, { definitionKey: "nao-existe-trabalhista" }),
        ).rejects.toMatchObject({
          code: "CASE_DEFINITION_NOT_FOUND",
          status: 404,
        });

        const bundle = await publishCaseBundle(tx);
        await tx.workflowDefinition.update({
          where: { id: bundle.root.id },
          data: { status: "RETIRED" },
        });
        await expect(
          openCase(tx, office, { definitionKey: bundle.rootKey }),
        ).rejects.toMatchObject({
          code: "DEFINITION_NOT_STARTABLE",
          status: 409,
        });
      });
    });
  },
);

type Office = Awaited<ReturnType<typeof createOffice>>;
