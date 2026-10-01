import { describe, expect, it, vi } from "vitest";
import {
  ACTIVE_CHECKLIST_ITEM,
  ChecklistSyncError,
  planChecklistSync,
  syncLegalActionChecklist,
} from "./checklist-sync";

/**
 * Checklist incremental (Workflow Rodada 1). Antes, todo salvamento fazia
 * deleteMany + createMany: os ids mudavam a cada edição. Estes testes rodam
 * o aplicador contra uma "tabela" em memória para provar, linha a linha, que
 * a identidade dos itens é preservada — e que remoção é LÓGICA (a linha
 * nunca sai da tabela; `deleteMany` aqui é uma armadilha que falha o teste).
 */

const ACTION_ID = 1;
const ACTOR = 9;
const NOW = new Date("2026-09-28T12:00:00.000Z");

interface Row {
  id: number;
  actionId: number;
  title: string;
  completed: boolean;
  required: boolean;
  position: number;
  completedAt: Date | null;
  completedById: number | null;
  removedAt: Date | null;
  removedById: number | null;
}

function fakeTable(
  initial: Array<Partial<Row> & { id: number; title: string }> = [],
) {
  let nextId = 100;
  const rows: Row[] = initial.map((row, index) => ({
    actionId: ACTION_ID,
    completed: false,
    required: true,
    position: index,
    completedAt: null,
    completedById: null,
    removedAt: null,
    removedById: null,
    ...row,
  }));
  const table = {
    findMany: vi.fn(async ({ where }: { where: { actionId: number } }) =>
      rows
        .filter((row) => row.actionId === where.actionId)
        .sort((a, b) => a.position - b.position || a.id - b.id)
        .map(({ id, title, completed, required, position, removedAt }) => ({
          id,
          title,
          completed,
          required,
          position,
          removedAt,
        })),
    ),
    deleteMany: vi.fn(async () => {
      throw new Error("DELETE físico de item do checklist é proibido");
    }),
    updateMany: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { actionId: number; id: { in: number[] }; removedAt: null };
        data: Partial<Row>;
      }) => {
        for (const row of rows) {
          if (
            row.actionId === where.actionId &&
            where.id.in.includes(row.id) &&
            row.removedAt === where.removedAt
          ) {
            Object.assign(row, data);
          }
        }
      },
    ),
    update: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { id: number };
        data: Partial<Row>;
      }) => {
        const row = rows.find((candidate) => candidate.id === where.id);
        if (!row) throw new Error(`linha ${where.id} não existe`);
        Object.assign(row, data);
      },
    ),
    createMany: vi.fn(
      async ({
        data,
      }: {
        data: Array<
          Omit<Row, "id" | "required" | "removedAt" | "removedById"> & {
            required?: boolean;
          }
        >;
      }) => {
        for (const item of data) {
          rows.push({
            required: true,
            removedAt: null,
            removedById: null,
            ...item,
            id: nextId++,
          });
        }
      },
    ),
  };
  const db = { legalActionChecklistItem: table } as unknown as Parameters<
    typeof syncLegalActionChecklist
  >[0];
  const sorted = () =>
    [...rows].sort((a, b) => a.position - b.position || a.id - b.id);
  // Mesmo filtro das listas operacionais do repositório (actionInclude).
  const operational = () =>
    sorted().filter((row) => row.removedAt === ACTIVE_CHECKLIST_ITEM.removedAt);
  return { db, table, rows, sorted, operational };
}

function sync(
  db: Parameters<typeof syncLegalActionChecklist>[0],
  items: Parameters<typeof syncLegalActionChecklist>[2],
  removedIds: number[] = [],
  now: Date = NOW,
) {
  return syncLegalActionChecklist(db, ACTION_ID, items, removedIds, ACTOR, now);
}

