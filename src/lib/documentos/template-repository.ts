/**
 * Repositório de modelos de documento (DocumentTemplate) — PostgreSQL/Prisma.
 * As `variables` são derivadas do `content` (placeholders `{{var}}`) a cada
 * gravação, então a UI sempre tem a lista atualizada sem o usuário manter.
 */

import { prisma } from "@/lib/prisma";
import type { DocumentTemplate, Prisma } from "@prisma/client";
import { extractVariableKeys } from "./variables";
import type {
  DocumentType,
  TemplateDTO,
  TemplateListFilters,
  TemplateListResult,
} from "./types";
import type { TemplateCreateInput, TemplateUpdateInput } from "./validation";

const PAGE_SIZE = 20;

function toTemplateDTO(t: DocumentTemplate): TemplateDTO {
  return {
    id: t.id,
    name: t.name,
    type: t.type as DocumentType,
    area: t.area,
    content: t.content,
    variables: t.variables,
    category: t.category,
    isActive: t.isActive,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

export async function listTemplates(
  filters: TemplateListFilters,
  tenantId: string,
): Promise<TemplateListResult> {
  const page = Math.max(1, filters.page ?? 1);

  const where: Prisma.DocumentTemplateWhereInput = { tenantId };
  if (filters.type) where.type = filters.type;
  if (filters.area) where.area = filters.area;
  if (filters.onlyActive) where.isActive = true;
  if (filters.q) {
    where.OR = [
      { name: { contains: filters.q, mode: "insensitive" } },
      { content: { contains: filters.q, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await Promise.all([
    prisma.documentTemplate.count({ where }),
    prisma.documentTemplate.findMany({
      where,
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    templates: rows.map(toTemplateDTO),
  };
}

export async function getTemplate(
  id: number,
  tenantId: string,
): Promise<TemplateDTO | null> {
  const t = await prisma.documentTemplate.findFirst({
    where: { id, tenantId },
  });
  return t ? toTemplateDTO(t) : null;
}

export async function createTemplate(
  input: TemplateCreateInput,
  tenantId: string,
  userId?: number,
): Promise<TemplateDTO> {
  const t = await prisma.documentTemplate.create({
    data: {
      name: input.name,
      type: input.type,
      area: input.area ?? null,
      content: input.content,
      variables: extractVariableKeys(input.content),
      category: input.category ?? null,
      isActive: input.isActive ?? true,
      tenantId,
      createdById: userId ?? null,
    },
  });
  return toTemplateDTO(t);
}

export async function updateTemplate(
  id: number,
  tenantId: string,
  input: TemplateUpdateInput,
): Promise<TemplateDTO> {
  const owned = await prisma.documentTemplate.findFirst({
    where: { id, tenantId },
    select: { id: true },
  });
  if (!owned)
    throw Object.assign(new Error("Modelo não encontrado"), { status: 404 });

  const data: Prisma.DocumentTemplateUncheckedUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.type !== undefined) data.type = input.type;
  if (input.area !== undefined) data.area = input.area ?? null;
  if (input.category !== undefined) data.category = input.category ?? null;
  if (input.isActive !== undefined) data.isActive = input.isActive;
  if (input.content !== undefined) {
    data.content = input.content;
    data.variables = extractVariableKeys(input.content);
  }

  const t = await prisma.documentTemplate.update({ where: { id }, data });
  return toTemplateDTO(t);
}

export async function deleteTemplate(
  id: number,
  tenantId: string,
): Promise<void> {
  await prisma.documentTemplate.deleteMany({ where: { id, tenantId } });
}

export async function duplicateTemplate(
  id: number,
  tenantId: string,
  newName: string,
  userId?: number,
): Promise<TemplateDTO> {
  const original = await prisma.documentTemplate.findFirstOrThrow({
    where: { id, tenantId },
  });
  const t = await prisma.documentTemplate.create({
    data: {
      name: newName,
      type: original.type,
      area: original.area,
      content: original.content,
      variables: original.variables,
      category: original.category,
      isActive: original.isActive,
      tenantId,
      createdById: userId ?? null,
    },
  });
  return toTemplateDTO(t);
}

export async function setTemplateActive(
  id: number,
  tenantId: string,
  isActive: boolean,
): Promise<TemplateDTO> {
  const owned = await prisma.documentTemplate.findFirst({
    where: { id, tenantId },
    select: { id: true },
  });
  if (!owned)
    throw Object.assign(new Error("Modelo não encontrado"), { status: 404 });
  const t = await prisma.documentTemplate.update({
    where: { id },
    data: { isActive },
  });
  return toTemplateDTO(t);
}
