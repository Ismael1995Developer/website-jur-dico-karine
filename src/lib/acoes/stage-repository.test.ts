import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Etapas do Kanban de ações: exclusão nunca perde ação (transferência
 * obrigatória + desativação), etapas usadas por regra de negócio são
 * protegidas, nome não duplica e reordenação de quadro velho é recusada.
 * Roda com um TransactionClient falso — `prisma` nunca é tocado.
 */

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const recordAudit = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/audit", () => ({ recordAudit }));

const {
  canManageActionStages,
  createLegalActionStage,
  deleteLegalActionStage,
  reorderLegalActionStages,
  stageKeyFromName,
  updateLegalActionStage,
} = await import("./stage-repository");

function stage(id: number, key: string, name: string, sortOrder = id * 10) {
  const now = new Date("2026-11-09T12:00:00Z");
  return {
    id,
    key,
    name,
    color: "gray",
    sortOrder,
    active: true,
    tenantId: null,
    createdAt: now,
    updatedAt: now,
  };
}

function makeDb() {
  return {
    legalActionStage: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      update: vi.fn(),
    },
    legalAction: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      updateMany: vi.fn(async (args: { where: { id: { in: number[] } } }) => ({
        count: args.where.id.in.length,
      })),
    },
    legalActionStageHistory: { createMany: vi.fn() },
    // Pipeline Geral (padrão quando a etapa não diz o pipeline).
    legalActionPipeline: {
      findUnique: vi.fn().mockResolvedValue({ id: 1, active: true }),
    },
  };
}

let db: ReturnType<typeof makeDb>;
const tx = () => db as never;

beforeEach(() => {
  vi.clearAllMocks();
  db = makeDb();
});

describe("deleteLegalActionStage", () => {
  it("etapa com ações e sem destino ⇒ 409 com a contagem, nada alterado", async () => {
    db.legalActionStage.findUnique.mockResolvedValue(
      stage(5, "EM_ANALISE", "Em análise"),
    );
    db.legalAction.findMany.mockResolvedValue([{ id: 1 }, { id: 2 }]);

    await expect(
      deleteLegalActionStage(5, undefined, 9, tx()),
    ).rejects.toMatchObject({ status: 409, payload: { actionCount: 2 } });
    expect(db.legalAction.updateMany).not.toHaveBeenCalled();
    expect(db.legalActionStage.update).not.toHaveBeenCalled();
  });

  it("transfere TODAS as ações com histórico e só então desativa", async () => {
    db.legalActionStage.findUnique.mockResolvedValue(
      stage(5, "EM_ANALISE", "Em análise"),
    );
    db.legalAction.findMany.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    db.legalActionStage.findFirst.mockResolvedValue(
      stage(7, "EM_ANDAMENTO", "Em andamento"),
    );

    const result = await deleteLegalActionStage(5, 7, 9, tx());

    expect(result).toEqual({ transferred: 2 });
    expect(db.legalAction.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [1, 2] }, stageId: 5 },
      data: { stageId: 7 },
    });
    expect(db.legalActionStageHistory.createMany).toHaveBeenCalledWith({
      data: [
        { actionId: 1, fromStageId: 5, toStageId: 7, changedById: 9 },
        { actionId: 2, fromStageId: 5, toStageId: 7, changedById: 9 },
      ],
    });
    // Desativa, nunca apaga a linha (histórico referencia a etapa).
    expect(db.legalActionStage.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { active: false },
    });
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "DELETE", entityId: 5 }),
      expect.anything(),
    );
  });

  it("ação movida por outra pessoa durante a exclusão ⇒ 409, sem histórico falso", async () => {
    db.legalActionStage.findUnique.mockResolvedValue(
      stage(5, "EM_ANALISE", "Em análise"),
    );
    db.legalAction.findMany.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    db.legalActionStage.findFirst.mockResolvedValue(
      stage(7, "EM_ANDAMENTO", "Em andamento"),
    );
    db.legalAction.updateMany.mockResolvedValueOnce({ count: 1 });

    await expect(deleteLegalActionStage(5, 7, 9, tx())).rejects.toMatchObject({
      status: 409,
    });
    expect(db.legalActionStageHistory.createMany).not.toHaveBeenCalled();
    expect(db.legalActionStage.update).not.toHaveBeenCalled();
  });

  it("ação nova entrou durante a exclusão ⇒ 409 (transação aborta, etapa fica)", async () => {
    db.legalActionStage.findUnique.mockResolvedValue(
      stage(5, "EM_ANALISE", "Em análise"),
    );
    db.legalAction.count.mockResolvedValue(1);

    await expect(
      deleteLegalActionStage(5, undefined, 9, tx()),
    ).rejects.toMatchObject({ status: 409 });
    expect(db.legalActionStage.update).not.toHaveBeenCalled();
  });

  it.each([
    "NOVA",
    "PROTOCOLAR_INICIAL",
    "PROTOCOLADA",
    "CONCLUIDA",
    "CANCELADA",
  ])("etapa protegida %s não pode ser excluída", async (key) => {
    db.legalActionStage.findUnique.mockResolvedValue(stage(1, key, key));
    await expect(deleteLegalActionStage(1, 7, 9, tx())).rejects.toMatchObject({
      status: 409,
    });
    expect(db.legalAction.updateMany).not.toHaveBeenCalled();
  });

  it("destino terminal (Concluída) é recusado", async () => {
    db.legalActionStage.findUnique.mockResolvedValue(
      stage(5, "EM_ANALISE", "Em análise"),
    );
    db.legalAction.findMany.mockResolvedValue([{ id: 1 }]);
    db.legalActionStage.findFirst.mockResolvedValue(
      stage(9, "CONCLUIDA", "Concluída"),
    );
    await expect(deleteLegalActionStage(5, 9, 9, tx())).rejects.toMatchObject({
      status: 400,
    });
    expect(db.legalAction.updateMany).not.toHaveBeenCalled();
  });

  it("etapa vazia sai sem precisar de destino", async () => {
    db.legalActionStage.findUnique.mockResolvedValue(
      stage(5, "EM_ANALISE", "Em análise"),
    );
    await expect(
      deleteLegalActionStage(5, undefined, 9, tx()),
    ).resolves.toEqual({ transferred: 0 });
    expect(db.legalActionStage.update).toHaveBeenCalled();
  });
});

