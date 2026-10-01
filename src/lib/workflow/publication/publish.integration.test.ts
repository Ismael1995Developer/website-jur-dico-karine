/**
 * Publicação do bundle Trabalhista v1 contra PostgreSQL REAL (banco
 * descartável já migrado: WORKFLOW_DB_TEST_URL, ver runtime/test-support.ts).
 *
 * - Cenários com as keys REAIS (trabalhista, pericia, recurso, audiencia)
 *   rodam em `inRollback`: o publisher compõe a transação do teste, que é
 *   sempre desfeita — o bundle real nunca fica no banco de teste (PUBLISHED
 *   não se apaga, e a suíte da 3C cria essas mesmas keys).
 * - Atomicidade com COMMIT real e corrida entre publishers usam uma cópia do
 *   bundle com keys únicas por execução (`pubrace1a2b3c4d-trabalhista`...):
 *   mesmo conteúdo, mesma validação. As linhas vencedoras das corridas ficam
 *   no banco descartável (imutáveis por design) — 8 por execução, com keys
 *   que nada mais usa.
 */
import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { computeDefinitionChecksum } from "../definition/versioning";
import { compileStoredDefinition } from "../runtime/definitions";
import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  inRollback,
  isLocalDb,
} from "../runtime/test-support";
import type { Tx } from "../runtime/types";
import {
  TRABALHISTA_BUNDLE,
  TRABALHISTA_CATALOGS,
  validateWorkflowBundle,
} from "../templates/trabalhista";
import { WorkflowPublishError } from "./errors";
import {
  prepareBundlePublication,
  type BundlePublication,
  type ExpectedDefinition,
} from "./plan";
import { publishWorkflowBundle, type PublishBundleResult } from "./publish";
import {
  TRABALHISTA_PUBLICATION,
  publishTrabalhistaBundle,
} from "./trabalhista";

const NOW = new Date("2026-09-29T12:00:00.000Z");
const LATER = new Date("2026-09-30T12:00:00.000Z");
const EXPECTED = prepareBundlePublication(TRABALHISTA_PUBLICATION);
const KEYS = EXPECTED.map((exp) => exp.key);
const expectedOf = (key: string) => EXPECTED.find((exp) => exp.key === key)!;

type Db = Tx | PrismaClient;
type Status = "DRAFT" | "PUBLISHED" | "RETIRED";

const rowsOf = (db: Db, keys: readonly string[] = KEYS) =>
  db.workflowDefinition.findMany({
    where: { version: 1, key: { in: [...keys] } },
    orderBy: { id: "asc" },
  });

/** Endereço físico de cada linha: qualquer UPDATE gera nova versão (ctid
 * novo); trava de linha não. */
const ctids = (tx: Tx, keys: readonly string[] = KEYS) =>
  tx.$queryRaw<{ id: number; ctid: string }[]>`
    SELECT "id", ctid::text AS ctid FROM "WorkflowDefinition"
    WHERE "version" = 1 AND "key" IN (${Prisma.join([...keys])})
    ORDER BY "id"`;

/** INSERT/UPDATE/DELETE em WorkflowDefinition NESTA transação. */
async function writesInTx(tx: Tx) {
  const [row] = await tx.$queryRaw<{ ins: number; upd: number; del: number }[]>`
    SELECT n_tup_ins::int AS ins, n_tup_upd::int AS upd, n_tup_del::int AS del
    FROM pg_stat_xact_user_tables WHERE relname = 'WorkflowDefinition'`;
  return row ?? { ins: 0, upd: 0, del: 0 };
}

/** Linha criada direto (sem publisher) — para montar estados pré-existentes. */
function seed(
  db: Db,
  exp: ExpectedDefinition,
  status: Status,
  overrides: { definition?: unknown; checksum?: string } = {},
) {
  const definition = overrides.definition ?? exp.definition;
  const published = status !== "DRAFT";
  return db.workflowDefinition.create({
    data: {
      key: exp.key,
      version: exp.version,
      area: exp.area,
      name: exp.name,
      engineVersion: exp.engineVersion,
      status,
      definition: definition as Prisma.InputJsonValue,
      checksum: published
        ? (overrides.checksum ?? computeDefinitionChecksum(definition))
        : null,
      publishedAt: published ? NOW : null,
    },
  });
}

