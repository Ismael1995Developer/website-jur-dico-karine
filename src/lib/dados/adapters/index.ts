import type { EntityAdapter, EntityKind } from "../types";
import { clientAdapter } from "./client-adapter";
import { processAdapter } from "./process-adapter";
import { agreementAdapter } from "./agreement-adapter";

// `unknown` (não `never`) porque as rotas genéricas (exportar, etc.) chamam
// `adapter.getById()`/`toExportRow()` sem conhecer o TRecord concreto —
// `unknown` deixa passar o valor adiante sem precisar de type assertion a
// cada chamada; `never` bloquearia até isso.
const registry: Record<EntityKind, EntityAdapter<unknown, unknown, unknown>> = {
  Client: clientAdapter as unknown as EntityAdapter<unknown, unknown, unknown>,
  Process: processAdapter as unknown as EntityAdapter<
    unknown,
    unknown,
    unknown
  >,
  Agreement: agreementAdapter as unknown as EntityAdapter<
    unknown,
    unknown,
    unknown
  >,
};

export function getAdapter(
  kind: EntityKind,
): EntityAdapter<unknown, unknown, unknown> {
  const adapter = registry[kind];
  if (!adapter)
    throw new Error(`Adapter desconhecido para a entidade "${kind}".`);
  return adapter;
}

export const ALL_ADAPTERS = [clientAdapter, processAdapter, agreementAdapter];

export { clientAdapter, processAdapter, agreementAdapter };
