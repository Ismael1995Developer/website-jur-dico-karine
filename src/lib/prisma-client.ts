/**
 * Fábrica do Prisma Client (Prisma 7). O Prisma 7 exige um driver adapter:
 * a conexão com o PostgreSQL é do `pg` (via @prisma/adapter-pg), não mais do
 * motor nativo. Todo `new PrismaClient` do projeto passa por aqui para a
 * configuração do pool ficar num lugar só.
 *
 * Sem import de alias (`@/`): scripts e seeds rodados com `tsx` também usam.
 */

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

/**
 * Adapter do PostgreSQL. `connectionTimeoutMillis` repete o padrão do
 * Prisma 6 (5 s): o `pg` sozinho espera para sempre por uma conexão.
 */
export function pgAdapter(url?: string): PrismaPg {
  return new PrismaPg({
    connectionString: url ?? process.env.DATABASE_URL,
    connectionTimeoutMillis: 5_000,
  });
}

/** Client com o adapter do PostgreSQL. `url` padrão: DATABASE_URL. */
export function createPrismaClient(url?: string): PrismaClient {
  return new PrismaClient({ adapter: pgAdapter(url) });
}
