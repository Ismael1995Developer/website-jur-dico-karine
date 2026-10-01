import type { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

/**
 * Rodada 4B.1 — `createReminder` grava o tenantId quando o SERVIDOR o
 * informa (options), sem mudar os chamadores existentes (sem options ⇒
 * nulo, como sempre). O `db` recebido é o único cliente usado.
 */
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const { createReminder } = await import("./repository");

function makeDb() {
  const now = new Date("2026-10-01T12:00:00.000Z");
  return {
    entityReminder: {
      create: vi.fn().mockImplementation(({ data }) =>
        Promise.resolve({
          id: 1,
          ...data,
          tenantId: data.tenantId ?? null,
          status: "PENDING",
          snoozedUntil: null,
          lastShownAt: null,
          resolvedAt: null,
          resolvedById: null,
          createdAt: now,
          updatedAt: now,
          assignedUser: null,
          resolvedBy: null,
        }),
      ),
    },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  };
}

const input = {
  targetType: "PROCESS" as const,
  targetId: 5,
  title: "Conferir honorários",
  dueAt: "2026-10-02T12:00:00.000Z",
};

describe("createReminder — tenantId opcional", () => {
  it("com options.tenantId: grava no lembrete e no AuditLog", async () => {
    const db = makeDb();
    await createReminder(input, 7, db as unknown as Prisma.TransactionClient, {
      tenantId: "t1",
    });
    expect(db.entityReminder.create.mock.calls[0][0].data.tenantId).toBe("t1");
    expect(db.auditLog.create.mock.calls[0][0].data.tenantId).toBe("t1");
  });

  it("sem options (chamadores existentes): tenantId nulo, como sempre", async () => {
    const db = makeDb();
    await createReminder(input, 7, db as unknown as Prisma.TransactionClient);
    expect(db.entityReminder.create.mock.calls[0][0].data).not.toHaveProperty(
      "tenantId",
    );
    expect(db.auditLog.create.mock.calls[0][0].data.tenantId).toBeNull();
  });
});
