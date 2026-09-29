import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Workflow Rodada 1 — `addDeadline`/`addHearing` aceitam um
 * `PrismaClient | TransactionClient` opcional (mesmo padrão de
 * createProcess). Sem `db`, usam o `prisma` como sempre; com uma transação,
 * nunca tocam no `prisma` global.
 */

function makeDb() {
  const now = new Date("2026-09-28T12:00:00Z");
  return {
    process: {
      findUnique: vi.fn().mockResolvedValue({ id: 7 }),
      findFirst: vi.fn(),
    },
    deadline: {
      create: vi.fn().mockResolvedValue({
        id: 1,
        processId: 7,
        title: "Réplica",
        description: null,
        dueDate: now,
        completedAt: null,
        completedById: null,
        responsibleId: null,
        responsible: null,
        priority: "normal",
        origin: "MANUAL",
        createdAt: now,
        updatedAt: now,
      }),
    },
    hearing: {
      create: vi.fn().mockResolvedValue({
        id: 2,
        processId: 7,
        date: now,
        type: "Instrução",
        responsible: null,
        origin: "MANUAL",
        createdAt: now,
        updatedAt: now,
      }),
    },
  };
}

const prismaMock = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ recordAudit: vi.fn() }));
vi.mock("@/lib/reminders/repository", () => ({
  resolveRemindersByTarget: vi.fn(),
}));

const { addDeadline, addHearing, countProcessDependents } = await import(
  "./process-repository"
);

let db: ReturnType<typeof makeDb>;

beforeEach(() => {
  vi.clearAllMocks();
  db = makeDb();
  for (const key of Object.keys(prismaMock)) delete prismaMock[key];
  Object.assign(prismaMock, db);
});

const deadlineInput = {
  title: "Réplica",
  dueDate: "2026-10-10",
  priority: "normal" as const,
};

describe("addDeadline / addHearing — TransactionClient opcional", () => {
  it("addDeadline sem `db`: usa o prisma (comportamento de antes), sem campos novos no data", async () => {
    const result = await addDeadline(7, deadlineInput);

    expect(result.id).toBe(1);
    expect(db.process.findUnique).toHaveBeenCalledTimes(1);
    const [{ data }] = db.deadline.create.mock.calls[0];
    // Prazo manual continua como sempre: origem/kind/fatal ficam por conta
    // dos defaults/NULL do banco — nada é inferido pela aplicação.
    expect(data).not.toHaveProperty("kind");
    expect(data).not.toHaveProperty("isFatal");
    expect(data).not.toHaveProperty("fatalConfirmedAt");
    expect(data).not.toHaveProperty("origin");
  });

  it("addDeadline com tx: valida o processo e cria o prazo na transação recebida", async () => {
    const tx = makeDb();

    await addDeadline(7, deadlineInput, tx as never);

    expect(tx.process.findUnique).toHaveBeenCalledTimes(1);
    expect(tx.deadline.create).toHaveBeenCalledTimes(1);
    expect(db.process.findUnique).not.toHaveBeenCalled();
    expect(db.deadline.create).not.toHaveBeenCalled();
  });

  it("addDeadline com tx e processo inexistente: 404 sem criar nada", async () => {
    const tx = makeDb();
    tx.process.findUnique.mockResolvedValue(null);

    await expect(
      addDeadline(7, deadlineInput, tx as never),
    ).rejects.toMatchObject({ status: 404 });
    expect(tx.deadline.create).not.toHaveBeenCalled();
  });

  it("addHearing sem `db`: usa o prisma", async () => {
    await addHearing(7, {
      date: "2026-10-10T14:00:00.000Z",
      type: "Instrução",
    } as never);

    expect(db.hearing.create).toHaveBeenCalledTimes(1);
  });

  it("addHearing com tx: tudo na transação recebida", async () => {
    const tx = makeDb();

    await addHearing(
      7,
      { date: "2026-10-10T14:00:00.000Z", type: "Instrução" } as never,
      tx as never,
    );

    expect(tx.process.findUnique).toHaveBeenCalledTimes(1);
    expect(tx.hearing.create).toHaveBeenCalledTimes(1);
    expect(db.hearing.create).not.toHaveBeenCalled();
  });
});

describe("countProcessDependents — vínculos do workflow", () => {
  it("conta casos (WorkflowInstance) e eventos judiciais: exclusão do processo vira 409, não erro de FK", async () => {
    db.process.findFirst.mockResolvedValue({
      _count: {
        deadlines: 0,
        hearings: 0,
        financialEntries: 0,
        generatedDocuments: 0,
        attendances: 0,
        agendaEvents: 0,
        agreements: 0,
        legalActions: 0,
        workflowInstances: 1,
        judicialEvents: 0,
      },
    });

    expect(await countProcessDependents(7, null)).toBe(1);
    const [{ select }] = db.process.findFirst.mock.calls[0];
    expect(select._count.select).toMatchObject({
      workflowInstances: true,
      judicialEvents: true,
    });
  });
});
