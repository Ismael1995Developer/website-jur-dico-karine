import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword } from "@/lib/auth";

const user = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));
const role = vi.hoisted(() => ({ findFirst: vi.fn() }));
const post = vi.hoisted(() => ({ count: vi.fn(), updateMany: vi.fn() }));
const leadNote = vi.hoisted(() => ({ count: vi.fn(), updateMany: vi.fn() }));
const caseAssignment = vi.hoisted(() => ({ count: vi.fn() }));
const legalAction = vi.hoisted(() => ({ updateMany: vi.fn() }));
const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (tx: unknown) => unknown) =>
    cb({ user, role, post, leadNote, caseAssignment, legalAction }),
  ),
);
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user,
    role,
    post,
    leadNote,
    caseAssignment,
    legalAction,
    $transaction,
  },
}));

const recordAudit = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/audit", () => ({ recordAudit }));

import {
  changeOwnPassword,
  deleteUser,
  resetUserPassword,
  revokeUserSessions,
  transferResponsibilities,
  UserRepositoryError,
} from "./repository";

describe("transferResponsibilities — tarefas do workflow seguem o CaseAssignment", () => {
  beforeEach(() => vi.clearAllMocks());

  it("'actions' transfere só ações AVULSAS (workflowInstanceId nulo); CaseAssignment não é tocado", async () => {
    user.findUnique.mockResolvedValueOnce({ id: 7, status: "ACTIVE" });
    legalAction.updateMany.mockResolvedValueOnce({ count: 3 });

    const result = await transferResponsibilities(5, 7, ["actions"], 1);

    expect(legalAction.updateMany).toHaveBeenCalledWith({
      where: { responsibleId: 5, workflowInstanceId: null },
      data: { responsibleId: 7 },
    });
    expect(result).toEqual({ actions: 3 });
    expect(caseAssignment.count).not.toHaveBeenCalled();
  });
});

describe("changeOwnPassword — BUG-009 (troca obrigatória de senha) / BUG-022 (audit atômico)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("troca a senha, limpa mustChangePassword, revoga sessões e audita — tudo na mesma $transaction", async () => {
    const currentHash = await hashPassword("senha-temporaria-123");
    user.findUnique.mockResolvedValueOnce({ passwordHash: currentHash });
    user.update.mockResolvedValueOnce({});

    await changeOwnPassword(1, "senha-temporaria-123", "nova-senha-forte-456");

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(user.update).toHaveBeenCalledTimes(1);
    const [{ where, data }] = user.update.mock.calls[0];
    expect(where).toEqual({ id: 1 });
    expect(data.mustChangePassword).toBe(false);
    expect(data.sessionsInvalidatedAt).toBeInstanceOf(Date);
    expect(data.passwordHash).not.toBe(currentHash); // foi re-hasheada
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PASSWORD_CHANGED_SELF" }),
      { user, role, post, leadNote, caseAssignment, legalAction },
    );
  });

  it("rejeita quando a senha atual informada está errada — nunca troca nem audita", async () => {
    const currentHash = await hashPassword("senha-temporaria-123");
    user.findUnique.mockResolvedValueOnce({ passwordHash: currentHash });

    await expect(
      changeOwnPassword(1, "senha-errada", "nova-senha-forte-456"),
    ).rejects.toThrow(/[Ss]enha atual incorreta/);
    expect(user.update).not.toHaveBeenCalled();
    expect(recordAudit).not.toHaveBeenCalled();
  });

  it("rejeita nova senha curta (menos de 8 caracteres) — nunca troca", async () => {
    const currentHash = await hashPassword("senha-temporaria-123");
    user.findUnique.mockResolvedValueOnce({ passwordHash: currentHash });

    await expect(
      changeOwnPassword(1, "senha-temporaria-123", "curta"),
    ).rejects.toThrow(/8 caracteres/);
    expect(user.update).not.toHaveBeenCalled();
  });

  it("rejeita usuário inexistente", async () => {
    user.findUnique.mockResolvedValueOnce(null);

    await expect(
      changeOwnPassword(999, "qualquer", "nova-senha-forte-456"),
    ).rejects.toThrow(UserRepositoryError);
    expect(user.update).not.toHaveBeenCalled();
  });
});

