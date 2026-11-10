/**
 * Escopo de escritório das contagens do Dashboard para models cuja gravação
 * de `tenantId` ainda é parcial (`tenantId String?`, "nullable até backfill").
 *
 * Por que não `{ tenantId }` estrito: ações criadas pela tela de Ações antes
 * de 2026-11 (e as tarefas do workflow, e os processos da importação em massa
 * — onda MT-4) ficaram com `tenantId` nulo. O Kanban, que não filtra por
 * tenant, mostrava essas ações; o Dashboard, com filtro estrito, contava 0
 * ("92 no quadro × 0 ações cadastradas"). O sistema atende UM escritório: o
 * registro sem tenant é do escritório. Mesmo critério que o Dashboard já usa
 * para os eventos da Agenda.
 */
export function tenantOrLegacy(tenantId: string): {
  OR: [{ tenantId: string }, { tenantId: null }];
} {
  return { OR: [{ tenantId }, { tenantId: null }] };
}
