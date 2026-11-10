/**
 * Cliente da API Comunica/DJEN (CNJ) — publicações e intimações do Diário de
 * Justiça Eletrônico Nacional, consultadas pela OAB. Pública e gratuita.
 * Doc: https://comunicaapi.pje.jus.br
 */

import { OFFICE } from "@/lib/documentos/office";
import { getSettings } from "@/lib/integracoes/settings";
import {
  contentKind,
  stripHtml,
  type PublicationContentKind,
} from "@/lib/publicacoes/text";

const BASE = "https://comunicaapi.pje.jus.br/api/v1/comunicacao";

/** Chaves da OAB configurável (Configurações → Integrações → DJEN). */
export const DJEN_KEYS = {
  numero: "djen_oab_numero",
  uf: "djen_oab_uf",
} as const;

export interface Publicacao {
  id: number;
  date: string; // ISO (YYYY-MM-DD)
  dateLabel: string; // DD/MM/AAAA
  tribunal: string;
  tipo: string;
  orgao: string;
  processo: string; // com máscara
  text: string; // texto limpo (sem HTML)
  link: string | null;
  processId: number | null;
  lookupSource: "OAB";
  originType: "TRIBUNAL" | "NAO_IDENTIFICADA";
  originLabel: string;
  contentKind: PublicationContentKind;
}

/** Extrai número e UF da OAB do escritório (ex.: "OAB/RS 137.760"). */
export function parseOab(oab = OFFICE.oab): { numero: string; uf: string } {
  const uf = oab.match(/\/([A-Z]{2})/)?.[1] ?? "RS";
  const numero = oab.replace(/\D/g, "");
  return { numero, uf };
}

export interface OabConfig {
  numero: string;
  uf: string;
  /** "config" = definida nas Configurações; "escritorio" = padrão (OFFICE). */
  fonte: "config" | "escritorio";
}

/** OAB usada na busca: a configurada nas Configurações ou, na falta, a do escritório. */
export async function getConfiguredOab(): Promise<OabConfig> {
  const s = await getSettings([DJEN_KEYS.numero, DJEN_KEYS.uf]);
  const numero = (s[DJEN_KEYS.numero] ?? "").replace(/\D/g, "");
  if (numero) {
    return {
      numero,
      uf: (s[DJEN_KEYS.uf] || "RS").toUpperCase(),
      fonte: "config",
    };
  }
  return { ...parseOab(), fonte: "escritorio" };
}

interface RawItem {
  id: number;
  data_disponibilizacao?: string;
  datadisponibilizacao?: string;
  siglaTribunal?: string;
  tipoComunicacao?: string;
  nomeOrgao?: string;
  numeroprocessocommascara?: string;
  numero_processo?: string;
  texto?: string;
  link?: string | null;
}

/**
 * Busca as publicações/intimações mais recentes da OAB. Não lança — retorna
 * lista vazia em caso de falha.
 */
export async function fetchPublicacoes(limit = 15): Promise<Publicacao[]> {
  const { numero, uf } = await getConfiguredOab();
  if (!numero) return [];
  const url = `${BASE}?numeroOab=${numero}&ufOab=${uf}&itensPorPagina=${limit}&pagina=1`;
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      // Cache de borda do Next por 10 min (evita martelar a API a cada load).
      next: { revalidate: 600 },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: RawItem[] };
    return (data.items ?? []).map((it) => {
      const tribunal = it.siglaTribunal?.trim() ?? "";
      const tipo = it.tipoComunicacao?.trim() || "Comunicação";
      return {
        id: it.id,
        date: it.data_disponibilizacao ?? "",
        dateLabel: it.datadisponibilizacao ?? "",
        tribunal,
        tipo,
        orgao: it.nomeOrgao ?? "",
        processo: it.numeroprocessocommascara ?? it.numero_processo ?? "",
        text: it.texto ? stripHtml(it.texto) : "",
        link: it.link ?? null,
        processId: null,
        lookupSource: "OAB" as const,
        originType: tribunal
          ? ("TRIBUNAL" as const)
          : ("NAO_IDENTIFICADA" as const),
        originLabel: tribunal || "Origem não identificada",
        contentKind: contentKind(tipo),
      };
    });
  } catch {
    return [];
  }
}
