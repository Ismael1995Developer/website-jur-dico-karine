/**
 * Encerramento automático do processo quando o acordo é integralmente
 * quitado.
 *
 * Regras, nesta ordem:
 * - o gatilho é o ACORDO inteiro, nunca uma parcela isolada: pagar 1 de 3
 *   parcelas não encerra nada;
 * - se o processo tem mais de um acordo, todos precisam estar resolvidos
 *   (quitados ou cancelados) e ao menos um efetivamente quitado — um acordo
 *   cancelado sozinho nunca encerra a causa;
 * - status reaproveitado do que já existe (`finalizado`, de
 *   `src/lib/processos/types.ts`); nenhum status novo foi criado;
 * - idempotente: o UPDATE é condicional ao status atual, então rodar duas
 *   vezes não gera segundo encerramento nem segundo registro de auditoria;
 * - só encerra, nunca reabre — desfazer uma baixa é decisão humana.
 */

import type { Prisma } from "@prisma/client";
import { recordAudit } from "@/lib/audit";
import { isPartialPayment } from "@/lib/financeiro/entry-status";
import {
  computeAgreementAggregateStatus,
  computeAgreementStatus,
} from "./status";

/** Status de processo que já são um fim de linha — não mexe neles. */
const TERMINAL_PROCESS_STATUSES = ["finalizado", "arquivado"];

/**
 * Encerra o processo se — e somente se — todos os acordos vinculados a ele
 * estiverem quitados. Devolve `true` quando ESTA chamada foi a que encerrou
 * (útil para o chamador saber se houve mudança; chamadas seguintes devolvem
 * `false` porque o processo já está encerrado).
 */
export async function closeProcessIfAgreementsSettled(
  tx: Prisma.TransactionClient,
  processId: number | null | undefined,
  actorId?: number,
  now = new Date(),
): Promise<boolean> {
  if (!processId) return false;

  const process = await tx.process.findUnique({
    where: { id: processId },
    select: { id: true, status: true },
  });
  if (!process || TERMINAL_PROCESS_STATUSES.includes(process.status))
    return false;

  const agreements = await tx.agreement.findMany({
    where: { processId },
    select: {
      id: true,
      installments: {
        select: {
          financialEntry: {
            select: {
              dueDate: true,
              paidAt: true,
              canceledAt: true,
              amount: true,
              paidAmount: true,
            },
          },
        },
      },
    },
  });
  if (agreements.length === 0) return false;

  // Parcela paga em parte ainda tem saldo: não conta como quitada.
  const statuses = agreements.map((agreement) =>
    computeAgreementAggregateStatus(
      agreement.installments.map(({ financialEntry: entry }) =>
        !entry.canceledAt &&
        isPartialPayment(entry.amount, entry.paidAt, entry.paidAmount)
          ? "pendente"
          : computeAgreementStatus(
              entry.dueDate,
              entry.paidAt,
              entry.canceledAt,
              now,
            ),
      ),
    ),
  );

  // Acordo sem nenhuma parcela: `computeAgreementAggregateStatus([])` devolve
  // "cancelado". Tratar como resolvido é correto — não há saldo a receber.
  const allSettled = statuses.every(
    (status) => status === "quitado" || status === "cancelado",
  );
  const anyPaidOff = statuses.some((status) => status === "quitado");
  if (!allSettled || !anyPaidOff) return false;

  // Idempotência real: a condição de status vai DENTRO do update, não numa
  // checagem separada antes dele — se duas baixas concorrentes chegarem
  // juntas, só uma encontra linha para atualizar.
  const { count } = await tx.process.updateMany({
    where: { id: processId, status: { notIn: TERMINAL_PROCESS_STATUSES } },
    data: { status: "finalizado" },
  });
  if (count === 0) return false;

  if (actorId) {
    await recordAudit(
      {
        actorId,
        action: "AUTO_CLOSE",
        entityType: "Process",
        entityId: processId,
        changes: {
          motivo: "Acordo integralmente quitado",
          statusAnterior: process.status,
          status: "finalizado",
          acordos: agreements.map((agreement, index) => ({
            agreementId: agreement.id,
            status: statuses[index],
          })),
        } as Prisma.InputJsonValue,
      },
      tx,
    );
  }
  return true;
}
