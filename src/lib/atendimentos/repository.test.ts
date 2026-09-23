import { beforeEach, describe, expect, it, vi } from "vitest";

const attendance = vi.hoisted(() => ({
  findFirst: vi.fn(),
  delete: vi.fn(),
}));
const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (tx: unknown) => unknown) => cb({ attendance })),
);
vi.mock("@/lib/prisma", () => ({ prisma: { attendance, $transaction } }));

const recordAudit = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/audit", () => ({ recordAudit }));

import { deleteAttendance } from "./repository";

const TENANT = "karine";

describe("deleteAttendance — BUG-015 (exclusão sem trilha de auditoria)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("registra snapshot mínimo no AuditLog antes de apagar, na mesma transação", async () => {
    attendance.findFirst.mockResolvedValue({
      clientId: 5,
      area: "trabalhista",
      processId: 10,
    });

    await deleteAttendance(1, TENANT, 9);

    expect(recordAudit).toHaveBeenCalledWith(
      {
        actorId: 9,
        action: "DELETE",
        entityType: "Attendance",
        entityId: 1,
        changes: { clientId: 5, area: "trabalhista", processId: 10 },
      },
      { attendance },
    );
    expect(attendance.delete).toHaveBeenCalledWith({ where: { id: 1 } });
  });

  it("sem actorId, apaga sem tentar auditar (nunca lança por falta de ator)", async () => {
    attendance.findFirst.mockResolvedValue({
      clientId: 5,
      area: "civil",
      processId: null,
    });

    await deleteAttendance(1, TENANT);

    expect(recordAudit).not.toHaveBeenCalled();
    expect(attendance.delete).toHaveBeenCalledWith({ where: { id: 1 } });
  });

  it("registro inexistente: não lança, não chama delete nem audit", async () => {
    attendance.findFirst.mockResolvedValue(null);

    await expect(deleteAttendance(999, TENANT, 9)).resolves.toBeUndefined();
    expect(attendance.delete).not.toHaveBeenCalled();
    expect(recordAudit).not.toHaveBeenCalled();
  });

  it("não busca/guarda as respostas do checklist no audit (podem ter dado sensível)", async () => {
    attendance.findFirst.mockResolvedValue({
      clientId: 5,
      area: "criminal",
      processId: null,
    });

    await deleteAttendance(1, TENANT, 9);

    const [findArgs] = attendance.findFirst.mock.calls[0];
    expect(findArgs.select).not.toHaveProperty("answers");
    expect(findArgs.select).not.toHaveProperty("summary");
    expect(findArgs.select).not.toHaveProperty("notes");

    const [[{ changes }]] = recordAudit.mock.calls;
    expect(changes).not.toHaveProperty("answers");
  });

  it("Fase 1.2: filtra por tenantId — nunca só por id (anti-IDOR)", async () => {
    attendance.findFirst.mockResolvedValue({
      clientId: 5,
      area: "civil",
      processId: null,
    });

    await deleteAttendance(1, TENANT, 9);

    const [findArgs] = attendance.findFirst.mock.calls[0];
    expect(findArgs.where).toEqual({ id: 1, tenantId: TENANT });
  });
});
