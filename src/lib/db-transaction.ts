import type { Prisma, PrismaClient } from "@prisma/client";

/** Cliente aceito pelos repositórios que podem compor uma transação maior
 * (mesmo padrão de `createProcess`/`recordAudit`). */
export type DbClient = PrismaClient | Prisma.TransactionClient;

/**
 * Roda `fn` numa transação. Se `db` já é um `TransactionClient` (o chamador
 * abriu a transação — ex.: futuros efeitos do workflow), reaproveita a MESMA
 * transação em vez de abrir outra: `TransactionClient` não tem `$transaction`
 * e o Prisma não suporta transação aninhada. Com o `prisma` padrão, abre uma
 * transação própria — exatamente o comportamento de antes. `options`
 * (maxWait/timeout) só valem quando esta chamada ABRE a transação.
 */
export function runInTransaction<T>(
  db: DbClient,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { maxWait?: number; timeout?: number },
): Promise<T> {
  return "$transaction" in db ? db.$transaction(fn, options) : fn(db);
}