describe("syncLegalActionChecklist — atualização incremental", () => {
  it("criação: itens novos ganham linha; completedAt/completedById só nos que já nascem concluídos", async () => {
    const { db, sorted } = fakeTable();

    await sync(db, [
      { title: "RG e CPF", completed: false },
      { title: "CTPS", completed: true, required: false },
    ]);

    expect(sorted()).toEqual([
      expect.objectContaining({
        title: "RG e CPF",
        completed: false,
        required: true,
        position: 0,
        completedAt: null,
        completedById: null,
      }),
      expect.objectContaining({
        title: "CTPS",
        completed: true,
        required: false,
        position: 1,
        completedAt: NOW,
        completedById: ACTOR,
      }),
    ]);
  });

  it("marcar concluído: MESMA linha (mesmo id), preenche completedAt e completedById", async () => {
    const { db, table, rows } = fakeTable([{ id: 1, title: "RG" }]);

    await sync(db, [{ id: 1, title: "RG", completed: true }]);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: 1,
      completed: true,
      completedAt: NOW,
      completedById: ACTOR,
    });
    expect(table.createMany).not.toHaveBeenCalled();
    expect(table.updateMany).not.toHaveBeenCalled();
  });

  it("desmarcar: volta a false e LIMPA completedAt/completedById", async () => {
    const { db, rows } = fakeTable([
      {
        id: 1,
        title: "RG",
        completed: true,
        completedAt: new Date("2026-09-01T10:00:00Z"),
        completedById: 3,
      },
    ]);

    await sync(db, [{ id: 1, title: "RG", completed: false }]);

    expect(rows[0]).toMatchObject({
      id: 1,
      completed: false,
      completedAt: null,
      completedById: null,
    });
  });

  it("editar título atualiza a linha mantendo o id e sem mexer na conclusão", async () => {
    const completedAt = new Date("2026-09-01T10:00:00Z");
    const { db, table, rows } = fakeTable([
      { id: 7, title: "RG", completed: true, completedAt, completedById: 3 },
    ]);

    await sync(db, [{ id: 7, title: "RG (frente e verso)", completed: true }]);

    expect(rows).toEqual([
      expect.objectContaining({
        id: 7,
        title: "RG (frente e verso)",
        completedAt,
        completedById: 3,
      }),
    ]);
    expect(table.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: { title: "RG (frente e verso)" },
    });
  });

  it("adicionar item novo cria só ele — os existentes continuam com os mesmos ids", async () => {
    const { db, table, sorted } = fakeTable([
      { id: 1, title: "RG" },
      { id: 2, title: "CPF" },
    ]);

    await sync(db, [
      { id: 1, title: "RG", completed: false },
      { id: 2, title: "CPF", completed: false },
      { title: "Comprovante de residência", completed: false },
    ]);

    expect(sorted().map((row) => [row.id, row.title])).toEqual([
      [1, "RG"],
      [2, "CPF"],
      [100, "Comprovante de residência"],
    ]);
    expect(table.update).not.toHaveBeenCalled();
  });

  it("item AUSENTE da lista (sem removedIds) nunca é removido em silêncio — vai para o fim", async () => {
    const { db, table, operational } = fakeTable([
      { id: 1, title: "RG" },
      { id: 2, title: "CPF" },
    ]);

    await sync(db, [{ id: 2, title: "CPF", completed: false }]);

    expect(table.updateMany).not.toHaveBeenCalled();
    expect(operational().map((row) => [row.id, row.position])).toEqual([
      [2, 0],
      [1, 1],
    ]);
  });

  it("checklist vazio sem removedIds (antes: apagava TUDO) não remove nada", async () => {
    const { db, table, operational } = fakeTable([
      { id: 1, title: "RG" },
      { id: 2, title: "CPF" },
    ]);

    await sync(db, []);

    expect(table.updateMany).not.toHaveBeenCalled();
    expect(operational().map((row) => row.id)).toEqual([1, 2]);
  });

  it("salvar repetidamente a mesma lista: nenhuma escrita e ids idênticos", async () => {
    const { db, table, sorted } = fakeTable();
    await sync(db, [
      { title: "RG", completed: false },
      { title: "CPF", completed: true },
    ]);
    const firstIds = sorted().map((row) => row.id);
    table.createMany.mockClear();

    const payload = sorted().map(({ id, title, completed }) => ({
      id,
      title,
      completed,
    }));
    for (let i = 0; i < 3; i++) {
      const plan = await sync(db, payload);
      expect(plan).toEqual({ creates: [], updates: [], removeIds: [] });
    }

    expect(sorted().map((row) => row.id)).toEqual(firstIds);
    expect(table.update).not.toHaveBeenCalled();
    expect(table.createMany).not.toHaveBeenCalled();
    expect(table.updateMany).not.toHaveBeenCalled();
  });

  it("payload ANTIGO sem ids (aba desatualizada): casa por título — marcar não duplica nem troca ids", async () => {
    const { db, table, sorted } = fakeTable([
      { id: 1, title: "RG" },
      { id: 2, title: "CPF" },
    ]);

    await sync(db, [
      { title: "RG", completed: true },
      { title: "CPF", completed: false },
    ]);

    expect(table.createMany).not.toHaveBeenCalled();
    expect(sorted()).toEqual([
      expect.objectContaining({ id: 1, completed: true, completedAt: NOW }),
      expect.objectContaining({ id: 2, completed: false }),
    ]);
  });

  it("required: omitido não muda; explícito atualiza", async () => {
    const { db, rows } = fakeTable([{ id: 1, title: "RG", required: false }]);

    await sync(db, [{ id: 1, title: "RG", completed: false }]);
    expect(rows[0].required).toBe(false);

    await sync(db, [{ id: 1, title: "RG", completed: false, required: true }]);
    expect(rows[0].required).toBe(true);
  });

  it("id que não pertence à ação: erro 400 e NADA é escrito", async () => {
    const { db, table } = fakeTable([{ id: 1, title: "RG" }]);

    const attempt = sync(db, [
      { title: "Novo", completed: false },
      { id: 999, title: "De outra ação", completed: true },
    ]);

    await expect(attempt).rejects.toBeInstanceOf(ChecklistSyncError);
    await expect(attempt).rejects.toMatchObject({ status: 400 });
    expect(table.update).not.toHaveBeenCalled();
    expect(table.createMany).not.toHaveBeenCalled();
    expect(table.updateMany).not.toHaveBeenCalled();
  });

  it("mesmo id para manter e remover ao mesmo tempo: erro", async () => {
    const { db } = fakeTable([{ id: 1, title: "RG" }]);
    await expect(
      sync(db, [{ id: 1, title: "RG", completed: false }], [1]),
    ).rejects.toBeInstanceOf(ChecklistSyncError);
  });
});

