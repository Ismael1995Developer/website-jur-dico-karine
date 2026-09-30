/**
 * CLI de `npm run workflow:publish:trabalhista`
 * (prisma/publish-workflow-trabalhista.ts): argumentos, confirmação do
 * banco alvo, saída e a orquestração — com dependências injetadas, para os
 * testes provarem que nada conecta nem publica quando a validação falha.
 *
 * Por que `--database` é obrigatório: na Rodada 3D um processo de teste
 * rodou sem DATABASE_URL explícito, o Prisma leu o `.env` (karine_dev) e a
 * trava de ambiente aceitou — karine_dev É um alvo local válido. A trava
 * responde "este banco é local?"; `--database` responde "é ESTE o banco que
 * o operador quis?". É uma segunda confirmação, não um bypass: não tem
 * default e precisa bater exatamente com o banco da URL que será usada.
 */
import type { DbClient } from "@/lib/db-transaction";
import { WorkflowError } from "../engine/errors";
import type { PublishBundleOptions, PublishBundleResult } from "./publish";

export class PublishArgsError extends Error {}
export class PublishTargetError extends Error {}

const USAGE =
  "Uso: workflow:publish:trabalhista -- --database=<nome exato do banco> [--actor-id=<id de User>]";
const ARG = /^--(actor-id|database)=(\S+)$/;

/**
 * Aceita só `--database=<nome>` (obrigatório) e `--actor-id=<id>`
 * (publishedById), cada um no máximo uma vez. Qualquer outro — inclusive
 * `--force`/`--skip-safety` — é recusado: não existe bypass da trava de
 * ambiente nem da regra de imutabilidade.
 */
export function parsePublishArgs(argv: readonly string[]): {
  database: string;
  actorId: number | null;
} {
  let database: string | null = null;
  let actorId: number | null = null;
  const refuse = (arg: string) =>
    new PublishArgsError(`Argumento não aceito: "${arg}". ${USAGE}`);
  for (const arg of argv) {
    const match = ARG.exec(arg);
    if (!match) throw refuse(arg);
    const [, name, value] = match;
    if (name === "database") {
      if (database !== null) throw refuse(arg);
      database = value;
    } else {
      const id = /^\d+$/.test(value) ? Number(value) : NaN;
      if (actorId !== null || !Number.isSafeInteger(id) || id <= 0) {
        throw refuse(arg);
      }
      actorId = id;
    }
  }
  if (database === null) {
    throw new PublishArgsError(
      `--database=<nome> é obrigatório: confirme explicitamente o banco alvo (sem valor padrão). ${USAGE}`,
    );
  }
  return { database, actorId };
}

/** Nome do banco na URL (mesma leitura da trava de ambiente). */
export function databaseNameOf(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
}

/** Segunda confirmação: o banco digitado precisa ser EXATAMENTE o da URL
 * que será usada. A mensagem mostra só nomes de banco — nunca
 * usuário/senha. */
export function assertConfirmedDatabase(url: string, confirmed: string): void {
  const actual = databaseNameOf(url);
  if (actual !== confirmed) {
    throw new PublishTargetError(
      `Banco confirmado não corresponde ao DATABASE_URL: --database=${confirmed}, mas o DATABASE_URL efetivo aponta para "${actual}". Nada foi conectado nem publicado.`,
    );
  }
}

export function formatPublishResult(result: PublishBundleResult): string[] {
  const head =
    result.status === "PUBLISHED"
      ? `✅ Bundle "${result.bundle}" v${result.version}: PUBLISHED (a partir de ${result.publishedFrom})`
      : `ℹ️  Bundle "${result.bundle}" v${result.version}: ALREADY_PUBLISHED — nada foi escrito.`;
  return [
    head,
    ...result.definitions.map(
      (def) =>
        `   #${def.id} ${def.key} v${def.version} ${def.status} engine=${def.engineVersion} ${def.checksum} publishedAt=${def.publishedAt.toISOString()} publishedById=${def.publishedById ?? "null"}`,
    ),
  ];
}

export function formatPublishError(error: unknown): string[] {
  if (error instanceof WorkflowError) {
    return [
      `❌ ${error.code}: ${error.message}`,
      ...(error.details
        ? [
            `   ${JSON.stringify(error.details, null, 2).replace(/\n/g, "\n   ")}`,
          ]
        : []),
    ];
  }
  return [`❌ ${error instanceof Error ? error.message : String(error)}`];
}

/** Defesa extra: a senha da URL nunca sai na saída, nem em erro de terceiros
 * (ex.: falha de conexão do Prisma). */
function redactor(databaseUrl: string | undefined): (line: string) => string {
  let secrets: string[] = [];
  try {
    const { password } = new URL(databaseUrl ?? "");
    if (password) secrets = [password, decodeURIComponent(password)];
  } catch {
    // URL inválida: a trava recusa sem ecoar o valor.
  }
  return (line) =>
    secrets.reduce((text, secret) => text.split(secret).join("***"), line);
}

export interface PublishCliDeps {
  argv: readonly string[];
  /** Ambiente EFETIVO do processo (já com o que o Prisma carregou do .env). */
  env: { NODE_ENV?: string; DATABASE_URL?: string };
  /** Trava de ambiente (assertLocalDevDatabaseUrl); devolve a URL validada. */
  assertLocalDatabase: (env: PublishCliDeps["env"]) => string;
  /** Abre a conexão NA URL validada. */
  connect: (url: string) => { db: DbClient; disconnect: () => Promise<void> };
  publish: (
    db: DbClient,
    options: PublishBundleOptions,
  ) => Promise<PublishBundleResult>;
  log: (line: string) => void;
  error: (line: string) => void;
}

/**
 * Ordem: argumentos (--database obrigatório) → trava de ambiente sobre o
 * DATABASE_URL efetivo → confirmação do nome do banco → só então conecta e
 * publica. Devolve o exit code (0 = PUBLISHED/ALREADY_PUBLISHED).
 */
export async function runPublishCli(deps: PublishCliDeps): Promise<number> {
  const redact = redactor(deps.env.DATABASE_URL);
  try {
    const { database, actorId } = parsePublishArgs(deps.argv);
    const url = deps.assertLocalDatabase(deps.env);
    assertConfirmedDatabase(url, database);
    const connection = deps.connect(url);
    try {
      const result = await deps.publish(connection.db, { actorId });
      for (const line of formatPublishResult(result)) deps.log(redact(line));
      return 0;
    } finally {
      await connection.disconnect();
    }
  } catch (error) {
    for (const line of formatPublishError(error)) deps.error(redact(line));
    return 1;
  }
}
