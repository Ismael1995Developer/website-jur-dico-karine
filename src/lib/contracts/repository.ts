/**
 * Repositório de Contratos — fluxo "contrato assinado" (Contrato → Ação →
 * Pré-processo → Lembrete).
 *
 * - `createContractWithPreProcess`: NÚCLEO componível (Contract + Process
 *   pré-protocolo, sem CNJ), usado pelo avulso e, na Rodada 4B.3, pela
 *   assinatura pelo caso;
 * - `signContract`: contrato AVULSO — núcleo + LegalAction ("Protocolar
 *   inicial") + EntityReminder numa ÚNICA transação — ou tudo, ou nada.
 *
 * Idempotência do avulso: cada chamada assina um contrato NOVO (não há como
 * deduplicar duas assinaturas distintas por valor de campos — são eventos de
 * negócio legítimos e independentes). O núcleo já grava `requestKey` quando
 * informada (repetida ⇒ 409); o retorno idempotente é do modo Caso. Editar
 * um contrato (`updateContract`) só toca os campos do próprio Contract e
 * nunca re-executa a automação, porque nem tenta criar nada.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { parseBrazilDate } from "@/lib/acordos/status";
import { assertAdversePartiesInTenant } from "@/lib/processos/process-repository";
import type { SignContractInput, UpdateContractInput } from "./validation";
import type { ContractDTO } from "./types";
import { findStageForArea } from "@/lib/acoes/pipelines";

export class ContractError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const contractInclude = {
  client: { select: { name: true } },
  responsibleLawyer: { select: { name: true } },
  legalAction: { select: { id: true } },
  process: { select: { id: true } },
} satisfies Prisma.ContractInclude;

type ContractWithRelations = Prisma.ContractGetPayload<{
  include: typeof contractInclude;
}>;

function toDTO(row: ContractWithRelations): ContractDTO {
  return {
    id: row.id,
    clientId: row.clientId,
    clientName: row.client.name,
    area: row.area,
    description: row.description,
    opposingParty: row.opposingParty,
    claimValue: row.claimValue ? Number(row.claimValue) : null,
    priority: row.priority,
    responsibleLawyerId: row.responsibleLawyerId,
    responsibleLawyerName: row.responsibleLawyer?.name ?? null,
    signedAt: row.signedAt.toISOString(),
    signatureMethod: row.signatureMethod,
    notes: row.notes,
    legalActionId: row.legalAction?.id ?? null,
    processId: row.process?.id ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Data-alvo do lembrete de "Protocolar inicial": ou N dias corridos a
 * partir da assinatura, ou uma data específica escolhida pelo usuário. */
export function resolveReminderDueDate(
  input: SignContractInput,
  signedAt: Date,
): Date {
  if (input.reminderDate) return parseBrazilDate(input.reminderDate);
  const due = new Date(signedAt);
  due.setUTCDate(due.getUTCDate() + (input.reminderDays ?? 7));
  return due;
}

/** Entrada do NÚCLEO da assinatura (sem nada do fluxo legado: ação,
 * lembrete). Responsáveis chegam já decididos pelo chamador — o núcleo não
 * resolve papéis de caso. */
export interface ContractWithPreProcessInput {
  tenantId: string | null;
  actorId: number;
  clientId: number;
  area: string;
  priority: string;
  signedAt: Date;
  description?: string | null;
  opposingParty?: string | null;
  claimValue?: number | null;
  notes?: string | null;
  signatureMethod?: string | null;
  /** Chave de idempotência da confirmação (Contract.requestKey, UNIQUE).
   * Repetida ⇒ 409 — o retorno idempotente é do modo Caso (4B.3). */
  requestKey?: string | null;
  /** Contract.responsibleLawyerId (User). */
  contractResponsibleId?: number | null;
  /** Process.responsibleLawyerId (User ou null — D2: nunca um id de Lawyer
   * nem um valor substituto). */
  processResponsibleId?: number | null;
  /** Partes contrárias vinculadas ao Process (do mesmo tenant). Opcional:
   * o legado só tem o texto `opposingParty`. */
  adversePartyIds?: number[];
}

export interface ContractWithPreProcess {
  client: { id: number; name: string };
  contractId: number;
  processId: number;
}

const isRequestKeyConflict = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002" &&
  JSON.stringify(error.meta?.target ?? "").includes("requestKey");

