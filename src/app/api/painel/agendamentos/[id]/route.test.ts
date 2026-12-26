import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 (continuação) + Rodada RBAC AÇÃO+ESCOPO — `agendamentos` usava
 * `requireAuth()` em PATCH/DELETE, sem ação nem escopo. Agora:
 * - `appointments:EDIT`/`appointments:DELETE` (ação nova no catálogo);
 * - escopo via `Booking.lawyerId` (o mesmo campo que a página pública já
 *   resolve no BUG-004) — ASSIGNED/DEPARTMENT restringe ao(s) advogado(s)
 *   dono(s) do agendamento, ALL não filtra.
 */

const authMock = vi.hoisted(() => {
  class FakeAuthError extends Error {
    status: number;
    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return { requirePermission: vi.fn(), AuthError: FakeAuthError };
});
vi.mock("@/lib/auth", () => authMock);
const { AuthError: FakeAuthError } = authMock;

const permRepoMock = vi.hoisted(() => ({ getDepartmentPeerIds: vi.fn() }));
vi.mock("@/lib/permissions/repository", () => permRepoMock);

const prismaMock = vi.hoisted(() => ({
  booking: {
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

vi.mock("@/lib/agendamentos/google-agenda", () => ({
  pushAndNotifyBooking: vi.fn(),
  syncBooking: vi.fn(),
  removeBookingEvent: vi.fn(),
}));

const { PATCH, DELETE } = await import("./route");

function makePatchRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/agendamentos/1", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const params = { params: Promise.resolve({ id: "1" }) };

describe("PATCH /api/painel/agendamentos/[id] — RBAC ação+escopo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("401 quando não autenticado", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError("Não autenticado", 401),
    );
    const res = await PATCH(makePatchRequest({ status: "CONFIRMADO" }), params);
    expect(res.status).toBe(401);
    expect(authMock.requirePermission).toHaveBeenCalledWith(
      "appointments",
      "EDIT",
    );
    expect(prismaMock.booking.update).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem appointments:EDIT", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para appointments:edit",
        403,
      ),
    );
    const res = await PATCH(makePatchRequest({ status: "CONFIRMADO" }), params);
    expect(res.status).toBe(403);
    expect(prismaMock.booking.update).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede appointments:EDIT com escopo ALL", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    prismaMock.booking.findUnique.mockResolvedValue({
      lawyerId: 99,
      status: "NOVO",
      googleEventId: null,
    });
    prismaMock.booking.update.mockResolvedValue({
      id: 1,
      status: "CONFIRMADO",
      googleEventId: null,
    });
    const res = await PATCH(makePatchRequest({ status: "CONFIRMADO" }), params);
    expect(res.status).toBe(200);
    expect(prismaMock.booking.update).toHaveBeenCalledTimes(1);
  });

  it("escopo ASSIGNED: 403 quando o agendamento é de OUTRO advogado — nunca chega a atualizar", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    prismaMock.booking.findUnique.mockResolvedValue({
      lawyerId: 99, // outro advogado
      status: "NOVO",
      googleEventId: null,
    });
    const res = await PATCH(makePatchRequest({ status: "CONFIRMADO" }), params);
    expect(res.status).toBe(403);
    expect(prismaMock.booking.update).not.toHaveBeenCalled();
  });

  it("escopo ASSIGNED: passa quando o agendamento é do PRÓPRIO advogado", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    prismaMock.booking.findUnique.mockResolvedValue({
      lawyerId: 1, // o próprio usuário
      status: "NOVO",
      googleEventId: null,
    });
    prismaMock.booking.update.mockResolvedValue({
      id: 1,
      status: "CONFIRMADO",
      googleEventId: null,
    });
    const res = await PATCH(makePatchRequest({ status: "CONFIRMADO" }), params);
    expect(res.status).toBe(200);
  });

  it("escopo DEPARTMENT: passa quando o dono do agendamento está no mesmo departamento", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "DEPARTMENT",
    });
    permRepoMock.getDepartmentPeerIds.mockResolvedValue([1, 2, 3]);
    prismaMock.booking.findUnique.mockResolvedValue({
      lawyerId: 2, // colega do mesmo departamento
      status: "NOVO",
      googleEventId: null,
    });
    prismaMock.booking.update.mockResolvedValue({
      id: 1,
      status: "CONFIRMADO",
      googleEventId: null,
    });
    const res = await PATCH(makePatchRequest({ status: "CONFIRMADO" }), params);
    expect(res.status).toBe(200);
  });

  it("404 quando o agendamento não existe — checado antes de qualquer coisa", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    prismaMock.booking.findUnique.mockResolvedValue(null);
    const res = await PATCH(makePatchRequest({ status: "CONFIRMADO" }), params);
    expect(res.status).toBe(404);
    expect(prismaMock.booking.update).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/painel/agendamentos/[id] — RBAC ação+escopo (DELETE novo no catálogo)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("401 quando não autenticado", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError("Não autenticado", 401),
    );
    const res = await DELETE(
      new NextRequest("http://localhost/api/painel/agendamentos/1", {
        method: "DELETE",
      }),
      params,
    );
    expect(res.status).toBe(401);
    expect(authMock.requirePermission).toHaveBeenCalledWith(
      "appointments",
      "DELETE",
    );
    expect(prismaMock.booking.delete).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem appointments:DELETE", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para appointments:delete",
        403,
      ),
    );
    const res = await DELETE(
      new NextRequest("http://localhost/api/painel/agendamentos/1", {
        method: "DELETE",
      }),
      params,
    );
    expect(res.status).toBe(403);
    expect(prismaMock.booking.delete).not.toHaveBeenCalled();
  });

  it("escopo ASSIGNED: 403 quando o agendamento é de outro advogado — nunca exclui", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    prismaMock.booking.findUnique.mockResolvedValue({ lawyerId: 99 });
    const res = await DELETE(
      new NextRequest("http://localhost/api/painel/agendamentos/1", {
        method: "DELETE",
      }),
      params,
    );
    expect(res.status).toBe(403);
    expect(prismaMock.booking.delete).not.toHaveBeenCalled();
  });

  it("200 com appointments:DELETE e escopo compatível", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    prismaMock.booking.findUnique.mockResolvedValue({ lawyerId: 99 });
    prismaMock.booking.delete.mockResolvedValue({});
    const res = await DELETE(
      new NextRequest("http://localhost/api/painel/agendamentos/1", {
        method: "DELETE",
      }),
      params,
    );
    expect(res.status).toBe(200);
    expect(prismaMock.booking.delete).toHaveBeenCalledTimes(1);
  });
});
