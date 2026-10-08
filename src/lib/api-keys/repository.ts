/**
 * Chaves de acesso à API dos agentes de IA (`User.kind = AI`) — decisão do
 * proprietário, 2026-10-07. A IA nunca entra pelo login; cada agente tem a(s)
 * sua(s) chave(s), e tudo o que fizer fica no nome dele.
 *
 * Regras:
 * - O segredo aparece UMA vez, na resposta da geração. No banco fica só o
 *   SHA-256 (`keyHash`) e o começo visível (`prefix`). Nunca logar a chave.
 * - Gerar, listar e revogar: só Administrador (a rota chama `requireAdmin`),
 *   no tenant dele — alvo de outro tenant é "não encontrado". Quem só tem
 *   `users:manage` não gera chave: seria um jeito de usar acessos da IA que
 *   ele mesmo não tem.
 * - Só agente de IA ATIVO recebe chave nova; teto de chaves ativas por agente.
 * - Revogar é definitivo e idempotente; a linha fica para auditoria.
 */

import type { UserApiKey } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { generateApiKey, hashApiKey } from "./format";
import type { ApiKeyDTO, ApiKeyStatus } from "./types";
import type { CreateApiKeyInput } from "./validation";

export type { ApiKeyDTO, ApiKeyStatus } from "./types";

/** Teto de chaves ATIVAS por agente: rotação cabe, chave esquecida não. */
export const MAX_ACTIVE_KEYS_PER_AGENT = 5;

const DAY_MS = 24 * 60 * 60 * 1000;

export class ApiKeyError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** Quem está gerindo as chaves e em qual tenant (resolvido na rota). */
export interface ApiKeyScope {
  tenantId: string;
  actorId: number;
}

export function apiKeyStatus(
  row: Pick<UserApiKey, "revokedAt" | "expiresAt">,
  now: Date = new Date(),
): ApiKeyStatus {
  if (row.revokedAt) return "REVOKED";
  if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) {
    return "EXPIRED";
  }
  return "ACTIVE";
}

function toApiKeyDTO(row: UserApiKey, now: Date = new Date()): ApiKeyDTO {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    status: apiKeyStatus(row, now),
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString() ?? null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
  };
}

type Db = Pick<typeof prisma, "user" | "userApiKey">;

/** O alvo precisa ser agente de IA do tenant de quem gere. Usuário de outro
 * tenant responde igual a inexistente (não confirma que existe). */
async function loadAgent(db: Db, userId: number, scope: ApiKeyScope) {
  const user = await db.user.findFirst({
    where: {
      id: userId,
      tenantMemberships: { some: { tenantId: scope.tenantId } },
    },
    select: { id: true, kind: true, status: true },
  });
  if (!user) throw new ApiKeyError("Usuário não encontrado.", 404);
  if (user.kind !== "AI") {
    throw new ApiKeyError(
      "Só agentes de IA têm chave de API — pessoas entram pelo login.",
      400,
    );
  }
  return user;
}

/** Chaves do agente, mais novas primeiro (inclui revogadas e expiradas). */
export async function listAgentApiKeys(
  userId: number,
  scope: ApiKeyScope,
): Promise<ApiKeyDTO[]> {
  await loadAgent(prisma, userId, scope);
  const rows = await prisma.userApiKey.findMany({
    where: { userId, tenantId: scope.tenantId },
    orderBy: { createdAt: "desc" },
  });
  const now = new Date();
  return rows.map((row) => toApiKeyDTO(row, now));
}

/**
 * Gera uma chave nova para o agente. Devolve o segredo (`key`) UMA vez — a
 * rota responde com `Cache-Control: no-store`.
 */
export async function createAgentApiKey(
  userId: number,
  scope: ApiKeyScope,
  input: CreateApiKeyInput,
): Promise<{ key: string; apiKey: ApiKeyDTO }> {
  const { key, prefix } = generateApiKey();
  const now = new Date();
  const expiresAt =
    input.expiresInDays === null
      ? null
      : new Date(now.getTime() + input.expiresInDays * DAY_MS);

  const row = await prisma.$transaction(async (tx) => {
    const agent = await loadAgent(tx, userId, scope);
    if (agent.status !== "ACTIVE") {
      throw new ApiKeyError(
        "Este agente não está ativo. Reative-o antes de gerar uma chave.",
        400,
      );
    }

    const active = await tx.userApiKey.count({
      where: {
        userId,
        tenantId: scope.tenantId,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    });
    if (active >= MAX_ACTIVE_KEYS_PER_AGENT) {
      throw new ApiKeyError(
        `Este agente já tem ${MAX_ACTIVE_KEYS_PER_AGENT} chaves ativas. Revogue uma antes de gerar outra.`,
        409,
      );
    }

    const created = await tx.userApiKey.create({
      data: {
        tenantId: scope.tenantId,
        userId,
        name: input.name,
        prefix,
        keyHash: hashApiKey(key),
        expiresAt,
        createdById: scope.actorId,
      },
    });
    await recordAudit(
      {
        actorId: scope.actorId,
        tenantId: scope.tenantId,
        action: "API_KEY_CREATED",
        entityType: "User",
        entityId: userId,
        changes: {
          prefix,
          name: input.name,
          expiresAt: expiresAt?.toISOString() ?? null,
        },
      },
      tx,
    );
    return created;
  });

  return { key, apiKey: toApiKeyDTO(row, now) };
}

/** Revoga (definitivo). Idempotente: revogar de novo só devolve o estado. */
export async function revokeAgentApiKey(
  userId: number,
  keyId: string,
  scope: ApiKeyScope,
): Promise<ApiKeyDTO> {
  const row = await prisma.$transaction(async (tx) => {
    await loadAgent(tx, userId, scope);
    const existing = await tx.userApiKey.findFirst({
      where: { id: keyId, userId, tenantId: scope.tenantId },
    });
    if (!existing) throw new ApiKeyError("Chave não encontrada.", 404);
    if (existing.revokedAt) return existing;

    const updated = await tx.userApiKey.update({
      where: { id: keyId },
      data: { revokedAt: new Date(), revokedById: scope.actorId },
    });
    await recordAudit(
      {
        actorId: scope.actorId,
        tenantId: scope.tenantId,
        action: "API_KEY_REVOKED",
        entityType: "User",
        entityId: userId,
        changes: { prefix: existing.prefix, name: existing.name },
      },
      tx,
    );
    return updated;
  });
  return toApiKeyDTO(row);
}
