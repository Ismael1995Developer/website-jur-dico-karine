import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  role: {
    findMany: vi.fn(),
  },
  rolePermission: { findMany: vi.fn() },
  userPermissionOverride: { findMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import {
  countActiveUsersManagers,
  getDepartmentPeerIds,
  getEffectivePermissions,
} from "./repository";

describe("getDepartmentPeerIds", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sem departamento nenhum, retorna só o próprio usuário e nem consulta pares", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      primaryDepartmentId: null,
      additionalDepartments: [],
    });
    const result = await getDepartmentPeerIds(7);
    expect(result).toEqual([7]);
    expect(prismaMock.user.findMany).not.toHaveBeenCalled();
  });

  it("com departamento principal, inclui os pares E o próprio usuário", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      primaryDepartmentId: 1,
      additionalDepartments: [],
    });
    prismaMock.user.findMany.mockResolvedValue([{ id: 10 }, { id: 11 }]);
    const result = await getDepartmentPeerIds(7);
    expect(new Set(result)).toEqual(new Set([7, 10, 11]));
  });

  it("combina departamento principal e adicionais na busca de pares", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      primaryDepartmentId: 1,
      additionalDepartments: [{ departmentId: 2 }],
    });
    prismaMock.user.findMany.mockResolvedValue([{ id: 7 }]);
    await getDepartmentPeerIds(7);
    const [args] = prismaMock.user.findMany.mock.calls[0] as [
      { where: { OR: [{ primaryDepartmentId: { in: number[] } }, unknown] } },
    ];
    expect(args.where.OR[0].primaryDepartmentId.in).toEqual([1, 2]);
  });

  it("não duplica o próprio usuário quando ele já vem na lista de pares", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      primaryDepartmentId: 1,
      additionalDepartments: [],
    });
    prismaMock.user.findMany.mockResolvedValue([{ id: 7 }, { id: 10 }]);
    const result = await getDepartmentPeerIds(7);
    expect(result).toHaveLength(2);
  });
});

describe("countActiveUsersManagers — BUG-011 (considera overrides individuais)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([]);
  });

  it("zero quando nenhum cargo ativo tem users:manage e ninguém tem override ALLOW", async () => {
    prismaMock.role.findMany.mockResolvedValue([]);
    prismaMock.user.findMany.mockResolvedValue([
      { id: 1, roleId: null },
      { id: 2, roleId: 9 },
    ]);
    const result = await countActiveUsersManagers();
    expect(result).toBe(0);
  });

  it("conta usuários ATIVOS nos cargos com users:manage, excluindo o id informado", async () => {
    prismaMock.role.findMany.mockResolvedValue([{ id: 1 }]);
    prismaMock.user.findMany.mockResolvedValue([
      { id: 10, roleId: 1 },
      { id: 11, roleId: 1 },
    ]);
    const result = await countActiveUsersManagers(5);
    expect(result).toBe(2);
    const [args] = prismaMock.user.findMany.mock.calls[0] as [
      { where: { status: string; id?: { not: number } } },
    ];
    expect(args.where.status).toBe("ACTIVE");
    expect(args.where.id).toEqual({ not: 5 });
  });

  it("sem excludeUserId, não filtra por id", async () => {
    prismaMock.role.findMany.mockResolvedValue([{ id: 1 }]);
    prismaMock.user.findMany.mockResolvedValue([{ id: 10, roleId: 1 }]);
    await countActiveUsersManagers();
    const [args] = prismaMock.user.findMany.mock.calls[0] as [
      { where: { id?: unknown } },
    ];
    expect(args.where.id).toBeUndefined();
  });

  it("BUG-011 (falso positivo): usuário cujo CARGO concede users:manage mas tem override DENY pessoal NÃO conta como gestor", async () => {
    prismaMock.role.findMany.mockResolvedValue([{ id: 1 }]);
    prismaMock.user.findMany.mockResolvedValue([
      { id: 10, roleId: 1 }, // gestor de verdade
      { id: 11, roleId: 1 }, // template concede, mas...
    ]);
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([
      { userId: 11, effect: "DENY" }, // ...override pessoal tira
    ]);
    const result = await countActiveUsersManagers();
    expect(result).toBe(1); // só o 10 conta — o antigo `user.count` contaria 2
  });

  it("BUG-011 (falso negativo): usuário sem o cargo conceder, mas com override ALLOW pessoal, CONTA como gestor", async () => {
    prismaMock.role.findMany.mockResolvedValue([{ id: 1 }]); // só o cargo 1 concede
    prismaMock.user.findMany.mockResolvedValue([
      { id: 20, roleId: 2 }, // cargo 2 não concede...
    ]);
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([
      { userId: 20, effect: "ALLOW" }, // ...mas o override pessoal concede
    ]);
    const result = await countActiveUsersManagers();
    expect(result).toBe(1); // o antigo `user.count` contaria 0 e bloquearia uma remoção válida
  });
});

describe("getEffectivePermissions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("usuário sem roleId (seed não rodou / cargo removido) não busca template — evita erro, conjunto vazio", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ roleId: null });
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([]);
    const result = await getEffectivePermissions(99);
    expect(result.size).toBe(0);
    expect(prismaMock.rolePermission.findMany).not.toHaveBeenCalled();
  });

  it("combina template do cargo com overrides via o motor real (engine.ts) — não é só um passthrough do Prisma", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ roleId: 2 });
    prismaMock.rolePermission.findMany.mockResolvedValue([
      {
        scope: "DEPARTMENT",
        permission: { resource: "clients", action: "VIEW" },
      },
    ]);
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([
      {
        effect: "ALLOW",
        scope: "ALL",
        permission: { resource: "finance", action: "VIEW" },
      },
    ]);
    const result = await getEffectivePermissions(7);
    expect(result.get("clients:view")).toEqual({
      scope: "DEPARTMENT",
      isOverride: false,
    });
    expect(result.get("finance:view")).toEqual({
      scope: "ALL",
      isOverride: true,
    });
  });
});

describe("getEffectivePermissions — agente de IA nunca administra", () => {
  beforeEach(() => vi.clearAllMocks());

  const grant = (resource: string, action: string) => ({
    scope: "ALL",
    permission: { resource, action },
  });

  it("IA: recursos de administração somem, venham do cargo ou de override ALLOW", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ roleId: 3, kind: "AI" });
    prismaMock.rolePermission.findMany.mockResolvedValue([
      grant("finance", "CREATE"),
      grant("users", "MANAGE"),
      grant("roles", "MANAGE"),
    ]);
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([
      { effect: "ALLOW", ...grant("departments", "MANAGE") },
      { effect: "ALLOW", ...grant("processes", "EDIT") },
    ]);

    const result = await getEffectivePermissions(50);

    expect(Array.from(result.keys()).sort()).toEqual([
      "finance:create",
      "processes:edit",
    ]);
  });

  it("pessoa com o mesmo cargo continua com tudo (sem regressão)", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ roleId: 3, kind: "HUMAN" });
    prismaMock.rolePermission.findMany.mockResolvedValue([
      grant("finance", "CREATE"),
      grant("users", "MANAGE"),
    ]);
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([]);

    const result = await getEffectivePermissions(1);

    expect(result.has("users:manage")).toBe(true);
    expect(result.has("finance:create")).toBe(true);
  });

  it("gestor de usuários conta só pessoas ativas", async () => {
    prismaMock.role.findMany.mockResolvedValue([{ id: 1 }]);
    prismaMock.user.findMany.mockResolvedValue([]);

    await countActiveUsersManagers();

    expect(prismaMock.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: "ACTIVE", kind: "HUMAN" }),
      }),
    );
  });
});