/** Cópia do JSON com o label do primeiro nó alterado. */
function edited(exp: ExpectedDefinition): unknown {
  const json = structuredClone(exp.definition) as {
    nodes: { label: string }[];
  };
  json.nodes[0].label += " (alterado)";
  return json;
}

async function publishError(
  promise: Promise<unknown>,
): Promise<WorkflowPublishError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(WorkflowPublishError);
  return error as WorkflowPublishError;
}

/** O bundle Trabalhista v1 com keys únicas (`<tag><hex>-<key>`), inclusive
 * nas referências de subfluxo — mesmo conteúdo, mesma validação. */
function uniquePublication(tag: string): BundlePublication {
  const prefix = `${tag}${randomUUID().slice(0, 8)}-`;
  const keys = new Set(TRABALHISTA_BUNDLE.definitions.map((def) => def.key));
  const rename = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(rename)
      : value !== null && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value).map(([field, child]) => [
              field,
              field === "definitionKey" &&
              typeof child === "string" &&
              keys.has(child)
                ? prefix + child
                : rename(child),
            ]),
          )
        : value;
  return {
    bundle: {
      ...TRABALHISTA_BUNDLE,
      rootKey: prefix + TRABALHISTA_BUNDLE.rootKey,
      definitions: TRABALHISTA_BUNDLE.definitions.map((def) => ({
        ...def,
        key: prefix + def.key,
        definition: rename(def.definition),
      })),
    },
    validate: (bundle) => validateWorkflowBundle(bundle, TRABALHISTA_CATALOGS),
    rows: Object.fromEntries(
      Object.entries(TRABALHISTA_PUBLICATION.rows).map(([key, row]) => [
        prefix + key,
        row,
      ]),
    ),
  };
}

const keysOf = (publication: BundlePublication) =>
  publication.bundle.definitions.map((def) => def.key);

class Release extends Error {}

/** Transação que faz `setup` e fica ABERTA até `release()` (depois desfaz).
 * `pid` = backend dela, para esperar exatamente quem ela bloqueia. */
async function holdTransaction(
  prisma: PrismaClient,
  setup: (tx: Tx) => Promise<unknown>,
) {
  let ready!: (pid: number) => void;
  let release!: () => void;
  const isReady = new Promise<number>((resolve) => (ready = resolve));
  const released = new Promise<void>((resolve) => (release = resolve));
  const done = prisma
    .$transaction(
      async (tx) => {
        await setup(tx);
        const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`
          SELECT pg_backend_pid() AS pid`;
        ready(pid);
        await released;
        throw new Release();
      },
      { timeout: 60_000, maxWait: 20_000 },
    )
    .catch((error: unknown) => {
      if (!(error instanceof Release)) throw error;
    });
  const pid = await Promise.race([
    isReady,
    done.then((): never => {
      throw new Error("transação de bloqueio terminou antes da hora");
    }),
  ]);
  return {
    pid,
    release: async () => {
      release();
      await done;
    },
  };
}

/** Espera `count` sessões bloqueadas pela transação `blocker`, paradas num
 * comando que contém `fragment`. Outras suítes em paralelo no mesmo banco
 * também esperam locks — só contam as que esta transação segura, direta ou
 * indiretamente (na trava de linha, o 2º da fila espera o tuple lock do
 * 1º, não a transação que segura a linha). */
