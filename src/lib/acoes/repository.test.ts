import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Workflow Rodada 1 — repositório de Ações:
 * - checklist salvo de forma incremental, com remoção LÓGICA (nunca DELETE)
 *   e listas operacionais ignorando itens removidos;
 * - `db` opcional: com o `prisma` padrão abre a própria transação (como
 *   antes); com um TransactionClient, tudo roda na transação do chamador e
 *   `prisma` nunca é tocado.
 */

function makeDb() {
  return {
    client: { findUnique: vi.fn().mockResolvedValue({ id: 5 }) },
    process: { findFirst: vi.fn().mockResolvedValue({ id: 8 }) },
    legalActionStage: {
      findFirst: vi.fn().mockResolvedValue({ id: 1 }),
    },
    legalAction: {
      findUnique: vi.fn(),
      create: vi.fn().mockResolvedValue({ id: 42 }),
      update: vi.fn().mockResolvedValue({ id: 42 }),
    },
    legalActionStageHistory: { create: vi.fn() },
    legalActionChecklistItem: {
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
      createMany: vi.fn(),
    },
  };
}

const prismaMock = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const recordAudit = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/audit", () => ({ recordAudit }));

const { createLegalAction, updateLegalAction, moveLegalAction } = await import(
  "./repository"
);

function actionRow(overrides: Record<string, unknown> = {}) {
  const now = new Date("2026-09-28T12:00:00Z");
  return {
    id: 42,
    title: "Elaborar inicial",
    actionType: "Petição inicial",
    clientId: 5,
    client: { name: "Cliente", company: null },
    contractSignedAt: null,
    processId: null,
    process: null,
    responsibleId: null,
    responsible: null,
    priority: "alta",
    dueDate: null,
    description: null,
    notes: null,
    stageId: 1,
    stage: {
      id: 1,
      key: "NOVA",
      name: "Nova",
      color: "gray",
      sortOrder: 0,
      active: true,
    },
    checklist: [],
    documents: [{ id: 3, title: "Procuração" }],
    stageHistory: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

let db: ReturnType<typeof makeDb>;
let $transaction: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  db = makeDb();
  db.legalAction.findUnique.mockResolvedValue(actionRow());
  $transaction = vi.fn(async (cb: (tx: unknown) => unknown) => cb(db));
  for (const key of Object.keys(prismaMock)) delete prismaMock[key];
  Object.assign(prismaMock, db, { $transaction });
});

describe("updateLegalAction — checklist incremental", () => {
  it("PATCH só com o checklist: sincroniza item a item e NUNCA apaga a lista inteira", async () => {
    db.legalActionChecklistItem.findMany.mockResolvedValue([
      item({ id: 11, title: "RG", position: 0 }),
      item({ id: 12, title: "CPF", position: 1 }),
    ]);

    await updateLegalAction(
      42,
      {
        checklist: [
          { id: 11, title: "RG", completed: true },
          { id: 12, title: "CPF", completed: false },
        ],
      },
      9,
    );

    expect(db.legalActionChecklistItem.deleteMany).not.toHaveBeenCalled();
    expect(db.legalActionChecklistItem.createMany).not.toHaveBeenCalled();
    expect(db.legalActionChecklistItem.update).toHaveBeenCalledTimes(1);
    expect(db.legalActionChecklistItem.update).toHaveBeenCalledWith({
      where: { id: 11 },
      data: expect.objectContaining({ completed: true, completedById: 9 }),
    });
  });

  it("PATCH sem checklist nem checklistRemovedIds não toca no checklist", async () => {
    await updateLegalAction(42, { title: "Novo título" }, 9);

    expect(db.legalActionChecklistItem.findMany).not.toHaveBeenCalled();
    expect(db.legalActionChecklistItem.deleteMany).not.toHaveBeenCalled();
    // E também não reseta prioridade/documentos (bug do default no Zod 4).
    const [{ data }] = db.legalAction.update.mock.calls[0];
    expect(data).toEqual({ title: "Novo título" });
  });

  it("checklistRemovedIds remove LOGICAMENTE só aqueles ids (removedAt/removedById), sem DELETE", async () => {
    db.legalActionChecklistItem.findMany.mockResolvedValue([
      item({ id: 11, title: "RG", position: 0 }),
    ]);

    await updateLegalAction(
      42,
      { checklist: [], checklistRemovedIds: [11] },
      9,
    );

    expect(db.legalActionChecklistItem.deleteMany).not.toHaveBeenCalled();
    expect(db.legalActionChecklistItem.updateMany).toHaveBeenCalledWith({
      where: { actionId: 42, id: { in: [11] }, removedAt: null },
      data: { removedAt: expect.any(Date), removedById: 9 },
    });
  });

  it("listas operacionais (get/list) só trazem itens NÃO removidos", async () => {
    await updateLegalAction(42, { title: "X" }, 9);

    const detailCall = db.legalAction.findUnique.mock.calls.find(
      ([args]) => args.include,
    );
    expect(detailCall?.[0].include.checklist).toMatchObject({
      where: { removedAt: null },
    });
  });
});

