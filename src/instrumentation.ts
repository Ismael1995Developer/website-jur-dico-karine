/**
 * Hook de boot do Next.js (roda uma vez quando o servidor sobe). Hoje só
 * recupera lotes de importação que ficaram presos em PROCESSING/VALIDATING
 * porque o processo caiu no meio do trabalho (deploy do Watchtower, OOM) —
 * sem isso, um lote assim fica "processando" para sempre, sem ninguém
 * retomando, e a tela de Histórico nunca mostra um resultado final.
 *
 * A lógica de verdade fica em `instrumentation-node.ts`, importado
 * dinamicamente só em runtime Node — arquivo separado para o bundler não
 * tentar resolver módulos nativos do Node num contexto sem eles.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
