import { execFile } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  LocalDevGuardError,
  assertLocalDevDatabaseUrl,
} from "../../../../prisma/local-dev-guard";
import {
  PublishArgsError,
  formatPublishError,
  formatPublishResult,
  parsePublishArgs,
  runPublishCli,
  type PublishCliDeps,
} from "./cli";
import { WorkflowPublishError } from "./errors";
import type { PublishBundleResult } from "./publish";

/**
 * Script `workflow:publish:trabalhista`: trava de ambiente (a mesma de
 * local-dev-tenant, com prefixo próprio), confirmação obrigatória do banco
 * alvo (`--database`), argumentos e saída. Nenhum teste daqui toca banco:
 * a orquestração recebe conexão/publisher falsos, e o script real só roda
 * apontando para uma porta local sem servidor.
 */

const SECRET = "s3nh4Secreta9";
const url = (database: string, host = "localhost:5433") =>
  `postgresql://karine:${SECRET}@${host}/${database}?schema=public`;

const guard = (env: { NODE_ENV?: string; DATABASE_URL?: string }) => () =>
  assertLocalDevDatabaseUrl(env, "workflow-publish");

const RESULT: PublishBundleResult = {
  status: "PUBLISHED",
  bundle: "trabalhista",
  version: 1,
  publishedFrom: "EMPTY",
  definitions: [
    {
      id: 11,
      key: "trabalhista",
      version: 1,
      engineVersion: 1,
      checksum: "sha256:abc",
      status: "PUBLISHED",
      publishedAt: new Date("2026-09-29T12:00:00.000Z"),
      publishedById: null,
    },
  ],
};

/** runPublishCli com a trava REAL e conexão/publisher falsos que registram
 * se foram chamados. */
async function cli(
  env: PublishCliDeps["env"],
  argv: string[],
  publish: PublishCliDeps["publish"] = async () => RESULT,
) {
  const calls = {
    connect: [] as string[],
    disconnect: 0,
    publish: [] as unknown[],
  };
  const out: string[] = [];
  const err: string[] = [];
  const code = await runPublishCli({
    argv,
    env,
    assertLocalDatabase: (e) =>
      assertLocalDevDatabaseUrl(e, "workflow-publish"),
    connect: (target) => {
      calls.connect.push(target);
      return {
        db: {} as never,
        disconnect: async () => {
          calls.disconnect++;
        },
      };
    },
    publish: async (db, options) => {
      calls.publish.push(options);
      return publish(db, options);
    },
    log: (line) => out.push(line),
    error: (line) => err.push(line),
  });
  return { code, out, err, text: [...out, ...err].join("\n"), calls };
}

describe("trava de ambiente do publisher", () => {
  it("aceita banco local *_dev e *_test e devolve a URL validada", () => {
    const dev = "postgresql://karine:x@localhost:5433/karine_dev?schema=public";
    expect(guard({ NODE_ENV: "development", DATABASE_URL: dev })()).toBe(dev);
    expect(
      guard({
        DATABASE_URL: "postgresql://k:x@127.0.0.1:5433/karine_pub_test",
      }),
    ).not.toThrow();
  });

  it.each([
    [
      "NODE_ENV=production",
      {
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://k:x@localhost:5433/karine_dev",
      },
      /NODE_ENV=production/,
    ],
    [
      "host remoto",
      { DATABASE_URL: "postgresql://k:x@db.exemplo.com.br:5432/karine_dev" },
      /não é um host local/,
    ],
    [
      "serviço `postgres` do compose de produção",
      { DATABASE_URL: "postgresql://k:x@postgres:5432/karine_dev" },
      /não é um host local/,
    ],
    [
      "banco sem _dev/_test (túnel para produção)",
      { DATABASE_URL: "postgresql://k:x@localhost:5432/karine" },
      /não parece de desenvolvimento/,
    ],
    ["URL ausente", {}, /ausente ou inválida/],
    ["URL inválida", { DATABASE_URL: "nao-e-url" }, /ausente ou inválida/],
    [
      "outro banco de dados",
      { DATABASE_URL: "mysql://k:x@localhost:3306/karine_dev" },
      /não é PostgreSQL/,
    ],
  ])("recusa %s, com o prefixo do publisher", (_label, env, reason) => {
    expect(guard(env)).toThrow(LocalDevGuardError);
    expect(guard(env)).toThrow(reason);
    expect(guard(env)).toThrow(/^\[workflow-publish\] Recusado:/);
  });
});

