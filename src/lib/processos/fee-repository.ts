/**
 * Repositório de Honorários (FeeConfiguration) e Sucumbência (SuccumbencyFee)
 * do processo. Valores são sempre ESTIMATIVAS calculadas — nunca criam
 * lançamento financeiro sozinhos (isso exige a ação explícita "Gerar acordo
 * e lançamentos financeiros", feita pelo módulo de Acordos).
 */

import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { toDateOnlyInstant } from "@/lib/datas";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import type {
  FeeConfigurationCreateInput,
  FeeConfigurationUpdateInput,
  SuccumbencyFeeInput,
} from "./fee-validation";
import type { FeeConfigurationDTO, SuccumbencyFeeDTO } from "./fee-types";

export class FeeError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/**
 * Fase 1.2C — todo Honorário/Sucumbência é sub-recurso de `Process` (HERDA,
 * sem `tenantId` próprio — ver docs/legispro/TENANT_CONTEXT.md seção 3).
 * `assertProcessTenant` é o ÚNICO ponto de entrada que resolve o `processId`
 * de fora — TODA função exportada deste arquivo chama esta função antes de
 * qualquer query em FeeConfiguration/SuccumbencyFee, para nunca operar sobre
 * um `processId` que já não tenha sido comprovado do tenant certo. Exportada
 * porque `parceiros/repository.ts` (ProcessPartnerLawyer, também HERDA de
 * Process) reaproveita a MESMA checagem em vez de duplicar.
 */
export async function assertProcessTenant(
  processId: number,
  tenantId: string,
): Promise<void> {
  const exists = await prisma.process.findFirst({
    where: { id: processId, tenantId },
    select: { id: true },
  });
  if (!exists) throw new FeeError("Processo não encontrado", 404);
}

async function getClaimValue(
  processId: number,
  tenantId: string,
): Promise<number> {
  const process = await prisma.process.findFirst({
    where: { id: processId, tenantId },
    select: { claimValue: true },
  });
  return decimalToNumberOrNull(process?.claimValue) ?? 0;
}

/* --------------------------- FeeConfiguration --------------------------- */

