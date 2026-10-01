/**
 * Receita REAL do escritório para um FinancialEntry (type="receita").
 *
 * Lançamento comum (sem vínculo com acordo): a receita do escritório é o
 * próprio `amount` — comportamento de sempre.
 *
 * Parcela de ACORDO com repasse ao cliente (ver Acordos — feeAmount /
 * succumbencyFeeAmount): `amount` é o valor BRUTO da parcela (o que
 * efetivamente transita), não a receita do escritório. A receita real é
 * só honorários contratuais + honorários sucumbenciais; o restante é
 * repassado ao cliente (ClientCaseReceipt) e NUNCA deve ser somado aqui —
 * é exatamente esse o bug que este módulo corrige nos agregados do
 * Financeiro geral, do Dashboard e da ficha do cliente.
 *
 * Duas camadas, deliberadamente separadas:
 * - `officeRevenueAmount` = honorários BRUTOS do escritório (o que o acordo
 *   destina ao escritório, antes de parceiros);
 * - `officeNetRevenueAmount` = o que sobra depois da participação dos
 *   advogados parceiros do processo (`partnerShareAmount`). É essa a
 *   "receita do escritório" de dashboard, rentabilidade, resultado e margem
 *   — dinheiro que só transita para terceiros não é receita.
 */

import type { Prisma } from "@prisma/client";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import {
  partnerShareOnInstallment,
  partnerSharesOnInstallment,
  type PartnerParticipationLike,
} from "@/lib/parceiros/agreement-share";

interface PartnerRelationLike {
  participationType: string;
  percentage: Prisma.Decimal | number | null;
  includeSuccumbency: boolean;
  /** Só em `officeRevenueWithLawyersRelation` (relatório por advogado). */
  lawyerId?: number;
}

export interface RevenueEntryLike {
  amount: Prisma.Decimal;
  agreementInstallment: {
    feeAmount: Prisma.Decimal;
    succumbencyFeeAmount: Prisma.Decimal;
    /** Participação herdada do processo do acordo. Ausente em selects
     * antigos que não pediram a relação — nesse caso a participação é
     * tratada como zero (comportamento anterior, nunca um erro). */
    agreement?: {
      process: { partnerLawyers: PartnerRelationLike[] } | null;
    } | null;
  } | null;
}

/** Participações do processo do acordo, já normalizadas para o cálculo puro. */
function partnersOf(entry: RevenueEntryLike): PartnerParticipationLike[] {
  const partners =
    entry.agreementInstallment?.agreement?.process?.partnerLawyers;
  if (!partners) return [];
  return partners.map((partner) => ({
    participationType: partner.participationType,
    percentage: decimalToNumberOrNull(partner.percentage),
    includeSuccumbency: partner.includeSuccumbency,
  }));
}

/** Inclui/select mínimo necessário para calcular a receita real de um
 * FinancialEntry — reutilizar em toda query que soma "receita". Traz junto
 * a participação dos parceiros do processo (regra do PROCESSO, herdada pelo
 * acordo) para que nenhum agregado precise de uma segunda consulta. */