async function waitForLockWaiters(
  prisma: PrismaClient,
  count: number,
  blocker: number,
  fragment: string,
) {
  const deadline = Date.now() + 20_000;
  for (;;) {
    const [{ n }] = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_stat_activity a
      WHERE a.datname = current_database()
        AND a.query LIKE ${`%${fragment}%`}
        AND (
          ${blocker}::int = ANY(pg_blocking_pids(a.pid))
          OR EXISTS (
            SELECT 1 FROM unnest(pg_blocking_pids(a.pid)) AS b(pid)
            WHERE ${blocker}::int = ANY(pg_blocking_pids(b.pid))
          )
        )`;
    if (n >= count) return;
    if (Date.now() > deadline) {
      throw new Error(`esperava ${count} sessões em espera; há ${n}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

function byStatus(results: PublishBundleResult[]) {
  const winner = results.find((r) => r.status === "PUBLISHED")!;
  const loser = results.find((r) => r.status === "ALREADY_PUBLISHED")!;
  return { winner, loser };
}

describe.skipIf(!isLocalDb)(
  "publisher — bundle Trabalhista v1 (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    it("banco sem o bundle ⇒ as quatro PUBLISHED (INSERT DRAFT → UPDATE PUBLISHED) com checksum oficial", async () => {
      await inRollback(prisma, async (tx) => {
        expect(await rowsOf(tx)).toEqual([]);
        const before = await writesInTx(tx);

        const result = await publishTrabalhistaBundle(tx, { now: NOW });

        expect(result).toMatchObject({
          status: "PUBLISHED",
          bundle: "trabalhista",
          version: 1,
          publishedFrom: "EMPTY",
        });
        // Lifecycle real: 4 INSERT (DRAFT) + 4 UPDATE (→ PUBLISHED).
        const after = await writesInTx(tx);
        expect({
          ins: after.ins - before.ins,
          upd: after.upd - before.upd,
          del: after.del - before.del,
        }).toEqual({ ins: 4, upd: 4, del: 0 });

        const rows = await rowsOf(tx);
        expect(rows).toHaveLength(4);
        expect(result.definitions.map((def) => def.key)).toEqual(KEYS);
        for (const exp of EXPECTED) {
          const row = rows.find((r) => r.key === exp.key)!;
          expect(row).toMatchObject({
            version: 1,
            engineVersion: 1,
            status: "PUBLISHED",
            area: exp.area,
            name: exp.name,
            checksum: exp.checksum,
            publishedAt: NOW,
            publishedById: null,
          });
          expect(row.definition).toEqual(exp.definition);
          // O JSON como gravado (JSONB) reproduz o checksum oficial…
          expect(computeDefinitionChecksum(row.definition)).toBe(exp.checksum);
          // …e o runtime aceita a linha pela mesma porta de sempre.
          expect(() => compileStoredDefinition(row)).not.toThrow();
          expect(result.definitions.find((d) => d.key === exp.key)).toEqual({
            id: row.id,
            key: exp.key,
            version: 1,
            engineVersion: 1,
            checksum: exp.checksum,
            status: "PUBLISHED",
            publishedAt: NOW,
            publishedById: null,
          });
        }
      });
    });

    it("rerun ⇒ ALREADY_PUBLISHED, mesmos IDs, nenhuma escrita", async () => {
      await inRollback(prisma, async (tx) => {
        const first = await publishTrabalhistaBundle(tx, { now: NOW });
        const rows = await rowsOf(tx);
        const physical = await ctids(tx);
        const writes = await writesInTx(tx);

        const again = await publishTrabalhistaBundle(tx, { now: LATER });

        expect(again).toEqual({
          ...first,
          status: "ALREADY_PUBLISHED",
          publishedFrom: null,
        });
        expect(await rowsOf(tx)).toEqual(rows);
        expect(await ctids(tx)).toEqual(physical);
        expect(await writesInTx(tx)).toEqual(writes);
      });
    });

    it("só uma definition existe ⇒ BUNDLE_PARTIAL_STATE, nenhuma outra é criada", async () => {
      await inRollback(prisma, async (tx) => {
        await seed(tx, expectedOf("trabalhista"), "PUBLISHED");

        const error = await publishError(
          publishTrabalhistaBundle(tx, { now: NOW }),
        );

        expect(error.code).toBe("BUNDLE_PARTIAL_STATE");
        expect(error.details).toMatchObject({
          missing: ["pericia", "recurso", "audiencia"],
        });
        expect((await rowsOf(tx)).map((row) => row.key)).toEqual([
          "trabalhista",
        ]);
      });
    });

    it("2 PUBLISHED + 2 DRAFT ⇒ BUNDLE_PARTIAL_STATE, nada é alterado", async () => {
      await inRollback(prisma, async (tx) => {
        for (const [i, exp] of EXPECTED.entries()) {
          await seed(tx, exp, i < 2 ? "PUBLISHED" : "DRAFT");
        }
        const physical = await ctids(tx);

        const error = await publishError(
          publishTrabalhistaBundle(tx, { now: NOW }),
        );

        expect(error.code).toBe("BUNDLE_PARTIAL_STATE");
        expect(await ctids(tx)).toEqual(physical);
        expect((await rowsOf(tx)).map((row) => row.status)).toEqual([
          "PUBLISHED",
          "PUBLISHED",
          "DRAFT",
          "DRAFT",
        ]);
      });
    });

    it("quatro DRAFT idênticas ⇒ as quatro PUBLISHED juntas, mesmos IDs", async () => {
      await inRollback(prisma, async (tx) => {
        const drafts = [];
        for (const exp of EXPECTED) drafts.push(await seed(tx, exp, "DRAFT"));
        const writes = await writesInTx(tx);

        const result = await publishTrabalhistaBundle(tx, { now: NOW });

        expect(result).toMatchObject({
          status: "PUBLISHED",
          publishedFrom: "DRAFT",
        });
        expect(result.definitions.map((def) => def.id)).toEqual(
          drafts.map((row) => row.id),
        );
        const after = await writesInTx(tx);
        expect(after.ins - writes.ins).toBe(0);
        expect(after.upd - writes.upd).toBe(4);
        for (const row of await rowsOf(tx)) {
          expect(row).toMatchObject({
            status: "PUBLISHED",
            checksum: expectedOf(row.key).checksum,
            publishedAt: NOW,
          });
          expect(() => compileStoredDefinition(row)).not.toThrow();
        }
      });
    });

    it("quatro DRAFT com uma divergente ⇒ BUNDLE_VERSION_CONFLICT, nenhuma publicada", async () => {
      await inRollback(prisma, async (tx) => {
        const audiencia = expectedOf("audiencia");
        for (const exp of EXPECTED) {
          await seed(
            tx,
            exp,
            "DRAFT",
            exp === audiencia ? { definition: edited(exp) } : {},
          );
        }
        const physical = await ctids(tx);

        const error = await publishError(
          publishTrabalhistaBundle(tx, { now: NOW }),
        );

        expect(error.code).toBe("BUNDLE_VERSION_CONFLICT");
        expect(error.details?.divergences).toEqual([
          expect.objectContaining({
            key: "audiencia",
            status: "DRAFT",
            fields: ["definition"],
          }),
        ]);
        expect(await ctids(tx)).toEqual(physical);
        const rows = await rowsOf(tx);
        expect(rows.every((row) => row.status === "DRAFT")).toBe(true);
        expect(rows.every((row) => row.checksum === null)).toBe(true);
        expect(rows.find((row) => row.key === "audiencia")!.definition).toEqual(
          edited(audiencia),
        );
      });
    });

    it("código mudou para a mesma key/version já PUBLISHED ⇒ BUNDLE_VERSION_CONFLICT, nada sobrescrito", async () => {
      await inRollback(prisma, async (tx) => {
        await publishTrabalhistaBundle(tx, { now: NOW });
        const rows = await rowsOf(tx);
        const physical = await ctids(tx);
        const changed: BundlePublication = {
          ...TRABALHISTA_PUBLICATION,
          bundle: {
            ...TRABALHISTA_BUNDLE,
            definitions: TRABALHISTA_BUNDLE.definitions.map((def) =>
              def.key === "recurso"
                ? { ...def, definition: edited(expectedOf("recurso")) }
                : def,
            ),
          },
        };

        const error = await publishError(
          publishWorkflowBundle(tx, changed, { now: LATER }),
        );

        expect(error.code).toBe("BUNDLE_VERSION_CONFLICT");
        expect(error.details?.divergences).toEqual([
          expect.objectContaining({
            key: "recurso",
            status: "PUBLISHED",
            fields: ["definition", "checksum"],
          }),
        ]);
        expect(await rowsOf(tx)).toEqual(rows);
        expect(await ctids(tx)).toEqual(physical);
      });
    });

    it("PUBLISHED com checksum gravado divergente ⇒ BUNDLE_VERSION_CONFLICT", async () => {
      await inRollback(prisma, async (tx) => {
        for (const exp of EXPECTED) {
          await seed(
            tx,
            exp,
            "PUBLISHED",
            exp.key === "pericia"
              ? { checksum: `sha256:${"0".repeat(64)}` }
              : {},
          );
        }

        const error = await publishError(
          publishTrabalhistaBundle(tx, { now: NOW }),
        );

        expect(error.code).toBe("BUNDLE_VERSION_CONFLICT");
        expect(error.details?.divergences).toEqual([
          expect.objectContaining({ key: "pericia", fields: ["checksum"] }),
        ]);
      });
    });

    it("uma RETIRED ⇒ BUNDLE_RETIRED, nada é reativado nem escrito", async () => {
      await inRollback(prisma, async (tx) => {
        for (const exp of EXPECTED) {
          await seed(tx, exp, exp.key === "pericia" ? "RETIRED" : "PUBLISHED");
        }
        const rows = await rowsOf(tx);
        const physical = await ctids(tx);

        const error = await publishError(
          publishTrabalhistaBundle(tx, { now: LATER }),
        );

        expect(error.code).toBe("BUNDLE_RETIRED");
        expect(error.details).toMatchObject({ retired: ["pericia"] });
        expect(await rowsOf(tx)).toEqual(rows);
        expect(await ctids(tx)).toEqual(physical);
      });
    });

    it("actorId válido ⇒ publishedById gravado nas quatro", async () => {
      await inRollback(prisma, async (tx) => {
        const user = await tx.user.create({
          data: {
            name: "Publicador WF 3D",
            email: `publicador-${randomUUID()}@teste.local`,
            passwordHash: "x",
          },
        });

        const result = await publishTrabalhistaBundle(tx, {
          now: NOW,
          actorId: user.id,
        });

        expect(result.definitions.map((def) => def.publishedById)).toEqual([
          user.id,
          user.id,
          user.id,
          user.id,
        ]);
        for (const row of await rowsOf(tx)) {
          expect(row.publishedById).toBe(user.id);
        }
      });
    });

    it("actorId inexistente ou inválido ⇒ BUNDLE_ACTOR_INVALID, nada criado", async () => {
      await inRollback(prisma, async (tx) => {
        const { _max } = await tx.user.aggregate({ _max: { id: true } });
        const missing = (_max.id ?? 0) + 1000;

        for (const actorId of [missing, 0, -1, 1.5]) {
          const error = await publishError(
            publishTrabalhistaBundle(tx, { now: NOW, actorId }),
          );
          expect(error.code).toBe("BUNDLE_ACTOR_INVALID");
        }
        expect(await rowsOf(tx)).toEqual([]);
      });
    });

    it.each([
      [
        "alterar a definition (sincronizar código)",
        (tx: Tx, id: number) =>
          tx.workflowDefinition.update({
            where: { id },
            data: { definition: edited(expectedOf("trabalhista")) as object },
          }),
        /imutável/,
      ],
      [
        "voltar a DRAFT",
        (tx: Tx, id: number) =>
          tx.workflowDefinition.update({
            where: { id },
            data: { status: "DRAFT" },
          }),
        /imutável/,
      ],
      [
        "apagar",
        (tx: Tx, id: number) => tx.workflowDefinition.delete({ where: { id } }),
        /não pode ser apagada/,
      ],
    ])(
      "trigger de imutabilidade continua valendo após publicar: %s",
      async (_label, mutate, reason) => {
        await inRollback(prisma, async (tx) => {
          const { definitions } = await publishTrabalhistaBundle(tx, {
            now: NOW,
          });
          // Último comando da transação (erro de trigger a aborta).
          await expect(mutate(tx, definitions[0].id)).rejects.toThrow(reason);
        });
      },
    );

    it("falha proposital na quarta publicação ⇒ rollback das quatro (COMMIT real)", async () => {
      const publication = uniquePublication("pubfail");
      let updates = 0;
      const failing = prisma.$extends({
        query: {
          workflowDefinition: {
            async updateMany({ args, query }) {
              if (++updates === 4) {
                throw new Error("falha proposital na quarta publicação");
              }
              return query(args);
            },
          },
        },
      });

      await expect(
        publishWorkflowBundle(failing as unknown as PrismaClient, publication, {
          now: NOW,
        }),
      ).rejects.toThrow(/falha proposital/);

      expect(updates).toBe(4);
      expect(await rowsOf(prisma, keysOf(publication))).toEqual([]);
    });

    it("duas publicações concorrentes no banco vazio ⇒ uma PUBLISHED, outra ALREADY_PUBLISHED, 4 linhas", async () => {
      const publication = uniquePublication("pubrace");
      const keys = keysOf(publication);
      const [root] = prepareBundlePublication(publication);

      // Uma transação segura a key da raiz sem commitar: os dois publishers
      // leem EMPTY e param no INSERT ... ON CONFLICT (índice único).
      const hold = await holdTransaction(prisma, (tx) =>
        seed(tx, root, "DRAFT"),
      );
      const race = Promise.all([
        publishWorkflowBundle(prisma, publication, { now: NOW }),
        publishWorkflowBundle(prisma, publication, { now: LATER }),
      ]);
      await waitForLockWaiters(
        prisma,
        2,
        hold.pid,
        '"WorkflowDefinition"%ON CONFLICT',
      );
      await hold.release();
      const results = await race;

      expect(results.map((r) => r.status).sort()).toEqual([
        "ALREADY_PUBLISHED",
        "PUBLISHED",
      ]);
      const { winner, loser } = byStatus(results);
      expect(winner.publishedFrom).toBe("EMPTY");
      expect(loser.definitions).toEqual(winner.definitions);
      const rows = await rowsOf(prisma, keys);
      expect(rows).toHaveLength(4);
      expect(rows.every((row) => row.status === "PUBLISHED")).toBe(true);

      // As linhas commitadas seguem protegidas pelo trigger.
      await expect(
        prisma.workflowDefinition.update({
          where: { id: rows[0].id },
          data: { name: "outro" },
        }),
      ).rejects.toThrow(/imutável/);
      await expect(
        prisma.workflowDefinition.delete({ where: { id: rows[0].id } }),
      ).rejects.toThrow(/não pode ser apagada/);
    });

    it("duas publicações concorrentes de quatro DRAFT ⇒ uma PUBLISHED, outra ALREADY_PUBLISHED", async () => {
      const publication = uniquePublication("pubdraft");
      const keys = keysOf(publication);
      try {
        const drafts = [];
        for (const exp of prepareBundlePublication(publication)) {
          drafts.push(await seed(prisma, exp, "DRAFT"));
        }

        // Uma transação trava as DRAFT: os dois publishers param na leitura
        // travada (FOR NO KEY UPDATE) e se serializam.
        const hold = await holdTransaction(
          prisma,
          (tx) => tx.$queryRaw`
            SELECT "id" FROM "WorkflowDefinition"
            WHERE "key" IN (${Prisma.join(keys)}) FOR NO KEY UPDATE`,
        );
        const race = Promise.all([
          publishWorkflowBundle(prisma, publication, { now: NOW }),
          publishWorkflowBundle(prisma, publication, { now: LATER }),
        ]);
        await waitForLockWaiters(
          prisma,
          2,
          hold.pid,
          '"WorkflowDefinition"%FOR NO KEY UPDATE',
        );
        await hold.release();
        const results = await race;

        expect(results.map((r) => r.status).sort()).toEqual([
          "ALREADY_PUBLISHED",
          "PUBLISHED",
        ]);
        const { winner, loser } = byStatus(results);
        expect(winner.publishedFrom).toBe("DRAFT");
        expect(winner.definitions.map((def) => def.id)).toEqual(
          drafts.map((row) => row.id),
        );
        expect(loser.definitions).toEqual(winner.definitions);
        expect(await rowsOf(prisma, keys)).toHaveLength(4);
      } finally {
        // Se algo falhou antes da publicação, DRAFT ainda pode ser apagada.
        await prisma.workflowDefinition.deleteMany({
          where: { key: { in: keys }, status: "DRAFT" },
        });
      }
    });
  },
);