describe("syncLegalActionChecklist — remoção LÓGICA (histórico preservado)", () => {
  it("1-3. remover item: a linha CONTINUA na tabela, com removedAt e removedById; nenhum DELETE", async () => {
    const { db, table, rows } = fakeTable([
      { id: 1, title: "RG" },
      { id: 2, title: "CPF" },
    ]);

    await sync(db, [{ id: 2, title: "CPF", completed: false }], [1]);

    expect(table.deleteMany).not.toHaveBeenCalled();
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id === 1)).toMatchObject({
      title: "RG",
      removedAt: NOW,
      removedById: ACTOR,
    });
    // Só itens ATIVOS da própria ação — nunca sobrescreve remoção anterior.
    expect(table.updateMany).toHaveBeenCalledWith({
      where: { actionId: ACTION_ID, id: { in: [1] }, removedAt: null },
      data: { removedAt: NOW, removedById: ACTOR },
    });
  });

  it("4. lista operacional não traz o removido; os ativos são renumerados sem buraco", async () => {
    const { db, operational } = fakeTable([
      { id: 1, title: "RG" },
      { id: 2, title: "CPF" },
      { id: 3, title: "CTPS" },
    ]);

    await sync(
      db,
      [
        { id: 1, title: "RG", completed: false },
        { id: 3, title: "CTPS", completed: false },
      ],
      [2],
    );

    expect(ACTIVE_CHECKLIST_ITEM).toEqual({ removedAt: null });
    expect(operational().map((row) => [row.id, row.position])).toEqual([
      [1, 0],
      [3, 1],
    ]);
  });

  it("5. remover item JÁ CONCLUÍDO preserva completedAt/completedById", async () => {
    const completedAt = new Date("2026-09-01T10:00:00Z");
    const { db, rows } = fakeTable([
      { id: 1, title: "RG", completed: true, completedAt, completedById: 3 },
    ]);

    await sync(db, [], [1]);

    expect(rows[0]).toMatchObject({
      completed: true,
      completedAt,
      completedById: 3,
      removedAt: NOW,
      removedById: ACTOR,
    });
  });

  it("6. salvar de novo não duplica nem ressuscita — e repetir a remoção não troca data/autor", async () => {
    const { db, table, rows, operational } = fakeTable([
      { id: 1, title: "RG" },
      { id: 2, title: "CPF" },
    ]);
    await sync(db, [{ id: 2, title: "CPF", completed: false }], [1]);
    table.updateMany.mockClear();

    // Resalvar a lista operacional (é o que a UI envia): nada muda.
    const later = new Date("2026-09-29T09:00:00.000Z");
    const payload = operational().map(({ id, title, completed }) => ({
      id,
      title,
      completed,
    }));
    const plan = await sync(db, payload, [], later);
    // Duplo clique: a mesma remoção de novo.
    await sync(db, payload, [1], later);
    // Payload antigo sem ids com os títulos ativos: casa, não cria.
    await sync(db, [{ title: "CPF", completed: false }], [], later);

    expect(plan).toEqual({ creates: [], updates: [], removeIds: [] });
    expect(table.createMany).not.toHaveBeenCalled();
    expect(table.updateMany).not.toHaveBeenCalled();
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id === 1)).toMatchObject({
      removedAt: NOW,
      removedById: ACTOR,
    });
    expect(operational().map((row) => row.id)).toEqual([2]);
  });

  it("payload que ainda referencia o item removido (aba desatualizada): 400, sem ressuscitar nem escrever", async () => {
    const { db, table, rows } = fakeTable([
      { id: 1, title: "RG", removedAt: NOW, removedById: ACTOR },
      { id: 2, title: "CPF" },
    ]);

    const attempt = sync(db, [
      { id: 1, title: "RG", completed: true },
      { id: 2, title: "CPF", completed: true },
    ]);

    await expect(attempt).rejects.toBeInstanceOf(ChecklistSyncError);
    await expect(attempt).rejects.toThrow(/já foi removido/);
    expect(table.update).not.toHaveBeenCalled();
    expect(rows[0]).toMatchObject({ removedAt: NOW, completed: false });
  });

  it("item novo com o MESMO título de um removido vira linha nova — o removido segue removido, com o histórico intacto", async () => {
    const { db, rows, operational } = fakeTable([
      { id: 1, title: "RG", removedAt: NOW, removedById: ACTOR },
    ]);

    await sync(db, [{ title: "RG", completed: false }]);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ id: 1, removedAt: NOW });
    expect(operational().map((row) => row.id)).toEqual([100]);
  });
});