describe("parsePublishArgs — --database obrigatório, sem bypass", () => {
  it("--database=<nome> é obrigatório; --actor-id=<n> é opcional", () => {
    expect(parsePublishArgs(["--database=karine_dev"])).toEqual({
      database: "karine_dev",
      actorId: null,
    });
    expect(
      parsePublishArgs(["--actor-id=7", "--database=karine_workflow_test"]),
    ).toEqual({ database: "karine_workflow_test", actorId: 7 });
  });

  it("sem --database ⇒ recusa (não há valor padrão)", () => {
    expect(() => parsePublishArgs([])).toThrow(
      /--database=<nome> é obrigatório/,
    );
    expect(() => parsePublishArgs(["--actor-id=7"])).toThrow(PublishArgsError);
  });

  it.each([
    ["--force"],
    ["--skip-safety"],
    ["--allow-production"],
    ["--database"],
    ["--database="],
    ["--database=karine_dev", "--database=karine_dev"],
    ["--database=karine_dev", "--force"],
    ["--database=karine_dev", "--actor-id=0"],
    ["--database=karine_dev", "--actor-id=abc"],
    ["--database=karine_dev", "--actor-id"],
    ["--database=karine_dev", "--actor-id=1", "--actor-id=2"],
  ])("recusa %s", (...argv) => {
    expect(() => parsePublishArgs(argv)).toThrow(PublishArgsError);
  });
});

