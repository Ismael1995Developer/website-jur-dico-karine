/**
 * CRUD das listas configuráveis (SystemOption). Usado pela tela de
 * Configurações e pelos formulários que consomem as listas (financeiro etc.).
 */

import { prisma } from "@/lib/prisma";
import { slugifyOption, type OptionDTO } from "./options";

function toDTO(o: {
  id: number;
  kind: string;
  value: string;
  label: string;
  sortOrder: number;
  active: boolean;
}): OptionDTO {
  return {
    id: o.id,
    kind: o.kind,
    value: o.value,
    label: o.label,
    sortOrder: o.sortOrder,
    active: o.active,
  };
}

export async function listOptions(
  kind: string,
  opts: { activeOnly?: boolean } = {},
): Promise<OptionDTO[]> {
  const rows = await prisma.systemOption.findMany({
    where: { kind, ...(opts.activeOnly ? { active: true } : {}) },
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
  });
  return rows.map(toDTO);
}

export async function createOption(input: {
  kind: string;
  label: string;
  value?: string;
}): Promise<OptionDTO> {
  const value = (input.value?.trim() || slugifyOption(input.label)).slice(
    0,
    50,
  );
  const max = await prisma.systemOption.aggregate({
    where: { kind: input.kind },
    _max: { sortOrder: true },
  });
  const existingOption = await prisma.systemOption.findFirst({
    where: { kind: input.kind, value },
  });
  const created = existingOption
    ? await prisma.systemOption.update({
        where: { id: existingOption.id },
        data: { label: input.label.trim(), active: true },
      })
    : await prisma.systemOption.create({
        data: {
          kind: input.kind,
          value,
          label: input.label.trim(),
          sortOrder: (max._max.sortOrder ?? 0) + 1,
        },
      });
  return toDTO(created);
}

export async function updateOption(
  id: number,
  data: { label?: string; active?: boolean; sortOrder?: number },
): Promise<OptionDTO> {
  const updated = await prisma.systemOption.update({
    where: { id },
    data: {
      ...(data.label !== undefined ? { label: data.label.trim() } : {}),
      ...(data.active !== undefined ? { active: data.active } : {}),
      ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
    },
  });
  return toDTO(updated);
}

export async function deleteOption(id: number): Promise<void> {
  await prisma.systemOption.delete({ where: { id } });
}
