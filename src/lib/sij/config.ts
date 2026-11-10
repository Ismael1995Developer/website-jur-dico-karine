/**
 * Configuração server-only da API pública do SIJ. Lê SOMENTE variáveis de
 * ambiente (mesmo princípio de `@/lib/integracoes/meta-config`: token não
 * divide o KV `Setting` com configurações menos sensíveis). Lida dentro da
 * função — nunca no topo do módulo — para o build não fixar valor vazio na
 * imagem. Nunca importar de um componente "use client".
 */

const DEFAULT_BASE_URL = "https://sij.rudu.dev";

export interface SijConfig {
  token: string;
  baseUrl: string;
}

/** `null` quando o token não está configurado — nunca lança. */
export function getSijConfig(): SijConfig | null {
  const token = (process.env.SIJ_API_TOKEN ?? "").trim();
  if (!token) return null;
  const baseUrl = (process.env.SIJ_BASE_URL ?? "").trim().replace(/\/+$/, "");
  return { token, baseUrl: baseUrl || DEFAULT_BASE_URL };
}

export function isSijConfigured(): boolean {
  return getSijConfig() !== null;
}
