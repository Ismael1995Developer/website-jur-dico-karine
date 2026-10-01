/**
 * Publica o bundle Trabalhista v1 (trabalhista, pericia, recurso, audiencia)
 * no banco LOCAL — atômico e idempotente (src/lib/workflow/publication).
 *
 * Executado por:
 *   npm run workflow:publish:trabalhista -- --database=<nome exato do banco> [--actor-id=<id>]
 *
 * Antes de abrir qualquer conexão: (1) a trava de ambiente recusa o que não
 * for banco local `*_dev`/`*_test` (prisma/local-dev-guard.ts); (2)
 * `--database` precisa ser EXATAMENTE o banco do DATABASE_URL efetivo — que
 * pode ter vindo do `.env` sem o operador perceber. Não existe bypass:
 * publicação em produção é outro procedimento. PUBLISHED é imutável — rodar
 * de novo com o mesmo código devolve ALREADY_PUBLISHED; código diferente para
 * a mesma versão é conflito (exit 1), nunca sobrescrita.
 */
import { PrismaClient } from "@prisma/client";
import {
  publishTrabalhistaBundle,
  runPublishCli,
} from "../src/lib/workflow/publication";
import { assertLocalDevDatabaseUrl } from "./local-dev-guard";

void runPublishCli({
  argv: process.argv.slice(2),
  // Lido DEPOIS dos imports: inclui o que o @prisma/client carregou do .env.
  env: process.env,
  assertLocalDatabase: (env) =>
    assertLocalDevDatabaseUrl(env, "workflow-publish"),
  // Conecta na MESMA URL validada — nunca em outra lida depois.
  connect: (url) => {
    const prisma = new PrismaClient({ datasources: { db: { url } } });
    return { db: prisma, disconnect: () => prisma.$disconnect() };
  },
  publish: publishTrabalhistaBundle,
  log: (line) => console.log(line),
  error: (line) => console.error(line),
}).then((code) => process.exit(code));
