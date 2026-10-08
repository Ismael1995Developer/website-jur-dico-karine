/**
 * Cancelamento LÓGICO de lançamento — funções puras (Financeiro e Acordos).
 *
 * Cancelar nunca apaga o pagamento: a baixa que existia vai para
 * `canceledPaidAt`/`canceledPaidAmount`, com quem cancelou (`canceledById`)
 * e o motivo. `paidAt`/`paidAmount` ficam nulos no cancelado — é o que todo
 * agregado (Dashboard, Rentabilidade, Visão geral) já espera, então nada
 * cancelado volta a contar como recebido. Reabrir restaura a baixa.
 */

type Money = { toString(): string } | number;

export interface CancelableEntry {
  amount: Money;
  paidAt: Date | null;
  paidAmount: Money | null;
  canceledAt: Date | null;
  canceledPaidAt: Date | null;
  canceledPaidAmount: Money | null;
}

export interface CancelPatch {
  canceledAt?: Date | null;
  cancelReason?: string | null;
  canceledById?: number | null;
  canceledPaidAt?: Date | null;
  canceledPaidAmount?: Money | null;
  paidAt?: Date | null;
  paidAmount?: Money | null;
}

export function softCancelPatch(
  existing: CancelableEntry,
  reason: string | null,
  actorId: number | null,
  now: Date = new Date(),
): CancelPatch {
  // Já cancelado: só atualiza o motivo — nunca sobrescreve a baixa
  // preservada no primeiro cancelamento.
  if (existing.canceledAt) return { cancelReason: reason };
  return {
    canceledAt: now,
    cancelReason: reason,
    canceledById: actorId,
    canceledPaidAt: existing.paidAt,
    canceledPaidAmount: existing.paidAt
      ? (existing.paidAmount ?? existing.amount)
      : null,
    paidAt: null,
    paidAmount: null,
  };
}

export function reopenPatch(existing: CancelableEntry): CancelPatch {
  return {
    canceledAt: null,
    cancelReason: null,
    canceledById: null,
    canceledPaidAt: null,
    canceledPaidAmount: null,
    ...(existing.canceledAt && existing.canceledPaidAt
      ? {
          paidAt: existing.canceledPaidAt,
          paidAmount: existing.canceledPaidAmount,
        }
      : {}),
  };
}

/** Estado antes da mudança, para o AuditLog (ator e data já são colunas
 * do próprio log). */
export function cancelAuditSnapshot(existing: CancelableEntry) {
  return {
    paidAt: existing.paidAt?.toISOString() ?? null,
    paidAmount:
      existing.paidAmount == null
        ? null
        : Number(existing.paidAmount.toString()),
    canceledAt: existing.canceledAt?.toISOString() ?? null,
  };
}
