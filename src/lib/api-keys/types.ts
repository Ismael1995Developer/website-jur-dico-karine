export type ApiKeyStatus = "ACTIVE" | "EXPIRED" | "REVOKED";

/** Chave como a tela vê: nunca o segredo nem o hash. */
export interface ApiKeyDTO {
  id: string;
  name: string;
  /** Começo visível, ex.: `lpk_1a2b3c4d`. */
  prefix: string;
  status: ApiKeyStatus;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
}
