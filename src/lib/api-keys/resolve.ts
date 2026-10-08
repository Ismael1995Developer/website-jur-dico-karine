/**
 * Resolve a chave de um agente de IA (`Authorization: Bearer lpk_…`) para
 * "qual usuário, em qual tenant". Usado só por `@/lib/auth` (`requireAuth`),
 * quando a requisição não tem sessão de login.
 *
 * A chave só vale se, NESTE momento: existe, não foi revogada, não expirou,
 * o dono é agente de IA ATIVO, e o vínculo dele com o tenant DA CHAVE (e o
 * próprio tenant) estão ativos. Qualquer falha é simplesmente "ninguém" —
 * a resposta nunca diz se a chave existe. A chave nunca é logada.
 *
 * Não lança `AuthError` de propósito (este módulo não importa `@/lib/auth`,
 * que importa este): limite de requisições e 401/403 ficam com quem chama.
 */

import { prisma } from "@/lib/prisma";
import { extractApiKey, hashApiKey } from "./format";

export interface ApiKeyPrincipal {
  keyId: string;
  userId: number;
  tenantId: string;
}

/** Limite por chave, em memória por instância (mesmo `lib/rate-limit.ts` do
 * login — não distribuído entre instâncias, RISK-001). */
export const API_KEY_RATE_LIMIT = { max: 300, windowMs: 60_000 };

/** `lastUsedAt` é gravado no máximo uma vez por minuto por chave. */
const LAST_USED_THROTTLE_MS = 60_000;

export async function resolveApiKey(
  authorization: string | null,
  now: Date = new Date(),
): Promise<ApiKeyPrincipal | null> {
  const key = extractApiKey(authorization);
  if (!key) return null;

  const row = await prisma.userApiKey.findUnique({
    where: { keyHash: hashApiKey(key) },
    select: {
      id: true,
      userId: true,
      tenantId: true,
      revokedAt: true,
      expiresAt: true,
      user: { select: { kind: true, status: true } },
    },
  });
  if (!row || row.revokedAt) return null;
  if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) return null;
  if (row.user.kind !== "AI" || row.user.status !== "ACTIVE") return null;

  const membership = await prisma.tenantMembership.findFirst({
    where: {
      userId: row.userId,
      tenantId: row.tenantId,
      active: true,
      tenant: { status: "ACTIVE" },
    },
    select: { id: true },
  });
  if (!membership) return null;

  return { keyId: row.id, userId: row.userId, tenantId: row.tenantId };
}

/** Marca o uso da chave (no máximo 1x/min). Falha aqui nunca derruba a
 * requisição já autenticada — é só informativo para a tela de chaves. */
export async function touchApiKeyLastUsed(
  keyId: string,
  now: Date = new Date(),
): Promise<void> {
  await prisma.userApiKey
    .updateMany({
      where: {
        id: keyId,
        OR: [
          { lastUsedAt: null },
          {
            lastUsedAt: { lt: new Date(now.getTime() - LAST_USED_THROTTLE_MS) },
          },
        ],
      },
      data: { lastUsedAt: now },
    })
    .catch(() => undefined);
}
