/**
 * Pipeline de UMA linha da planilha: resolve identidade -> valida -> calcula
 * diff (update) -> executa (quando não é dry-run). Usado tanto na
 * pré-visualização (`dryRun: true`, nada é gravado) quanto na confirmação
 * (`dryRun: false`) — mesmo código, para a pré-visualização nunca mentir
 * sobre o que a confirmação vai fazer.
 *
 * Cada linha roda isolada (sem transação compartilhada entre linhas) — uma
 * falha numa linha nunca desfaz outra já processada.
 */
import type { Prisma } from "@prisma/client";
import { recordAudit } from "@/lib/audit";
import { normalizeForMatch } from "./br-format";
import {
  REVIEW_PREFIX,
  type MappedRow,
  type ProcessRowParams,
  type ProcessRowResult,
} from "./types";

const RELATIONSHIP_FIELDS = ["clientId", "processId"];

function toJsonSafe(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? null)) as Prisma.InputJsonValue;
}

function errorResult(
  rowNumber: number,
  row: MappedRow,
  message: string,
): ProcessRowResult {
  return {
    rowNumber,
    status: "ERROR",
    entityId: null,
    matchedBy: null,
    errorMessage: message,
    fieldChanges: null,
    rawData: row,
  };
}

function describeMatchedBy(matchedBy: string): string {
  switch (matchedBy) {
    case "ID":
      return "o ID do sistema";
    case "EXTERNAL_CODE":
      return "o código externo";
    case "DOCUMENT":
      return "o CPF/CNPJ";
    case "NUMBER":
      return "o número informado";
    default:
      return "o identificador informado";
  }
}

/** Heurística leve: algum valor da linha aparece no conjunto de identidades "pendentes" (mesma planilha, sheet anterior ainda não commitada). */
function rowMatchesPending(row: MappedRow, pending?: Set<string>): boolean {
  if (!pending || pending.size === 0) return false;
  for (const raw of Object.values(row)) {
    if (raw == null || raw === "") continue;
    const text = String(raw).trim();
    if (!text) continue;
    if (pending.has(normalizeForMatch(text))) return true;
    const digits = text.replace(/\D/g, "");
    if (digits && pending.has(digits)) return true;
  }
  return false;
}

/**
 * Nunca deixa uma exceção (erro do Prisma, regra de negócio do repositório
 * reaproveitado — ex.: "processo não pertence ao cliente" do `createAgreement`
 * — etc.) escapar e derrubar o lote inteiro: vira ERROR só nesta linha.
 */
export async function processRow(
  params: ProcessRowParams,
): Promise<ProcessRowResult> {
  try {
    return await processRowUnsafe(params);
  } catch (error) {
    return errorResult(
      params.rowNumber,
      params.row,
      error instanceof Error
        ? error.message
        : "Falha inesperada ao processar esta linha.",
    );
  }
}

