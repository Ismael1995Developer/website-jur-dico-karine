/**
 * Ledger de efeitos (WorkflowEffect) — claim-once.
 *
 * Todos os efeitos pedidos numa decisão são "reivindicados" num único
 * `createManyAndReturn({ skipDuplicates: true })` = INSERT ... ON CONFLICT
 * DO NOTHING RETURNING: volta só o que foi inserido AGORA. Duplicidade no
 * UNIQUE [instanceId, effectKey] não gera erro — então não aborta a
 * transação PostgreSQL (diferente de try/catch em P2002).
 *
 * Reivindicado ⇒ o handler roda (uma vez) e o alvo criado vai para
 * targetType/targetId. Já existia ⇒ o handler NÃO roda de novo. Handler
 * ausente ⇒ erro; handler que falha ⇒ erro. Em ambos a transação inteira
 * (ledger, histórico, CAS da instância) é desfeita.
 *
 * ORDEM: os handlers rodam SEMPRE na ordem em que o motor pediu os efeitos
 * (passos em ordem, efeitos de cada passo em ordem — DecisionResult.effects).
 * A ordem das linhas devolvidas pelo INSERT ... RETURNING não é garantida,
 * então ela só vira um Map effectKey → ledgerId; o laço percorre os pedidos
 * originais. Nunca se ordena por id do ledger. Um efeito pode depender de
 * objeto criado por um efeito anterior da mesma transação (Rodada 4).
 */
import type { CompiledWorkflowDefinition } from "../definition/compile";
import type { WorkflowNode } from "../definition/schema";
import type { EffectKind, RequestedEffect } from "../engine/types";
import { WorkflowRuntimeError } from "./errors";
import type {
  DefinitionRef,
  EffectHandler,
  EffectOutcome,
  InstanceRef,
  PersistedStep,
  RuntimeContext,
  RuntimeServices,
  Tx,
} from "./types";

function handlerFor(
  context: RuntimeContext,
  effect: RequestedEffect,
): EffectHandler<EffectKind> {
  const handler = context.handlers[effect.kind] as
    | EffectHandler<EffectKind>
    | undefined;
  if (!handler) {
    throw new WorkflowRuntimeError(
      "EFFECT_HANDLER_MISSING",
      `Nenhum handler registrado para o efeito ${effect.kind} ("${effect.effectKey}"): efeito nunca é ignorado em silêncio.`,
      { kind: effect.kind, effectKey: effect.effectKey },
    );
  }
  return handler;
}

/** Nó do efeito na definition com que o motor decidiu — sempre existe (o
 * motor só pede efeito para nó da própria definition). */
function nodeOf(
  compiled: CompiledWorkflowDefinition,
  effect: RequestedEffect,
): WorkflowNode {
  const node = compiled.nodes.get(effect.nodeKey);
  if (!node) {
    throw new WorkflowRuntimeError(
      "STATE_INCONSISTENT",
      `Efeito "${effect.effectKey}" aponta para o nó "${effect.nodeKey}", que não existe em "${compiled.key}" v${compiled.version}.`,
      { effectKey: effect.effectKey, nodeKey: effect.nodeKey },
    );
  }
  return node;
}

export async function executeRequestedEffects(
  tx: Tx,
  args: {
    instance: InstanceRef;
    definition: DefinitionRef;
    compiled: CompiledWorkflowDefinition;
    steps: readonly PersistedStep[];
    actorId: number | null;
    runtime: RuntimeContext;
    services: RuntimeServices;
  },
): Promise<EffectOutcome[]> {
  const requested = args.steps.flatMap(({ step, transition }) =>
    step.effects.map((effect) => ({ effect, transitionId: transition.id })),
  );
  if (requested.length === 0) return [];

  const claimedRows = await tx.workflowEffect.createManyAndReturn({
    data: requested.map(({ effect, transitionId }) => ({
      instanceId: args.instance.id,
      transitionId,
      effectKey: effect.effectKey,
      kind: effect.kind,
    })),
    skipDuplicates: true,
    select: { id: true, effectKey: true },
  });
  // Só "quem foi reivindicado agora" — a ordem do retorno é irrelevante.
  const claimed = new Map(claimedRows.map((row) => [row.effectKey, row.id]));

  const outcomes: EffectOutcome[] = [];
  for (const { effect, transitionId } of requested) {
    const ledgerId = claimed.get(effect.effectKey);
    // Consumido na primeira execução: uma chave repetida (nunca deveria
    // acontecer — o motor gera chaves únicas) também não roda duas vezes.
    claimed.delete(effect.effectKey);
    if (ledgerId === undefined) {
      outcomes.push({
        effectKey: effect.effectKey,
        kind: effect.kind,
        transitionId,
        executed: false,
        ledgerId: null,
        targetType: null,
        targetId: null,
      });
      continue;
    }

    const target = await handlerFor(args.runtime, effect).execute(
      tx,
      {
        now: args.runtime.now,
        actorId: args.actorId,
        instance: args.instance,
        definition: args.definition,
        compiledDefinition: args.compiled,
        node: nodeOf(args.compiled, effect),
        transitionId,
        ledgerId,
        services: args.services,
      },
      effect,
    );
    if (target) {
      await tx.workflowEffect.update({
        where: { id: ledgerId },
        data: { targetType: target.targetType, targetId: target.targetId },
      });
    }
    outcomes.push({
      effectKey: effect.effectKey,
      kind: effect.kind,
      transitionId,
      executed: true,
      ledgerId,
      targetType: target?.targetType ?? null,
      targetId: target?.targetId ?? null,
    });
  }
  return outcomes;
}
