/**
 * Rodada 4B.1 — protocolo e ficha do processo contra PostgreSQL REAL
 * (WORKFLOW_DB_TEST_URL, banco descartável; sem a variável a suíte é
 * pulada): núcleo `applyProtocol` (trava + UPDATE condicional + tenant),
 * protocolo LEGADO preservado, processo de CASO protegido, regra do CNJ (D1)
 * e rito por área (D4).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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

import { prisma } from "@/lib/prisma";
import { signContract } from "@/lib/contracts/repository";
import {
  DB_TEST_OPTIONS,
  isLocalDb,
} from "@/lib/workflow/runtime/test-support";
import {
  applyProtocol,
  createProcess,
  findProcessByNumberInTenant,
  protocolProcess,
  updateProcess,
} from "./process-repository";
import {
  createSigningOffice,
  linkProcessToCase,
  purgeSigningOffice,
  type SigningOffice,
} from "./test-support";
import { createProcessSchema, updateProcessSchema } from "./validation";

const HOOK_TIMEOUT = 120_000;

/** CNJs distintos por teste (sem unique no banco, mas legibilidade). */
const cnj = (n: number) => `${String(n).padStart(7, "0")}56.2026.5.04.0001`;
const digits = (value: string) => value.replace(/\D/g, "");

describe.skipIf(!isLocalDb)(
  "4B.1 — protocolo e ficha do processo (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    let foreign: SigningOffice;
    let office: SigningOffice;

    beforeAll(async () => {
      // O OUTRO escritório nasce antes: as etapas dele (e as globais da
      // migration) têm ids menores — um findFirst sem tenant pegaria uma delas.
      foreign = await createSigningOffice(prisma, "prot-outro");
      office = await createSigningOffice(prisma, "prot");
    }, HOOK_TIMEOUT);

    afterAll(async () => {
      for (const o of [office, foreign]) {
        if (o) await purgeSigningOffice(prisma, o);
      }
      await prisma.$disconnect();
    }, HOOK_TIMEOUT);

    /** Pré-processo pelo fluxo legado completo (contrato avulso). */
    const signed = (o: SigningOffice = office) =>
      signContract(
        {
          clientId: o.client.id,
          area: "trabalhista",
          priority: "normal",
          signedAt: "2026-10-01",
          reminderDays: 7,
          responsibleLawyerId: o.user.id,
        },
        o.tenantId,
        o.user.id,
      );

    /** Pré-processo cadastrado à mão (sem contrato de origem). */
    const standalone = async (area = "trabalhista") =>
      createProcess(
        createProcessSchema.parse({
          processNumber: "",
          clientId: office.client.id,
          area,
          status: "pre_protocolo",
        }),
        office.tenantId,
        office.user.id,
        prisma,
      );

    const processOf = (id: number) =>
      prisma.process.findUniqueOrThrow({ where: { id } });

    /* ------------------------------ protocolo ------------------------------ */

    it("1. protocolo legado: CNJ em dígitos, em_andamento, Ação → PROTOCOLADA do MESMO tenant, histórico, lembretes resolvidos e AuditLogs", async () => {
      const contract = await signed();
      const processId = contract.processId!;
      const actionId = contract.legalActionId!;

      const dto = await protocolProcess(
        processId,
        cnj(1),
        office.user.id,
        office.tenantId,
      );
      expect(dto).toMatchObject({
        id: processId,
        status: "em_andamento",
        processNumber: digits(cnj(1)),
        rito: null,
        segredoJustica: false,
      });

      const action = await prisma.legalAction.findUniqueOrThrow({
        where: { id: actionId },
        include: {
          stage: true,
          stageHistory: { orderBy: { id: "asc" } },
        },
      });
      expect(action.stageId).toBe(office.stages!.protocolada.id);
      expect(action.stage.tenantId).toBe(office.tenantId);
      expect(action.stageHistory.map((h) => h.toStageId)).toEqual([
        office.stages!.protocolar.id,
        office.stages!.protocolada.id,
      ]);
      expect(action.stageHistory[1].fromStageId).toBe(
        office.stages!.protocolar.id,
      );

      const reminders = await prisma.entityReminder.findMany({
        where: { targetType: "LEGAL_ACTION", targetId: actionId },
      });
      expect(reminders.map((r) => r.status)).toEqual(["RESOLVED"]);

      const audits = await prisma.auditLog.findMany({
        where: {
          OR: [
            {
              entityType: "Process",
              entityId: String(processId),
              action: { startsWith: "PROCESS_PROTOCOL" },
            },
            { entityType: "LegalAction", entityId: String(actionId) },
            {
              entityType: "EntityReminder",
              entityId: `LEGAL_ACTION:${actionId}`,
            },
          ],
        },
        orderBy: { id: "asc" },
      });
      expect(audits.map((a) => a.action)).toEqual([
        "INITIAL_ACTION_CREATED",
        "PROCESS_PROTOCOL_NUMBER_ADDED",
        "PROCESS_PROTOCOLLED",
        "INITIAL_ACTION_COMPLETED",
        "REMINDER_RESOLVED",
      ]);
      expect(audits[1].changes).toEqual({ processNumber: digits(cnj(1)) });
      expect(audits[2].changes).toEqual({});
    });

    it("2. processo avulso (sem contrato): só status e CNJ mudam", async () => {
      const process = await standalone();
      await protocolProcess(
        process.id,
        cnj(2),
        office.user.id,
        office.tenantId,
      );
      expect(await processOf(process.id)).toMatchObject({
        status: "em_andamento",
        processNumber: digits(cnj(2)),
      });
    });

    it("3. CNJ inválido: 400 e nada muda", async () => {
      const contract = await signed();
      await expect(
        protocolProcess(
          contract.processId!,
          "123",
          office.user.id,
          office.tenantId,
        ),
      ).rejects.toMatchObject({ status: 400 });
      expect(await processOf(contract.processId!)).toMatchObject({
        status: "pre_protocolo",
        processNumber: null,
      });
    });

    it("4. processo que não está em pre_protocolo: 400 'não está aguardando protocolo', CNJ preservado", async () => {
      const contract = await signed();
      await protocolProcess(
        contract.processId!,
        cnj(4),
        office.user.id,
        office.tenantId,
      );
      await expect(
        protocolProcess(
          contract.processId!,
          cnj(40),
          office.user.id,
          office.tenantId,
        ),
      ).rejects.toMatchObject({
        status: 400,
        message: "Este processo não está aguardando protocolo.",
      });
      expect((await processOf(contract.processId!)).processNumber).toBe(
        digits(cnj(4)),
      );
    });

    it("5. tenant: protocolar processo de OUTRO escritório responde 404 e não toca nele", async () => {
      const theirs = await signed(foreign);
      await expect(
        protocolProcess(
          theirs.processId!,
          cnj(5),
          office.user.id,
          office.tenantId,
        ),
      ).rejects.toMatchObject({ status: 404 });
      expect(await processOf(theirs.processId!)).toMatchObject({
        status: "pre_protocolo",
        processNumber: null,
      });
      const action = await prisma.legalAction.findUniqueOrThrow({
        where: { id: theirs.legalActionId! },
      });
      expect(action.stageId).toBe(foreign.stages!.protocolar.id);
    });

    it("6. trava ANTES de validar: o segundo protocolo ESPERA o primeiro e depois encontra o processo protocolado (400) — o vencedor fica", async () => {
      const contract = await signed();
      const processId = contract.processId!;

      let release!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      let holderPid!: number;
      let locked!: () => void;
      const isLocked = new Promise<void>((resolve) => (locked = resolve));

      // 1º protocolo: aplica o núcleo e SEGURA a transação aberta.
      const first = prisma.$transaction(
        async (tx) => {
          await applyProtocol(tx, {
            processId,
            tenantId: office.tenantId,
            actorId: office.user.id,
            processNumber: cnj(6),
          });
          const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`
            SELECT pg_backend_pid() AS pid`;
          holderPid = pid;
          locked();
          await released;
        },
        { maxWait: 10_000, timeout: 30_000 },
      );
      await isLocked;

      // 2º protocolo (legado): precisa ficar BLOQUEADO na trava do Process.
      const second = protocolProcess(
        processId,
        cnj(60),
        office.user.id,
        office.tenantId,
      );
      const deadline = Date.now() + 15_000;
      for (;;) {
        const [{ n }] = await prisma.$queryRaw<{ n: number }[]>`
          SELECT count(*)::int AS n FROM pg_stat_activity
          WHERE datname = current_database()
            AND ${holderPid}::int = ANY(pg_blocking_pids(pid))`;
        if (n >= 1) break;
        if (Date.now() > deadline) {
          throw new Error("o segundo protocolo não esperou a trava");
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      release();
      await first;
      await expect(second).rejects.toMatchObject({
        status: 400,
        message: "Este processo não está aguardando protocolo.",
      });
      expect((await processOf(processId)).processNumber).toBe(digits(cnj(6)));
      expect(
        await prisma.auditLog.count({
          where: {
            entityType: "Process",
            entityId: String(processId),
            action: "PROCESS_PROTOCOLLED",
          },
        }),
      ).toBe(1);
    });

    it("7. dois protocolos legados simultâneos: exatamente um vence, sem deadlock; a Ação move uma vez só", async () => {
      const contract = await signed();
      const processId = contract.processId!;
      const results = await Promise.allSettled([
        protocolProcess(processId, cnj(7), office.user.id, office.tenantId),
        protocolProcess(processId, cnj(70), office.user.id, office.tenantId),
      ]);

      const won = results.filter((r) => r.status === "fulfilled");
      const lost = results.filter(
        (r): r is PromiseRejectedResult => r.status === "rejected",
      );
      expect(won).toHaveLength(1);
      expect(lost).toHaveLength(1);
      expect(lost[0].reason).toMatchObject({ status: 400 });

      const winner = (
        won[0] as PromiseFulfilledResult<{ processNumber: string }>
      ).value.processNumber;
      expect([digits(cnj(7)), digits(cnj(70))]).toContain(winner);
      expect((await processOf(processId)).processNumber).toBe(winner);
      expect(
        await prisma.legalActionStageHistory.count({
          where: {
            actionId: contract.legalActionId!,
            toStageId: office.stages!.protocolada.id,
          },
        }),
      ).toBe(1);
      expect(
        await prisma.auditLog.count({
          where: {
            entityType: "Process",
            entityId: String(processId),
            action: "PROCESS_PROTOCOLLED",
          },
        }),
      ).toBe(1);
    });

    it("8. processo ligado a CASO: protocolo legado recusado (409, orienta usar o caso) e nada muda", async () => {
      const contract = await signed();
      const instance = await linkProcessToCase(
        prisma,
        office,
        contract.processId!,
      );
      await expect(
        protocolProcess(
          contract.processId!,
          cnj(8),
          office.user.id,
          office.tenantId,
        ),
      ).rejects.toMatchObject({
        status: 409,
        message: expect.stringContaining(`caso #${instance.id}`),
      });
      expect(await processOf(contract.processId!)).toMatchObject({
        status: "pre_protocolo",
        processNumber: null,
      });
      const action = await prisma.legalAction.findUniqueOrThrow({
        where: { id: contract.legalActionId! },
      });
      expect(action.stageId).toBe(office.stages!.protocolar.id);
    });

    it("9. núcleo com os dados do protocolo pelo caso (preparado): vara, UF, comarca, rito, segredo, valor e partes gravados", async () => {
      const process = await standalone();
      const party = await prisma.adverseParty.create({
        data: { name: "Empresa Ré S.A.", tenantId: office.tenantId },
      });
      await applyProtocol(prisma, {
        processId: process.id,
        tenantId: office.tenantId,
        actorId: office.user.id,
        processNumber: cnj(9),
        court: "1ª Vara do Trabalho de Caxias do Sul",
        state: "RS",
        district: "Caxias do Sul",
        rito: "SUMARISSIMO",
        segredoJustica: true,
        claimValue: 42000.5,
        adversePartyIds: [party.id],
      });
      const saved = await prisma.process.findUniqueOrThrow({
        where: { id: process.id },
        include: { adverseParties: { select: { id: true } } },
      });
      expect(saved).toMatchObject({
        status: "em_andamento",
        processNumber: digits(cnj(9)),
        court: "1ª Vara do Trabalho de Caxias do Sul",
        state: "RS",
        district: "Caxias do Sul",
        rito: "SUMARISSIMO",
        segredoJustica: true,
      });
      expect(Number(saved.claimValue)).toBe(42000.5);
      expect(saved.adverseParties).toEqual([{ id: party.id }]);
    });

    it("10. núcleo recusa rito fora da lista da área, rito em área sem lista e parte de outro escritório — nada muda", async () => {
      const trabalhista = await standalone();
      await expect(
        applyProtocol(prisma, {
          processId: trabalhista.id,
          tenantId: office.tenantId,
          actorId: office.user.id,
          processNumber: cnj(10),
          rito: "COMUM",
        }),
      ).rejects.toMatchObject({ status: 400 });

      const civil = await standalone("civil");
      await expect(
        applyProtocol(prisma, {
          processId: civil.id,
          tenantId: office.tenantId,
          actorId: office.user.id,
          processNumber: cnj(11),
          rito: "ORDINARIO",
        }),
      ).rejects.toMatchObject({ status: 400 });

      const foreignParty = await prisma.adverseParty.create({
        data: { name: "Ré de outro escritório", tenantId: foreign.tenantId },
      });
      await expect(
        applyProtocol(prisma, {
          processId: trabalhista.id,
          tenantId: office.tenantId,
          actorId: office.user.id,
          processNumber: cnj(12),
          adversePartyIds: [foreignParty.id],
        }),
      ).rejects.toMatchObject({ status: 400 });

      for (const id of [trabalhista.id, civil.id]) {
        expect((await processOf(id)).status).toBe("pre_protocolo");
      }
    });

    it("11. findProcessByNumberInTenant: acha no tenant, ignora outro escritório e o próprio processo", async () => {
      const mine = await signed();
      await protocolProcess(
        mine.processId!,
        cnj(13),
        office.user.id,
        office.tenantId,
      );
      const theirs = await signed(foreign);
      await protocolProcess(
        theirs.processId!,
        cnj(14),
        foreign.user.id,
        foreign.tenantId,
      );

      expect(
        await findProcessByNumberInTenant(prisma, office.tenantId, cnj(13)),
      ).toEqual({ id: mine.processId });
      expect(
        await findProcessByNumberInTenant(prisma, office.tenantId, cnj(14)),
      ).toBeNull();
      expect(
        await findProcessByNumberInTenant(
          prisma,
          office.tenantId,
          cnj(13),
          mine.processId!,
        ),
      ).toBeNull();
      expect(
        await findProcessByNumberInTenant(prisma, office.tenantId, ""),
      ).toBeNull();
    });

    /* ------------------------- ficha (PATCH) / D1 -------------------------- */

    const patch = (id: number, body: Record<string, unknown>) =>
      updateProcess(
        id,
        office.tenantId,
        updateProcessSchema.parse(body),
        prisma,
      );

    it("12. sem caso (legado): pré-processo pode ser arquivado/finalizado SEM CNJ (D1); em_andamento/suspenso sem CNJ ⇒ 400; com CNJ segue valendo", async () => {
      const archived = await standalone();
      await patch(archived.id, { status: "arquivado" });
      expect(await processOf(archived.id)).toMatchObject({
        status: "arquivado",
      });

      const finished = await standalone();
      await patch(finished.id, { status: "finalizado" });
      expect((await processOf(finished.id)).status).toBe("finalizado");

      const pending = await standalone();
      for (const status of ["em_andamento", "suspenso"]) {
        await expect(patch(pending.id, { status })).rejects.toMatchObject({
          status: 400,
        });
      }
      expect((await processOf(pending.id)).status).toBe("pre_protocolo");

      await patch(pending.id, {
        status: "em_andamento",
        processNumber: cnj(15),
      });
      expect(await processOf(pending.id)).toMatchObject({
        status: "em_andamento",
        processNumber: digits(cnj(15)),
      });
    });

    it("13. com caso, em pre_protocolo: sair do pré-processo pela ficha (em_andamento com CNJ, arquivado) ou gravar o CNJ ⇒ 409; nada muda", async () => {
      const contract = await signed();
      const processId = contract.processId!;
      await linkProcessToCase(prisma, office, processId);

      for (const body of [
        { status: "em_andamento", processNumber: cnj(16) },
        { status: "arquivado" },
        { status: "finalizado" },
        { processNumber: cnj(17) },
      ]) {
        await expect(patch(processId, body)).rejects.toMatchObject({
          status: 409,
        });
      }
      expect(await processOf(processId)).toMatchObject({
        status: "pre_protocolo",
        processNumber: null,
      });
    });

    it("14. com caso: campos administrativos e o mesmo status reenviado pelo formulário seguem livres", async () => {
      const contract = await signed();
      const processId = contract.processId!;
      await linkProcessToCase(prisma, office, processId);

      await patch(processId, {
        status: "pre_protocolo",
        processNumber: "",
        court: "Vara do Trabalho de Bento Gonçalves",
        notes: "Aguardando documentos complementares",
        priority: "urgente",
      });
      expect(await processOf(processId)).toMatchObject({
        status: "pre_protocolo",
        court: "Vara do Trabalho de Bento Gonçalves",
        notes: "Aguardando documentos complementares",
        priority: "urgente",
      });
    });

    it("15. rito pela ficha: lista da área aceita; inválido ⇒ 400; trocar a área com rito incompatível ⇒ 400", async () => {
      const process = await standalone();
      await patch(process.id, { rito: "ordinario" });
      expect((await processOf(process.id)).rito).toBe("ORDINARIO");

      await expect(patch(process.id, { rito: "COMUM" })).rejects.toMatchObject({
        status: 400,
      });
      await expect(patch(process.id, { area: "civil" })).rejects.toMatchObject({
        status: 400,
      });
      await patch(process.id, { area: "civil", rito: null });
      expect(await processOf(process.id)).toMatchObject({
        area: "civil",
        rito: null,
      });
    });
  },
);