/**
 * NÚCLEO da assinatura — Contract + pré-processo (status pre_protocolo,
 * SEM CNJ) + AuditLog de cada um, e só isso. Compartilhado pelo contrato
 * avulso (signContract) e, na Rodada 4B.3, pela assinatura pelo caso.
 * Todas as leituras da intenção (cliente no tenant, partes contrárias)
 * acontecem na MESMA transação das escritas; com TransactionClient roda na
 * transação do chamador (sem transação aninhada, sem o prisma global).
 */
export async function createContractWithPreProcess(
  db: DbClient,
  input: ContractWithPreProcessInput,
): Promise<ContractWithPreProcess> {
  const { tenantId, actorId } = input;
  return runInTransaction(db, async (tx) => {
    const client = await tx.client.findFirst({
      where: tenantId
        ? { id: input.clientId, tenantId }
        : { id: input.clientId },
      select: { id: true, name: true },
    });
    if (!client) throw new ContractError("Cliente não encontrado", 404);
    if (input.adversePartyIds?.length) {
      await assertAdversePartiesInTenant(tx, tenantId, input.adversePartyIds);
    }

    let contract: { id: number };
    try {
      contract = await tx.contract.create({
        data: {
          clientId: input.clientId,
          area: input.area,
          description: input.description ?? null,
          opposingParty: input.opposingParty ?? null,
          claimValue: input.claimValue ?? null,
          priority: input.priority,
          responsibleLawyerId: input.contractResponsibleId ?? null,
          signedAt: input.signedAt,
          signatureMethod: input.signatureMethod ?? null,
          notes: input.notes ?? null,
          requestKey: input.requestKey ?? null,
          tenantId,
          createdById: actorId,
        },
        select: { id: true },
      });
    } catch (error) {
      if (isRequestKeyConflict(error)) {
        throw new ContractError(
          "Esta confirmação de assinatura já foi registrada (requestKey repetida).",
          409,
        );
      }
      throw error;
    }
    await recordAudit(
      {
        actorId,
        action: "CONTRACT_SIGNED",
        entityType: "Contract",
        entityId: contract.id,
        changes: { clientId: input.clientId, area: input.area },
      },
      tx,
    );

    // Pré-processo: sem CNJ, status pre_protocolo. Herda só o que faz
    // sentido reaproveitar do contrato (Épico 08) — não duplica tudo.
    const adversePartyIds = [...new Set(input.adversePartyIds ?? [])];
    const preProcess = await tx.process.create({
      data: {
        processNumber: null,
        clientId: input.clientId,
        area: input.area,
        status: "pre_protocolo",
        priority: input.priority,
        claimValue: input.claimValue ?? null,
        opposingParty: input.opposingParty ?? null,
        responsibleLawyerId: input.processResponsibleId ?? null,
        description: input.description ?? null,
        contractId: contract.id,
        tenantId,
        createdById: actorId,
        ...(adversePartyIds.length > 0 && {
          adverseParties: { connect: adversePartyIds.map((id) => ({ id })) },
        }),
      },
      select: { id: true },
    });
    await recordAudit(
      {
        actorId,
        action: "PRE_PROCESS_CREATED",
        entityType: "Process",
        entityId: preProcess.id,
        changes: { contractId: contract.id },
      },
      tx,
    );

    return { client, contractId: contract.id, processId: preProcess.id };
  });
}

/**
 * Contrato AVULSO (fluxo legado, POST /api/painel/contratos): o núcleo
 * acima + Ação "Protocolar inicial" (com histórico) + EntityReminder — numa
 * ÚNICA transação: ou tudo é criado, ou nada. O mesmo responsável vale para
 * contrato, processo, ação e lembrete (comportamento de sempre).
 */
