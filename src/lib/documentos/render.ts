/**
 * Renderização de documentos: substituição de `{{variavel}}` e montagem do
 * contexto de valores a partir de Cliente/Processo + dados do escritório.
 */

import type { Client, Process } from "@prisma/client";
import { formatDateBR as formatDateOnlyBR, saoPauloDateKey } from "@/lib/datas";
import { formatBRL } from "@/lib/financeiro/labels";
import { decimalToNumber } from "@/lib/money";
import { AREA_LABELS, MARITAL_STATUS_LABELS } from "./labels";
import { OFFICE } from "./office";

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** Data de um INSTANTE (ex.: "agora") no dia civil de São Paulo, em
 * DD/MM/AAAA. O servidor roda em UTC: `toLocaleDateString` sem fuso dava o
 * dia seguinte a documentos gerados depois das 21:00 em São Paulo. */
export function formatDateBR(d: Date): string {
  return formatDateOnlyBR(saoPauloDateKey(d));
}

/** Mesma regra de `formatDateBR`, por extenso ("30 de setembro de 2026") —
 * formato intencional dos documentos jurídicos. */
export function formatDateExtenso(d: Date): string {
  const [year, month, day] = saoPauloDateKey(d).split("-").map(Number);
  return `${day} de ${MESES[month - 1]} de ${year}`;
}

/** Monta o endereço do cliente em uma linha, omitindo partes vazias. */
export function composeClientAddress(c: Client): string {
  const line1 = [c.address, c.number].filter(Boolean).join(", ");
  const parts = [
    [line1, c.complement].filter(Boolean).join(" - "),
    c.neighborhood,
    [c.city, c.state].filter(Boolean).join(" - "),
    c.zipCode ? `CEP ${c.zipCode}` : "",
  ].filter((p) => p && p.trim() !== "");
  return parts.join(", ");
}

/**
 * Substitui `{{variavel}}` pelos valores em `data`. Variáveis sem valor são
 * mantidas como estão (para a advogada perceber o que falta preencher).
 */
export function replaceVariables(
  text: string,
  data: Record<string, string>,
): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => {
    const value = data[key];
    return value === undefined || value === null || value === ""
      ? match
      : value;
  });
}

/**
 * Constrói o dicionário de valores a partir do cliente, processo (opcional) e
 * dos dados fixos do escritório/sistema. Chaves sem origem ficam string vazia.
 */
export function buildContext(
  client: Client,
  process: Process | null,
  now = new Date(),
): Record<string, string> {
  const ctx: Record<string, string> = {
    // Cliente
    nome_cliente: client.name ?? "",
    cpf: client.cpf ?? "",
    cnpj: client.cnpj ?? "",
    rg: client.rg ?? "",
    nacionalidade: client.nationality ?? "",
    estado_civil: client.maritalStatus
      ? (MARITAL_STATUS_LABELS[client.maritalStatus] ?? client.maritalStatus)
      : "",
    profissao: client.profession ?? "",
    endereco_cliente: composeClientAddress(client),
    telefone_cliente: client.cellphone ?? client.phone ?? client.whatsapp ?? "",
    email_cliente: client.email ?? "",
    renda_mensal:
      client.monthlyIncome != null ? formatBRL(client.monthlyIncome) : "",

    // Processo
    numero_processo: process?.processNumber ?? "",
    tipo_acao: process?.area ? (AREA_LABELS[process.area] ?? process.area) : "",
    vara: process?.court ?? "",
    comarca: process?.district ?? "",
    valor_causa:
      process?.claimValue != null
        ? formatBRL(decimalToNumber(process.claimValue))
        : "",
    parte_contraria: process?.opposingParty ?? "",

    // Escritório / advogada
    nome_escritorio: OFFICE.name,
    nome_advogado: OFFICE.lawyerName,
    oab: OFFICE.oab,
    cnpj_escritorio: OFFICE.cnpj,
    endereco_escritorio: OFFICE.address,
    telefone_escritorio: OFFICE.phone,
    email_escritorio: OFFICE.email,

    // Sistema
    data_atual: formatDateBR(now),
    data_extenso: formatDateExtenso(now),
    local_data: `${OFFICE.city}, ${formatDateExtenso(now)}`,
  };

  return ctx;
}
