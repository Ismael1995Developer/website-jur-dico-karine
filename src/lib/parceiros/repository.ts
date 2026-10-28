/**
 * Repositório de Advogados parceiros — cadastro (`Lawyer`, reaproveitável
 * entre processos) e vínculo por processo (`ProcessPartnerLawyer`), com
 * cálculo de participação sobre honorários brutos/sucumbência.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import {
  MissingPercentageError,
  resolvePartnerParticipation,
} from "./defaults";
import { toDateOnlyInstant } from "@/lib/datas";
import { PARTNER_HISTORY_LOCKED } from "./history-lock";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import {
  assertProcessTenant,
  computeContractualFeeBase,
  computeGrossFees,
  computeSuccumbencyBase,
} from "@/lib/processos/fee-repository";
import {
  computePartnerShare,
  validatePartnerPercentages,
} from "./partner-calc";
import type {
  LawyerCreateInput,
  LawyerUpdateInput,
  PartnerLawyerCreateInput,
  PartnerLawyerUpdateInput,
} from "./validation";
import type {
  LawyerDTO,
  ParticipationType,
  PartnerFinancialSummary,
  ProcessPartnerLawyerDTO,
} from "./types";

export class PartnerError extends Error {
  constructor(
    message: string,
    public status = 400,
    public payload?: Record<string, unknown>,
  ) {
    super(message);
  }
}

/** Campos que mudam valores JÁ apurados: a participação não tem snapshot por
 * parcela (é recalculada com a regra atual) e o tipo decide se o repasse é
 * despesa ou dedução da receita. */
const HISTORY_FIELDS = [
  "participationType",
  "percentage",
  "fixedAmount",
  "includeSuccumbency",
] as const;

/** Histórico financeiro que a regra deste vínculo já produziu: parcelas de
 * acordo do processo com baixa (o "apurado") e repasses lançados. */
async function partnerFinancialHistory(processId: number, partnerId: number) {
  const [paidInstallments, payouts] = await Promise.all([
    prisma.agreementInstallment.count({
      where: {
        agreement: { processId },
        financialEntry: { canceledAt: null, paidAt: { not: null } },
      },
    }),
    prisma.financialEntry.count({
      where: { partnerLawyerId: partnerId, canceledAt: null },
    }),
  ]);
  return { paidInstallments, payouts };
}

function partnerSnapshot(partner: {
  lawyerId: number;
  participationType: string;
  percentage: Prisma.Decimal | null;
  fixedAmount: Prisma.Decimal | null;
  includeSuccumbency: boolean;
}) {
  return {
    lawyerId: partner.lawyerId,
    participationType: partner.participationType,
    percentage: decimalToNumberOrNull(partner.percentage),
    fixedAmount: decimalToNumberOrNull(partner.fixedAmount),
    includeSuccumbency: partner.includeSuccumbency,
  };
}

/* ------------------------------- Lawyer ------------------------------- */

function toLawyerDTO(l: {
  id: number;
  name: string;
  oab: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  active: boolean;
  defaultPercentage: Prisma.Decimal | null;
  defaultIncludeSuccumbency: boolean;
  createdAt: Date;
  updatedAt: Date;
}): LawyerDTO {
  return {
    id: l.id,
    name: l.name,
    oab: l.oab,
    email: l.email,
    phone: l.phone,
    notes: l.notes,
    active: l.active,
    defaultPercentage: decimalToNumberOrNull(l.defaultPercentage),
    defaultIncludeSuccumbency: l.defaultIncludeSuccumbency,
    createdAt: l.createdAt.toISOString(),
    updatedAt: l.updatedAt.toISOString(),
  };
}