function toFeeDTO(
  row: {
    id: number;
    processId: number;
    kind: string;
    percentage: unknown;
    fixedAmount: unknown;
    fixedPaymentPlan: string | null;
    recurringAmount: unknown;
    recurringFrequency: string | null;
    recurringStartDate: Date | null;
    recurringEndDate: Date | null;
    recurringOccurrences: number | null;
    recurringDueDay: number | null;
    recurringAutoRenew: boolean;
    notes: string | null;
    active: boolean;
    createdAt: Date;
    updatedAt: Date;
  },
  claimValue: number,
): FeeConfigurationDTO {
  const percentage = decimalToNumberOrNull(row.percentage as never);
  return {
    id: row.id,
    processId: row.processId,
    kind: row.kind as FeeConfigurationDTO["kind"],
    percentage,
    percentagePreview:
      row.kind === "percentual" && percentage != null
        ? claimValue * (percentage / 100)
        : null,
    fixedAmount: decimalToNumberOrNull(row.fixedAmount as never),
    fixedPaymentPlan: row.fixedPaymentPlan,
    recurringAmount: decimalToNumberOrNull(row.recurringAmount as never),
    recurringFrequency:
      row.recurringFrequency as FeeConfigurationDTO["recurringFrequency"],
    recurringStartDate: row.recurringStartDate?.toISOString() ?? null,
    recurringEndDate: row.recurringEndDate?.toISOString() ?? null,
    recurringOccurrences: row.recurringOccurrences,
    recurringDueDay: row.recurringDueDay,
    recurringAutoRenew: row.recurringAutoRenew,
    notes: row.notes,
    active: row.active,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listFeeConfigurations(
  processId: number,
  tenantId: string,
): Promise<FeeConfigurationDTO[]> {
  await assertProcessTenant(processId, tenantId);
  const [rows, claimValue] = await Promise.all([
    prisma.feeConfiguration.findMany({
      where: { processId },
      orderBy: { createdAt: "asc" },
    }),
    getClaimValue(processId, tenantId),
  ]);
  return rows.map((row) => toFeeDTO(row, claimValue));
}

export async function createFeeConfiguration(
  processId: number,
  tenantId: string,
  input: FeeConfigurationCreateInput,
  actorId?: number,
): Promise<FeeConfigurationDTO> {
  await assertProcessTenant(processId, tenantId);
  const row = await prisma.feeConfiguration.create({
    data: {
      processId,
      kind: input.kind,
      percentage: input.percentage ?? null,
      fixedAmount: input.fixedAmount ?? null,
      fixedPaymentPlan: input.fixedPaymentPlan ?? null,
      recurringAmount: input.recurringAmount ?? null,
      recurringFrequency: input.recurringFrequency ?? null,
      // Datas do plano recorrente são date-only (dia civil): meio-dia de SP.
      recurringStartDate: input.recurringStartDate
        ? toDateOnlyInstant(input.recurringStartDate)
        : null,
      recurringEndDate: input.recurringEndDate
        ? toDateOnlyInstant(input.recurringEndDate)
        : null,
      recurringOccurrences: input.recurringOccurrences ?? null,
      recurringDueDay: input.recurringDueDay ?? null,
      recurringAutoRenew: input.recurringAutoRenew,
      notes: input.notes ?? null,
    },
  });
  if (actorId) {
    await recordAudit({
      actorId,
      action: "CREATE",
      entityType: "FeeConfiguration",
      entityId: row.id,
      changes: input,
    });
  }
  return toFeeDTO(row, await getClaimValue(processId, tenantId));
}

export async function updateFeeConfiguration(
  processId: number,
  feeId: number,
  tenantId: string,
  input: FeeConfigurationUpdateInput,
  actorId?: number,
): Promise<FeeConfigurationDTO> {
  await assertProcessTenant(processId, tenantId);
  const existing = await prisma.feeConfiguration.findFirst({
    where: { id: feeId, processId },
  });
  if (!existing)
    throw new FeeError("Configuração de honorários não encontrada", 404);
  const row = await prisma.feeConfiguration.update({
    where: { id: feeId },
    data: {
      ...input,
      recurringStartDate: input.recurringStartDate
        ? toDateOnlyInstant(input.recurringStartDate)
        : undefined,
      recurringEndDate: input.recurringEndDate
        ? toDateOnlyInstant(input.recurringEndDate)
        : undefined,
    },
  });
  if (actorId) {
    await recordAudit({
      actorId,
      action: "UPDATE",
      entityType: "FeeConfiguration",
      entityId: feeId,
      changes: input,
    });
  }
  return toFeeDTO(row, await getClaimValue(processId, tenantId));
}

export async function deleteFeeConfiguration(
  processId: number,
  feeId: number,
  tenantId: string,
  actorId?: number,
): Promise<void> {
  await assertProcessTenant(processId, tenantId);
  const existing = await prisma.feeConfiguration.findFirst({
    where: { id: feeId, processId },
  });
  if (!existing)
    throw new FeeError("Configuração de honorários não encontrada", 404);
  await prisma.feeConfiguration.delete({ where: { id: feeId } });
  if (actorId) {
    await recordAudit({
      actorId,
      action: "DELETE",
      entityType: "FeeConfiguration",
      entityId: feeId,
      changes: {},
    });
  }
}

/** Honorários brutos ESTIMADOS pelo cadastro de honorários do processo —
 * soma das configurações ativas. Recorrente sem quantidade definida de
 * cobranças conta só 1 período (chão conservador; não há como prever "para
 * sempre"). Nunca é um valor faturado. Helper privado — quem entra de fora
 * é `computeContractualFeeBase`, que já validou o tenant. */
async function computeEstimatedFees(
  processId: number,
  tenantId: string,
): Promise<number> {
  const [claimValue, fees] = await Promise.all([
    getClaimValue(processId, tenantId),
    prisma.feeConfiguration.findMany({ where: { processId, active: true } }),
  ]);
  return fees.reduce((sum, fee) => {
    if (fee.kind === "percentual") {
      const pct = decimalToNumberOrNull(fee.percentage) ?? 0;
      return sum + claimValue * (pct / 100);
    }
    if (fee.kind === "fixo") {
      return sum + (decimalToNumberOrNull(fee.fixedAmount) ?? 0);
    }
    if (fee.kind === "recorrente") {
      const amount = decimalToNumberOrNull(fee.recurringAmount) ?? 0;
      return sum + amount * (fee.recurringOccurrences ?? 1);
    }
    return sum;
  }, 0);
}

/** Honorários contratuais que o processo tem EFETIVAMENTE acordados — soma
 * do `feeAmount` das parcelas de acordo ainda vigentes (parcela cancelada no
 * Financeiro não conta; parcela paga conta, é histórico real).
 * `AgreementInstallment` não tem `tenantId` próprio (herda de `Agreement`
 * — ver comentário no topo do arquivo) — por isso o filtro vai na relação
 * `agreement: { processId, tenantId }`, nunca só `{ processId }`. */
async function computeAgreementFees(
  processId: number,
  tenantId: string,
): Promise<{
  total: number;
  installmentCount: number;
}> {
  const rows = await prisma.agreementInstallment.findMany({
    where: {
      agreement: { processId, tenantId },
      financialEntry: { canceledAt: null },
    },
    select: { feeAmount: true },
  });
  return {
    total: rows.reduce((sum, row) => sum + decimalToNumber(row.feeAmount), 0),
    installmentCount: rows.length,
  };
}

export interface ContractualFeeBase {
  /** Previsão original do cadastro de honorários (preservada sempre). */
  estimated: number;
  /** Honorários contratuais das parcelas de acordo vigentes. */
  agreement: number;
  /** O que vale hoje para o financeiro do processo. */
  effective: number;
  /** `true` quando o acordo assumiu o lugar da previsão original. */
  replacedByAgreement: boolean;
}

/**
 * Base de honorários contratuais do processo, com a regra de substituição:
 * quando existe acordo VIGENTE (ao menos uma parcela não cancelada), o
 * acordo passa a ser a fonte financeira efetiva e a previsão original deixa
 * de compor qualquer expectativa de receita — senão o sistema mostraria a
 * previsão da causa E o acordo, inventando receita que não existe
 * (R$ 18.000 previstos + R$ 10.000 do acordo = R$ 28.000 fictícios).
 *
 * A previsão anterior NÃO é apagada: o registro de FeeConfiguration fica
 * intacto para histórico/auditoria e volta a valer sozinho se todas as
 * parcelas do acordo forem canceladas.
 */
export async function computeContractualFeeBase(
  processId: number,
  tenantId: string,
): Promise<ContractualFeeBase> {
  await assertProcessTenant(processId, tenantId);
  const [estimated, agreement] = await Promise.all([
    computeEstimatedFees(processId, tenantId),
    computeAgreementFees(processId, tenantId),
  ]);
  const replacedByAgreement = agreement.installmentCount > 0;
  return {
    estimated,
    agreement: agreement.total,
    effective: replacedByAgreement ? agreement.total : estimated,
    replacedByAgreement,
  };
}

/** Honorários brutos do processo que valem HOJE — ver
 * `computeContractualFeeBase`. Mantido com a mesma assinatura de antes
 * porque é a base de cálculo da participação dos parceiros. */
export async function computeGrossFees(
  processId: number,
  tenantId: string,
): Promise<number> {
  const base = await computeContractualFeeBase(processId, tenantId);
  return base.effective;
}

/* ----------------------------- SuccumbencyFee ---------------------------- */

async function resolveSuccumbencyBase(
  processId: number,
  tenantId: string,
  baseType: string | null,
  manualBaseAmount: number | null,
): Promise<number> {
  if (baseType === "valor_causa") return getClaimValue(processId, tenantId);
  if (baseType === "valor_acordo") {
    const agg = await prisma.financialEntry.aggregate({
      _sum: { amount: true },
      where: {
        tenantId,
        processId,
        canceledAt: null,
        agreementInstallment: { isNot: null },
      },
    });
    return decimalToNumber(agg._sum.amount);
  }
  // valor_condenacao | manual: sem fonte automática — só o valor informado.
  return manualBaseAmount ?? 0;
}

function toSuccumbencyDTO(
  row: {
    processId: number;
    hasProvision: boolean;
    type: string | null;
    fixedAmount: unknown;
    percentage: unknown;
    baseType: string | null;
    manualBaseAmount: unknown;
    estimatedAmount: unknown;
    definedAmount: unknown;
    definedAt: Date | null;
    status: string;
    notes: string | null;
    updatedAt: Date;
  },
  resolvedBaseAmount: number,
): SuccumbencyFeeDTO {
  return {
    processId: row.processId,
    hasProvision: row.hasProvision,
    type: row.type as SuccumbencyFeeDTO["type"],
    fixedAmount: decimalToNumberOrNull(row.fixedAmount as never),
    percentage: decimalToNumberOrNull(row.percentage as never),
    baseType: row.baseType as SuccumbencyFeeDTO["baseType"],
    manualBaseAmount: decimalToNumberOrNull(row.manualBaseAmount as never),
    resolvedBaseAmount,
    estimatedAmount: decimalToNumberOrNull(row.estimatedAmount as never),
    definedAmount: decimalToNumberOrNull(row.definedAmount as never),
    definedAt: row.definedAt?.toISOString() ?? null,
    status: row.status as SuccumbencyFeeDTO["status"],
    notes: row.notes,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getSuccumbencyFee(
  processId: number,
  tenantId: string,
): Promise<SuccumbencyFeeDTO | null> {
  await assertProcessTenant(processId, tenantId);
  const row = await prisma.succumbencyFee.findUnique({ where: { processId } });
  if (!row) return null;
  const base = await resolveSuccumbencyBase(
    processId,
    tenantId,
    row.baseType,
    decimalToNumberOrNull(row.manualBaseAmount),
  );
  return toSuccumbencyDTO(row, base);
}

export async function upsertSuccumbencyFee(
  processId: number,
  tenantId: string,
  input: SuccumbencyFeeInput,
  actorId?: number,
): Promise<SuccumbencyFeeDTO> {
  await assertProcessTenant(processId, tenantId);
  const resolvedBase = await resolveSuccumbencyBase(
    processId,
    tenantId,
    input.baseType ?? null,
    input.manualBaseAmount ?? null,
  );
  // Estimativa automática quando não informada explicitamente: percentual
  // sobre a base resolvida, ou o próprio valor fixo.
  const autoEstimate =
    input.type === "percentual" && input.percentage !== undefined
      ? resolvedBase * (input.percentage / 100)
      : input.type === "fixo"
        ? input.fixedAmount
        : undefined;

  const data = {
    hasProvision: input.hasProvision,
    type: input.type ?? null,
    fixedAmount: input.fixedAmount ?? null,
    percentage: input.percentage ?? null,
    baseType: input.baseType ?? null,
    manualBaseAmount: input.manualBaseAmount ?? null,
    estimatedAmount: input.estimatedAmount ?? autoEstimate ?? null,
    definedAmount: input.definedAmount ?? null,
    definedAt: input.definedAt ? toDateOnlyInstant(input.definedAt) : null,
    status: input.status,
    notes: input.notes ?? null,
  };

  const row = await prisma.succumbencyFee.upsert({
    where: { processId },
    create: { processId, ...data },
    update: data,
  });
  if (actorId) {
    await recordAudit({
      actorId,
      action: "UPSERT",
      entityType: "SuccumbencyFee",
      entityId: processId,
      changes: input,
    });
  }
  return toSuccumbencyDTO(row, resolvedBase);
}

/** Base para participação de parceiros sobre a sucumbência: o valor
 * efetivamente definido, ou a estimativa quando ainda não há definição. */
export async function computeSuccumbencyBase(
  processId: number,
  tenantId: string,
): Promise<number> {
  await assertProcessTenant(processId, tenantId);
  const fee = await prisma.succumbencyFee.findUnique({ where: { processId } });
  if (!fee) return 0;
  return (
    decimalToNumberOrNull(fee.definedAmount) ??
    decimalToNumberOrNull(fee.estimatedAmount) ??
    0
  );
}
