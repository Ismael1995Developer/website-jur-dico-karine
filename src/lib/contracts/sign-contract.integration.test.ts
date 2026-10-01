/**
 * Rodada 4B.1 — assinatura contra PostgreSQL REAL (WORKFLOW_DB_TEST_URL,
 * banco descartável; sem a variável a suíte é pulada): o contrato AVULSO
 * continua igual depois da extração do núcleo, e o núcleo
 * `createContractWithPreProcess` compõe a transação do chamador.
 */
import { randomUUID } from "node:crypto";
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
import {
  createSigningOffice,
  purgeSigningOffice,
  type SigningOffice,
} from "@/lib/processos/test-support";
import {
  DB_TEST_OPTIONS,
  isLocalDb,
} from "@/lib/workflow/runtime/test-support";
import { createContractWithPreProcess, signContract } from "./repository";
import type { SignContractInput } from "./validation";

/** Semeadura/limpeza com vários inserts — folga além dos 10 s padrão. */
const HOOK_TIMEOUT = 120_000;

const legacyInput = (office: SigningOffice): SignContractInput => ({
  clientId: office.client.id,
  area: "trabalhista",
  priority: "alta",
  signedAt: "2026-10-01",
  reminderDays: 7,
  description: "Reclamatória trabalhista",
  opposingParty: "Empresa X Ltda",
  claimValue: 50000,
  responsibleLawyerId: office.user.id,
  signatureMethod: "FISICA",
});

const coreInput = (office: SigningOffice) => ({
  tenantId: office.tenantId,
  actorId: office.user.id,
  clientId: office.client.id,
  area: "trabalhista",
  priority: "normal",
  signedAt: new Date("2026-10-01T15:00:00.000Z"),
});

const countsOf = async (clientId: number) => ({
  contracts: await prisma.contract.count({ where: { clientId } }),
  processes: await prisma.process.count({ where: { clientId } }),
  actions: await prisma.legalAction.count({ where: { clientId } }),
});

