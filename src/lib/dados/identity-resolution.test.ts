import { describe, expect, it, vi } from "vitest";
import { resolveIdentity } from "./identity-resolution";

function makeParams(
  overrides: Partial<Parameters<typeof resolveIdentity>[0]> = {},
) {
  return {
    providedId: undefined,
    externalCode: undefined,
    lookupById: vi.fn().mockResolvedValue(null),
    lookupByExternalCode: vi.fn().mockResolvedValue([]),
    lookupByNaturalKey: vi.fn().mockResolvedValue([]),
    naturalKeyMatchedBy: "DOCUMENT" as const,
    ...overrides,
  };
}

describe("resolveIdentity", () => {
  it("ID informado e encontrado — usa o ID, nunca tenta outro identificador", async () => {
    const params = makeParams({
      providedId: 7,
      lookupById: vi.fn().mockResolvedValue({ id: 7 }),
    });
    await expect(resolveIdentity(params)).resolves.toEqual({
      status: "found",
      id: 7,
      matchedBy: "ID",
    });
    expect(params.lookupByExternalCode).not.toHaveBeenCalled();
    expect(params.lookupByNaturalKey).not.toHaveBeenCalled();
  });

  it("ID informado e NÃO encontrado — sempre erro, nunca cai para outro identificador", async () => {
    const params = makeParams({
      providedId: 999,
      externalCode: "EXT-1", // mesmo com outro identificador disponível...
      lookupByExternalCode: vi.fn().mockResolvedValue([{ id: 1 }]), // ...que até bateria
    });
    await expect(resolveIdentity(params)).resolves.toEqual({
      status: "invalid_id",
      providedId: 999,
    });
    expect(params.lookupByExternalCode).not.toHaveBeenCalled();
  });

  it("código externo bate com exatamente um registro", async () => {
    const params = makeParams({
      externalCode: "EXT-1",
      lookupByExternalCode: vi.fn().mockResolvedValue([{ id: 5 }]),
    });
    await expect(resolveIdentity(params)).resolves.toEqual({
      status: "found",
      id: 5,
      matchedBy: "EXTERNAL_CODE",
    });
  });

  it("código externo ambíguo (mais de um registro) nunca escolhe sozinho", async () => {
    const params = makeParams({
      externalCode: "EXT-1",
      lookupByExternalCode: vi.fn().mockResolvedValue([{ id: 5 }, { id: 6 }]),
    });
    await expect(resolveIdentity(params)).resolves.toEqual({
      status: "ambiguous",
      matchedBy: "EXTERNAL_CODE",
      candidateIds: [5, 6],
    });
  });

  it("código externo sem match cai para a chave natural (pode ser um registro novo)", async () => {
    const params = makeParams({
      externalCode: "EXT-NOVO",
      lookupByExternalCode: vi.fn().mockResolvedValue([]),
      lookupByNaturalKey: vi.fn().mockResolvedValue([{ id: 9 }]),
    });
    await expect(resolveIdentity(params)).resolves.toEqual({
      status: "found",
      id: 9,
      matchedBy: "DOCUMENT",
    });
  });

  it("chave natural ambígua (ex.: dois clientes com o mesmo CPF) nunca escolhe sozinho", async () => {
    const params = makeParams({
      lookupByNaturalKey: vi.fn().mockResolvedValue([{ id: 1 }, { id: 2 }]),
    });
    await expect(resolveIdentity(params)).resolves.toEqual({
      status: "ambiguous",
      matchedBy: "DOCUMENT",
      candidateIds: [1, 2],
    });
  });

  it("nenhum identificador bate — not_found (elegível para criação)", async () => {
    await expect(resolveIdentity(makeParams())).resolves.toEqual({
      status: "not_found",
    });
  });
});
