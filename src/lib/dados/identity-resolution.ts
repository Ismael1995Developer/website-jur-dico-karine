/**
 * Resolução de identidade genérica: ID do sistema -> Código externo -> chave
 * natural (documento/número). Cada adapter só fornece as 3 buscas (closures);
 * a ordem de prioridade e a regra de ambiguidade (nunca escolher sozinho)
 * vivem aqui, uma vez só, para as três entidades.
 */
import { prisma } from "@/lib/prisma";
import type { IdentityResolution, MatchedBy } from "./types";

export interface ResolveIdentityParams {
  /** ID do sistema informado na linha (já convertido para número), se houver. */
  providedId?: number | null;
  /** Código externo informado na linha, se houver. */
  externalCode?: string | null;
  lookupById: (id: number) => Promise<{ id: number } | null>;
  lookupByExternalCode: (code: string) => Promise<{ id: number }[]>;
  /** CPF/CNPJ (Cliente), número do processo (Processo) ou número do acordo (Acordo). */
  lookupByNaturalKey: () => Promise<{ id: number }[]>;
  /** Rótulo do identificador usado por `lookupByNaturalKey` (para o preview/erro). */
  naturalKeyMatchedBy: Extract<MatchedBy, "DOCUMENT" | "NUMBER">;
}

export async function resolveIdentity(
  params: ResolveIdentityParams,
): Promise<IdentityResolution> {
  if (params.providedId != null) {
    const found = await params.lookupById(params.providedId);
    if (found) return { status: "found", id: found.id, matchedBy: "ID" };
    return { status: "invalid_id", providedId: params.providedId };
  }

  if (params.externalCode) {
    const matches = await params.lookupByExternalCode(params.externalCode);
    if (matches.length === 1) {
      return { status: "found", id: matches[0].id, matchedBy: "EXTERNAL_CODE" };
    }
    if (matches.length > 1) {
      return {
        status: "ambiguous",
        matchedBy: "EXTERNAL_CODE",
        candidateIds: matches.map((m) => m.id),
      };
    }
    // Zero — não é erro; pode ser um registro novo que já chega com código
    // externo definido. Cai para a chave natural abaixo.
  }

  const natural = await params.lookupByNaturalKey();
  if (natural.length === 1) {
    return {
      status: "found",
      id: natural[0].id,
      matchedBy: params.naturalKeyMatchedBy,
    };
  }
  if (natural.length > 1) {
    return {
      status: "ambiguous",
      matchedBy: params.naturalKeyMatchedBy,
      candidateIds: natural.map((m) => m.id),
    };
  }
  return { status: "not_found" };
}

/** Referência cruzada a um Cliente (usada por Processo e Acordo). */
export interface RelatedReference {
  providedId?: number | null;
  externalCode?: string | null;
  /** CPF/CNPJ (Cliente) ou número do processo (Processo) — já em dígitos. */
  naturalKey?: string | null;
}

export async function resolveClientReference(
  ref: RelatedReference,
): Promise<IdentityResolution> {
  return resolveIdentity({
    providedId: ref.providedId,
    externalCode: ref.externalCode,
    lookupById: (id) =>
      prisma.client.findUnique({ where: { id }, select: { id: true } }),
    lookupByExternalCode: (code) =>
      prisma.client.findMany({
        where: { externalCode: code },
        select: { id: true },
      }),
    lookupByNaturalKey: () => {
      if (!ref.naturalKey) return Promise.resolve([]);
      return prisma.client.findMany({
        where: { OR: [{ cpf: ref.naturalKey }, { cnpj: ref.naturalKey }] },
        select: { id: true },
      });
    },
    naturalKeyMatchedBy: "DOCUMENT",
  });
}

/** Referência cruzada a um Processo (usada por Acordo). */
export async function resolveProcessReference(
  ref: RelatedReference,
): Promise<IdentityResolution> {
  return resolveIdentity({
    providedId: ref.providedId,
    externalCode: ref.externalCode,
    lookupById: (id) =>
      prisma.process.findUnique({ where: { id }, select: { id: true } }),
    lookupByExternalCode: (code) =>
      prisma.process.findMany({
        where: { externalCode: code },
        select: { id: true },
      }),
    lookupByNaturalKey: () => {
      if (!ref.naturalKey) return Promise.resolve([]);
      return prisma.process.findMany({
        where: { processNumber: ref.naturalKey },
        select: { id: true },
      });
    },
    naturalKeyMatchedBy: "NUMBER",
  });
}
