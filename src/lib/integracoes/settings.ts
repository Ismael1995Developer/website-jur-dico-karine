/**
 * Armazenamento chave/valor para configurações de integrações (credenciais e
 * tokens). Uso restrito ao servidor (rotas admin).
 */

import { prisma } from "@/lib/prisma";

export async function getSetting(key: string): Promise<string | null> {
  const row = await prisma.setting.findFirst({ where: { key } });
  return row?.value ?? null;
}

export async function getSettings(
  keys: string[],
): Promise<Record<string, string>> {
  const rows = await prisma.setting.findMany({ where: { key: { in: keys } } });
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function setSetting(key: string, value: string): Promise<void> {
  const existing = await prisma.setting.findFirst({ where: { key } });
  if (existing) {
    await prisma.setting.update({
      where: { id: existing.id },
      data: { value },
    });
  } else {
    await prisma.setting.create({ data: { key, value } });
  }
}

export async function deleteSetting(key: string): Promise<void> {
  await prisma.setting.deleteMany({ where: { key } });
}
