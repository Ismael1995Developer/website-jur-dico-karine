import { beforeEach, describe, expect, it, vi } from "vitest";

const userApiKey = vi.hoisted(() => ({
  findUnique: vi.fn(),
  updateMany: vi.fn(),
}));
const tenantMembership = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { userApiKey, tenantMembership } }));

const { resolveApiKey, touchApiKeyLastUsed } = await import("./resolve");
const { generateApiKey, hashApiKey, extractApiKey, API_KEY_PATTERN } =
  await import("./format");

const NOW = new Date("2026-10-07T12:00:00Z");
const { key } = generateApiKey();
const bearer = `Bearer ${key}`;

function keyRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "key-1",
    userId: 50,
    tenantId: "tenant-karine",
    revokedAt: null,
    expiresAt: null,
    user: { kind: "AI", status: "ACTIVE" },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  userApiKey.findUnique.mockResolvedValue(keyRow());
  tenantMembership.findFirst.mockResolvedValue({ id: "m-1" });
});

describe("formato da chave", () => {
  it("gera lpk_<8 hex>_<43 base64url>, com prefixo visível separado", () => {
    const generated = generateApiKey();
    expect(generated.key).toMatch(API_KEY_PATTERN);
    expect(generated.key.startsWith(`${generated.prefix}_`)).toBe(true);
    expect(generated.prefix).toMatch(/^lpk_[0-9a-f]{8}$/);
    expect(generateApiKey().key).not.toBe(generated.key);
  });

  it("hash é SHA-256 hex determinístico (nunca a chave em si)", () => {
    expect(hashApiKey(key)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashApiKey(key)).toBe(hashApiKey(key));
    expect(hashApiKey(key)).not.toContain(key);
  });

  it("extrai só Bearer com chave no formato; JWT, Basic e lixo viram null", () => {
    expect(extractApiKey(bearer)).toBe(key);
    expect(extractApiKey(`bearer   ${key}  `)).toBe(key);
    expect(extractApiKey(null)).toBeNull();
    expect(extractApiKey("Bearer eyJhbGciOiJIUzI1NiJ9.e30.x")).toBeNull();
    expect(extractApiKey(`Basic ${key}`)).toBeNull();
    expect(extractApiKey(`Bearer ${key}x`)).toBeNull();
  });
});

describe("resolveApiKey", () => {
  it("chave válida: usuário e tenant DA CHAVE, buscando pelo hash", async () => {
    await expect(resolveApiKey(bearer, NOW)).resolves.toEqual({
      keyId: "key-1",
      userId: 50,
      tenantId: "tenant-karine",
    });
    expect(userApiKey.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { keyHash: hashApiKey(key) } }),
    );
    expect(tenantMembership.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: 50,
          tenantId: "tenant-karine",
          active: true,
          tenant: { status: "ACTIVE" },
        },
      }),
    );
  });

  it("header ausente ou fora do formato: null sem ir ao banco", async () => {
    await expect(resolveApiKey(null, NOW)).resolves.toBeNull();
    await expect(resolveApiKey("Bearer qualquer", NOW)).resolves.toBeNull();
    expect(userApiKey.findUnique).not.toHaveBeenCalled();
  });

  it.each([
    ["inexistente", null],
    ["revogada", keyRow({ revokedAt: new Date("2026-10-01") })],
    ["expirada", keyRow({ expiresAt: new Date("2026-10-07T11:59:59Z") })],
    ["expira exatamente agora", keyRow({ expiresAt: NOW })],
    ["de uma pessoa", keyRow({ user: { kind: "HUMAN", status: "ACTIVE" } })],
    [
      "de agente suspenso",
      keyRow({ user: { kind: "AI", status: "SUSPENDED" } }),
    ],
    ["de agente inativo", keyRow({ user: { kind: "AI", status: "INACTIVE" } })],
    [
      "de agente convidado",
      keyRow({ user: { kind: "AI", status: "INVITED" } }),
    ],
  ])("chave %s: null", async (_label, row) => {
    userApiKey.findUnique.mockResolvedValue(row);
    await expect(resolveApiKey(bearer, NOW)).resolves.toBeNull();
  });

  it("validade no futuro ainda vale", async () => {
    userApiKey.findUnique.mockResolvedValue(
      keyRow({ expiresAt: new Date("2026-10-07T12:00:01Z") }),
    );
    await expect(resolveApiKey(bearer, NOW)).resolves.not.toBeNull();
  });

  it("sem vínculo ativo com o tenant da chave (ou tenant suspenso): null", async () => {
    tenantMembership.findFirst.mockResolvedValue(null);
    await expect(resolveApiKey(bearer, NOW)).resolves.toBeNull();
  });
});

describe("touchApiKeyLastUsed", () => {
  it("grava no máximo 1x/min e nunca derruba a requisição", async () => {
    userApiKey.updateMany.mockRejectedValue(new Error("banco fora"));

    await expect(touchApiKeyLastUsed("key-1", NOW)).resolves.toBeUndefined();
    expect(userApiKey.updateMany).toHaveBeenCalledWith({
      where: {
        id: "key-1",
        OR: [
          { lastUsedAt: null },
          { lastUsedAt: { lt: new Date("2026-10-07T11:59:00Z") } },
        ],
      },
      data: { lastUsedAt: NOW },
    });
  });
});