describe("runPublishCli — confirmação do banco ANTES de conectar", () => {
  it("1. sem --database ⇒ exit 1, nada conecta", async () => {
    const run = await cli({ DATABASE_URL: url("karine_workflow_test") }, []);
    expect(run.code).toBe(1);
    expect(run.err[0]).toMatch(/--database=<nome> é obrigatório/);
    expect(run.calls.connect).toEqual([]);
    expect(run.calls.publish).toEqual([]);
  });

  it("2. DATABASE_URL → karine_dev + --database=karine_workflow_test ⇒ exit 1 antes de publicar", async () => {
    const run = await cli({ DATABASE_URL: url("karine_dev") }, [
      "--database=karine_workflow_test",
    ]);
    expect(run.code).toBe(1);
    expect(run.err[0]).toMatch(
      /Banco confirmado não corresponde ao DATABASE_URL/,
    );
    expect(run.err[0]).toContain('"karine_dev"');
    expect(run.calls.connect).toEqual([]);
    expect(run.calls.publish).toEqual([]);
  });

  it("3. DATABASE_URL → karine_workflow_test + --database=karine_workflow_test ⇒ permitido", async () => {
    const run = await cli({ DATABASE_URL: url("karine_workflow_test") }, [
      "--database=karine_workflow_test",
      "--actor-id=3",
    ]);
    expect(run.code).toBe(0);
    expect(run.calls.connect).toEqual([url("karine_workflow_test")]);
    expect(run.calls.publish).toEqual([{ actorId: 3 }]);
    expect(run.calls.disconnect).toBe(1);
    expect(run.out).toEqual(formatPublishResult(RESULT));
  });

  it("4. DATABASE_URL → karine_dev + --database=karine_dev ⇒ passa a validação (conexão falsa)", async () => {
    const run = await cli({ DATABASE_URL: url("karine_dev") }, [
      "--database=karine_dev",
    ]);
    expect(run.code).toBe(0);
    expect(run.calls.connect).toEqual([url("karine_dev")]);
  });

  it("confirmação é exata (maiúsculas contam)", async () => {
    const run = await cli({ DATABASE_URL: url("karine_dev") }, [
      "--database=KARINE_DEV",
    ]);
    expect(run.code).toBe(1);
    expect(run.calls.connect).toEqual([]);
  });

  it("5. host remoto continua recusado mesmo com --database correto", async () => {
    const run = await cli(
      { DATABASE_URL: url("karine_dev", "db.exemplo.com.br:5432") },
      ["--database=karine_dev"],
    );
    expect(run.code).toBe(1);
    expect(run.err[0]).toMatch(/não é um host local/);
    expect(run.calls.connect).toEqual([]);
  });

  it("6. NODE_ENV=production continua recusado mesmo com --database correto", async () => {
    const run = await cli(
      { NODE_ENV: "production", DATABASE_URL: url("karine_dev") },
      ["--database=karine_dev"],
    );
    expect(run.code).toBe(1);
    expect(run.err[0]).toMatch(/NODE_ENV=production/);
    expect(run.calls.connect).toEqual([]);
  });

  it("7. --force continua recusado (mesmo com --database correto)", async () => {
    const run = await cli({ DATABASE_URL: url("karine_dev") }, [
      "--database=karine_dev",
      "--force",
    ]);
    expect(run.code).toBe(1);
    expect(run.err[0]).toMatch(/Argumento não aceito: "--force"/);
    expect(run.calls.connect).toEqual([]);
  });

  it("8. a senha nunca aparece — nem em erro de terceiros que ecoe a URL", async () => {
    const runs = await Promise.all([
      cli({ DATABASE_URL: url("karine_dev") }, []),
      cli({ DATABASE_URL: url("karine_dev") }, ["--database=outro_test"]),
      cli({ DATABASE_URL: url("karine", "localhost:5432") }, [
        "--database=karine",
      ]),
      cli({ DATABASE_URL: url("karine_dev", "db.exemplo.com.br:5432") }, [
        "--database=karine_dev",
      ]),
      cli({ DATABASE_URL: url("karine_dev") }, ["--database=karine_dev"]),
      // Falha na publicação cuja mensagem traz a URL inteira.
      cli({ DATABASE_URL: url("karine_dev") }, ["--database=karine_dev"], () =>
        Promise.reject(new Error(`falha ao conectar em ${url("karine_dev")}`)),
      ),
      // Senha com caractere codificado (%40 = "@"): nenhuma das formas sai.
      cli(
        {
          DATABASE_URL:
            "postgresql://karine:p%40ssW0rd@localhost:5433/karine_dev",
        },
        ["--database=karine_dev"],
        () =>
          Promise.reject(
            new Error("senha p@ssW0rd / p%40ssW0rd na mensagem de erro"),
          ),
      ),
    ]);
    for (const run of runs) {
      expect(run.text).not.toContain(SECRET);
      expect(run.text).not.toContain("p@ssW0rd");
      expect(run.text).not.toContain("p%40ssW0rd");
    }
    expect(runs[5].code).toBe(1);
    expect(runs[5].calls.disconnect).toBe(1);
    expect(runs[5].text).toContain("postgresql://karine:***@localhost:5433");
  });
});

/**
 * Regressão do incidente da Rodada 3D: a intenção era publicar num banco
 * descartável de teste, mas o processo rodou sem DATABASE_URL explícito — o
 * Prisma leu o `.env` e o alvo EFETIVO virou karine_dev. A trava de ambiente
 * aceitou (karine_dev é local e termina em _dev), e o bundle v1 foi
 * publicado no banco errado. `--database` existe para que a intenção do
 * operador seja comparada com o alvo efetivo ANTES de qualquer conexão.
 */
