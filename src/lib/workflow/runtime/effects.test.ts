/**
 * Ordem dos handlers: sempre a dos efeitos pedidos pelo motor
 * (DecisionResult.effects), nunca a das linhas que o claim (INSERT ...
 * RETURNING) devolve. Aqui o claim é simulado e devolve as linhas embaralhadas.
 */
import type { WorkflowTransition } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { compileWorkflowDefinition } from "../definition/compile";
import type { RequestedEffect, TransitionStep } from "../engine/types";
import { createEffectRegistry } from "./effect-registry";
import { executeRequestedEffects } from "./effects";
import type {
  EffectContext,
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

/** Definition mínima com o nó "N" a que os efeitos de teste se referem. */
const COMPILED = compileWorkflowDefinition({
  key: "fixture",
  version: 1,
  engineVersion: 1,
  definition: {
    initialNode: "N",
    nodes: [
      {
        key: "N",
        type: "WAIT",
        label: "N",
        boardColumn: "X",
        transitions: [{ on: "DOMAIN_EVENT", event: "OK", to: "FIM" }],
      },
      { key: "FIM", type: "END", label: "Fim", boardColumn: "X" },
    ],
  },
});

function run(tx: Tx, steps: PersistedStep[], handlers: EffectHandlerRegistry) {
  return executeRequestedEffects(tx, {
    instance: {
      id: 1,
      clientId: 1,
      attendanceId: null,
      processId: null,
      definitionId: 1,
    },
    definition: { id: 1, key: "fixture", version: 1, name: "Fixture" },
    compiled: COMPILED,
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

describe("EffectContext — definition compilada e nó do efeito", () => {
  it("o handler recebe a MESMA definition compilada, o nó de `effect.nodeKey` e a identidade da definition", async () => {
    const { tx } = fakeTx((keys) => keys);
    const contexts: EffectContext[] = [];
    const registry = createEffectRegistry({
      CREATE_DEADLINE: {
        kind: "CREATE_DEADLINE",
        async execute(_tx, context) {
          contexts.push(context);
          return null;
        },
      },
    });
    await run(
      tx,
      [persisted(0, 10, [effect("A", "CREATE_DEADLINE")])],
      registry,
    );

    expect(contexts).toHaveLength(1);
    expect(contexts[0].compiledDefinition).toBe(COMPILED);
    expect(contexts[0].node).toBe(COMPILED.nodes.get("N"));
    expect(contexts[0].definition).toEqual({
      id: 1,
      key: "fixture",
      version: 1,
      name: "Fixture",
    });
  });

  it("nó inexistente na definition ⇒ STATE_INCONSISTENT (handler não roda)", async () => {
    const { tx } = fakeTx((keys) => keys);
    const { seen, registry } = recordingHandlers();
    const orphan: RequestedEffect = {
      ...effect("A", "CREATE_DEADLINE"),
      nodeKey: "NAO_EXISTE",
    };
    await expect(
      run(tx, [persisted(0, 10, [orphan])], registry),
    ).rejects.toMatchObject({ code: "STATE_INCONSISTENT" });
    expect(seen).toEqual([]);
  });
});
