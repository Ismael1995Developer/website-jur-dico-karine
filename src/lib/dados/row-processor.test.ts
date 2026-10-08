import { beforeEach, describe, expect, it, vi } from "vitest";

const auditMock = vi.hoisted(() => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/audit", () => auditMock);

import { computeFieldChanges } from "./diff";
import { processRow } from "./row-processor";
import {
  REVIEW_PREFIX,
  errorOrReviewRowsWhere,
  type EntityAdapter,
  type MappedRow,
} from "./types";

interface FakeRecord {
  id: number;
  name: string;
  email: string | null;
  cpf: string | null;
}

/** Adapter falso em memória — cobre o contrato de EntityAdapter sem tocar Prisma. */
function makeFakeAdapter(initial: FakeRecord[] = []) {
  const store = new Map<number, FakeRecord>(initial.map((r) => [r.id, r]));
  let nextId = initial.reduce((max, r) => Math.max(max, r.id), 0) + 1;
  let createShouldThrow = false;
  const createCalls: unknown[] = [];
  const updateCalls: unknown[] = [];

  const adapter: EntityAdapter<
    FakeRecord,
    Record<string, unknown>,
    Record<string, unknown>
  > = {
    kind: "Client",
    label: "Fake",
    sheetName: "Fake",
    columns: [],

    async resolveIdentity(row: MappedRow) {
      if (row.id != null && row.id !== "") {
        const id = Number(row.id);
        const found = store.get(id);
        return found
          ? ({ status: "found", id: found.id, matchedBy: "ID" } as const)
          : ({ status: "invalid_id", providedId: id } as const);
      }
      const cpf = row.cpf as string | undefined;
      if (cpf) {
        const matches = Array.from(store.values()).filter((r) => r.cpf === cpf);
        if (matches.length === 1)
          return {
            status: "found",
            id: matches[0].id,
            matchedBy: "DOCUMENT",
          } as const;
        if (matches.length > 1) {
          return {
            status: "ambiguous",
            matchedBy: "DOCUMENT",
            candidateIds: matches.map((m) => m.id),
          } as const;
        }
      }
      return { status: "not_found" } as const;
    },

    async buildCreateInput(row: MappedRow) {
      if (!row.name)
        return {
          success: false,
          errors: [{ field: "name", message: "Informe o nome" }],
        } as const;
      if (row.cpf && String(row.cpf).length !== 11) {
        return {
          success: false,
          errors: [{ field: "cpf", message: "CPF inválido" }],
        } as const;
      }
      return {
        success: true,
        data: {
          name: row.name,
          email: row.email ?? undefined,
          cpf: row.cpf ?? undefined,
        },
      } as const;
    },

    async buildUpdateInput(row: MappedRow, _existing, policy) {
      const data: Record<string, unknown> = {};
      if ("email" in row)
        data.email = row.email || (policy === "CLEAR" ? null : undefined);
      if ("name" in row && row.name) data.name = row.name;
      return { success: true, data } as const;
    },

    diffFields(existing, input) {
      return computeFieldChanges(
        existing as unknown as Record<string, unknown>,
        input,
        {
          name: "Nome",
          email: "E-mail",
        },
      );
    },

    async create(input, _actorId) {
      if (createShouldThrow) throw new Error("Falha simulada no create");
      const record: FakeRecord = {
        id: nextId++,
        name: String(input.name),
        email: (input.email as string) ?? null,
        cpf: (input.cpf as string) ?? null,
      };
      store.set(record.id, record);
      createCalls.push(input);
      return record;
    },

    async update(id, input, _actorId) {
      const existing = store.get(id)!;
      const updated = { ...existing, ...input } as FakeRecord;
      store.set(id, updated);
      updateCalls.push({ id, input });
      return updated;
    },

    async getById(id) {
      return store.get(id) ?? null;
    },
    async countDependents() {
      return 0;
    },
    async remove(id) {
      store.delete(id);
    },
    toExportRow(record) {
      return record as unknown as Record<string, unknown>;
    },
  };

  return {
    adapter,
    store,
    createCalls,
    updateCalls,
    setCreateShouldThrow: (value: boolean) => {
      createShouldThrow = value;
    },
  };
}

const baseParams = {
  rowNumber: 2,
  mode: "UPSERT" as const,
  emptyCellPolicy: "IGNORE" as const,
  actorId: 1,
  batchId: 100,
  dryRun: false,
};

describe("processRow", () => {
  beforeEach(() => vi.clearAllMocks());

  it("cria um registro novo (UPSERT, não encontrado) e audita IMPORT_CREATE", async () => {
    const { adapter, store } = makeFakeAdapter();
    const result = await processRow({
      ...baseParams,
      adapter,
      row: { name: "Maria", cpf: "12345678900" },
    });

    expect(result.status).toBe("CREATED");
    expect(store.size).toBe(1);
    expect(auditMock.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "IMPORT_CREATE",
        entityType: "Client",
      }),
    );
  });

  it("CPF inválido gera ERROR, não cria nada", async () => {
    const { adapter, store } = makeFakeAdapter();
    const result = await processRow({
      ...baseParams,
      adapter,
      row: { name: "Maria", cpf: "123" },
    });

    expect(result.status).toBe("ERROR");
    expect(result.errorMessage).toContain("CPF inválido");
    expect(store.size).toBe(0);
  });

  it("UPDATE_ONLY com registro não encontrado é ERROR (nunca cria)", async () => {
    const { adapter, store } = makeFakeAdapter();
    const result = await processRow({
      ...baseParams,
      mode: "UPDATE_ONLY",
      adapter,
      row: { name: "Maria", cpf: "12345678900" },
    });

    expect(result.status).toBe("ERROR");
    expect(result.errorMessage).toContain("não encontrado");
    expect(store.size).toBe(0);
  });

  it("CREATE_ONLY sobre um registro já existente pula (mesmo arquivo importado duas vezes não duplica)", async () => {
    const { adapter, store } = makeFakeAdapter([
      { id: 1, name: "Maria", email: null, cpf: "12345678900" },
    ]);
    const result = await processRow({
      ...baseParams,
      mode: "CREATE_ONLY",
      adapter,
      row: { cpf: "12345678900" },
    });

    expect(result.status).toBe("SKIPPED_EXISTING");
    expect(result.entityId).toBe(1);
    expect(store.size).toBe(1);
  });

  it("ID informado que não existe é sempre ERROR (nunca cria, nunca cai para outro identificador)", async () => {
    const { adapter, store } = makeFakeAdapter();
    const result = await processRow({
      ...baseParams,
      adapter,
      row: { id: 999, name: "Maria" },
    });

    expect(result.status).toBe("ERROR");
    expect(result.errorMessage).toContain('"999"');
    expect(store.size).toBe(0);
  });

  it("duplicidade ambígua nunca escolhe um registro sozinho", async () => {
    const { adapter } = makeFakeAdapter([
      { id: 1, name: "Maria A", email: null, cpf: "11111111111" },
      { id: 2, name: "Maria B", email: null, cpf: "11111111111" },
    ]);
    const result = await processRow({
      ...baseParams,
      adapter,
      row: { cpf: "11111111111" },
    });

    expect(result.status).toBe("ERROR");
    expect(result.errorMessage).toContain("Duplicidade ambígua");
  });

  it("célula vazia com política IGNORE não altera o campo (SKIPPED_NO_CHANGE se nada mudar)", async () => {
    const { adapter, store } = makeFakeAdapter([
      { id: 1, name: "Maria", email: "maria@a.com", cpf: null },
    ]);
    const result = await processRow({
      ...baseParams,
      emptyCellPolicy: "IGNORE",
      adapter,
      row: { id: 1, email: "" },
    });

    expect(result.status).toBe("SKIPPED_NO_CHANGE");
    expect(store.get(1)?.email).toBe("maria@a.com");
  });

  it("célula vazia com política CLEAR limpa o campo (com o diff mostrando a mudança)", async () => {
    const { adapter, store } = makeFakeAdapter([
      { id: 1, name: "Maria", email: "maria@a.com", cpf: null },
    ]);
    const result = await processRow({
      ...baseParams,
      emptyCellPolicy: "CLEAR",
      adapter,
      row: { id: 1, email: "" },
    });

    expect(result.status).toBe("UPDATED");
    expect(result.fieldChanges).toEqual([
      { field: "email", label: "E-mail", before: "maria@a.com", after: null },
    ]);
    expect(store.get(1)?.email).toBeNull();
  });

  it("modo VALIDATE_ONLY nunca grava, mesmo chamado com dryRun:false por engano", async () => {
    const { adapter, store, createCalls } = makeFakeAdapter();
    const result = await processRow({
      ...baseParams,
      mode: "VALIDATE_ONLY",
      dryRun: false,
      adapter,
      row: { name: "Maria", cpf: "12345678900" },
    });

    expect(result.status).toBe("VALID");
    expect(store.size).toBe(0);
    expect(createCalls).toHaveLength(0);
    expect(auditMock.recordAudit).not.toHaveBeenCalled();
  });

  it("dryRun:true (pré-visualização) nunca grava nem audita", async () => {
    const { adapter, store } = makeFakeAdapter();
    const result = await processRow({
      ...baseParams,
      dryRun: true,
      adapter,
      row: { name: "Maria", cpf: "12345678900" },
    });

    expect(result.status).toBe("VALID");
    expect(store.size).toBe(0);
    expect(auditMock.recordAudit).not.toHaveBeenCalled();
  });

  it("uma exceção no create() vira ERROR na linha, não derruba o lote", async () => {
    const { adapter, setCreateShouldThrow } = makeFakeAdapter();
    setCreateShouldThrow(true);
    const result = await processRow({
      ...baseParams,
      adapter,
      row: { name: "Maria" },
    });

    expect(result.status).toBe("ERROR");
    expect(result.errorMessage).toContain("Falha simulada");
  });

  it("registro removido entre a resolução e a leitura vira ERROR (corrida rara), não derruba o lote", async () => {
    const { adapter } = makeFakeAdapter([
      { id: 1, name: "Maria", email: null, cpf: null },
    ]);
    // resolveIdentity ainda encontra o id=1; simula uma remoção concorrente
    // bem na janela entre a resolução e a leitura do registro completo.
    adapter.getById = async () => null;
    const result = await processRow({
      ...baseParams,
      adapter,
      row: { id: 1, name: "Maria 2" },
    });

    expect(result.status).toBe("ERROR");
    expect(result.errorMessage).toContain("removido");
  });
});

