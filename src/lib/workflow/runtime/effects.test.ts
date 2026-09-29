/**
 * Ordem dos handlers: sempre a dos efeitos pedidos pelo motor
 * (DecisionResult.effects), nunca a das linhas que o claim (INSERT ...
 * RETURNING) devolve. Aqui o claim é simulado e devolve as linhas embaralhadas.
 */
import type { WorkflowTransition } from "@prisma/client";
import { describe, expect, it } from "vitest";
import type { RequestedEffect, TransitionStep } from "../engine/types";
import { createEffectRegistry } from "./effect-registry";
import { executeRequestedEffects } from "./effects";
import type {
  EffectHandler,
  EffectHandlerRegistry,
  PersistedStep,
  Tx,
} from "./types";

type FakeKind = "CREATE_DEADLINE" | "CREATE_HEARING" | "CREATE_REMINDER";

const effect = (effectKey: string, kind: FakeKind): RequestedEffect => ({
  kind,
  effectKey,
  nodeKey: "N",
  nodeVisit: 1,
  origin: "ON_ENTER",
  params: {},
});

/** Passo persistido mínimo: só o que o ledger usa (efeitos + id da linha). */
const persisted = (
  index: number,
  transitionId: number,
  effects: RequestedEffect[],
): PersistedStep => ({
  step: { index, effects } as unknown as TransitionStep,
  transition: { id: transitionId } as WorkflowTransition,
});

/**
 * Tx falso. `existing` = effectKeys já no ledger (o ON CONFLICT DO NOTHING
 * não os devolve); `reorder` decide a ordem das linhas devolvidas.
 */
function fakeTx(
  reorder: (keys: string[]) => string[],
  existing: string[] = [],
) {
  let nextId = 100;
  const ledgerIdOf = new Map<string, number>();
  const tx = {
    workflowEffect: {
      async createManyAndReturn(args: { data: { effectKey: string }[] }) {
        const inserted = args.data
          .map((row) => row.effectKey)
          .filter((key) => !existing.includes(key));
        for (const key of inserted) ledgerIdOf.set(key, nextId++);
        return reorder(inserted).map((key) => ({
          id: ledgerIdOf.get(key)!,
          effectKey: key,
        }));
      },
      async update() {
        return {};
      },
    },
  };
  return { tx: tx as unknown as Tx, ledgerIdOf };
}

/** Handlers A/B/C que gravam a ordem em que foram chamados. */
function recordingHandlers(): {
  seen: string[];
  registry: EffectHandlerRegistry;
} {
  const seen: string[] = [];
  const handler = <K extends FakeKind>(kind: K): EffectHandler<K> => ({
    kind,
    async execute(_tx, _context, requested) {
      seen.push((requested as RequestedEffect).effectKey);
      return { targetType: "FAKE", targetId: seen.length };
    },
  });
  return {
    seen,
    registry: createEffectRegistry({
      CREATE_DEADLINE: handler("CREATE_DEADLINE"),
      CREATE_HEARING: handler("CREATE_HEARING"),
      CREATE_REMINDER: handler("CREATE_REMINDER"),
    }),
  };
}

function run(tx: Tx, steps: PersistedStep[], handlers: EffectHandlerRegistry) {
  return executeRequestedEffects(tx, {
    instance: {
      id: 1,
      clientId: 1,
      attendanceId: null,
      processId: null,
      definitionId: 1,
    },
    definition: { id: 1, key: "fixture", version: 1 },
    steps,
    actorId: null,
    runtime: { now: new Date(0), handlers, subflowEnds: [] },
    services: {
      spawnChild: () => Promise.reject(new Error("não usado aqui")),
    },
  });
}

// A e B no passo 0, C no passo AUTO seguinte: ordem declarada A → B → C.
const STEPS = [
  persisted(0, 10, [
    effect("A", "CREATE_DEADLINE"),
    effect("B", "CREATE_HEARING"),
  ]),
  persisted(1, 11, [effect("C", "CREATE_REMINDER")]),
];

describe("ledger — ordem de execução dos handlers", () => {
  it.each([
    ["invertido", (keys: string[]) => [...keys].reverse()],
    ["embaralhado", (keys: string[]) => [keys[1], keys[2], keys[0]]],
  ])(
    "claim devolvido %s ⇒ handlers rodam A → B → C (ordem do DecisionResult)",
    async (_label, reorder) => {
      const { tx, ledgerIdOf } = fakeTx(reorder);
      const { seen, registry } = recordingHandlers();
      const outcomes = await run(tx, STEPS, registry);

      expect(seen).toEqual(["A", "B", "C"]);
      expect(
        outcomes.map((o) => [
          o.effectKey,
          o.transitionId,
          o.executed,
          o.ledgerId,
        ]),
      ).toEqual([
        ["A", 10, true, ledgerIdOf.get("A")],
        ["B", 10, true, ledgerIdOf.get("B")],
        ["C", 11, true, ledgerIdOf.get("C")],
      ]);
    },
  );

  it("efeito já no ledger: executed = false NA POSIÇÃO dele; os demais seguem a ordem", async () => {
    const { tx } = fakeTx((keys) => [...keys].reverse(), ["B"]);
    const { seen, registry } = recordingHandlers();
    const outcomes = await run(tx, STEPS, registry);

    expect(seen).toEqual(["A", "C"]);
    expect(outcomes.map((o) => [o.effectKey, o.executed])).toEqual([
      ["A", true],
      ["B", false],
      ["C", true],
    ]);
  });
});