async function processRowUnsafe(
  params: ProcessRowParams,
): Promise<ProcessRowResult> {
  const {
    adapter,
    row,
    rowNumber,
    mode,
    emptyCellPolicy,
    actorId,
    batchId,
    pendingIdentities,
  } = params;
  // VALIDATE_ONLY nunca grava, mesmo se chamado por engano com dryRun=false.
  const dryRun = params.dryRun || mode === "VALIDATE_ONLY";

  const identity = await adapter.resolveIdentity(row);

  if (identity.status === "invalid_id") {
    return errorResult(
      rowNumber,
      row,
      `ID do sistema "${identity.providedId}" não encontrado. Não altere o ID de um registro existente; se o identificador mudou, use o código externo, CPF/CNPJ ou número.`,
    );
  }

  if (identity.status === "ambiguous") {
    return errorResult(
      rowNumber,
      row,
      `Duplicidade ambígua: mais de um registro corresponde a ${describeMatchedBy(identity.matchedBy)} informado. Corrija manualmente (ex.: informe o ID) antes de importar.`,
    );
  }

  if (identity.status === "not_found") {
    if (mode === "UPDATE_ONLY") {
      return errorResult(
        rowNumber,
        row,
        "Registro não encontrado para atualização.",
      );
    }

    const validated = await adapter.buildCreateInput(row);
    if (!validated.success) {
      const onlyPendingRelationship =
        validated.errors.length > 0 &&
        validated.errors.every(
          (e) =>
            RELATIONSHIP_FIELDS.includes(e.field) &&
            /não encontrad/i.test(e.message),
        );
      if (
        dryRun &&
        onlyPendingRelationship &&
        rowMatchesPending(row, pendingIdentities)
      ) {
        return {
          rowNumber,
          status: "WARNING",
          entityId: null,
          matchedBy: null,
          errorMessage:
            "Dependência (cliente/processo) ainda não existe no sistema — parece estar sendo criada nesta mesma planilha. Será revalidada na execução, depois que as planilhas anteriores forem processadas.",
          fieldChanges: null,
          rawData: row,
        };
      }
      return errorResult(
        rowNumber,
        row,
        validated.errors.map((e) => `${e.field}: ${e.message}`).join("; "),
      );
    }

    // Avisos que na tela pediriam confirmação não recusam a linha nem são
    // engolidos: a linha é importada e marcada "revisar".
    const warnings = adapter.createWarnings
      ? await adapter.createWarnings(validated.data)
      : [];
    const reviewNote =
      warnings.length > 0 ? `${REVIEW_PREFIX} ${warnings.join(" | ")}` : null;

    if (dryRun) {
      return {
        rowNumber,
        status: reviewNote ? "WARNING" : "VALID",
        entityId: null,
        matchedBy: null,
        errorMessage: reviewNote
          ? `Será importada e marcada para revisão. ${reviewNote}`
          : null,
        fieldChanges: null,
        rawData: row,
      };
    }

    const created = await adapter.create(validated.data, actorId);
    const createdId = (created as { id: number }).id;
    await recordAudit({
      actorId,
      action: "IMPORT_CREATE",
      entityType: adapter.kind,
      entityId: createdId,
      changes: toJsonSafe({
        batchId,
        sourceRow: rowNumber,
        input: validated.data,
        ...(warnings.length > 0 ? { reviewWarnings: warnings } : {}),
      }),
    });
    // Continua CREATED (é o que o "desfazer importação" reverte); a marca de
    // revisão vai na mensagem e no relatório de linhas com erro/aviso.
    return {
      rowNumber,
      status: "CREATED",
      entityId: createdId,
      matchedBy: null,
      errorMessage: reviewNote,
      fieldChanges: null,
      rawData: row,
    };
  }

  // identity.status === "found"
  if (mode === "CREATE_ONLY") {
    return {
      rowNumber,
      status: "SKIPPED_EXISTING",
      entityId: identity.id,
      matchedBy: identity.matchedBy,
      errorMessage: null,
      fieldChanges: null,
      rawData: row,
    };
  }

  const existing = await adapter.getById(identity.id);
  if (!existing) {
    return errorResult(
      rowNumber,
      row,
      "O registro encontrado nesta busca foi removido por outra operação. Repita a importação.",
    );
  }

  const validated = await adapter.buildUpdateInput(
    row,
    existing,
    emptyCellPolicy,
  );
  if (!validated.success) {
    return errorResult(
      rowNumber,
      row,
      validated.errors.map((e) => `${e.field}: ${e.message}`).join("; "),
    );
  }

  const changes = adapter.diffFields(existing, validated.data);
  if (changes.length === 0) {
    return {
      rowNumber,
      status: "SKIPPED_NO_CHANGE",
      entityId: identity.id,
      matchedBy: identity.matchedBy,
      errorMessage: null,
      fieldChanges: [],
      rawData: row,
    };
  }

  if (dryRun) {
    return {
      rowNumber,
      status: "VALID",
      entityId: identity.id,
      matchedBy: identity.matchedBy,
      errorMessage: null,
      fieldChanges: changes,
      rawData: row,
    };
  }

  await adapter.update(identity.id, validated.data, actorId);
  await recordAudit({
    actorId,
    action: "IMPORT_UPDATE",
    entityType: adapter.kind,
    entityId: identity.id,
    changes: toJsonSafe({ batchId, sourceRow: rowNumber, fields: changes }),
  });
  return {
    rowNumber,
    status: "UPDATED",
    entityId: identity.id,
    matchedBy: identity.matchedBy,
    errorMessage: null,
    fieldChanges: changes,
    rawData: row,
  };
}
