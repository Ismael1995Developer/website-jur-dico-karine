/**
 * Base dos scripts de correção de dados do Financeiro.
 *
 * - Dry-run por padrão: só lê e imprime o que faria.
 * - `--apply` grava, e só para os ids passados explicitamente (cada script
 *   define o parâmetro). Sem ids, `--apply` é recusado.
 * - Toda gravação gera AuditLog `DATA_FIX` com o estado anterior.
 * - `--tenant=<id>` restringe ao tenant (recomendado).
 */

import { Prisma } from "@prisma/client";
import { createPrismaClient } from "../../../src/lib/prisma-client";

export const prisma = createPrismaClient();

export interface ScriptArgs {
  apply: boolean;
  tenantId: string | null;
  get(name: string): string | null;
  ids(name: string): number[];
}

export function parseArgs(argv = process.argv.slice(2)): ScriptArgs {
  const values = new Map<string, string>();
  for (const arg of argv) {
    const match = /^--([^=]+)(?:=(.*))?$/.exec(arg);
    if (match) values.set(match[1], match[2] ?? "true");
  }
  const get = (name: string) => values.get(name) ?? null;
  return {
    apply: values.has("apply"),
    tenantId: get("tenant"),
    get,
    ids: (name) =>
      (get(name) ?? "")
        .split(",")
        .map((value) => Number(value.trim()))
        .filter((value) => Number.isInteger(value) && value > 0),
  };
}

export function databaseHost(): string {
  try {
    const url = new URL(process.env.DATABASE_URL ?? "");
    return `${url.hostname}:${url.port || "5432"}${url.pathname}`;
  } catch {
    return "(DATABASE_URL inválida)";
  }
}

export async function runScript(
  title: string,
  body: (args: ScriptArgs) => Promise<void>,
): Promise<void> {
  const args = parseArgs();
  console.log(`\n=== ${title} ===`);
  console.log(`Banco: ${databaseHost()}`);
  console.log(`Tenant: ${args.tenantId ?? "(todos)"}`);
  console.log(
    args.apply ? "MODO: APLICAR (grava)\n" : "MODO: dry-run (só leitura)\n",
  );
  try {
    await body(args);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

export function requireIds(args: ScriptArgs, name: string): number[] {
  const ids = args.ids(name);
  if (ids.length === 0) {
    throw new Error(
      `--apply exige a lista explícita --${name}=1,2,3 (revise o dry-run antes).`,
    );
  }
  return ids;
}

export const money = (value: Prisma.Decimal | number | null | undefined) =>
  value == null ? null : Number(value.toString());

export const day = (value: Date | null | undefined) =>
  value ? value.toISOString().slice(0, 10) : null;

export function tenantWhere(args: ScriptArgs) {
  return args.tenantId ? { tenantId: args.tenantId } : {};
}

export function dataFixAudit(
  tx: Prisma.TransactionClient,
  params: {
    tenantId: string | null;
    entityType: string;
    entityId: number | string;
    script: string;
    before: Record<string, unknown>;
    after: Record<string, unknown>;
  },
) {
  return tx.auditLog.create({
    data: {
      tenantId: params.tenantId,
      actorId: null,
      action: "DATA_FIX",
      entityType: params.entityType,
      entityId: String(params.entityId),
      changes: {
        script: params.script,
        before: params.before,
        after: params.after,
      } as Prisma.InputJsonValue,
    },
  });
}
