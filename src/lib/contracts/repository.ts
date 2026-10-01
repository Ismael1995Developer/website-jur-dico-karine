/**
 * Repositório de Contratos — fluxo "contrato assinado" (Contrato → Ação →
 * Pré-processo → Lembrete). `signContract` é o núcleo: cria Contract,
 * LegalAction ("Protocolar inicial"), Process (pré-processo, sem CNJ) e
 * EntityReminder numa ÚNICA transação — ou tudo é criado, ou nada é.
 *
 * Idempotência: cada chamada assina um contrato NOVO (não há como deduplicar
 * duas assinaturas distintas por valor de campos — são eventos de negócio
 * legítimos e independentes). A garantia de "nunca duplica" é sobre EDITAR
 * um contrato já existente: `updateContract` só toca os campos do próprio
 * Contract e nunca re-executa a automação, porque nem tenta criar nada.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { parseBrazilDate } from "@/lib/acordos/status";
import type { SignContractInput, UpdateContractInput } from "./validation";
import type { ContractDTO } from "./types";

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

export async function signContract(
  input: SignContractInput,
  tenantId: string | null,
  actorId: number,
): Promise<ContractDTO> {
  const client = await prisma.client.findFirst({
    where: tenantId ? { id: input.clientId, tenantId } : { id: input.clientId },
    select: { id: true, name: true },
  });
  if (!client) throw new ContractError("Cliente não encontrado", 404);

  const stage = await prisma.legalActionStage.findFirst({
    where: tenantId
      ? { key: "PROTOCOLAR_INICIAL", tenantId }
      : { key: "PROTOCOLAR_INICIAL" },
    select: { id: true },
  });
  if (!stage) {
    throw new ContractError(
      'Etapa "Protocolar inicial" não está configurada no Kanban de Ações.',
      500,
    );
  }

  const signedAt = parseBrazilDate(input.signedAt);
  const reminderDueAt = resolveReminderDueDate(input, signedAt);
  const actionTitle = `Protocolar inicial — ${client.name}`;

  const contractId = await prisma.$transaction(async (tx) => {
    const contract = await tx.contract.create({
      data: {
        clientId: input.clientId,
        area: input.area,
        description: input.description ?? null,
        opposingParty: input.opposingParty ?? null,
        claimValue: input.claimValue ?? null,
        priority: input.priority,
        responsibleLawyerId: input.responsibleLawyerId ?? null,
        signedAt,
        signatureMethod: input.signatureMethod ?? null,
        notes: input.notes ?? null,
        tenantId,
        createdById: actorId,
      },
    });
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
    const preProcess = await tx.process.create({
      data: {
        processNumber: null,
        clientId: input.clientId,
        area: input.area,
        status: "pre_protocolo",
        priority: input.priority,
        claimValue: input.claimValue ?? null,
        opposingParty: input.opposingParty ?? null,
        responsibleLawyerId: input.responsibleLawyerId ?? null,
        description: input.description ?? null,
        contractId: contract.id,
        tenantId,
        createdById: actorId,
      },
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

    const legalAction = await tx.legalAction.create({
      data: {
        title: actionTitle,
        actionType: "Protocolar inicial",
        contractSignedAt: signedAt,
        priority: input.priority,
        dueDate: reminderDueAt,
        description: input.description ?? null,
        clientId: input.clientId,
        processId: preProcess.id,
        responsibleId: input.responsibleLawyerId ?? null,
        stageId: stage.id,
        contractId: contract.id,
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
        changes: { contractId: contract.id, processId: preProcess.id },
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

    return contract.id;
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