export async function listLawyers(
  tenantId: string,
  q?: string,
  activeOnly = true,
): Promise<LawyerDTO[]> {
  const lawyers = await prisma.lawyer.findMany({
    where: {
      tenantId,
      ...(activeOnly ? { active: true } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { oab: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take: 50,
  });
  return lawyers.map(toLawyerDTO);
}

export async function createLawyer(
  input: LawyerCreateInput,
  tenantId: string,
  actorId?: number,
): Promise<LawyerDTO> {
  const lawyer = await prisma.lawyer.create({
    data: {
      name: input.name,
      oab: input.oab ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      notes: input.notes ?? null,
      defaultPercentage: input.defaultPercentage ?? null,
      defaultIncludeSuccumbency: input.defaultIncludeSuccumbency ?? true,
      tenantId,
    },
  });
  if (actorId) {
    await recordAudit({
      actorId,
      tenantId,
      action: "CREATE",
      entityType: "Lawyer",
      entityId: lawyer.id,
      changes: input,
    });
  }
  return toLawyerDTO(lawyer);
}

export async function updateLawyer(
  id: number,
  tenantId: string,
  input: LawyerUpdateInput,
  actorId?: number,
): Promise<LawyerDTO> {
  const existing = await prisma.lawyer.findFirst({ where: { id, tenantId } });
  if (!existing)
    throw new PartnerError("Advogado parceiro não encontrado", 404);
  const lawyer = await prisma.lawyer.update({ where: { id }, data: input });
  if (actorId) {
    await recordAudit({
      actorId,
      tenantId,
      action: "UPDATE",
      entityType: "Lawyer",
      entityId: id,
      changes: {
        before: {
          defaultPercentage: decimalToNumberOrNull(existing.defaultPercentage),
          defaultIncludeSuccumbency: existing.defaultIncludeSuccumbency,
        },
        requested: input,
      },
    });
  }
  return toLawyerDTO(lawyer);
}

/* ------------------------- ProcessPartnerLawyer ------------------------ */

const partnerInclude = {
  lawyer: { select: { name: true, oab: true } },
  payouts: { select: { amount: true, paidAt: true, paidAmount: true } },
} as const;

type PartnerRow = Awaited<
  ReturnType<
    typeof prisma.processPartnerLawyer.findFirstOrThrow<{
      include: typeof partnerInclude;
    }>
  >
>;

async function toPartnerDTO(
  row: PartnerRow,
  contractualBase: number,
  succumbencyBase: number,
): Promise<ProcessPartnerLawyerDTO> {
  const percentage = decimalToNumberOrNull(row.percentage);
  const fixedAmount = decimalToNumberOrNull(row.fixedAmount);
  const estimatedShare = computePartnerShare(
    {
      participationType: row.participationType as ParticipationType,
      percentage,
      fixedAmount,
    },
    contractualBase,
    succumbencyBase,
  );
  const paidOut = row.payouts
    .filter((p) => p.paidAt)
    .reduce(
      (sum, p) =>
        sum +
        (decimalToNumberOrNull(p.paidAmount) ?? decimalToNumber(p.amount)),
      0,
    );
  return {
    id: row.id,
    processId: row.processId,
    lawyerId: row.lawyerId,
    lawyerName: row.lawyer.name,
    lawyerOab: row.lawyer.oab,
    participationType: row.participationType as ParticipationType,
    percentage,
    fixedAmount,
    includeSuccumbency: row.includeSuccumbency,
    agreementDate: row.agreementDate?.toISOString() ?? null,
    notes: row.notes,
    estimatedShare,
    paidOut,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listPartnerLawyers(
  processId: number,
  tenantId: string,
): Promise<ProcessPartnerLawyerDTO[]> {
  await assertProcessTenant(processId, tenantId);
  const [rows, contractualBase, succumbencyBase] = await Promise.all([
    prisma.processPartnerLawyer.findMany({
      where: { processId },
      include: partnerInclude,
      orderBy: { createdAt: "asc" },
    }),
    computeGrossFees(processId, tenantId),
    computeSuccumbencyBase(processId, tenantId),
  ]);
  return Promise.all(
    rows.map((row) => toPartnerDTO(row, contractualBase, succumbencyBase)),
  );
}

export async function financialSummary(
  processId: number,
  tenantId: string,
): Promise<PartnerFinancialSummary> {
  const [partners, feeBase] = await Promise.all([
    listPartnerLawyers(processId, tenantId),
    computeContractualFeeBase(processId, tenantId),
  ]);
  const partnerShare = partners.reduce((sum, p) => sum + p.estimatedShare, 0);
  return {
    grossFees: feeBase.effective,
    partnerShare,
    netFees: feeBase.effective - partnerShare,
    estimatedFees: feeBase.estimated,
    agreementFees: feeBase.agreement,
    replacedByAgreement: feeBase.replacedByAgreement,
  };
}

export async function createPartnerLawyer(
  processId: number,
  tenantId: string,
  input: PartnerLawyerCreateInput,
  actorId?: number,
): Promise<ProcessPartnerLawyerDTO> {
  // Fase 1.2O: Process E Lawyer precisam ser do MESMO tenant — FK sozinha
  // não garante isso (ambos são TENANT DIRETO, checados separadamente).
  await assertProcessTenant(processId, tenantId);
  const lawyer = await prisma.lawyer.findFirst({
    where: { id: input.lawyerId, tenantId },
  });
  if (!lawyer) throw new PartnerError("Advogado parceiro não encontrado", 404);

  let resolved;
  try {
    resolved = resolvePartnerParticipation(input, {
      defaultPercentage: decimalToNumberOrNull(lawyer.defaultPercentage),
      defaultIncludeSuccumbency: lawyer.defaultIncludeSuccumbency,
    });
  } catch (error) {
    if (error instanceof MissingPercentageError)
      throw new PartnerError(error.message);
    throw error;
  }

  const existing = await prisma.processPartnerLawyer.findMany({
    where: { processId },
    select: { participationType: true, percentage: true },
  });
  const percentageError = validatePartnerPercentages([
    ...existing.map((e) => ({
      participationType: e.participationType,
      percentage: decimalToNumberOrNull(e.percentage),
    })),
    {
      participationType: input.participationType,
      percentage: resolved.percentage,
    },
  ]);
  if (percentageError) throw new PartnerError(percentageError);

  const created = await prisma.processPartnerLawyer.create({
    data: {
      processId,
      lawyerId: input.lawyerId,
      participationType: input.participationType,
      percentage: resolved.percentage,
      fixedAmount: input.fixedAmount ?? null,
      includeSuccumbency: resolved.includeSuccumbency,
      agreementDate: input.agreementDate
        ? toDateOnlyInstant(input.agreementDate)
        : null,
      notes: input.notes ?? null,
    },
    include: partnerInclude,
  });
  if (actorId) {
    await recordAudit({
      actorId,
      tenantId,
      action: "CREATE",
      entityType: "ProcessPartnerLawyer",
      entityId: created.id,
      changes: { ...input, ...resolved },
    });
  }
  const [contractualBase, succumbencyBase] = await Promise.all([
    computeGrossFees(processId, tenantId),
    computeSuccumbencyBase(processId, tenantId),
  ]);
  return toPartnerDTO(created, contractualBase, succumbencyBase);
}

export async function updatePartnerLawyer(
  processId: number,
  partnerId: number,
  tenantId: string,
  input: PartnerLawyerUpdateInput,
  actorId?: number,
): Promise<ProcessPartnerLawyerDTO> {
  await assertProcessTenant(processId, tenantId);
  const existing = await prisma.processPartnerLawyer.findFirst({
    where: { id: partnerId, processId },
  });
  if (!existing) throw new PartnerError("Vínculo não encontrado", 404);

  const { historyRewriteReason, ...changes } = input;
  // Mudar a regra de um vínculo com histórico reescreve meses já fechados
  // (receita líquida, parte do parceiro e despesas). Correção legítima — um
  // percentual digitado errado — passa, mas só com o motivo gravado.
  // Só conta o que MUDA: a tela reenvia campos iguais aos atuais.
  const current = partnerSnapshot(existing);
  const changesHistory = HISTORY_FIELDS.some(
    (field) =>
      changes[field] !== undefined && changes[field] !== current[field],
  );
  const history = changesHistory
    ? await partnerFinancialHistory(processId, partnerId)
    : null;
  const hasHistory =
    history !== null && (history.paidInstallments > 0 || history.payouts > 0);
  if (hasHistory && !historyRewriteReason) {
    throw new PartnerError(
      "Este parceiro já tem parcelas recebidas ou repasses neste processo. Mudar o tipo, o percentual, o valor fixo ou a sucumbência altera os valores de meses já fechados. Informe o motivo da correção para continuar.",
      409,
      { code: PARTNER_HISTORY_LOCKED, ...history },
    );
  }

  if (
    changes.percentage !== undefined ||
    changes.participationType !== undefined
  ) {
    const others = await prisma.processPartnerLawyer.findMany({
      where: { processId, id: { not: partnerId } },
      select: { participationType: true, percentage: true },
    });
    const percentageError = validatePartnerPercentages([
      ...others.map((e) => ({
        participationType: e.participationType,
        percentage: decimalToNumberOrNull(e.percentage),
      })),
      {
        participationType:
          changes.participationType ?? existing.participationType,
        percentage:
          changes.percentage ?? decimalToNumberOrNull(existing.percentage),
      },
    ]);
    if (percentageError) throw new PartnerError(percentageError);
  }

  const updated = await prisma.processPartnerLawyer.update({
    where: { id: partnerId },
    data: {
      ...changes,
      agreementDate: changes.agreementDate
        ? toDateOnlyInstant(changes.agreementDate)
        : undefined,
    },
    include: partnerInclude,
  });
  if (actorId) {
    await recordAudit({
      actorId,
      tenantId,
      action: "UPDATE",
      entityType: "ProcessPartnerLawyer",
      entityId: partnerId,
      changes: {
        processId,
        before: current,
        requested: changes,
        ...(hasHistory
          ? { historyRewrite: { reason: historyRewriteReason, ...history } }
          : {}),
      },
    });
  }
  const [contractualBase, succumbencyBase] = await Promise.all([
    computeGrossFees(processId, tenantId),
    computeSuccumbencyBase(processId, tenantId),
  ]);
  return toPartnerDTO(updated, contractualBase, succumbencyBase);
}

export async function deletePartnerLawyer(
  processId: number,
  partnerId: number,
  tenantId: string,
  actorId?: number,
): Promise<void> {
  await assertProcessTenant(processId, tenantId);
  const existing = await prisma.processPartnerLawyer.findFirst({
    where: { id: partnerId, processId },
  });
  if (!existing) throw new PartnerError("Vínculo não encontrado", 404);
  // Excluir com histórico corrompe meses fechados: a FK dos repasses é
  // SET NULL (viram despesa operacional comum) e as parcelas já recebidas
  // deixam de deduzir a parte do parceiro. Sem saída por justificativa —
  // nenhuma correção legítima precisa apagar o histórico.
  const history = await partnerFinancialHistory(processId, partnerId);
  if (history.paidInstallments > 0 || history.payouts > 0) {
    throw new PartnerError(
      "Este parceiro não pode ser removido: já há parcelas recebidas ou repasses neste processo, e removê-lo mudaria os valores de meses já fechados. Para corrigir a regra, edite o vínculo informando o motivo.",
      409,
      { code: PARTNER_HISTORY_LOCKED, ...history },
    );
  }
  await prisma.processPartnerLawyer.delete({ where: { id: partnerId } });
  if (actorId) {
    await recordAudit({
      actorId,
      tenantId,
      action: "DELETE",
      entityType: "ProcessPartnerLawyer",
      entityId: partnerId,
      changes: { processId, before: partnerSnapshot(existing) },
    });
  }
}

/** Cria o lançamento a pagar (repasse) devido ao parceiro. Não marca como
 * pago automaticamente — o pagamento é registrado depois, no Financeiro. */
export async function createPartnerPayout(
  processId: number,
  partnerId: number,
  tenantId: string,
  input: { amount: number; dueDate: string; notes?: string },
  actorId?: number,
): Promise<{ id: number }> {
  await assertProcessTenant(processId, tenantId);
  const partner = await prisma.processPartnerLawyer.findFirst({
    where: { id: partnerId, processId },
    include: {
      lawyer: { select: { name: true } },
      process: { select: { clientId: true } },
    },
  });
  if (!partner) throw new PartnerError("Vínculo não encontrado", 404);

  const entry = await prisma.financialEntry.create({
    data: {
      type: "despesa",
      description: `Repasse — ${partner.lawyer.name}`,
      amount: input.amount,
      // Vencimento é date-only: meio-dia de SP. `new Date("YYYY-MM-DD")`
      // gravava 00:00Z e o repasse aparecia no dia anterior em São Paulo.
      dueDate: toDateOnlyInstant(input.dueDate),
      category: "outros",
      notes: input.notes ?? null,
      clientId: partner.process.clientId,
      processId,
      partnerLawyerId: partnerId,
      tenantId,
      createdById: actorId ?? null,
    },
  });
  if (actorId) {
    await recordAudit({
      actorId,
      action: "CREATE",
      entityType: "FinancialEntry",
      entityId: entry.id,
      changes: { partnerLawyerId: partnerId, amount: input.amount },
    });
  }
  return { id: entry.id };
}
