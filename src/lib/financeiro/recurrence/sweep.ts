/**
 * Geração agendada das despesas recorrentes (F3-H) — chamada por
 * POST /api/cron/financial-recurrences.
 *
 * Varre os escritórios ATIVOS com ao menos uma regra ATIVA e roda, em cada
 * um, a MESMA `syncFinancialRecurrences` do botão "Sincronizar recorrências":
 * uma transação por escritório, só o que falta até o fim do horizonte único
 * (`../horizon`), idempotente
 * pela UNIQUE (recurrenceId, recurrencePeriod) — chamar de novo não duplica.
 *
 * Falha num escritório não impede os demais: conta `failed` e segue (a rota
 * responde 500 quando `failed` > 0). A falha é logada com o id do escritório
 * e a mensagem do erro, nunca com credenciais.
 */

import type { DbClient } from "@/lib/db-transaction";
import { syncFinancialRecurrences } from "./repository";

export interface RecurrenceSweepResult {
  /** Escritórios elegíveis processados (inclui os que falharam). */
  tenants: number;
  /** Escritórios cuja sincronização falhou. */
  failed: number;
  /** Regras ATIVAS sincronizadas (só dos escritórios sem falha). */
  recurrences: number;
  /** FinancialEntry criados nesta execução. */
  created: number;
}

/** Escritórios ATIVOS que têm alguma regra ATIVA, em ordem estável. */
async function eligibleTenantIds(db: DbClient): Promise<string[]> {
  const rows = await db.financialRecurrence.findMany({
    where: { status: "ATIVA", tenant: { status: "ACTIVE" } },
    distinct: ["tenantId"],
    select: { tenantId: true },
    orderBy: { tenantId: "asc" },
  });
  return rows.map((row) => row.tenantId);
}

export async function sweepFinancialRecurrences(
  db: DbClient,
  options: { now?: Date; horizonMonths?: number } = {},
): Promise<RecurrenceSweepResult> {
  const now = options.now ?? new Date();
  const { horizonMonths } = options;
  const result: RecurrenceSweepResult = {
    tenants: 0,
    failed: 0,
    recurrences: 0,
    created: 0,
  };
  // Um escritório por vez: cada sync trava as regras dele (FOR UPDATE).
  for (const tenantId of await eligibleTenantIds(db)) {
    result.tenants += 1;
    try {
      const synced = await syncFinancialRecurrences(
        db,
        { tenantId },
        { now, horizonMonths },
      );
      result.recurrences += synced.recurrences;
      result.created += synced.created;
    } catch (error) {
      result.failed += 1;
      console.error(
        `[cron/financial-recurrences] falha no escritório ${tenantId}:`,
        error instanceof Error ? error.message : "erro desconhecido",
      );
    }
  }
  return result;
}
