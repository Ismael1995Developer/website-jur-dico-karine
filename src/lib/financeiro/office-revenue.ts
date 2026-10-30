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

/** Fração já paga de um lançamento com baixa (0–1). Sem `paidAmount`
 * (baixa antiga sem valor) ou pago a maior conta como 1 — a regra de
 * sempre (`paidAmount ?? amount`). Pagamento parcial (`paidAmount <
 * amount`) dá a proporção: honorário e parte do parceiro de uma parcela de
 * acordo paga pela metade contam pela metade. */
export function paidFraction(entry: {
  amount: Prisma.Decimal | number;
  paidAmount?: Prisma.Decimal | number | null;
}): number {
  const total = decimalToNumber(entry.amount);
  const paid = decimalToNumberOrNull(entry.paidAmount ?? null);
  if (paid == null || total <= 0) return 1;
  return Math.min(1, Math.max(0, paid / total));
}

/** Fração ainda em aberto: 1 sem baixa, o complemento no parcial. */
export function openFraction(entry: {
  amount: Prisma.Decimal | number;
  paidAt?: Date | null;
  paidAmount?: Prisma.Decimal | number | null;
}): number {
  return entry.paidAt ? 1 - paidFraction(entry) : 1;
}

/** A mesma `partnerShareAmount`, repartida por advogado (soma das partes =
 * total). Exige a relação `officeRevenueWithLawyersRelation`; participação
 * sem `lawyerId` carregado fica de fora da lista (nunca da soma total).
 * `fraction` escala as partes (ex.: `paidFraction` no realizado). */
export function partnerSharesByLawyer(
  entry: RevenueEntryLike,
  fraction = 1,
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
      : [{ lawyerId: relation.lawyerId, amount: shares[index] * fraction }],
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

/** Honorários BRUTOS efetivamente recebidos. Parcela de acordo paga em
 * parte conta na proporção paga (`paidFraction`); pago a maior não infla o
 * honorário (a fração tem teto 1). Lançamento comum: o valor pago. */
export function officeRevenuePaidAmount(
  entry: RevenueEntryLike & { paidAmount: Prisma.Decimal | null },
): number {
  if (entry.agreementInstallment)
    return officeRevenueAmount(entry) * paidFraction(entry);
  return entry.paidAmount != null
    ? decimalToNumber(entry.paidAmount)
    : decimalToNumber(entry.amount);
}

/** Parte dos parceiros sobre o que foi efetivamente recebido. */
export function partnerSharePaidAmount(
  entry: RevenueEntryLike & { paidAmount: Prisma.Decimal | null },
): number {
  return partnerShareAmount(entry) * paidFraction(entry);
}

/** Receita líquida efetivamente recebida (bruto recebido - parceiros). */
export function officeNetRevenuePaidAmount(
  entry: RevenueEntryLike & { paidAmount: Prisma.Decimal | null },
): number {
  return Math.max(
    0,
    officeRevenuePaidAmount(entry) - partnerSharePaidAmount(entry),
  );
}

/** Receita líquida ainda a receber: tudo sem baixa, o saldo no parcial. */
export function officeNetRevenueOpenAmount(
  entry: RevenueEntryLike & {
    paidAt?: Date | null;
    paidAmount?: Prisma.Decimal | null;
  },
): number {
  return officeNetRevenueAmount(entry) * openFraction(entry);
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
 * margem: exclui o repasse já deduzido da receita e o repasse pago por fora
 * (sem movimento de caixa). "A pagar" (obrigação em aberto) continua
 * incluindo o repasse percentual em aberto — ele é, sim, uma conta a pagar;
 * só não é custo operacional do escritório. */
export const nonPartnerPayoutExpenseWhere = {
  paidOutside: false,
  NOT: {
    partnerLawyer: {
      is: {
        participationType: { in: [...PERCENTAGE_PARTICIPATION_TYPES] },
      },
    },
  },
} satisfies Prisma.FinancialEntryWhereInput;
