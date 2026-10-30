/**
 * Busca de parcelamentos do mesmo cliente que colidem com um parcelamento
 * novo (Financeiro e Acordos). A regra em si é pura — `findDuplicatePlans`.
 */

import type { Prisma, PrismaClient } from "@prisma/client";
import { decimalToNumber } from "@/lib/money";
import { dateOnlyKey, dateOnlyRange, endOfMonthDateKey } from "@/lib/datas";
import {
  duplicatePlanWarning,
  findDuplicatePlans,
  type ExistingPlan,
  type PlanInstallment,
} from "./duplicates";
import type { ConfirmationWarning } from "./confirmations";

type Db = PrismaClient | Prisma.TransactionClient;

export async function duplicatePlanWarnings(
  db: Db,
  params: {
    tenantId: string | null;
    clientId: number;
    type: string;
    candidate: PlanInstallment[];
  },
): Promise<ConfirmationWarning[]> {
  const { candidate } = params;
  // Plano novo de uma parcela não é "parcelamento": o aviso é DUPLICATE_PLAN.
  // Acordo já gravado de uma parcela entra na busca (não filtramos
  // installmentTotal) para o mesmo valor no mesmo mês não passar batido.
  if (candidate.length < 2) return [];
  const keys = candidate.map((item) => item.dueDate).sort();
  const range = dateOnlyRange(
    `${keys[0].slice(0, 7)}-01`,
    endOfMonthDateKey(keys[keys.length - 1]),
  );

  const rows = await db.financialEntry.findMany({
    where: {
      ...(params.tenantId ? { tenantId: params.tenantId } : {}),
      clientId: params.clientId,
      type: params.type,
      canceledAt: null,
      installmentGroupId: { not: null },
      dueDate: range,
    },
    select: {
      installmentGroupId: true,
      description: true,
      amount: true,
      dueDate: true,
    },
    orderBy: [{ dueDate: "asc" }, { id: "asc" }],
  });

  const plans = new Map<string, ExistingPlan>();
  for (const row of rows) {
    const key = row.installmentGroupId as string;
    const plan = plans.get(key) ?? {
      key,
      description: row.description,
      installments: [],
    };
    plan.installments.push({
      amount: decimalToNumber(row.amount),
      dueDate: dateOnlyKey(row.dueDate) ?? "",
    });
    plans.set(key, plan);
  }

  const warning = duplicatePlanWarning(
    findDuplicatePlans(candidate, [...plans.values()]),
  );
  return warning ? [warning] : [];
}
