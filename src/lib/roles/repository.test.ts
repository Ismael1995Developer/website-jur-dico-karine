import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  role: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  rolePermission: {
    findFirst: vi.fn(),
    deleteMany: vi.fn(),
    createMany: vi.fn(),
  },
  permission: {
    findMany: vi.fn(),
    createMany: vi.fn(),
  },
  user: {
    findMany: vi.fn(),
  },
  userPermissionOverride: {
    findMany: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
  // BUG-021/022: `$transaction` roda o callback passando o próprio mock como
  // `tx` — role.update/create/delete, syncPermissions e recordAudit precisam
  // estar todos dentro da MESMA chamada de `$transaction` (verificado nos
  // testes abaixo), não como operações soltas.
  $transaction: vi.fn(async (cb: (tx: unknown) => unknown) => cb(prismaMock)),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { createRole, deleteRole, updateRole, RoleError } from "./repository";
import type { UpdateRoleInput } from "./validation";

const baseInput: UpdateRoleInput = {
  name: "Administrador",
  description: undefined,
  permissions: [],
};

function mockGetRoleReturn(overrides: Record<string, unknown> = {}) {
  prismaMock.role.findUnique.mockResolvedValueOnce({
    id: 1,
    name: "Administrador",
    description: null,
    isSystem: true,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    permissions: [],
    _count: { users: 0 },
    ...overrides,
  });
}

describe("updateRole — proteção do último cargo com users:manage (Épico 12)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.role.findFirst.mockResolvedValue(null); // sem conflito de nome
    prismaMock.rolePermission.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.auditLog.create.mockResolvedValue({});
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([]);
  });

  it("bloqueia remover users:manage do último cargo ativo que concede essa permissão", async () => {
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 1,
      name: "Administrador",
      isSystem: true,
      isActive: true,
    });
    prismaMock.rolePermission.findFirst.mockResolvedValue({ id: 99 });
    prismaMock.role.findMany.mockResolvedValue([]); // nenhum outro cargo concede
    // BUG-011: mesmo com zero cargos concedendo, ainda é preciso checar
    // overrides pessoais antes de decidir — por isso `user.findMany` roda
    // sempre; aqui ninguém tem override ALLOW, então a contagem dá 0 mesmo.
    prismaMock.user.findMany.mockResolvedValue([{ id: 20, roleId: 2 }]);

    await expect(
      updateRole(1, { ...baseInput, permissions: [] }, 10),
    ).rejects.toThrow(RoleError);
    expect(prismaMock.role.update).not.toHaveBeenCalled();
  });

  it("bloqueia desativar o último cargo ativo que concede users:manage", async () => {
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 1,
      name: "Administrador",
      isSystem: true,
      isActive: true,
    });
    prismaMock.rolePermission.findFirst.mockResolvedValue({ id: 99 });
    prismaMock.role.findMany.mockResolvedValue([]);
    prismaMock.user.findMany.mockResolvedValue([]);

    await expect(
      updateRole(
        1,
        {
          ...baseInput,
          isActive: false,
          permissions: [{ resource: "users", action: "MANAGE", scope: "ALL" }],
        },
        10,
      ),
    ).rejects.toThrow(RoleError);
    expect(prismaMock.role.update).not.toHaveBeenCalled();
  });

  it("permite remover users:manage quando outro cargo ativo já concede", async () => {
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 1,
      name: "Administrador",
      isSystem: true,
      isActive: true,
    });
    prismaMock.rolePermission.findFirst.mockResolvedValue({ id: 99 });
    prismaMock.role.findMany.mockResolvedValue([{ id: 2 }]); // outro cargo ativo
    prismaMock.user.findMany.mockResolvedValue([{ id: 30, roleId: 2 }]); // usuário ativo nele
    prismaMock.role.update.mockResolvedValue({});
    mockGetRoleReturn();

    const result = await updateRole(1, { ...baseInput, permissions: [] }, 10);
    expect(result.id).toBe(1);
    expect(prismaMock.role.update).toHaveBeenCalledTimes(1);
  });

  it("BUG-011: não bloqueia quando o cargo perde users:manage mas alguém tem ALLOW pessoal (override cobre a lacuna)", async () => {
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 1,
      name: "Administrador",
      isSystem: true,
      isActive: true,
    });
    prismaMock.rolePermission.findFirst.mockResolvedValue({ id: 99 });
    prismaMock.role.findMany.mockResolvedValue([]); // nenhum OUTRO cargo concede...
    prismaMock.user.findMany.mockResolvedValue([{ id: 40, roleId: 3 }]);
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([
      { userId: 40, effect: "ALLOW" }, // ...mas este usuário tem override pessoal
    ]);
    prismaMock.role.update.mockResolvedValue({});
    mockGetRoleReturn();

    const result = await updateRole(1, { ...baseInput, permissions: [] }, 10);
    expect(result.id).toBe(1);
    expect(prismaMock.role.update).toHaveBeenCalledTimes(1);
  });

  it("não bloqueia edição comum de cargo que nunca teve users:manage", async () => {
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Secretaria",
      isSystem: true,
      isActive: true,
    });
    prismaMock.rolePermission.findFirst.mockResolvedValue(null); // nunca teve
    prismaMock.role.update.mockResolvedValue({});
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Secretaria",
      description: "Nova descrição",
      isSystem: true,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      permissions: [],
      _count: { users: 0 },
    });

    const result = await updateRole(
      3,
      { name: "Secretaria", description: "Nova descrição", permissions: [] },
      10,
    );
    expect(result.id).toBe(3);
    expect(prismaMock.role.findMany).not.toHaveBeenCalled(); // guard nem chegou a consultar
  });
});