describe("regressão do incidente: intenção karine_workflow_test, alvo efetivo karine_dev", () => {
  it("aborta antes do publisher (nem conecta)", async () => {
    const run = await cli(
      // O que o .env teria fornecido sem o operador perceber.
      { NODE_ENV: "development", DATABASE_URL: url("karine_dev") },
      ["--database=karine_workflow_test"],
    );

    expect(run.code).toBe(1);
    expect(run.err[0]).toMatch(
      /Banco confirmado não corresponde ao DATABASE_URL/,
    );
    expect(run.calls.connect).toEqual([]);
    expect(run.calls.publish).toEqual([]);
    expect(run.text).not.toContain(SECRET);
  });
});

describe("saída do script", () => {
  it("resultado: status, versão e cada definition com id/checksum", () => {
    expect(formatPublishResult(RESULT)).toEqual([
      '✅ Bundle "trabalhista" v1: PUBLISHED (a partir de EMPTY)',
      "   #11 trabalhista v1 PUBLISHED engine=1 sha256:abc publishedAt=2026-09-29T12:00:00.000Z publishedById=null",
    ]);
    expect(
      formatPublishResult({
        ...RESULT,
        status: "ALREADY_PUBLISHED",
        publishedFrom: null,
      })[0],
    ).toContain("ALREADY_PUBLISHED — nada foi escrito");
  });

  it("erro de publicação: código, mensagem e detalhes", () => {
    const lines = formatPublishError(
      new WorkflowPublishError("BUNDLE_RETIRED", "retirado", {
        retired: ["pericia"],
      }),
    );
    expect(lines[0]).toBe("❌ BUNDLE_RETIRED: retirado");
    expect(lines[1]).toContain('"pericia"');
    expect(formatPublishError(new Error("x"))).toEqual(["❌ x"]);
  });
});

/**
 * O script REAL (prisma/publish-workflow-trabalhista.ts) num processo filho.
 * DATABASE_URL sempre explícito e apontando para 127.0.0.1:1 — porta sem
 * servidor: mesmo que a validação falhasse, não haveria banco para tocar.
 */
const ROOT = join(__dirname, "../../../..");
const TSX = join(ROOT, "node_modules/tsx/dist/cli.mjs");
const SCRIPT = join(ROOT, "prisma/publish-workflow-trabalhista.ts");
const DEAD = (database: string) => url(database, "127.0.0.1:1");

function runScript(databaseUrl: string, args: string[]) {
  return new Promise<{ code: number; output: string }>((resolve) => {
    execFile(
      process.execPath,
      [TSX, SCRIPT, ...args],
      {
        cwd: ROOT,
        env: {
          ...process.env,
          NODE_ENV: "development",
          DATABASE_URL: databaseUrl,
        },
        timeout: 60_000,
      },
      (error, stdout, stderr) =>
        resolve({
          code: error ? Number(error.code ?? 1) : 0,
          output: `${stdout}\n${stderr}`,
        }),
    );
  });
}

describe("script real (processo filho)", { timeout: 90_000 }, () => {
  it("regressão do incidente: karine_dev efetivo + --database=karine_workflow_test ⇒ exit 1 sem tentar conectar", async () => {
    const run = await runScript(DEAD("karine_dev"), [
      "--database=karine_workflow_test",
    ]);
    expect(run.code).toBe(1);
    expect(run.output).toMatch(
      /Banco confirmado não corresponde ao DATABASE_URL/,
    );
    expect(run.output).not.toMatch(/Can't reach|P1001/);
    expect(run.output).not.toContain(SECRET);
  });

  it("sem --database ⇒ exit 1", async () => {
    const run = await runScript(DEAD("karine_workflow_test"), []);
    expect(run.code).toBe(1);
    expect(run.output).toMatch(/--database=<nome> é obrigatório/);
  });

  it("confirmação correta passa a validação e só então tenta conectar (na URL validada) — sem vazar a senha", async () => {
    const run = await runScript(DEAD("karine_workflow_test"), [
      "--database=karine_workflow_test",
    ]);
    expect(run.code).toBe(1);
    expect(run.output).not.toMatch(/Recusado|não corresponde|Argumento/);
    expect(run.output).toMatch(/127\.0\.0\.1:1/);
    expect(run.output).not.toContain(SECRET);
  });
});
