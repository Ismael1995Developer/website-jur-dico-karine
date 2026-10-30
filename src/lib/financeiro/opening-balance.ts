/**
 * Saldo inicial do tenant — um valor e uma data de corte. Entra só no
 * resultado acumulado da visão geral, nunca como receita ou despesa.
 * Não há conta bancária nem caixinha.
 */

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { dateOnlyKey, startOfDateOnlyDay } from "@/lib/datas";
import { decimalToNumber, parseMoneyInput } from "@/lib/money";

export interface OpeningBalance {
  amount: number;
  /** Dia civil AAAA-MM-DD. */
  asOf: string;
  note: string | null;
}

const emptyToUndef = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export const openingBalanceSchema = z
  .object({
    amount: z.preprocess(
      (value) => (typeof value === "string" ? parseMoneyInput(value) : value),
      z
        .number({ error: "Informe o saldo inicial" })
        .finite("Informe o saldo inicial"),
    ),
    asOf: z
      .string()
      .refine(
        (value) => dateOnlyKey(value) === value,
        "Use o formato AAAA-MM-DD",
      ),
    note: z.preprocess(
      emptyToUndef,
      z.string().trim().max(500).nullable().optional(),
    ),
  })
  .strict();

export type OpeningBalanceInput = z.infer<typeof openingBalanceSchema>;

/** Quanto do saldo inicial entra no acumulado até `periodTo` (inclusivo). */
export function openingBalanceInAccumulated(
  periodTo: string,
  opening: Pick<OpeningBalance, "amount" | "asOf"> | null,
): number {
  if (!opening || opening.asOf > periodTo) return 0;
  return opening.amount;
}

function toOpeningBalance(row: {
  amount: { toNumber(): number } | number;
  asOf: Date;
  note: string | null;
}): OpeningBalance {
  return {
    amount: decimalToNumber(row.amount),
    asOf: dateOnlyKey(row.asOf) ?? "",
    note: row.note,
  };
}

export async function getOpeningBalance(
  tenantId: string,
): Promise<OpeningBalance | null> {
  const row = await prisma.tenantOpeningBalance.findUnique({
    where: { tenantId },
  });
  return row ? toOpeningBalance(row) : null;
}

export async function saveOpeningBalance(
  tenantId: string,
  input: OpeningBalanceInput,
  actorId: number,
): Promise<OpeningBalance> {
  const asOf = startOfDateOnlyDay(input.asOf);
  const note = input.note ?? null;
  const row = await prisma.tenantOpeningBalance.upsert({
    where: { tenantId },
    create: { tenantId, amount: input.amount, asOf, note },
    update: { amount: input.amount, asOf, note },
  });
  await recordAudit({
    actorId,
    tenantId,
    action: "UPDATE",
    entityType: "TenantOpeningBalance",
    entityId: tenantId,
    changes: { amount: input.amount, asOf: input.asOf, note },
  });
  return toOpeningBalance(row);
}
