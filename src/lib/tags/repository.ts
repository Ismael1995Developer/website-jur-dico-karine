/**
 * Repositório de Tags (Configurações) — PostgreSQL (Prisma).
 * Arquivar preserva o histórico: nunca excluímos uma tag com vínculos, só
 * marcamos `archived`. Os vínculos com processos não são apagados ao arquivar.
 */

import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import type { TagCreateInput, TagUpdateInput } from "./validation";
import type { TagDTO } from "./types";

export class TagError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

function toTagDTO(tag: {
  id: number;
  name: string;
  color: string;
  archived: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count: { processes: number };
}): TagDTO {
  return {
    id: tag.id,
    name: tag.name,
    color: tag.color,
    archived: tag.archived,
    processCount: tag._count.processes,
    createdAt: tag.createdAt.toISOString(),
    updatedAt: tag.updatedAt.toISOString(),
  };
}

export async function listTags(includeArchived = false): Promise<TagDTO[]> {
  const tags = await prisma.tag.findMany({
    where: includeArchived ? {} : { archived: false },
    orderBy: { name: "asc" },
    include: { _count: { select: { processes: true } } },
  });
  return tags.map(toTagDTO);
}

export async function createTag(
  input: TagCreateInput,
  actorId?: number,
): Promise<TagDTO> {
  const existing = await prisma.tag.findFirst({
    where: { name: input.name },
  });
  if (existing) throw new TagError("Já existe uma tag com esse nome");
  const tag = await prisma.tag.create({
    data: input,
    include: { _count: { select: { processes: true } } },
  });
  if (actorId) {
    await recordAudit({
      actorId,
      action: "CREATE",
      entityType: "Tag",
      entityId: tag.id,
      changes: input,
    });
  }
  return toTagDTO(tag);
}

export async function updateTag(
  id: number,
  input: TagUpdateInput,
  actorId?: number,
): Promise<TagDTO> {
  const existing = await prisma.tag.findUnique({ where: { id } });
  if (!existing) throw new TagError("Tag não encontrada", 404);
  if (input.name && input.name !== existing.name) {
    const clash = await prisma.tag.findFirst({ where: { name: input.name } });
    if (clash) throw new TagError("Já existe uma tag com esse nome");
  }
  const tag = await prisma.tag.update({
    where: { id },
    data: input,
    include: { _count: { select: { processes: true } } },
  });
  if (actorId) {
    await recordAudit({
      actorId,
      action: input.archived === true ? "ARCHIVE" : "UPDATE",
      entityType: "Tag",
      entityId: id,
      changes: input,
    });
  }
  return toTagDTO(tag);
}
