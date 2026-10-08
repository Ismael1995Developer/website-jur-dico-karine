/**
 * Despesa que parece repasse a advogado parceiro — função pura.
 *
 * A parte do parceiro já é deduzida da receita do acordo; lançar o repasse
 * de novo como despesa avulsa desconta duas vezes (4 casos, ~R$ 5.552).
 * Quando a descrição/observação cita um parceiro cadastrado, a criação pede
 * confirmação (`PARTNER_NAME`) e sugere a baixa do repasse na parcela.
 *
 * Casa por palavra inteira, sem acento e sem caixa: o nome completo, ou o
 * primeiro nome (>= 4 letras) — "Repasse Juliano" precisa avisar.
 */

import type { ConfirmationWarning } from "./confirmations";

export interface PartnerNameLike {
  id: number;
  name: string;
}

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const containsWords = (haystack: string, needle: string) =>
  needle.length > 0 && ` ${haystack} `.includes(` ${needle} `);

export function matchPartnerNames(
  texts: (string | null | undefined)[],
  partners: PartnerNameLike[],
): PartnerNameLike[] {
  const haystack = normalize(texts.filter(Boolean).join(" "));
  if (!haystack) return [];
  return partners.filter((partner) => {
    const full = normalize(partner.name);
    if (containsWords(haystack, full)) return true;
    const first = full.split(" ")[0] ?? "";
    return first.length >= 4 && containsWords(haystack, first);
  });
}

export function partnerNameWarning(
  matches: PartnerNameLike[],
): ConfirmationWarning | null {
  if (matches.length === 0) return null;
  const names = matches.map((partner) => partner.name).join(", ");
  return {
    code: "PARTNER_NAME",
    message: `A despesa cita o parceiro ${names}. A parte do parceiro já é descontada do recebido no acordo — para pagar o repasse, use "Registrar repasse" na parcela do acordo (evita descontar duas vezes).`,
    details: { lawyers: matches },
  };
}
