/**
 * Valores jurídicos do processo (Fase E) — origem e conferência. Regras:
 * - extraído de publicação nasce A_CONFERIR (nunca confirmado sozinho);
 * - manual nasce CONFIRMADO (quem lançou conferiu);
 * - NADA aqui cria FinancialEntry, Agreement ou pagamento;
 * - confirmar um "Valor da causa" só altera `Process.claimValue` se a pessoa
 *   pedir (`updateClaimValue`).
 * Toda mudança grava AuditLog.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { dateOnlyKey, toDateOnlyInstant } from "@/lib/datas";
import {
  extractProcessValues,
  PROCESS_VALUE_KIND_LABELS,
  type ProcessValueKind,
} from "@/lib/publicacoes/values";

export class ProcessValueError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export interface ProcessValueDTO {
  id: number;
  kind: ProcessValueKind;
  kindLabel: string;
  amount: string;
  referenceDate: string | null; // YYYY-MM-DD
  source: "MANUAL" | "PUBLICACAO";
  publicationId: number | null;
  excerpt: string | null;
  status: "A_CONFERIR" | "CONFIRMADO" | "DESCARTADO";
  note: string | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
}

export interface ProcessValuesSummary {
  values: ProcessValueDTO[];
  /** Somente leitura — os módulos donos continuam sendo a fonte. */
  related: {
    claimValue: string | null;
    agreements: number;
    agreementInstallmentsTotal: string;
    receivedTotal: string;
  };
}

const include = {
  confirmedBy: { select: { name: true } },
} satisfies Prisma.ProcessValueInclude;

function toDTO(
  row: Prisma.ProcessValueGetPayload<{ include: typeof include }>,
): ProcessValueDTO {
  return {
    id: row.id,
    kind: row.kind as ProcessValueKind,
    kindLabel:
      PROCESS_VALUE_KIND_LABELS[row.kind as ProcessValueKind] ?? row.kind,
    amount: row.amount.toFixed(2),
    referenceDate: row.referenceDate ? dateOnlyKey(row.referenceDate) : null,
    source: row.source as ProcessValueDTO["source"],
    publicationId: row.publicationId,
    excerpt: row.excerpt,
    status: row.status as ProcessValueDTO["status"],
    note: row.note,
    confirmedBy: row.confirmedBy?.name ?? null,
    confirmedAt: row.confirmedAt?.toISOString() ?? null,
  };
}

/** Extrai os valores do texto de uma publicação VINCULADA (A_CONFERIR).
 * Idempotente pela unicidade (publicação, tipo, valor). */
export async function extractValuesForPublication(
  publication: {
    id: number;
    processId: number | null;
    text: string;
    availableAt: Date;
  },
  db: DbClient = prisma,
): Promise<number> {
  if (!publication.processId) return 0;
  const values = extractProcessValues(publication.text);
  if (!values.length) return 0;
  const created = await db.processValue.createMany({
    data: values.map((value) => ({
      processId: publication.processId!,
      kind: value.kind,
      amount: new Prisma.Decimal(value.amount),
      referenceDate: publication.availableAt,
      source: "PUBLICACAO",
      publicationId: publication.id,
      excerpt: value.excerpt.slice(0, 500),
      status: "A_CONFERIR",
    })),
    skipDuplicates: true,
  });
  return created.count;
}

export async function getProcessValues(
  processId: number,
  db: DbClient = prisma,
): Promise<ProcessValuesSummary> {
  const [rows, process, agreements, installments, paidFull, paidPartial] =
    await Promise.all([
      db.processValue.findMany({
        where: { processId },
        include,
        orderBy: [{ status: "asc" }, { referenceDate: "desc" }, { id: "desc" }],
      }),
      db.process.findUnique({
        where: { id: processId },
        select: { claimValue: true },
      }),
      db.agreement.count({ where: { processId } }),
      db.financialEntry.aggregate({
        _sum: { amount: true },
        where: {
          canceledAt: null,
          agreementInstallment: { agreement: { processId } },
        },
      }),
      db.financialEntry.aggregate({
        _sum: { amount: true },
        where: {
          processId,
          type: "receita",
          canceledAt: null,
          paidAt: { not: null },
          paidAmount: null,
        },
      }),
      db.financialEntry.aggregate({
        _sum: { paidAmount: true },
        where: {
          processId,
          type: "receita",
          canceledAt: null,
          paidAmount: { not: null },
        },
      }),
    ]);
  if (!process) throw new ProcessValueError("Processo não encontrado", 404);
  const received = new Prisma.Decimal(paidFull._sum.amount ?? 0).plus(
    paidPartial._sum.paidAmount ?? 0,
  );
  return {
    values: rows.map(toDTO),
    related: {
      claimValue: process.claimValue?.toFixed(2) ?? null,
      agreements,
      agreementInstallmentsTotal: new Prisma.Decimal(
        installments._sum.amount ?? 0,
      ).toFixed(2),
      receivedTotal: received.toFixed(2),
    },
  };
}

