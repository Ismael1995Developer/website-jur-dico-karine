import { beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { client } }));
vi.mock("@/lib/audit", () => ({ recordAudit: vi.fn() }));

const { createClient } = await import("./client-repository");

const row = {
  id: 1,
  name: "Eudis",
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("createClient — responsável = quem criou (item 14)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("grava responsibleLawyerId com o usuário/agente que criou", async () => {
    client.create.mockResolvedValueOnce({ ...row, responsibleLawyerId: 50 });
    await createClient({ name: "Eudis" } as never, "t1", 50);
    expect(client.create).toHaveBeenCalledWith({
      data: {
        name: "Eudis",
        tenantId: "t1",
        createdById: 50,
        responsibleLawyerId: 50,
      },
    });
  });

  it("sem usuário (fluxo interno) continua sem responsável", async () => {
    client.create.mockResolvedValueOnce({ ...row, responsibleLawyerId: null });
    await createClient({ name: "Eudis" } as never, "t1");
    expect(client.create.mock.calls[0][0].data.responsibleLawyerId).toBeNull();
  });
});
