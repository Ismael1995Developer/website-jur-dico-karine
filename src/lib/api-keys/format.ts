/**
 * Formato e hash da chave de API dos agentes de IA — módulo-folha (sem
 * Prisma, sem next/headers), compartilhado pela gestão das chaves
 * (`./repository.ts`) e pela autenticação (`./resolve.ts` → `@/lib/auth`).
 */

import { createHash, randomBytes } from "node:crypto";

/** Toda chave começa assim — facilita reconhecer (e varrer) vazamentos. */
export const API_KEY_PREFIX = "lpk_";

/** `lpk_<8 hex>_<43 base64url>` — o que `generateApiKey` produz. */
export const API_KEY_PATTERN = /^lpk_[0-9a-f]{8}_[A-Za-z0-9_-]{43}$/;

/**
 * 32 bytes aleatórios de segredo. O trecho `lpk_<8 hex>` é o `prefix`
 * visível na tela; o resto nunca sai do momento da geração.
 */
export function generateApiKey(): { key: string; prefix: string } {
  const prefix = `${API_KEY_PREFIX}${randomBytes(4).toString("hex")}`;
  const secret = randomBytes(32).toString("base64url");
  return { key: `${prefix}_${secret}`, prefix };
}

/** SHA-256 em hex. Chave tem 256 bits de entropia — hash lento (bcrypt) não
 * acrescenta nada e custaria caro em toda requisição. */
export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

const BEARER = /^Bearer\s+(\S+)$/i;

/** A chave do header `Authorization: Bearer lpk_…`, ou null quando o header
 * falta ou não tem o formato de uma chave nossa (um JWT, por exemplo). */
export function extractApiKey(authorization: string | null): string | null {
  const key = BEARER.exec(authorization?.trim() ?? "")?.[1];
  return key && API_KEY_PATTERN.test(key) ? key : null;
}