describe("resetUserPassword / revokeUserSessions — BUG-022 (update + audit atômicos)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("resetUserPassword: update e audit na mesma transação", async () => {
    user.findUnique.mockResolvedValueOnce({ kind: "HUMAN" });
    user.update.mockResolvedValueOnce({});
    await resetUserPassword(5, 10);

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(user.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 5 } }),
    );
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PASSWORD_RESET", entityId: 5 }),
      { user, role, post, leadNote, caseAssignment, legalAction },
    );
  });

  it("revokeUserSessions: update e audit na mesma transação", async () => {
    user.findUnique.mockResolvedValueOnce({ kind: "HUMAN" });
    user.update.mockResolvedValueOnce({});
    await revokeUserSessions(5, 10);

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "SESSIONS_REVOKED", entityId: 5 }),
      { user, role, post, leadNote, caseAssignment, legalAction },
    );
  });

  it("agente de IA não tem senha nem sessão: reset e revogação recusados sem gravar nada", async () => {
    user.findUnique
      .mockResolvedValueOnce({ kind: "AI" })
      .mockResolvedValueOnce({ kind: "AI" });

    await expect(resetUserPassword(5, 10)).rejects.toThrow(/chaves de API/);
    await expect(revokeUserSessions(5, 10)).rejects.toThrow(/chaves de API/);
    expect($transaction).not.toHaveBeenCalled();
    expect(user.update).not.toHaveBeenCalled();
    expect(recordAudit).not.toHaveBeenCalled();
  });
});

describe("deleteUser — BUG-022 (sem mais audit fantasma antes do delete)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    role.findFirst.mockResolvedValue(null); // não é gestor ativo
    post.count.mockResolvedValue(0);
    leadNote.count.mockResolvedValue(0);
    caseAssignment.count.mockResolvedValue(0);
  });

  it("usuário com histórico de responsável em caso jurídico ⇒ erro de domínio claro (409), sem transação e sem depender da FK", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Fulano",
      email: "fulano@x.com",
      status: "INACTIVE",
      roleId: null,
    });
    caseAssignment.count.mockResolvedValueOnce(2);

    const error = await deleteUser(3, 10).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(UserRepositoryError);
    expect((error as UserRepositoryError).status).toBe(409);
    expect((error as Error).message).toMatch(/Desative o usuário/);
    expect(caseAssignment.count).toHaveBeenCalledWith({ where: { userId: 3 } });
    expect($transaction).not.toHaveBeenCalled();
    expect(user.delete).not.toHaveBeenCalled();
  });

  it("vínculo criado entre a checagem e o delete ⇒ a transação checa de novo e recusa", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Fulano",
      email: "fulano@x.com",
      status: "ACTIVE",
      roleId: null,
    });
    caseAssignment.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);

    await expect(deleteUser(3, 10)).rejects.toThrow(UserRepositoryError);
    expect($transaction).toHaveBeenCalledTimes(1);
    expect(user.delete).not.toHaveBeenCalled();
  });

  it("audita DEPOIS do delete, dentro da mesma transação — nunca audit sem o delete ter de fato acontecido", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Fulano",
      email: "fulano@x.com",
      status: "ACTIVE",
      roleId: null,
    });
    user.delete.mockResolvedValueOnce({});

    await deleteUser(3, 10);

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(user.delete).toHaveBeenCalledWith({ where: { id: 3 } });
    // A ordem das chamadas prova que o audit foi registrado DEPOIS do
    // delete (dentro do mesmo callback de $transaction) — antes da
    // correção, o audit rodava ANTES até de a transação abrir.
    const deleteOrder = user.delete.mock.invocationCallOrder[0];
    const auditOrder = recordAudit.mock.invocationCallOrder[0];
    expect(auditOrder).toBeGreaterThan(deleteOrder);
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "USER_DELETED",
        changes: expect.objectContaining({
          name: "Fulano",
          email: "fulano@x.com",
        }),
      }),
      { user, role, post, leadNote, caseAssignment, legalAction },
    );
  });

  it("não pode excluir a si mesmo — nem chega a abrir transação", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 10,
      name: "Eu",
      email: "eu@x.com",
      status: "ACTIVE",
      roleId: null,
    });

    await expect(deleteUser(10, 10)).rejects.toThrow(UserRepositoryError);
    expect($transaction).not.toHaveBeenCalled();
  });
});
