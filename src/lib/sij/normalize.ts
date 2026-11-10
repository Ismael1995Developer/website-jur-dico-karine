/**
 * Converte um item do SIJ no formato persistido em `CourtPublication`.
 * Função pura (sem banco).
 */

import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { isValidDateKey, toDateOnlyInstant } from "@/lib/datas";
import { onlyDigits } from "@/lib/processos/cnj";
import { classifyPublication } from "@/lib/publicacoes/classify";
import { normalizeUpperish, stripHtml } from "@/lib/publicacoes/text";
import type { SijCaseItem } from "./schema";

export const SIJ_PROVIDER = "SIJ";

export interface NormalizedPublication {
  provider: typeof SIJ_PROVIDER;
  externalId: string;
  processNumber: string | null;
  availableAt: Date;
  availableKey: string;
  tribunal: string | null;
  orgao: string | null;
  classe: string | null;
  tipoComunicacao: string | null;
  tipoDocumento: string | null;
  link: string | null;
  text: string;
  textHash: string;
  payload: Prisma.InputJsonValue;
  remoteViewed: boolean | null;
  category: string;
}

const clean = (value: string | null | undefined): string | null => {
  const text = (value ?? "").trim();
  return text ? text : null;
};

export function hashText(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Devolve `null` se o item não tiver data válida (contado como ignorado). */
export function normalizeSijItem(
  item: SijCaseItem,
): NormalizedPublication | null {
  const availableKey = item.dataDisponibilizacao.slice(0, 10);
  if (!isValidDateKey(availableKey)) return null;

  const digits = onlyDigits(item.numeroProcesso);
  const text = stripHtml(item.texto ?? "");
  const tipoComunicacao = clean(item.tipoComunicacao);
  const tipoDocumento = clean(item.tipoDocumento);
  const classe = clean(item.nomeClasse);

  return {
    provider: SIJ_PROVIDER,
    externalId: item.id,
    processNumber: digits.length === 20 ? digits : null,
    availableAt: toDateOnlyInstant(availableKey),
    availableKey,
    tribunal: clean(item.siglaTribunal)?.toUpperCase() ?? null,
    orgao: clean(item.nomeOrgao),
    classe: classe ? normalizeUpperish(classe) : null,
    tipoComunicacao,
    tipoDocumento,
    link: clean(item.link),
    text,
    textHash: hashText(text),
    payload: item as Prisma.InputJsonValue,
    remoteViewed:
      typeof item.visualizado === "boolean" ? item.visualizado : null,
    category: classifyPublication({ tipoComunicacao, tipoDocumento, text }),
  };
}
