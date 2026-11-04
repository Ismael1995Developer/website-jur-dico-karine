import { prisma } from "@/lib/prisma";
import type { WhatsAppQuickReply } from "./types";

const TITLE_MAX = 40;
const TEXT_MAX = 1000;

export function parseQuickReply(input: {
  title?: string;
  text?: string;
}): { title: string; text: string } | null {
  const title = input.title?.trim() ?? "";
  const text = input.text?.trim() ?? "";
  if (!title || title.length > TITLE_MAX || !text || text.length > TEXT_MAX) {
    return null;
  }
  return { title, text };
}

export async function listQuickReplies(
  tenantId: string,
): Promise<WhatsAppQuickReply[]> {
  return prisma.whatsAppQuickReply.findMany({
    where: { tenantId },
    orderBy: [{ title: "asc" }, { id: "asc" }],
    select: { id: true, title: true, text: true },
  });
}

export async function createQuickReply(
  tenantId: string,
  input: { title: string; text: string },
): Promise<WhatsAppQuickReply> {
  return prisma.whatsAppQuickReply.create({
    data: { tenantId, title: input.title, text: input.text },
    select: { id: true, title: true, text: true },
  });
}

export async function deleteQuickReply(
  tenantId: string,
  id: number,
): Promise<boolean> {
  const result = await prisma.whatsAppQuickReply.deleteMany({
    where: { id, tenantId },
  });
  return result.count > 0;
}
