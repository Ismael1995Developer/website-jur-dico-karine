/**
 * Repositório de documentos gerados (GeneratedDocument) — PostgreSQL/Prisma.
 * `generateDocument` resolve o conteúdo do modelo com os dados do cliente/
 * processo e persiste o resultado (conteúdo final + snapshot dos valores).
 */

import { prisma } from "@/lib/prisma";
import type { GeneratedDocument, Prisma } from "@prisma/client";
import { buildContext, replaceVariables } from "./render";
import type {
  DocumentType,
  GeneratedDocDTO,
  GeneratedDocListFilters,
  GeneratedDocListResult,
} from "./types";
import type { GenerateDocumentInput } from "./validation";

const PAGE_SIZE = 20;

/** Erro de domínio com status HTTP (convertido por `handleApiError`). */
function httpError(message: string, status: number): Error {
  return Object.assign(new Error(message), { status });
}

const relInclude = {
  client: { select: { name: true } },
  process: { select: { processNumber: true } },
} satisfies Prisma.GeneratedDocumentInclude;

type DocWithRels = GeneratedDocument & {
  client?: { name: string } | null;
  process?: { processNumber: string | null } | null;
};

function toDocDTO(d: DocWithRels): GeneratedDocDTO {
  return {
    id: d.id,
    title: d.title,
    type: d.type as DocumentType,
    content: d.content,
    templateId: d.templateId,
    clientId: d.clientId,
    processId: d.processId,
    clientName: d.client?.name ?? null,
    processNumber: d.process?.processNumber ?? null,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

/**
 * GeneratedDocument é TENANT HERDADO (não tem coluna própria de tenantId —
 * ver docs/legispro/MODELO_DE_DADOS_ATUAL.md): isolado via `client: {
 * tenantId }`, já que `clientId` é obrigatório em todo documento gerado.
 */
export async function listGeneratedDocs(
  filters: GeneratedDocListFilters,
  tenantId: string,
  scopeWhere?: Prisma.GeneratedDocumentWhereInput,
): Promise<GeneratedDocListResult> {
  const page = Math.max(1, filters.page ?? 1);

  const where: Prisma.GeneratedDocumentWhereInput = {
    client: { tenantId },
    ...scopeWhere,
  };
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.processId) where.processId = filters.processId;
  if (filters.type) where.type = filters.type;

  const [total, rows] = await Promise.all([
    prisma.generatedDocument.count({ where }),
    prisma.generatedDocument.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: relInclude,
    }),
  ]);

  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    documents: rows.map(toDocDTO),
  };
}

export async function getGeneratedDoc(
  id: number,
  tenantId: string,
): Promise<GeneratedDocDTO | null> {
  const d = await prisma.generatedDocument.findFirst({
    where: { id, client: { tenantId } },
    include: relInclude,
  });
  return d ? toDocDTO(d) : null;
}

/**
 * Só o necessário para o escopo RBAC herdar do Processo pai (Rodada RBAC
 * AÇÃO+ESCOPO — "Documentos devem preferencialmente HERDAR acesso do
 * recurso pai"). Consulta separada e enxuta (não reaproveita `relInclude`)
 * porque o DTO público não precisa expor `responsibleLawyerId`.
 */
export async function getGeneratedDocOwner(
  id: number,
  tenantId: string,
): Promise<{ processResponsibleLawyerId: number | null } | null> {
  const d = await prisma.generatedDocument.findFirst({
    where: { id, client: { tenantId } },
    select: { process: { select: { responsibleLawyerId: true } } },
  });
  if (!d) return null;
  return { processResponsibleLawyerId: d.process?.responsibleLawyerId ?? null };
}

/**
 * Gera (e persiste) um documento: carrega modelo + cliente (+ processo),
 * substitui as variáveis e grava o conteúdo final.
 */
/** Fase 1.2O: template/cliente/processo precisam pertencer ao MESMO tenant —
 * FK sozinha garante só que existem, nunca que são do mesmo escritório. */
export async function generateDocument(
  input: GenerateDocumentInput,
  tenantId: string | null,
  userId?: number,
): Promise<GeneratedDocDTO> {
  const template = await prisma.documentTemplate.findFirst({
    where: tenantId
      ? { id: input.templateId, tenantId }
      : { id: input.templateId },
  });
  if (!template) throw httpError("Modelo não encontrado.", 404);

  const client = await prisma.client.findFirst({
    where: tenantId ? { id: input.clientId, tenantId } : { id: input.clientId },
  });
  if (!client) throw httpError("Cliente não encontrado.", 404);

  let process = null;
  if (input.processId) {
    process = await prisma.process.findFirst({
      where: tenantId
        ? { id: input.processId, tenantId }
        : { id: input.processId },
    });
    if (!process) throw httpError("Processo não encontrado.", 404);
    if (process.clientId !== client.id) {
      throw httpError("O processo não pertence ao cliente.", 400);
    }
  }

  const context = buildContext(client, process);
  // Valores manuais (campos sem origem em Cliente/Processo, ex.: honorários)
  // sobrescrevem o contexto automático.
  const merged = input.values ? { ...context, ...input.values } : context;
  const content = replaceVariables(template.content, merged);
  const title = input.title?.trim() || `${template.name} — ${client.name}`;

  const created = await prisma.generatedDocument.create({
    data: {
      title,
      type: template.type,
      content,
      data: merged as Prisma.InputJsonValue,
      templateId: template.id,
      clientId: client.id,
      processId: process?.id ?? null,
      createdById: userId ?? null,
    },
    include: relInclude,
  });

  return toDocDTO(created);
}

export async function deleteGeneratedDoc(
  id: number,
  tenantId: string,
): Promise<void> {
  await prisma.generatedDocument.deleteMany({
    where: { id, client: { tenantId } },
  });
}