describe("createRole/updateRole/deleteRole — BUG-021/022 (atomicidade)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.role.findFirst.mockResolvedValue(null);
    prismaMock.rolePermission.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([]);
  });

  it("createRole: role.create, sincronização de permissões e audit acontecem dentro de UMA ÚNICA $transaction", async () => {
    // checagem de nome duplicado agora é role.findFirst (compound unique
    // [tenantId, name], Fase 1.1) — já mockado como null no beforeEach.
    prismaMock.role.create.mockResolvedValue({ id: 5, name: "Financeiro" });
    mockGetRoleReturn({ id: 5, name: "Financeiro" }); // getRole() final

    await createRole(
      { name: "Financeiro", description: undefined, permissions: [] },
      10,
    );

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.role.create).toHaveBeenCalledTimes(1);
    expect(prismaMock.auditLog.create).toHaveBeenCalledTimes(1);
    // A ordem das chamadas mockadas prova que tudo aconteceu DENTRO do
    // callback de $transaction, não antes/depois dele.
    const txCallOrder = prismaMock.$transaction.mock.invocationCallOrder[0];
    const createCallOrder = prismaMock.role.create.mock.invocationCallOrder[0];
    const auditCallOrder =
      prismaMock.auditLog.create.mock.invocationCallOrder[0];
    expect(createCallOrder).toBeGreaterThan(txCallOrder);
    expect(auditCallOrder).toBeGreaterThan(txCallOrder);
  });

  it("updateRole: role.update, sincronização e audit na mesma $transaction", async () => {
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 1,
      name: "Secretaria",
      isSystem: false,
      isActive: true,
    });
    prismaMock.rolePermission.findFirst.mockResolvedValue(null); // nunca teve users:manage
    prismaMock.role.update.mockResolvedValue({});
    mockGetRoleReturn({ id: 1, name: "Secretaria" });

    await updateRole(
      1,
      { name: "Secretaria", description: undefined, permissions: [] },
      10,
    );

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.role.update).toHaveBeenCalledTimes(1);
    expect(prismaMock.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it("deleteRole: delete e audit na mesma $transaction", async () => {
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 7,
      name: "Cargo Teste",
      isSystem: false,
      _count: { users: 0 },
    });
    prismaMock.role.delete.mockResolvedValue({});

    await deleteRole(7, 10);

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.role.delete).toHaveBeenCalledWith({ where: { id: 7 } });
    expect(prismaMock.auditLog.create).toHaveBeenCalledTimes(1);
  });
});