describe.skipIf(!isLocalDb)(
  "4B.1 — assinatura: contrato avulso + núcleo (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    let office: SigningOffice;
    let other: SigningOffice;
    let withoutStages: SigningOffice;

    beforeAll(async () => {
      office = await createSigningOffice(prisma, "sig");
      other = await createSigningOffice(prisma, "sig-outro");
      withoutStages = await createSigningOffice(prisma, "sig-sem-etapa", {
        stages: false,
      });
    }, HOOK_TIMEOUT);

    afterAll(async () => {
      for (const o of [office, other, withoutStages]) {
        if (o) await purgeSigningOffice(prisma, o);
      }
      await prisma.$disconnect();
    }, HOOK_TIMEOUT);

    it("1. contrato avulso: 1 Contract, 1 Process pre_protocolo sem CNJ, Ação 'Protocolar inicial' na etapa DO TENANT + histórico, lembrete e os 4 AuditLogs", async () => {
      const before = await countsOf(office.client.id);
      const dto = await signContract(
        legacyInput(office),
        office.tenantId,
        office.user.id,
      );
      const after = await countsOf(office.client.id);
      expect(after).toEqual({
        contracts: before.contracts + 1,
        processes: before.processes + 1,
        actions: before.actions + 1,
      });

      const contract = await prisma.contract.findUniqueOrThrow({
        where: { id: dto.id },
      });
      expect(contract).toMatchObject({
        clientId: office.client.id,
        tenantId: office.tenantId,
        responsibleLawyerId: office.user.id,
        signatureMethod: "FISICA",
        requestKey: null,
      });

      const process = await prisma.process.findUniqueOrThrow({
        where: { contractId: dto.id },
        include: { adverseParties: true },
      });
      expect(process).toMatchObject({
        status: "pre_protocolo",
        processNumber: null,
        area: "trabalhista",
        priority: "alta",
        opposingParty: "Empresa X Ltda",
        responsibleLawyerId: office.user.id,
        tenantId: office.tenantId,
        rito: null,
        segredoJustica: false,
      });
      expect(Number(process.claimValue)).toBe(50000);
      expect(process.adverseParties).toEqual([]);
      expect(dto.processId).toBe(process.id);

      const action = await prisma.legalAction.findUniqueOrThrow({
        where: { contractId: dto.id },
        include: { stageHistory: true },
      });
      expect(action).toMatchObject({
        title: `Protocolar inicial — ${office.client.name}`,
        actionType: "Protocolar inicial",
        stageId: office.stages!.protocolar.id,
        processId: process.id,
        responsibleId: office.user.id,
        tenantId: office.tenantId,
        workflowInstanceId: null,
      });
      expect(action.dueDate?.toISOString().slice(0, 10)).toBe("2026-10-08");
      expect(action.stageHistory).toHaveLength(1);
      expect(action.stageHistory[0]).toMatchObject({
        fromStageId: null,
        toStageId: office.stages!.protocolar.id,
      });
      expect(dto.legalActionId).toBe(action.id);

      const reminders = await prisma.entityReminder.findMany({
        where: { targetType: "LEGAL_ACTION", targetId: action.id },
      });
      expect(reminders).toHaveLength(1);
      expect(reminders[0]).toMatchObject({
        status: "PENDING",
        assignedUserId: office.user.id,
        tenantId: office.tenantId,
        dueAt: action.dueDate,
      });

      const audits = await prisma.auditLog.findMany({
        where: {
          OR: [
            { entityType: "Contract", entityId: String(dto.id) },
            { entityType: "Process", entityId: String(process.id) },
            { entityType: "LegalAction", entityId: String(action.id) },
            {
              entityType: "EntityReminder",
              entityId: String(reminders[0].id),
            },
          ],
        },
        orderBy: { id: "asc" },
      });
      expect(audits.map((audit) => audit.action)).toEqual([
        "CONTRACT_SIGNED",
        "PRE_PROCESS_CREATED",
        "INITIAL_ACTION_CREATED",
        "REMINDER_CREATED",
      ]);
    });

    it("2. rollback: etapa do tenant ausente ⇒ 500 DEPOIS de criar Contract e Process — nada persiste (nem a etapa global da migration nem a de outro escritório são usadas)", async () => {
      await expect(
        signContract(
          legacyInput(withoutStages),
          withoutStages.tenantId,
          withoutStages.user.id,
        ),
      ).rejects.toMatchObject({ status: 500 });
      expect(await countsOf(withoutStages.client.id)).toEqual({
        contracts: 0,
        processes: 0,
        actions: 0,
      });
      expect(
        await prisma.auditLog.count({
          where: { actorId: withoutStages.user.id },
        }),
      ).toBe(0);
    });

    it("3. cliente de outro escritório: 404 e nada criado", async () => {
      const before = await countsOf(other.client.id);
      await expect(
        signContract(
          { ...legacyInput(other) },
          office.tenantId,
          office.user.id,
        ),
      ).rejects.toMatchObject({ status: 404 });
      expect(await countsOf(other.client.id)).toEqual(before);
    });

    it("4. núcleo na transação do CHAMADOR: erro do chamador depois desfaz Contract e Process (o núcleo não comita sozinho)", async () => {
      let created: { contractId: number; processId: number } | undefined;
      await expect(
        prisma.$transaction(async (tx) => {
          created = await createContractWithPreProcess(tx, coreInput(office));
          throw new Error("falha do chamador");
        }),
      ).rejects.toThrow("falha do chamador");
      expect(created).toBeDefined();
      expect(
        await prisma.contract.findUnique({
          where: { id: created!.contractId },
        }),
      ).toBeNull();
      expect(
        await prisma.process.findUnique({ where: { id: created!.processId } }),
      ).toBeNull();
    });

    it("5. núcleo grava requestKey; a mesma requestKey de novo ⇒ 409 e nenhum segundo contrato/processo", async () => {
      const requestKey = `assinatura:${randomUUID()}`;
      const first = await createContractWithPreProcess(prisma, {
        ...coreInput(office),
        requestKey,
      });
      expect(
        (
          await prisma.contract.findUniqueOrThrow({
            where: { id: first.contractId },
          })
        ).requestKey,
      ).toBe(requestKey);

      const before = await countsOf(office.client.id);
      await expect(
        createContractWithPreProcess(prisma, {
          ...coreInput(office),
          requestKey,
        }),
      ).rejects.toMatchObject({ status: 409 });
      expect(await countsOf(office.client.id)).toEqual(before);
    });

    it("6. núcleo com partes contrárias: as do tenant são vinculadas ao Process; a de outro escritório ⇒ 400 sem criar nada", async () => {
      const mine = await prisma.adverseParty.create({
        data: { name: "Ré do escritório", tenantId: office.tenantId },
      });
      const foreign = await prisma.adverseParty.create({
        data: { name: "Ré de outro escritório", tenantId: other.tenantId },
      });

      const signed = await createContractWithPreProcess(prisma, {
        ...coreInput(office),
        adversePartyIds: [mine.id],
      });
      const linked = await prisma.process.findUniqueOrThrow({
        where: { id: signed.processId },
        include: { adverseParties: { select: { id: true } } },
      });
      expect(linked.adverseParties).toEqual([{ id: mine.id }]);

      const before = await countsOf(office.client.id);
      await expect(
        createContractWithPreProcess(prisma, {
          ...coreInput(office),
          adversePartyIds: [mine.id, foreign.id],
        }),
      ).rejects.toMatchObject({ status: 400 });
      expect(await countsOf(office.client.id)).toEqual(before);
    });
  },
);
