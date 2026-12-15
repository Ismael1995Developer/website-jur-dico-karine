/**
 * Workflow Rodada 1 — relações e constraints dos models novos contra um
 * PostgreSQL REAL (UNIQUE, CHECKs e o trigger de imutabilidade vivem no
 * banco, não em lógica pura). Fora da suíte padrão: `describe.skipIf` pula
 * sem falhar quando WORKFLOW_DB_TEST_URL não está definida.
 *
 * Rodar de propósito (banco LOCAL já migrado — de preferência um banco
 * descartável, ex. criado com `createdb` + `prisma migrate deploy`):
 *   WORKFLOW_DB_TEST_URL="postgresql://karine:karine_dev_pw@localhost:5433/<banco>?schema=public" \
 *     npx vitest run src/lib/workflow/foundation.integration.test.ts
 *
 * Segurança: só aceita host localhost/127.0.0.1, e TODO teste roda dentro
 * de uma transação que é SEMPRE desfeita (rollback) — nada persiste, nem em
 * caso de sucesso.
 */
import { afterAll, describe, expect, it } from "vitest";
import { type Prisma } from "@prisma/client";
import { createPrismaClient } from "../prisma-client";

const dbUrl = process.env.WORKFLOW_DB_TEST_URL ?? "";
const isLocalDb = /@(localhost|127\.0\.0\.1)[:/]/.test(dbUrl);

class Rollback extends Error {
  constructor() {
    super("rollback-intencional (nenhuma violação ocorreu)");
  }
}

type Tx = Prisma.TransactionClient;