describe("processRow — linha com aviso vira 'revisar', nunca some nem recusa o lote", () => {
  beforeEach(() => vi.clearAllMocks());

  const warning =
    "Já existe um parcelamento igual para este cliente nos mesmos meses";

  it("pré-visualização: status WARNING com o aviso, nada gravado", async () => {
    const { adapter, store } = makeFakeAdapter();
    adapter.createWarnings = async () => [warning];
    const result = await processRow({
      ...baseParams,
      dryRun: true,
      adapter,
      row: { name: "Maria" },
    });
    expect(result.status).toBe("WARNING");
    expect(result.errorMessage).toContain("marcada para revisão");
    expect(result.errorMessage).toContain(warning);
    expect(store.size).toBe(0);
  });

  it("execução: importa (CREATED, reversível) com 'Revisar:' e avisos na auditoria", async () => {
    const { adapter, store } = makeFakeAdapter();
    adapter.createWarnings = async () => [warning, "Ano fora da faixa"];
    const result = await processRow({
      ...baseParams,
      adapter,
      row: { name: "Maria" },
    });
    expect(result.status).toBe("CREATED");
    expect(store.size).toBe(1);
    expect(result.errorMessage).toBe(
      `${REVIEW_PREFIX} ${warning} | Ano fora da faixa`,
    );
    expect(auditMock.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "IMPORT_CREATE",
        changes: expect.objectContaining({
          reviewWarnings: [warning, "Ano fora da faixa"],
        }),
      }),
    );
  });

  it("sem aviso: CREATED sem mensagem, como antes", async () => {
    const { adapter } = makeFakeAdapter();
    adapter.createWarnings = async () => [];
    const result = await processRow({
      ...baseParams,
      adapter,
      row: { name: "Maria" },
    });
    expect(result.status).toBe("CREATED");
    expect(result.errorMessage).toBeNull();
  });

  it("filtro do relatório pega erro e linha criada para revisar", () => {
    expect(errorOrReviewRowsWhere(7)).toEqual({
      batchId: 7,
      OR: [
        { status: "ERROR" },
        { status: "CREATED", errorMessage: { startsWith: REVIEW_PREFIX } },
      ],
    });
  });
});