describe("updateLegalActionStage", () => {
  it("desativar etapa com ações ⇒ 409 (antes escondia as ações em silêncio)", async () => {
    db.legalActionStage.findUnique.mockResolvedValue(
      stage(5, "EM_ANALISE", "Em análise"),
    );
    db.legalAction.count.mockResolvedValue(3);
    await expect(
      updateLegalActionStage(5, { active: false }, 9, tx()),
    ).rejects.toMatchObject({ status: 409 });
    expect(db.legalActionStage.update).not.toHaveBeenCalled();
  });

  it("renomear para nome já usado (sem acento/caixa) ⇒ 409", async () => {
    db.legalActionStage.findUnique.mockResolvedValue(
      stage(5, "EM_ANALISE", "Em análise"),
    );
    db.legalActionStage.findMany.mockResolvedValue([{ name: "Concluída" }]);
    await expect(
      updateLegalActionStage(5, { name: "CONCLUIDA " }, 9, tx()),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("renomear etapa protegida é permitido (regra usa a key, não o nome)", async () => {
    db.legalActionStage.findUnique.mockResolvedValue(stage(1, "NOVA", "Nova"));
    db.legalActionStage.update.mockResolvedValue(stage(1, "NOVA", "Entrada"));
    const result = await updateLegalActionStage(
      1,
      { name: "Entrada" },
      9,
      tx(),
    );
    expect(result).toMatchObject({
      name: "Entrada",
      key: "NOVA",
      protected: true,
    });
  });
});

describe("createLegalActionStage", () => {
  it("gera key a partir do nome, evita colisão e insere na posição pedida", async () => {
    db.legalActionStage.findMany
      .mockResolvedValueOnce([{ name: "Nova" }]) // nomes ativos
      .mockResolvedValueOnce([{ key: "EM_ANALISE" }]) // keys existentes
      .mockResolvedValueOnce([
        { id: 1, sortOrder: 10 },
        { id: 2, sortOrder: 20 },
      ]); // etapas ativas
    db.legalActionStage.create.mockResolvedValue(
      stage(3, "EM_ANALISE_2", "Em análise", 0),
    );
    db.legalActionStage.findUniqueOrThrow.mockResolvedValue(
      stage(3, "EM_ANALISE_2", "Em análise", 20),
    );

    await createLegalActionStage(
      { name: "Em análise", color: "blue", position: 1 },
      9,
      tx(),
    );

    expect(db.legalActionStage.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ key: "EM_ANALISE_2", color: "blue" }),
    });
    // Ordem final: 1, 3 (nova), 2.
    const renumbered = db.legalActionStage.update.mock.calls.map(([args]) => [
      args.where.id,
      args.data.sortOrder,
    ]);
    expect(renumbered).toEqual([
      [1, 10],
      [3, 20],
      [2, 30],
    ]);
  });

  it("nome duplicado ⇒ 409, nada criado", async () => {
    db.legalActionStage.findMany.mockResolvedValueOnce([
      { name: "Em Análise" },
    ]);
    await expect(
      createLegalActionStage({ name: "em analise", color: "gray" }, 9, tx()),
    ).rejects.toMatchObject({ status: 409 });
    expect(db.legalActionStage.create).not.toHaveBeenCalled();
  });
});

describe("reorderLegalActionStages", () => {
  it("grava 10, 20, 30… na ordem enviada", async () => {
    db.legalActionStage.findMany
      .mockResolvedValueOnce([{ id: 1 }, { id: 2 }, { id: 3 }])
      .mockResolvedValueOnce([]);
    await reorderLegalActionStages([1, 3, 2], 9, tx(), 1);
    const calls = db.legalActionStage.update.mock.calls.map(([args]) => [
      args.where.id,
      args.data.sortOrder,
    ]);
    expect(calls).toEqual([
      [1, 10],
      [3, 20],
      [2, 30],
    ]);
  });

  it("lista de um quadro velho (etapa criada por outra pessoa) ⇒ 409", async () => {
    db.legalActionStage.findMany.mockResolvedValueOnce([
      { id: 1 },
      { id: 2 },
      { id: 3 },
      { id: 4 },
    ]);
    await expect(
      reorderLegalActionStages([1, 3, 2], 9, tx(), 1),
    ).rejects.toMatchObject({ status: 409 });
    expect(db.legalActionStage.update).not.toHaveBeenCalled();
  });
});

describe("helpers", () => {
  it("stageKeyFromName", () => {
    expect(stageKeyFromName("Em análise — cível")).toBe("EM_ANALISE_CIVEL");
    expect(stageKeyFromName("!!")).toBe("ETAPA");
  });

  it("canManageActionStages: só ADMIN humano", () => {
    expect(canManageActionStages({ role: "ADMIN", kind: "HUMAN" })).toBe(true);
    expect(canManageActionStages({ role: "ADMIN", kind: "AI" })).toBe(false);
    expect(canManageActionStages({ role: "EDITOR", kind: "HUMAN" })).toBe(
      false,
    );
  });
});
