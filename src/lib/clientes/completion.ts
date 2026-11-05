/**
 * Progresso de preenchimento do cadastro de cliente (barra do formulário).
 * Conta só campos que descrevem o cliente — flags (ativo, gratuidade) e
 * campos opcionais por natureza (complemento, observações, origem) ficam de
 * fora para que 100% seja alcançável num cadastro completo de verdade.
 */

export type ClientCompletionSection =
  | "identificacao"
  | "contato"
  | "pessoais"
  | "endereco";

export interface ClientCompletionInput {
  type: "PF" | "PJ";
}

const SECTION_FIELDS: Record<
  "PF" | "PJ",
  Partial<Record<ClientCompletionSection, readonly string[]>>
> = {
  PF: {
    identificacao: ["name", "cpf", "rg"],
    contato: ["email", "cellphone", "whatsapp"],
    pessoais: [
      "birthDate",
      "gender",
      "maritalStatus",
      "profession",
      "nationality",
    ],
    endereco: ["zipCode", "address", "number", "neighborhood", "city", "state"],
  },
  PJ: {
    identificacao: ["name", "cnpj", "rg"],
    contato: ["email", "phone", "whatsapp"],
    endereco: ["zipCode", "address", "number", "neighborhood", "city", "state"],
  },
};

export interface SectionProgress {
  filled: number;
  total: number;
}

export interface ClientCompletion {
  filled: number;
  total: number;
  /** 0–100, inteiro. */
  percent: number;
  sections: Partial<Record<ClientCompletionSection, SectionProgress>>;
}

function isFilled(value: unknown): boolean {
  if (typeof value === "string") return value.trim() !== "";
  return value != null && value !== false;
}

export function clientCompletion<T extends ClientCompletionInput>(
  values: T,
): ClientCompletion {
  const fieldsByName = values as unknown as Record<string, unknown>;
  const layout = SECTION_FIELDS[values.type === "PJ" ? "PJ" : "PF"];
  const sections: ClientCompletion["sections"] = {};
  let filled = 0;
  let total = 0;
  for (const [section, fields] of Object.entries(layout) as [
    ClientCompletionSection,
    readonly string[],
  ][]) {
    const sectionFilled = fields.filter((f) =>
      isFilled(fieldsByName[f]),
    ).length;
    sections[section] = { filled: sectionFilled, total: fields.length };
    filled += sectionFilled;
    total += fields.length;
  }
  return {
    filled,
    total,
    percent: total === 0 ? 0 : Math.round((filled / total) * 100),
    sections,
  };
}