export const officeRevenueRelation = {
  agreementInstallment: {
    select: {
      feeAmount: true,
      succumbencyFeeAmount: true,
      agreement: {
        select: {
          process: {
            select: {
              partnerLawyers: {
                select: {
                  participationType: true,
                  percentage: true,
                  includeSuccumbency: true,
                },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.FinancialEntrySelect;

const partnerLawyersSelect =
  officeRevenueRelation.agreementInstallment.select.agreement.select.process
    .select.partnerLawyers.select;

/** `officeRevenueRelation` + o advogado de cada participação — para repartir
 * a participação por parceiro (`partnerSharesByLawyer`) sem 2ª consulta. */
export const officeRevenueWithLawyersRelation = {
  agreementInstallment: {
    select: {
      ...officeRevenueRelation.agreementInstallment.select,
      agreement: {
        select: {
          process: {
            select: {
              partnerLawyers: {
                select: { ...partnerLawyersSelect, lawyerId: true },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.FinancialEntrySelect;

/** Honorários BRUTOS do escritório (antes da participação de parceiros). */
export function officeRevenueAmount(entry: RevenueEntryLike): number {
  if (entry.agreementInstallment) {
    return (
      decimalToNumber(entry.agreementInstallment.feeAmount) +
      decimalToNumber(entry.agreementInstallment.succumbencyFeeAmount)
    );
  }
  return decimalToNumber(entry.amount);
}

/** Participação dos advogados parceiros nos honorários deste lançamento.
 * Só existe para parcela de acordo cujo PROCESSO tem parceiro com
 * participação percentual — registros sem parceiro (ou sem processo)
 * devolvem 0, ou seja, escritório com 100%. */
export function partnerShareAmount(entry: RevenueEntryLike): number {
  const installment = entry.agreementInstallment;
  if (!installment) return 0;
  return partnerShareOnInstallment(
    decimalToNumber(installment.feeAmount),
    decimalToNumber(installment.succumbencyFeeAmount),
    partnersOf(entry),
  );
}

/** A mesma `partnerShareAmount`, repartida por advogado (soma das partes =
 * total). Exige a relação `officeRevenueWithLawyersRelation`; participação
 * sem `lawyerId` carregado fica de fora da lista (nunca da soma total). */
export function partnerSharesByLawyer(
  entry: RevenueEntryLike,
): { lawyerId: number; amount: number }[] {
  const installment = entry.agreementInstallment;
  const relations = installment?.agreement?.process?.partnerLawyers ?? [];
  if (!installment || relations.length === 0) return [];
  const shares = partnerSharesOnInstallment(
    decimalToNumber(installment.feeAmount),
    decimalToNumber(installment.succumbencyFeeAmount),
    partnersOf(entry),
  );
  return relations.flatMap((relation, index) =>
    relation.lawyerId === undefined || shares[index] === 0
      ? []
      : [{ lawyerId: relation.lawyerId, amount: shares[index] }],
  );
}

/** Valor efetivo de uma despesa paga: o valor pago informado na baixa ou,
 * sem ele, o valor do lançamento — a regra de todos os agregados de
 * despesa (Financeiro, Dashboard, Rentabilidade). */
export function expensePaidAmount(entry: {
  amount: Prisma.Decimal | number;
  paidAmount: Prisma.Decimal | number | null;
}): number {
  return (
    decimalToNumberOrNull(entry.paidAmount) ?? decimalToNumber(entry.amount)
  );
}

/** Receita líquida do escritório = honorários brutos - participação dos
 * parceiros. É o valor que representa dinheiro que fica no escritório. */
export function officeNetRevenueAmount(entry: RevenueEntryLike): number {
  return Math.max(0, officeRevenueAmount(entry) - partnerShareAmount(entry));
}

/** Mesma regra aplicada ao valor já recebido (`paidAmount`). Para parcelas de
 * acordo, a composição honorários/sucumbência é a definida no cadastro —
 * não é recalculada proporcionalmente se o valor pago divergir do previsto
 * (limitação documentada: um recebimento parcial não redistribui
 * honorários automaticamente; ajustar manualmente feeAmount/succumbencyFeeAmount
 * quando isso importar). */
export function officeRevenuePaidAmount(
  entry: RevenueEntryLike & { paidAmount: Prisma.Decimal | null },
): number {
  if (entry.agreementInstallment) return officeRevenueAmount(entry);
  return entry.paidAmount != null
    ? decimalToNumber(entry.paidAmount)
    : decimalToNumber(entry.amount);
}

/** Receita líquida efetivamente recebida (bruto recebido - parceiros). */
export function officeNetRevenuePaidAmount(
  entry: RevenueEntryLike & { paidAmount: Prisma.Decimal | null },
): number {
  return Math.max(
    0,
    officeRevenuePaidAmount(entry) - partnerShareAmount(entry),
  );
}

/** Tipos de participação cuja fatia JÁ é deduzida da receita (acima). O
 * lançamento de repasse desses parceiros não pode ser contado também como
 * despesa operacional — seria a mesma saída duas vezes (uma reduzindo a
 * receita, outra somando despesa). Participação `fixo` fica de fora: não é
 * deduzida da receita, então o repasse dela continua sendo despesa normal. */
export const PERCENTAGE_PARTICIPATION_TYPES = [
  "percentual_contratual",
  "percentual_sucumbencia",
  "percentual_ambos",
] as const;

/** Condição a aplicar em toda query de DESPESA que alimenta resultado/lucro/
 * margem: exclui o repasse já deduzido da receita. "A pagar" (obrigação em
 * aberto) continua incluindo esses lançamentos — eles são, sim, uma conta a
 * pagar; só não são custo operacional do escritório. */
export const nonPartnerPayoutExpenseWhere = {
  NOT: {
    partnerLawyer: {
      is: {
        participationType: { in: [...PERCENTAGE_PARTICIPATION_TYPES] },
      },
    },
  },
} satisfies Prisma.FinancialEntryWhereInput;