describe("planChecklistSync — regras puras", () => {
  it("sem nada existente, o plano só cria (usado por createLegalAction)", () => {
    const plan = planChecklistSync(
      [],
      [
        { title: "A", completed: false },
        { title: "B", completed: true },
      ],
      [],
      ACTOR,
      NOW,
    );
    expect(plan.updates).toEqual([]);
    expect(plan.removeIds).toEqual([]);
    expect(plan.creates).toEqual([
      {
        title: "A",
        completed: false,
        position: 0,
        completedAt: null,
        completedById: null,
      },
      {
        title: "B",
        completed: true,
        position: 1,
        completedAt: NOW,
        completedById: ACTOR,
      },
    ]);
  });

  it("id repetido no payload é rejeitado", () => {
    expect(() =>
      planChecklistSync(
        [
          {
            id: 1,
            title: "A",
            completed: false,
            required: true,
            position: 0,
            removedAt: null,
          },
        ],
        [
          { id: 1, title: "A", completed: false },
          { id: 1, title: "A", completed: true },
        ],
        [],
        ACTOR,
        NOW,
      ),
    ).toThrow(ChecklistSyncError);
  });

  it("removedIds de item inexistente ou já removido é ignorado (idempotente)", () => {
    const plan = planChecklistSync(
      [
        {
          id: 1,
          title: "A",
          completed: false,
          required: true,
          position: 0,
          removedAt: NOW,
        },
      ],
      [],
      [1, 55],
      ACTOR,
      NOW,
    );
    expect(plan.removeIds).toEqual([]);
  });
});