function item(overrides: {
  id: number;
  title: string;
  position: number;
  removedAt?: Date | null;
}) {
  return { completed: false, required: true, removedAt: null, ...overrides };
}

describe("repositório de Ações — TransactionClient opcional", () => {
  it("sem `db`: abre a própria transação no prisma (comportamento de antes)", async () => {
    await updateLegalAction(42, { title: "X" }, 9);
    expect($transaction).toHaveBeenCalledTimes(1);
  });

  it("updateLegalAction com tx: tudo na transação do chamador, prisma intocado", async () => {
    const tx = makeDb();
    tx.legalAction.findUnique.mockResolvedValue(actionRow());

    const result = await updateLegalAction(42, { title: "X" }, 9, tx as never);

    expect(result.id).toBe(42);
    expect($transaction).not.toHaveBeenCalled();
    expect(db.legalAction.findUnique).not.toHaveBeenCalled();
    expect(tx.legalAction.update).toHaveBeenCalledTimes(1);
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "UPDATE", entityId: 42 }),
      tx,
    );
  });

  it("createLegalAction com tx: cria na transação do chamador; item já concluído nasce com completedAt", async () => {
    const tx = makeDb();
    tx.legalAction.findUnique.mockResolvedValue(actionRow());

    await createLegalAction(
      {
        title: "Elaborar inicial",
        actionType: "Petição inicial",
        clientId: 5,
        priority: "normal",
        checklist: [
          { title: "Ler a documentação", completed: false },
          { title: "Conferir procuração", completed: true },
        ],
        documentIds: [],
      },
      9,
      tx as never,
    );

    expect($transaction).not.toHaveBeenCalled();
    expect(db.legalAction.create).not.toHaveBeenCalled();
    const [{ data }] = tx.legalAction.create.mock.calls[0];
    expect(data.checklist.create).toEqual([
      expect.objectContaining({
        title: "Ler a documentação",
        position: 0,
        completedAt: null,
        completedById: null,
      }),
      expect.objectContaining({
        title: "Conferir procuração",
        position: 1,
        completedAt: expect.any(Date),
        completedById: 9,
      }),
    ]);
  });

  it("createLegalAction sem `db`: mantém a transação própria no prisma", async () => {
    await createLegalAction(
      {
        title: "Ação avulsa",
        actionType: "Consulta",
        clientId: 5,
        priority: "normal",
        checklist: [],
        documentIds: [],
      },
      9,
    );
    expect($transaction).toHaveBeenCalledTimes(1);
    expect(db.legalAction.create).toHaveBeenCalledTimes(1);
  });

  it("moveLegalAction com tx: muda etapa e registra histórico na transação do chamador", async () => {
    const tx = makeDb();
    tx.legalAction.findUnique.mockResolvedValue(actionRow({ stageId: 1 }));

    await moveLegalAction(42, 2, 9, tx as never);

    expect($transaction).not.toHaveBeenCalled();
    expect(tx.legalAction.update).toHaveBeenCalledWith({
      where: { id: 42 },
      data: { stageId: 2 },
    });
    expect(tx.legalActionStageHistory.create).toHaveBeenCalledTimes(1);
  });
});