export async function signContract(
  input: SignContractInput,
  tenantId: string | null,
  actorId: number,
): Promise<ContractDTO> {
  const signedAt = parseBrazilDate(input.signedAt);
  const reminderDueAt = resolveReminderDueDate(input, signedAt);

  const contractId = await runInTransaction(prisma, async (tx) => {
    const signed = await createContractWithPreProcess(tx, {
      tenantId,
      actorId,
      clientId: input.clientId,
      area: input.area,
      priority: input.priority,
      signedAt,
      description: input.description ?? null,
      opposingParty: input.opposingParty ?? null,
      claimValue: input.claimValue ?? null,
      notes: input.notes ?? null,
      signatureMethod: input.signatureMethod ?? null,
      contractResponsibleId: input.responsibleLawyerId ?? null,
      processResponsibleId: input.responsibleLawyerId ?? null,
    });

    // Etapa "Protocolar inicial" no pipeline da ÁREA do contrato (etapa do
    // próprio tenant ganha; nunca a de outro escritório). Ausente ⇒ 500 e
    // nada do que o núcleo criou fica (rollback).
    const stage = await findStageForArea(tx, {
      key: "PROTOCOLAR_INICIAL",
      area: input.area,
      tenantId,
    });
    if (!stage) {
      throw new ContractError(
        'Etapa "Protocolar inicial" não está configurada no Kanban de Ações.',
        500,
      );
    }

    const actionTitle = `Protocolar inicial — ${signed.client.name}`;
    const legalAction = await tx.legalAction.create({
      data: {
        title: actionTitle,
        actionType: "Protocolar inicial",
        contractSignedAt: signedAt,
        priority: input.priority,
        dueDate: reminderDueAt,
        description: input.description ?? null,
        clientId: input.clientId,
        processId: signed.processId,
        responsibleId: input.responsibleLawyerId ?? null,
        stageId: stage.id,
        contractId: signed.contractId,
        tenantId,
        createdById: actorId,
      },
    });
    await tx.legalActionStageHistory.create({
      data: {
        actionId: legalAction.id,
        toStageId: stage.id,
        changedById: actorId,
      },
    });
    await recordAudit(
      {
        actorId,
        action: "INITIAL_ACTION_CREATED",
        entityType: "LegalAction",
        entityId: legalAction.id,
        changes: { contractId: signed.contractId, processId: signed.processId },
      },
      tx,
    );

    const reminder = await tx.entityReminder.create({
      data: {
        targetType: "LEGAL_ACTION",
        targetId: legalAction.id,
        title: actionTitle,
        description: "Prazo para protocolar a petição inicial deste contrato.",
        assignedUserId: input.responsibleLawyerId ?? actorId,
        dueAt: reminderDueAt,
        tenantId,
        createdById: actorId,
      },
    });
    await recordAudit(
      {
        actorId,
        action: "REMINDER_CREATED",
        entityType: "EntityReminder",
        entityId: reminder.id,
        changes: { targetType: "LEGAL_ACTION", targetId: legalAction.id },
      },
      tx,
    );

    return signed.contractId;
  });

  const result = await getContract(contractId, tenantId);
  if (!result) throw new ContractError("Contrato não encontrado", 404);
  return result;
}

export async function getContract(
  id: number,
  tenantId: string | null,
): Promise<ContractDTO | null> {
  const row = await prisma.contract.findFirst({
    where: tenantId ? { id, tenantId } : { id },
    include: contractInclude,
  });
  return row ? toDTO(row) : null;
}

export async function listContractsByClient(
  clientId: number,
  tenantId: string,
  scopeWhere?: Prisma.ContractWhereInput,
): Promise<ContractDTO[]> {
  const rows = await prisma.contract.findMany({
    where: { clientId, tenantId, ...scopeWhere },
    include: contractInclude,
    orderBy: { signedAt: "desc" },
  });
  return rows.map(toDTO);
}

/** Só edita os campos do próprio Contract — nunca recria Ação/Pré-processo/
 * Lembrete (essa automação já rodou uma vez, na assinatura). Salvar de novo
 * (com ou sem mudanças reais) é seguro por construção: não há nenhuma
 * chamada de criação aqui para duplicar. */
export async function updateContract(
  id: number,
  tenantId: string | null,
  input: UpdateContractInput,
  actorId: number,
): Promise<ContractDTO> {
  const existing = await prisma.contract.findFirst({
    where: tenantId ? { id, tenantId } : { id },
  });
  if (!existing) throw new ContractError("Contrato não encontrado", 404);

  await prisma.$transaction(async (tx) => {
    await tx.contract.update({ where: { id }, data: input });
    await recordAudit(
      {
        actorId,
        action: "UPDATE",
        entityType: "Contract",
        entityId: id,
        changes: input as Prisma.InputJsonValue,
      },
      tx,
    );
  });

  const result = await getContract(id, tenantId);
  if (!result) throw new ContractError("Contrato não encontrado", 404);
  return result;
}
