/**
 * publishWorkflowBundle — publica um bundle versionado de definitions como
 * UNIDADE ATÔMICA e idempotente (Rodada 3D). Não depende de CLI: o script
 * local, testes e uma futura publicação administrativa chamam este serviço.
 *
 * Ordem: (1–4) validar o bundle, compilar e calcular os checksums — sem
 * banco; (5) travar e ler as linhas existentes; (6) classificar; (7) só então
 * escrever, tudo numa transação:
 *
 * - EMPTY: INSERT das N como DRAFT → UPDATE de cada uma para PUBLISHED
 *   (checksum, publishedAt, publishedById) — o lifecycle real, que o trigger
 *   WorkflowDefinition_immutable permite (DRAFT ainda é mutável);
 * - ALL_DRAFT idênticas ao código: o mesmo UPDATE → PUBLISHED;
 * - ALL_PUBLISHED idênticas: ALREADY_PUBLISHED, nenhuma escrita;
 * - conflito, parcial, RETIRED: erro explícito, nenhuma escrita.
 *
 * Concorrência (READ COMMITTED): as linhas existentes são travadas com
 * `FOR NO KEY UPDATE` em ordem de id antes da leitura — dois publishers se
 * serializam e o segundo lê o estado já commitado (não bloqueia o
 * `FOR KEY SHARE` das FKs de WorkflowInstance). No banco vazio não há linha
 * para travar: o INSERT usa ON CONFLICT DO NOTHING RETURNING (mesmo padrão
 * de start.ts). Se outro publisher commitou as mesmas keys enquanto este
 * INSERT esperava o índice único, nada é inserido (sem P2002, a transação
 * segue válida) e o estado é relido ⇒ ALREADY_PUBLISHED. O UNIQUE
 * [key, version] é a garantia final; nunca há catch de erro de unique numa
 * transação abortada.
 */
import { Prisma, type WorkflowDefinition } from "@prisma/client";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { compileStoredDefinition } from "../runtime/definitions";
import type { Tx } from "../runtime/types";
import { WorkflowPublishError } from "./errors";
import {
  bundleStateError,
  classifyBundleState,
  prepareBundlePublication,
  type BundlePublication,
  type BundleState,
  type ExpectedDefinition,
  type StoredDefinition,
} from "./plan";

/** Esperas de trava fazem parte do protocolo (publisher concorrente). */
const PUBLISH_TRANSACTION = { maxWait: 10_000, timeout: 30_000 };

export interface PublishBundleOptions {
  /** User que publica (publishedById). Ausente ⇒ null (ambiente técnico). */
  actorId?: number | null;
  /** Relógio injetável; padrão: agora. */
  now?: Date;
}

export interface PublishedDefinitionSummary {
  id: number;
  key: string;
  version: number;
  engineVersion: number;
  checksum: string;
  status: "PUBLISHED";
  publishedAt: Date;
  publishedById: number | null;
}

export interface PublishBundleResult {
  status: "PUBLISHED" | "ALREADY_PUBLISHED";
  bundle: string;
  version: number;
  /** Só em PUBLISHED: banco sem o bundle (INSERT DRAFT → PUBLISHED) ou as
   * N DRAFT idênticas já existentes. */
  publishedFrom: "EMPTY" | "DRAFT" | null;
  /** Na ordem do bundle. */
  definitions: PublishedDefinitionSummary[];
}

function inconsistent(message: string, details?: Record<string, unknown>) {
  return new WorkflowPublishError(
    "BUNDLE_STATE_INCONSISTENT",
    message,
    details,
  );
}

function resolveActorId(actorId: number | null | undefined): number | null {
  if (actorId === undefined || actorId === null) return null;
  if (!Number.isSafeInteger(actorId) || actorId <= 0) {
    throw new WorkflowPublishError(
      "BUNDLE_ACTOR_INVALID",
      `actorId inválido (${String(actorId)}): esperado id de User (inteiro positivo).`,
      { actorId },
    );
  }
  return actorId;
}

/** O User precisa existir; FOR KEY SHARE o mantém até o commit (a FK de
 * publishedById não falha no meio da publicação). */
async function assertActorExists(tx: Tx, actorId: number): Promise<void> {
  const found = await tx.$queryRaw<{ id: number }[]>`
    SELECT "id" FROM "User" WHERE "id" = ${actorId} FOR KEY SHARE`;
  if (found.length === 0) {
    throw new WorkflowPublishError(
      "BUNDLE_ACTOR_INVALID",
      `actorId ${actorId} não corresponde a nenhum User.`,
      { actorId },
    );
  }
}

async function readBundleState(
  tx: Tx,
  expected: readonly ExpectedDefinition[],
): Promise<BundleState> {
  const keys = expected.map((exp) => exp.key);
  const version = expected[0].version;
  await tx.$queryRaw`
    SELECT "id" FROM "WorkflowDefinition"
    WHERE "version" = ${version} AND "key" IN (${Prisma.join(keys)})
    ORDER BY "id"
    FOR NO KEY UPDATE`;
  const rows = await tx.workflowDefinition.findMany({
    where: { version, key: { in: keys } },
  });
  return classifyBundleState(expected, rows);
}

/** INSERT das N como DRAFT (checksum nulo: só nasce na publicação). */
async function insertDrafts(
  tx: Tx,
  expected: readonly ExpectedDefinition[],
): Promise<WorkflowDefinition[]> {
  return tx.workflowDefinition.createManyAndReturn({
    data: expected.map((exp) => ({
      key: exp.key,
      version: exp.version,
      area: exp.area,
      name: exp.name,
      engineVersion: exp.engineVersion,
      definition: exp.definition as Prisma.InputJsonValue,
      status: "DRAFT",
    })),
    skipDuplicates: true,
  });
}