export interface ManualValueInput {
  kind: ProcessValueKind;
  amount: string;
  referenceDate?: string | null;
  note?: string | null;
}

export async function createManualValue(
  processId: number,
  input: ManualValueInput,
  actorId: number,
  db: DbClient = prisma,
): Promise<ProcessValueDTO> {
  const exists = await db.process.count({ where: { id: processId } });
  if (!exists) throw new ProcessValueError("Processo não encontrado", 404);
  return runInTransaction(db, async (tx) => {
    const row = await tx.processValue.create({
      data: {
        processId,
        kind: input.kind,
        amount: new Prisma.Decimal(input.amount),
        referenceDate: input.referenceDate
          ? toDateOnlyInstant(input.referenceDate)
          : null,
        source: "MANUAL",
        status: "CONFIRMADO",
        note: input.note?.trim() || null,
        confirmedById: actorId,
        confirmedAt: new Date(),
        createdById: actorId,
      },
      include,
    });
    await recordAudit(
      {
        actorId,
        action: "CREATE",
        entityType: "ProcessValue",
        entityId: row.id,
        changes: { processId, kind: input.kind, amount: input.amount },
      },
      tx,
    );
    return toDTO(row);
  });
}

export type ValueAction =
  | { action: "confirm"; updateClaimValue?: boolean }
  | { action: "discard"; note?: string | null }
  | { action: "reopen" }
  | {
      action: "edit";
      amount?: string;
      referenceDate?: string | null;
      note?: string | null;
    };

export async function updateProcessValue(
  processId: number,
  id: number,
  input: ValueAction,
  actorId: number,
  db: DbClient = prisma,
): Promise<ProcessValueDTO> {
  return runInTransaction(db, async (tx) => {
    const current = await tx.processValue.findFirst({
      where: { id, processId },
    });
    if (!current) throw new ProcessValueError("Valor não encontrado", 404);
    let data: Prisma.ProcessValueUncheckedUpdateInput;
    const changes: Record<string, unknown> = { action: input.action };
    switch (input.action) {
      case "confirm":
        if (current.status !== "A_CONFERIR") {
          throw new ProcessValueError(
            "Só um valor a conferir pode ser confirmado.",
            409,
          );
        }
        data = {
          status: "CONFIRMADO",
          confirmedById: actorId,
          confirmedAt: new Date(),
        };
        if (input.updateClaimValue) {
          if (current.kind !== "CAUSA") {
            throw new ProcessValueError(
              "Só o valor da causa atualiza o campo do processo.",
            );
          }
          const process = await tx.process.findUniqueOrThrow({
            where: { id: processId },
            select: { claimValue: true },
          });
          await tx.process.update({
            where: { id: processId },
            data: { claimValue: current.amount },
          });
          changes.claimValue = {
            from: process.claimValue?.toFixed(2) ?? null,
            to: current.amount.toFixed(2),
          };
        }
        break;
      case "discard":
        if (current.status === "DESCARTADO") {
          throw new ProcessValueError("Este valor já foi descartado.", 409);
        }
        data = {
          status: "DESCARTADO",
          note: input.note?.trim() || current.note,
          confirmedById: null,
          confirmedAt: null,
        };
        break;
      case "reopen":
        if (current.status === "A_CONFERIR") {
          throw new ProcessValueError("O valor já está a conferir.", 409);
        }
        data = { status: "A_CONFERIR", confirmedById: null, confirmedAt: null };
        break;
      case "edit":
        data = {
          ...(input.amount !== undefined
            ? { amount: new Prisma.Decimal(input.amount) }
            : {}),
          ...(input.referenceDate !== undefined
            ? {
                referenceDate: input.referenceDate
                  ? toDateOnlyInstant(input.referenceDate)
                  : null,
              }
            : {}),
          ...(input.note !== undefined
            ? { note: input.note?.trim() || null }
            : {}),
        };
        changes.before = {
          amount: current.amount.toFixed(2),
          referenceDate: current.referenceDate
            ? dateOnlyKey(current.referenceDate)
            : null,
        };
        changes.after = {
          amount: input.amount,
          referenceDate: input.referenceDate,
        };
        break;
    }
    const row = await tx.processValue.update({ where: { id }, data, include });
    await recordAudit(
      {
        actorId,
        action: `PROCESS_VALUE_${input.action.toUpperCase()}`,
        entityType: "ProcessValue",
        entityId: id,
        changes: changes as Prisma.InputJsonValue,
      },
      tx,
    );
    return toDTO(row);
  });
}