describe.skipIf(!isLocalDb)(
  "Workflow Rodada 1 — models novos no PostgreSQL",
  () => {
    const prisma = createPrismaClient(dbUrl);
    afterAll(() => prisma.$disconnect());

    /** Roda `fn` e desfaz tudo no fim. */
    async function inRollback(fn: (tx: Tx) => Promise<void>) {
      await expect(
        prisma.$transaction(
          async (tx) => {
            await fn(tx);
            throw new Rollback();
          },
          { timeout: 20_000 },
        ),
      ).rejects.toBeInstanceOf(Rollback);
    }

    /** Uma violação aborta a transação no Postgres — por isso cada violação
     * esperada roda na SUA transação (com o próprio setup) e é desfeita. */
    async function expectRejected(
      fn: (tx: Tx) => Promise<unknown>,
      pattern: RegExp,
    ) {
      await expect(
        prisma.$transaction(
          async (tx) => {
            await fn(tx);
            throw new Rollback();
          },
          { timeout: 20_000 },
        ),
      ).rejects.toThrow(pattern);
    }

    async function seed(tx: Tx) {
      const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const user = await tx.user.create({
        data: {
          name: "Karine (teste WF)",
          email: `wf-${stamp}@teste.local`,
          passwordHash: "x",
          oabNumber: "137.760",
          oabState: "RS",
        },
      });
      const client = await tx.client.create({ data: { name: "Cliente WF" } });
      const attendance = await tx.attendance.create({
        data: { clientId: client.id, area: "trabalhista" },
      });
      const process = await tx.process.create({
        data: {
          clientId: client.id,
          area: "trabalhista",
          status: "pre_protocolo",
        },
      });
      const lawyer = await tx.lawyer.create({
        data: { name: "Parceiro externo WF", oab: "RS 99.999" },
      });
      const definition = await tx.workflowDefinition.create({
        data: {
          key: `trabalhista-${stamp}`,
          area: "trabalhista",
          name: "Trabalhista",
          version: 1,
          definition: { nodes: [] },
        },
      });
      return { user, client, attendance, process, lawyer, definition };
    }
    type Fixture = Awaited<ReturnType<typeof seed>>;

    function caseData(
      f: Fixture,
      extra: Partial<Prisma.WorkflowInstanceUncheckedCreateInput> = {},
    ): Prisma.WorkflowInstanceUncheckedCreateInput {
      return {
        definitionId: f.definition.id,
        clientId: f.client.id,
        currentNodeKey: "ANALISE",
        boardColumn: "ANALISE",
        startedVia: "ATTENDANCE",
        ...extra,
      };
    }

    function rootWithProcess(f: Fixture) {
      return caseData(f, {
        processId: f.process.id,
        rootProcessId: f.process.id,
      });
    }

    /* ---------------------------- WorkflowInstance ---------------------------- */

    it("caso nasce SEM Process; um Atendimento pode originar vários casos independentes", async () => {
      await inRollback(async (tx) => {
        const f = await seed(tx);
        const first = await tx.workflowInstance.create({
          data: caseData(f, { attendanceId: f.attendance.id }),
        });
        await tx.workflowInstance.create({
          data: caseData(f, { attendanceId: f.attendance.id }),
        });

        expect(first).toMatchObject({
          processId: null,
          rootProcessId: null,
          status: "ACTIVE",
          nodeVisit: 1,
          lockVersion: 0,
          context: {},
        });
        const attendance = await tx.attendance.findUnique({
          where: { id: f.attendance.id },
          include: { workflowInstances: true },
        });
        expect(attendance?.workflowInstances).toHaveLength(2);
      });
    });

    it("no máximo UM caso raiz por Process (UNIQUE rootProcessId)", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        await tx.workflowInstance.create({ data: rootWithProcess(f) });
        await tx.workflowInstance.create({ data: rootWithProcess(f) });
      }, /rootProcessId/);
    });

    it("subfluxos (perícia, recursos) usam o mesmo Process sem conflitar com a regra da raiz", async () => {
      await inRollback(async (tx) => {
        const f = await seed(tx);
        const root = await tx.workflowInstance.create({
          data: rootWithProcess(f),
        });
        const sub = (subflowKey: string, sequence: number) =>
          tx.workflowInstance.create({
            data: caseData(f, {
              processId: f.process.id,
              parentInstanceId: root.id,
              subflowKey,
              sequence,
              startedVia: "SUBFLOW",
            }),
          });
        await sub("PERICIA", 1);
        await sub("RECURSO", 1);
        await sub("RECURSO", 2);

        const loaded = await tx.workflowInstance.findUnique({
          where: { id: root.id },
          include: { subflows: true, process: true, client: true },
        });
        expect(loaded?.subflows).toHaveLength(3);
        expect(loaded?.process?.id).toBe(f.process.id);
        expect(loaded?.client.id).toBe(f.client.id);
      });
    });

    it("mesmo subfluxo com a mesma sequência sob o mesmo pai é recusado", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const root = await tx.workflowInstance.create({ data: caseData(f) });
        const data = caseData(f, {
          parentInstanceId: root.id,
          subflowKey: "RECURSO",
          sequence: 1,
          startedVia: "SUBFLOW",
        });
        await tx.workflowInstance.create({ data });
        await tx.workflowInstance.create({ data });
      }, /parentInstanceId|subflowKey|sequence/);
    });

    it("raiz com processId mas sem rootProcessId é recusada (CHECK — a aplicação grava os dois juntos)", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        await tx.workflowInstance.create({
          data: caseData(f, { processId: f.process.id }),
        });
      }, /WorkflowInstance_root_process_check/);
    });

    it("subfluxo com rootProcessId preenchido é recusado (CHECK)", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const root = await tx.workflowInstance.create({ data: caseData(f) });
        await tx.workflowInstance.create({
          data: caseData(f, {
            parentInstanceId: root.id,
            subflowKey: "PERICIA",
            processId: f.process.id,
            rootProcessId: f.process.id,
          }),
        });
      }, /WorkflowInstance_root_process_check/);
    });

    it("subfluxo sem subflowKey (ou raiz com subflowKey) é recusado (CHECK)", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const root = await tx.workflowInstance.create({ data: caseData(f) });
        await tx.workflowInstance.create({
          data: caseData(f, { parentInstanceId: root.id }),
        });
      }, /WorkflowInstance_subflow_check/);
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        await tx.workflowInstance.create({
          data: caseData(f, { subflowKey: "PERICIA" }),
        });
      }, /WorkflowInstance_subflow_check/);
    });

    /* ----------------------------- CaseAssignment ----------------------------- */

    function slot(instanceId: number, role: string) {
      return `${instanceId}:${role}`;
    }

    it("dois EXECUTOR ativos no mesmo caso são recusados (UNIQUE activeSlot)", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const wf = await tx.workflowInstance.create({ data: caseData(f) });
        await tx.caseAssignment.create({
          data: {
            workflowInstanceId: wf.id,
            role: "EXECUTOR",
            userId: f.user.id,
            activeSlot: slot(wf.id, "EXECUTOR"),
          },
        });
        await tx.caseAssignment.create({
          data: {
            workflowInstanceId: wf.id,
            role: "EXECUTOR",
            lawyerId: f.lawyer.id,
            activeSlot: slot(wf.id, "EXECUTOR"),
          },
        });
      }, /activeSlot/);
    });

    it("troca preserva histórico: encerra o vigente (libera o slot) e cria outro — executor pode ser Lawyer externo", async () => {
      await inRollback(async (tx) => {
        const f = await seed(tx);
        const wf = await tx.workflowInstance.create({ data: caseData(f) });
        const first = await tx.caseAssignment.create({
          data: {
            workflowInstanceId: wf.id,
            role: "EXECUTOR",
            userId: f.user.id,
            activeSlot: slot(wf.id, "EXECUTOR"),
          },
        });
        // TITULAR e PROCESSUAL ativos ao mesmo tempo: slots diferentes.
        await tx.caseAssignment.create({
          data: {
            workflowInstanceId: wf.id,
            role: "TITULAR",
            userId: f.user.id,
            activeSlot: slot(wf.id, "TITULAR"),
          },
        });
        await tx.caseAssignment.update({
          where: { id: first.id },
          data: { endedAt: new Date(), activeSlot: null, reason: "Troca" },
        });
        await tx.caseAssignment.create({
          data: {
            workflowInstanceId: wf.id,
            role: "EXECUTOR",
            lawyerId: f.lawyer.id,
            activeSlot: slot(wf.id, "EXECUTOR"),
          },
        });

        const executors = await tx.caseAssignment.findMany({
          where: { workflowInstanceId: wf.id, role: "EXECUTOR" },
          orderBy: { id: "asc" },
          include: { user: true, lawyer: true },
        });
        expect(executors).toHaveLength(2);
        expect(executors[0]).toMatchObject({ activeSlot: null });
        expect(executors[0].endedAt).not.toBeNull();
        expect(executors[0].user?.id).toBe(f.user.id);
        expect(executors[1]).toMatchObject({ endedAt: null, userId: null });
        expect(executors[1].lawyer?.id).toBe(f.lawyer.id);
      });
    });

    it("assignment aponta para exatamente UMA pessoa (User OU Lawyer) — CHECK", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const wf = await tx.workflowInstance.create({ data: caseData(f) });
        await tx.caseAssignment.create({
          data: {
            workflowInstanceId: wf.id,
            role: "EXECUTOR",
            userId: f.user.id,
            lawyerId: f.lawyer.id,
            activeSlot: slot(wf.id, "EXECUTOR"),
          },
        });
      }, /CaseAssignment_person_check/);
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const wf = await tx.workflowInstance.create({ data: caseData(f) });
        await tx.caseAssignment.create({
          data: {
            workflowInstanceId: wf.id,
            role: "EXECUTOR",
            activeSlot: slot(wf.id, "EXECUTOR"),
          },
        });
      }, /CaseAssignment_person_check/);
    });

    it("activeSlot fora do formato, ou preenchido em vínculo encerrado, é recusado — CHECK", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const wf = await tx.workflowInstance.create({ data: caseData(f) });
        await tx.caseAssignment.create({
          data: {
            workflowInstanceId: wf.id,
            role: "EXECUTOR",
            userId: f.user.id,
            activeSlot: slot(wf.id + 1, "EXECUTOR"),
          },
        });
      }, /CaseAssignment_active_slot_check/);
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const wf = await tx.workflowInstance.create({ data: caseData(f) });
        await tx.caseAssignment.create({
          data: {
            workflowInstanceId: wf.id,
            role: "EXECUTOR",
            userId: f.user.id,
            endedAt: new Date(),
            activeSlot: slot(wf.id, "EXECUTOR"),
          },
        });
      }, /CaseAssignment_active_slot_check/);
    });

    it("papel fora de TITULAR/PROCESSUAL/EXECUTOR (ex.: parceiro financeiro) é recusado — CHECK", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const wf = await tx.workflowInstance.create({ data: caseData(f) });
        await tx.caseAssignment.create({
          data: {
            workflowInstanceId: wf.id,
            role: "PARCEIRO",
            lawyerId: f.lawyer.id,
            activeSlot: slot(wf.id, "PARCEIRO"),
          },
        });
      }, /CaseAssignment_role_check/);
    });

    /* --------------------------- WorkflowDefinition --------------------------- */

    async function published(tx: Tx, f: Fixture) {
      return tx.workflowDefinition.update({
        where: { id: f.definition.id },
        data: {
          status: "PUBLISHED",
          checksum: "sha256:abc",
          publishedAt: new Date(),
          publishedById: f.user.id,
        },
      });
    }

    it("key + version é único", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        await tx.workflowDefinition.create({
          data: {
            key: f.definition.key,
            area: "trabalhista",
            name: "Duplicada",
            version: 1,
            definition: {},
          },
        });
      }, /key|version/);
    });

    it("PUBLISHED sem checksum/publishedAt é recusado — CHECK", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        await tx.workflowDefinition.update({
          where: { id: f.definition.id },
          data: { status: "PUBLISHED" },
        });
      }, /WorkflowDefinition_status_check/);
    });

    it("DRAFT é editável; publicada tem conteúdo imutável (trigger)", async () => {
      await inRollback(async (tx) => {
        const f = await seed(tx);
        await tx.workflowDefinition.update({
          where: { id: f.definition.id },
          data: { definition: { nodes: ["ANALISE"] }, name: "Trabalhista v1" },
        });
      });
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        await published(tx, f);
        await tx.workflowDefinition.update({
          where: { id: f.definition.id },
          data: { definition: { nodes: ["OUTRO"] } },
        });
      }, /imutável/);
    });

    it("publicada pode ser aposentada (RETIRED), mas nunca volta a DRAFT nem é apagada", async () => {
      await inRollback(async (tx) => {
        const f = await seed(tx);
        await published(tx, f);
        const retired = await tx.workflowDefinition.update({
          where: { id: f.definition.id },
          data: { status: "RETIRED" },
        });
        expect(retired.status).toBe("RETIRED");
      });
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        await published(tx, f);
        await tx.workflowDefinition.update({
          where: { id: f.definition.id },
          data: { status: "DRAFT" },
        });
      }, /imutável/);
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        await published(tx, f);
        await tx.workflowDefinition.delete({ where: { id: f.definition.id } });
      }, /não pode ser apagada/);
    });

    it("excluir o User que publicou não é bloqueado pelo trigger (FK SET NULL em publishedById)", async () => {
      await inRollback(async (tx) => {
        const f = await seed(tx);
        await published(tx, f);
        await tx.user.delete({ where: { id: f.user.id } });
        const def = await tx.workflowDefinition.findUnique({
          where: { id: f.definition.id },
        });
        expect(def?.publishedById).toBeNull();
        expect(def?.status).toBe("PUBLISHED");
      });
    });

    /* ----------------- Transition / Effect / JudicialEvent ----------------- */

    it("transição e efeito: relações básicas; mesmo signalKey/effectKey na mesma instância é recusado", async () => {
      await inRollback(async (tx) => {
        const f = await seed(tx);
        const wf = await tx.workflowInstance.create({
          data: rootWithProcess(f),
        });
        const event = await tx.judicialEvent.create({
          data: {
            processId: f.process.id,
            type: "INTIMACAO",
            dedupeKey: "manual:1",
            occurredAt: new Date(),
            createdById: f.user.id,
          },
        });
        const transition = await tx.workflowTransition.create({
          data: {
            instanceId: wf.id,
            signalType: "JUDICIAL_EVENT",
            signalKey: `judicial-event:${event.id}`,
            fromNodeKey: "PROTOCOLADO",
            toNodeKey: "REPLICA",
            judicialEventId: event.id,
            actorId: f.user.id,
            source: "USER",
          },
        });
        await tx.workflowEffect.create({
          data: {
            instanceId: wf.id,
            transitionId: transition.id,
            effectKey: "REPLICA#1:task",
            kind: "CREATE_TASK",
            targetType: "LegalAction",
            targetId: 1,
          },
        });
        await tx.judicialEvent.update({
          where: { id: event.id },
          data: {
            status: "APPLIED",
            appliedInstanceId: wf.id,
            appliedAt: new Date(),
          },
        });

        const loaded = await tx.workflowInstance.findUnique({
          where: { id: wf.id },
          include: {
            transitions: { include: { effects: true, judicialEvent: true } },
            appliedJudicialEvents: true,
          },
        });
        expect(event).toMatchObject({ source: "MANUAL", status: "PENDING" });
        expect(loaded?.transitions[0].effects).toHaveLength(1);
        expect(loaded?.transitions[0].judicialEvent?.id).toBe(event.id);
        expect(loaded?.appliedJudicialEvents).toHaveLength(1);
      });

      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const wf = await tx.workflowInstance.create({ data: caseData(f) });
        const data = {
          instanceId: wf.id,
          signalType: "OPTION",
          signalKey: "sig-1",
          toNodeKey: "DOCUMENTOS",
          source: "USER",
        };
        await tx.workflowTransition.create({ data });
        await tx.workflowTransition.create({ data });
      }, /signalKey/);

      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const wf = await tx.workflowInstance.create({ data: caseData(f) });
        const transition = await tx.workflowTransition.create({
          data: {
            instanceId: wf.id,
            signalType: "START",
            signalKey: "start",
            toNodeKey: "ANALISE",
            source: "SYSTEM",
          },
        });
        const data = {
          instanceId: wf.id,
          transitionId: transition.id,
          effectKey: "ANALISE#1:task",
          kind: "CREATE_TASK",
        };
        await tx.workflowEffect.create({ data });
        await tx.workflowEffect.create({ data });
      }, /effectKey/);
    });

    it("evento judicial com a mesma dedupeKey no mesmo processo é recusado", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const data = {
          processId: f.process.id,
          type: "INTIMACAO",
          source: "API",
          provider: "DJEN",
          externalId: "123",
          dedupeKey: "DJEN:123",
          occurredAt: new Date(),
        };
        await tx.judicialEvent.create({ data });
        await tx.judicialEvent.create({ data });
      }, /dedupeKey/);
    });

    /* -------------------------- tabelas legadas ------------------------- */

    it("Attendance com caso não pode ser apagado fisicamente (FK RESTRICT)", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        await tx.workflowInstance.create({
          data: caseData(f, { attendanceId: f.attendance.id }),
        });
        await tx.attendance.delete({ where: { id: f.attendance.id } });
      }, /WorkflowInstance_attendanceId_fkey|Foreign key/i);
    });

    it("LegalAction vira tarefa do caso (vínculo opcional); ação avulsa continua funcionando; checklist com required/completedBy", async () => {
      await inRollback(async (tx) => {
        const f = await seed(tx);
        const wf = await tx.workflowInstance.create({ data: caseData(f) });
        const stage = await tx.legalActionStage.create({
          data: {
            key: `WF_TESTE_${Date.now()}`,
            name: "Teste",
            pipeline: { connect: { key: "GERAL" } },
          },
        });
        const task = await tx.legalAction.create({
          data: {
            title: "Elaborar inicial",
            actionType: "Petição inicial",
            clientId: f.client.id,
            stageId: stage.id,
            responsibleId: f.user.id,
            workflowInstanceId: wf.id,
            checklist: {
              create: [
                {
                  title: "RG",
                  completed: true,
                  completedAt: new Date(),
                  completedById: f.user.id,
                },
                { title: "CTPS", required: false },
              ],
            },
          },
          include: { checklist: { orderBy: { id: "asc" } } },
        });
        const standalone = await tx.legalAction.create({
          data: {
            title: "Consulta avulsa",
            actionType: "Consulta",
            clientId: f.client.id,
            stageId: stage.id,
          },
        });

        expect(standalone.workflowInstanceId).toBeNull();
        expect(task.checklist[0]).toMatchObject({
          required: true,
          completedById: f.user.id,
        });
        expect(task.checklist[1]).toMatchObject({
          required: false,
          completedAt: null,
        });
        const loaded = await tx.workflowInstance.findUnique({
          where: { id: wf.id },
          include: { tasks: true },
        });
        expect(loaded?.tasks.map((t) => t.id)).toEqual([task.id]);
      });
    });

    it("Deadline/Hearing/Contract/User: campos novos opcionais ou com default retrocompatível", async () => {
      await inRollback(async (tx) => {
        const f = await seed(tx);
        const deadline = await tx.deadline.create({
          data: {
            processId: f.process.id,
            title: "Legado",
            dueDate: new Date(),
          },
        });
        expect(deadline).toMatchObject({
          origin: "MANUAL",
          kind: null,
          isFatal: false,
          fatalConfirmedAt: null,
          canceledAt: null,
        });
        const hearing = await tx.hearing.create({
          data: { processId: f.process.id, date: new Date(), type: "UNA" },
        });
        expect(hearing.origin).toBe("MANUAL");

        const contract = await tx.contract.create({
          data: {
            clientId: f.client.id,
            area: "trabalhista",
            signedAt: new Date(),
          },
        });
        expect(contract).toMatchObject({
          signatureMethod: null,
          requestKey: null,
        });
        expect(f.user).toMatchObject({ oabNumber: "137.760", oabState: "RS" });
      });

      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const data = {
          clientId: f.client.id,
          area: "trabalhista",
          signedAt: new Date(),
          signatureMethod: "DIGITAL",
          requestKey: "confirmacao-1",
        };
        await tx.contract.create({ data });
        await tx.contract.create({ data });
      }, /requestKey/);
    });

    /* ------ Deadline: dueDate é a única data definitiva; isFatal + confirmação ------ */

    function judicialDeadline(
      f: Fixture,
      extra: Partial<Prisma.DeadlineUncheckedCreateInput> = {},
    ): Prisma.DeadlineUncheckedCreateInput {
      return {
        processId: f.process.id,
        title: "Réplica",
        dueDate: new Date("2026-10-14T15:00:00Z"),
        kind: "JUDICIAL",
        origin: "WORKFLOW",
        intimationAt: new Date("2026-10-01T15:00:00Z"),
        countingRule: "CLT_DIAS_UTEIS",
        countDays: 8,
        ...extra,
      };
    }

    function confirmedFatal(f: Fixture) {
      return {
        isFatal: true,
        fatalConfirmedAt: new Date("2026-10-02T12:00:00Z"),
        fatalConfirmedById: f.user.id,
      };
    }

    it("1. Deadline legado: isFatal=false (default) e confirmação nula — válido e editável", async () => {
      await inRollback(async (tx) => {
        const f = await seed(tx);
        const legacy = await tx.deadline.create({
          data: {
            processId: f.process.id,
            title: "Prazo antigo",
            dueDate: new Date(),
          },
        });
        const done = await tx.deadline.update({
          where: { id: legacy.id },
          data: { completedAt: new Date(), completedById: f.user.id },
        });
        expect(done).toMatchObject({
          kind: null,
          origin: "MANUAL",
          isFatal: false,
          suggestedDueDate: null,
          fatalConfirmedAt: null,
          fatalConfirmedById: null,
        });
      });
    });

    it("2. isFatal=true sem a confirmação completa (quem E quando) é recusado — CHECK", async () => {
      for (const metadata of ["none", "at", "by"] as const) {
        await expectRejected(async (tx) => {
          const f = await seed(tx);
          await tx.deadline.create({
            data: judicialDeadline(f, {
              isFatal: true,
              ...(metadata === "at" && { fatalConfirmedAt: new Date() }),
              ...(metadata === "by" && { fatalConfirmedById: f.user.id }),
            }),
          });
        }, /Deadline_fatal_confirmation_check/);
      }
    });

    it("3. prazo fatal completo (dueDate + isFatal + confirmedAt + confirmedBy) é aceito", async () => {
      await inRollback(async (tx) => {
        const f = await seed(tx);
        const fatal = await tx.deadline.create({
          data: judicialDeadline(f, confirmedFatal(f)),
          include: { fatalConfirmedBy: true },
        });
        expect(fatal).toMatchObject({
          dueDate: new Date("2026-10-14T15:00:00Z"),
          isFatal: true,
          fatalConfirmedAt: new Date("2026-10-02T12:00:00Z"),
          intimationAt: new Date("2026-10-01T15:00:00Z"),
          countingRule: "CLT_DIAS_UTEIS",
          countDays: 8,
        });
        expect(fatal.fatalConfirmedBy?.id).toBe(f.user.id);
      });
    });

    it("4. suggestedDueDate pode diferir de dueDate (usuário corrigiu a sugestão) — auditável", async () => {
      await inRollback(async (tx) => {
        const f = await seed(tx);
        const corrected = await tx.deadline.create({
          data: judicialDeadline(f, {
            suggestedDueDate: new Date("2026-10-13T15:00:00Z"),
            dueDate: new Date("2026-10-14T15:00:00Z"),
            ...confirmedFatal(f),
          }),
        });
        expect(corrected.suggestedDueDate).toEqual(
          new Date("2026-10-13T15:00:00Z"),
        );
        expect(corrected.dueDate).toEqual(new Date("2026-10-14T15:00:00Z"));
      });
    });

    it("5. isFatal=false com metadados de confirmação preenchidos é recusado — CHECK", async () => {
      for (const metadata of ["both", "at", "by"] as const) {
        await expectRejected(async (tx) => {
          const f = await seed(tx);
          await tx.deadline.create({
            data: judicialDeadline(f, {
              isFatal: false,
              ...(metadata !== "by" && { fatalConfirmedAt: new Date() }),
              ...(metadata !== "at" && { fatalConfirmedById: f.user.id }),
            }),
          });
        }, /Deadline_fatal_confirmation_check/);
      }
    });

    it("6. excluir o usuário que confirmou o prazo fatal é bloqueado (FK RESTRICT)", async () => {
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        await tx.deadline.create({
          data: judicialDeadline(f, confirmedFatal(f)),
        });
        await tx.user.delete({ where: { id: f.user.id } });
      }, /Deadline_fatalConfirmedById_fkey|Foreign key/i);
    });

    /* --------------- Checklist: remoção lógica, pelo repositório real --------------- */

    async function actionWithChecklist(tx: Tx, f: Fixture) {
      const stage = await tx.legalActionStage.create({
        data: {
          key: `WF_CHECK_${Date.now()}`,
          name: "Teste",
          pipeline: { connect: { key: "GERAL" } },
        },
      });
      const action = await tx.legalAction.create({
        data: {
          title: "Reunir documentos",
          actionType: "Documentos",
          clientId: f.client.id,
          stageId: stage.id,
          checklist: {
            create: [
              {
                title: "RG",
                position: 0,
                completed: true,
                completedAt: new Date("2026-09-01T10:00:00Z"),
                completedById: f.user.id,
              },
              { title: "CPF", position: 1 },
              { title: "CTPS", position: 2, required: false },
            ],
          },
        },
        include: { checklist: { orderBy: { position: "asc" } } },
      });
      return action;
    }

    it("remover item (já concluído) pelo repositório: a linha fica, com removedAt/removedBy e a conclusão preservada; a lista operacional não o traz; salvar de novo não ressuscita", async () => {
      const { updateLegalAction, getLegalAction } = await import(
        "@/lib/acoes/repository"
      );
      await inRollback(async (tx) => {
        const f = await seed(tx);
        const action = await actionWithChecklist(tx, f);
        const [rg, cpf, ctps] = action.checklist;

        const afterRemoval = await updateLegalAction(
          action.id,
          {
            checklist: [
              { id: cpf.id, title: "CPF", completed: false },
              { id: ctps.id, title: "CTPS", completed: false },
            ],
            checklistRemovedIds: [rg.id],
          },
          f.user.id,
          tx,
        );

        // Lista operacional (DTO): sem o removido, ativos renumerados.
        expect(
          afterRemoval.checklist.map((item) => [item.id, item.position]),
        ).toEqual([
          [cpf.id, 0],
          [ctps.id, 1],
        ]);
        // Histórico: a linha continua no banco.
        const rows = await tx.legalActionChecklistItem.findMany({
          where: { actionId: action.id },
          orderBy: { id: "asc" },
        });
        expect(rows).toHaveLength(3);
        const removed = rows.find((row) => row.id === rg.id)!;
        expect(removed.removedAt).not.toBeNull();
        expect(removed).toMatchObject({
          removedById: f.user.id,
          completed: true,
          completedAt: new Date("2026-09-01T10:00:00Z"),
          completedById: f.user.id,
        });

        // Salvar de novo o que a UI mostra (+ a mesma remoção, duplo clique).
        const again = await updateLegalAction(
          action.id,
          {
            checklist: afterRemoval.checklist.map(
              ({ id, title, completed }) => ({ id, title, completed }),
            ),
            checklistRemovedIds: [rg.id],
          },
          f.user.id,
          tx,
        );
        expect(again.checklist.map((item) => item.id)).toEqual([
          cpf.id,
          ctps.id,
        ]);
        const rowsAgain = await tx.legalActionChecklistItem.findMany({
          where: { actionId: action.id },
        });
        expect(rowsAgain).toHaveLength(3);
        expect(rowsAgain.find((row) => row.id === rg.id)?.removedAt).toEqual(
          removed.removedAt,
        );
        expect((await getLegalAction(action.id, tx))?.checklist).toHaveLength(
          2,
        );
      });
    });

    it("payload que ainda referencia o item removido (aba desatualizada) é recusado sem ressuscitá-lo", async () => {
      const { updateLegalAction } = await import("@/lib/acoes/repository");
      await expectRejected(async (tx) => {
        const f = await seed(tx);
        const action = await actionWithChecklist(tx, f);
        const [rg, cpf] = action.checklist;
        await updateLegalAction(
          action.id,
          { checklistRemovedIds: [rg.id] },
          f.user.id,
          tx,
        );
        await updateLegalAction(
          action.id,
          {
            checklist: [
              { id: rg.id, title: "RG", completed: true },
              { id: cpf.id, title: "CPF", completed: false },
            ],
          },
          f.user.id,
          tx,
        );
      }, /já foi removido/);
    });
  },
);
