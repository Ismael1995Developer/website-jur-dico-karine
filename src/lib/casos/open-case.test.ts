import { describe, expect, it, vi } from "vitest";
import type { Tx } from "@/lib/workflow/runtime";
import { resolveStartDefinition } from "./open-case";

/**
 * Qual definition um "Abrir caso" usa (Rodada 4A): requestKey já usada ⇒ a
 * da instância ORIGINAL (retry segue idempotente mesmo com versão nova
 * publicada); requestKey nova ⇒ maior versão PUBLISHED da key. Sem id nem
 * versão fixos. Cenário completo com banco em open-case.integration.test.ts.
 */

const def = (
  id: number,
  version: number,
  status = "PUBLISHED",
  key = "trabalhista",
) => ({
  id,
  key,
  version,
  status,
  name: "Caso Trabalhista",
});

function fakeTx(args: {
  existing?: { id: number; definition: ReturnType<typeof def> } | null;
  latestPublished?: ReturnType<typeof def> | null;
  anyVersion?: ReturnType<typeof def> | null;
}) {
  const findFirst = vi.fn(async (query: { where: { status?: string } }) =>
    query.where.status === "PUBLISHED"
      ? (args.latestPublished ?? null)
      : (args.anyVersion ?? null),
  );
  const tx = {
    workflowInstance: { findUnique: vi.fn(async () => args.existing ?? null) },
    workflowDefinition: { findFirst },
  };
  return { tx: tx as unknown as Tx, findFirst };
}

describe("resolveStartDefinition — versão do caso novo × retry", () => {
  it("requestKey nova ⇒ maior versão PUBLISHED da key (ordenada por version desc)", async () => {
    const { tx, findFirst } = fakeTx({ latestPublished: def(9, 2) });
    const result = await resolveStartDefinition(tx, {
      definitionKey: "trabalhista",
      requestKey: "k-nova",
    });
    expect(result).toMatchObject({
      via: "LATEST_PUBLISHED",
      definition: { id: 9, version: 2 },
    });
    expect(findFirst).toHaveBeenCalledWith({
      where: { key: "trabalhista", status: "PUBLISHED" },
      orderBy: { version: "desc" },
    });
  });

  it("requestKey já usada ⇒ a definition ORIGINAL (v1), mesmo com v2 publicada — sem procurar a mais recente", async () => {
    const { tx, findFirst } = fakeTx({
      existing: { id: 40, definition: def(5, 1) },
      latestPublished: def(9, 2),
    });
    const result = await resolveStartDefinition(tx, {
      definitionKey: "trabalhista",
      requestKey: "k-original",
    });
    expect(result).toMatchObject({
      via: "REQUEST_KEY",
      definition: { id: 5, version: 1 },
    });
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("requestKey já usada com OUTRA key ⇒ START_REQUEST_KEY_REUSED", async () => {
    const { tx } = fakeTx({
      existing: { id: 40, definition: def(5, 1, "PUBLISHED", "pericia") },
    });
    await expect(
      resolveStartDefinition(tx, {
        definitionKey: "trabalhista",
        requestKey: "k",
      }),
    ).rejects.toMatchObject({ code: "START_REQUEST_KEY_REUSED" });
  });

  it("key sem versão PUBLISHED ⇒ DEFINITION_NOT_STARTABLE; key inexistente ⇒ CASE_DEFINITION_NOT_FOUND", async () => {
    await expect(
      resolveStartDefinition(fakeTx({ anyVersion: def(5, 1, "RETIRED") }).tx, {
        definitionKey: "trabalhista",
        requestKey: "k",
      }),
    ).rejects.toMatchObject({ code: "DEFINITION_NOT_STARTABLE", status: 409 });
    await expect(
      resolveStartDefinition(fakeTx({}).tx, {
        definitionKey: "nada",
        requestKey: "k",
      }),
    ).rejects.toMatchObject({ code: "CASE_DEFINITION_NOT_FOUND", status: 404 });
  });
});