function summarize(row: StoredDefinition): PublishedDefinitionSummary {
  if (row.status !== "PUBLISHED" || !row.checksum || !row.publishedAt) {
    throw inconsistent(
      `Definition "${row.key}" v${row.version} (#${row.id}) não está publicada por completo.`,
      { id: row.id, status: row.status },
    );
  }
  return {
    id: row.id,
    key: row.key,
    version: row.version,
    engineVersion: row.engineVersion,
    checksum: row.checksum,
    status: "PUBLISHED",
    publishedAt: row.publishedAt,
    publishedById: row.publishedById,
  };
}

/**
 * DRAFT → PUBLISHED de cada linha (na ordem do bundle). As linhas estão
 * travadas por esta transação; o `status: "DRAFT"` no WHERE é defesa extra.
 * Confere o resultado pela mesma porta do runtime (compileStoredDefinition:
 * engineVersion, grafo e checksum gravado × JSON gravado).
 */
async function publishDrafts(
  tx: Tx,
  expected: readonly ExpectedDefinition[],
  drafts: readonly StoredDefinition[],
  meta: { now: Date; actorId: number | null },
): Promise<StoredDefinition[]> {
  const byKey = new Map(drafts.map((row) => [row.key, row]));
  for (const exp of expected) {
    const draft = byKey.get(exp.key);
    if (!draft || draft.status !== "DRAFT") {
      throw inconsistent(`"${exp.key}" v${exp.version} não está em DRAFT.`, {
        key: exp.key,
      });
    }
    const { count } = await tx.workflowDefinition.updateMany({
      where: { id: draft.id, status: "DRAFT" },
      data: {
        status: "PUBLISHED",
        checksum: exp.checksum,
        publishedAt: meta.now,
        publishedById: meta.actorId,
      },
    });
    if (count !== 1) {
      throw inconsistent(
        `"${exp.key}" v${exp.version} (#${draft.id}) mudou durante a publicação.`,
        { id: draft.id },
      );
    }
  }

  const published = await tx.workflowDefinition.findMany({
    where: { id: { in: drafts.map((row) => row.id) } },
  });
  const state = classifyBundleState(expected, published);
  if (state.kind !== "ALL_PUBLISHED") {
    throw inconsistent("Bundle não ficou inteiro PUBLISHED após o UPDATE.", {
      state: state.kind,
    });
  }
  for (const row of published) compileStoredDefinition(row);
  return state.rows;
}

export async function publishWorkflowBundle(
  db: DbClient,
  publication: BundlePublication,
  options: PublishBundleOptions = {},
): Promise<PublishBundleResult> {
  // 1–4: nada chega ao banco sem bundle válido, compilado e com checksum.
  const expected = prepareBundlePublication(publication);
  const actorId = resolveActorId(options.actorId);
  const now = options.now ?? new Date();
  const { bundle } = publication;
  const result = (
    status: PublishBundleResult["status"],
    publishedFrom: PublishBundleResult["publishedFrom"],
    rows: readonly StoredDefinition[],
  ): PublishBundleResult => ({
    status,
    bundle: bundle.name,
    version: bundle.version,
    publishedFrom,
    definitions: rows.map(summarize),
  });

  const settle = async (tx: Tx, state: BundleState) => {
    switch (state.kind) {
      case "ALL_PUBLISHED":
        return result("ALREADY_PUBLISHED", null, state.rows);
      case "ALL_DRAFT":
        return result(
          "PUBLISHED",
          "DRAFT",
          await publishDrafts(tx, expected, state.rows, { now, actorId }),
        );
      case "EMPTY":
        throw inconsistent("settle() não trata banco vazio.");
      default:
        throw bundleStateError(bundle, state);
    }
  };

  return runInTransaction(
    db,
    async (tx) => {
      if (actorId !== null) await assertActorExists(tx, actorId);

      const state = await readBundleState(tx, expected);
      if (state.kind !== "EMPTY") return settle(tx, state);

      const inserted = await insertDrafts(tx, expected);
      if (inserted.length === expected.length) {
        return result(
          "PUBLISHED",
          "EMPTY",
          await publishDrafts(tx, expected, inserted, { now, actorId }),
        );
      }
      if (inserted.length > 0) {
        // Outra escrita criou só parte das keys enquanto este INSERT
        // esperava: nada é completado (o throw desfaz o que foi inserido).
        const taken = expected
          .map((exp) => exp.key)
          .filter((key) => !inserted.some((row) => row.key === key));
        throw new WorkflowPublishError(
          "BUNDLE_PARTIAL_STATE",
          `Bundle "${bundle.name}" v${bundle.version}: outra escrita criou ${taken.join(", ")} durante a publicação. Nada foi criado.`,
          { bundle: bundle.name, version: bundle.version, concurrent: taken },
        );
      }
      // 0 linhas: outro publisher commitou as mesmas keys neste intervalo.
      const after = await readBundleState(tx, expected);
      if (after.kind === "EMPTY") {
        throw inconsistent(
          "INSERT sem efeito por conflito, mas nenhuma linha do bundle foi encontrada.",
        );
      }
      return settle(tx, after);
    },
    PUBLISH_TRANSACTION,
  );
}
