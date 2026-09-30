/**
 * Trava de ambiente das rotinas que ESCREVEM no banco local de
 * desenvolvimento/teste (compatibilidade do tenant "karine", publicação de
 * workflow). Extraída de local-dev-tenant.ts sem mudar a regra: só muda o
 * prefixo da mensagem (`scope`).
 */

/** Mesmos hosts aceitos por prisma/seed-master.ts. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "host.docker.internal"]);
/** docker-compose.dev.yml cria `karine_dev`; bancos descartáveis de teste
 * terminam em `_test`. Barra, por exemplo, um túnel SSH para produção
 * exposto em localhost. */
const DEV_DATABASE_NAME = /(^|_)(dev|test)$/i;

export class LocalDevGuardError extends Error {}

/**
 * Trava obrigatória — roda ANTES de qualquer conexão. Recusa se:
 * NODE_ENV=production; DATABASE_URL ausente/inválida ou não-PostgreSQL;
 * host não local; ou nome do banco que não termine em `_dev`/`_test`.
 * Sem "força" por variável de ambiente ou flag, de propósito (mesma política
 * do seed-master). Devolve a URL validada para o chamador conectar NELA.
 */
export function assertLocalDevDatabaseUrl(
  env: { NODE_ENV?: string; DATABASE_URL?: string } = process.env,
  scope = "local-tenant",
): string {
  const refuse = (reason: string) =>
    new LocalDevGuardError(`[${scope}] Recusado: ${reason}`);

  if (env.NODE_ENV === "production") {
    throw refuse("NODE_ENV=production — rotina exclusiva do ambiente local.");
  }
  const url = env.DATABASE_URL ?? "";
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw refuse("DATABASE_URL ausente ou inválida.");
  }
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw refuse(`DATABASE_URL não é PostgreSQL (${parsed.protocol}).`);
  }
  if (!LOCAL_HOSTS.has(parsed.hostname)) {
    throw refuse(
      `DATABASE_URL aponta para "${parsed.hostname}", que não é um host local.`,
    );
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!DEV_DATABASE_NAME.test(database)) {
    throw refuse(
      `banco "${database}" não parece de desenvolvimento (esperado *_dev ou *_test).`,
    );
  }
  return url;
}
