/**
 * Schemas de validação (Zod) do módulo de Clientes — fonte única de verdade
 * para a API e para o formulário (react-hook-form via zodResolver).
 * Campos vazios de formulário ("") são normalizados para `undefined`.
 */

import { z } from "zod";
import { isValidCpf, isValidCnpj } from "./cpf-cnpj";
import { parseMoneyInput } from "@/lib/money";

/** "" / null / undefined → undefined; caso contrário mantém o valor. */
const emptyToUndef = (v: unknown): unknown =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

/** Texto opcional (trim; "" vira undefined). */
const optStr = (max = 255) =>
  z.preprocess(emptyToUndef, z.string().trim().max(max).optional());

/** Documento opcional → apenas dígitos; "" vira undefined. */
const optDigits = z.preprocess((v) => {
  if (v == null) return undefined;
  const d = String(v).replace(/\D/g, "");
  return d === "" ? undefined : d;
}, z.string().optional());

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const optEmail = z.preprocess(
  emptyToUndef,
  z
    .string()
    .trim()
    .refine((v) => EMAIL_RE.test(v), "E-mail inválido")
    .optional(),
);

/** Número opcional (aceita string com vírgula decimal vinda de inputs). */
const optNumber = z.preprocess((v) => {
  if (v === "" || v == null) return undefined;
  if (typeof v === "string") return parseMoneyInput(v);
  return v;
}, z.number().nonnegative("Valor inválido").optional());

const optInt = z.preprocess((v) => {
  if (v === "" || v == null) return undefined;
  if (typeof v === "string") return parseInt(v, 10);
  return v;
}, z.number().int().nonnegative().optional());

const clientObject = z.object({
  type: z.enum(["PF", "PJ"]),
  name: z.string().trim().min(2, "Informe o nome completo").max(255),
  cpf: optDigits,
  cnpj: optDigits,
  rg: optStr(40),
  email: optEmail,
  phone: optStr(40),
  cellphone: optStr(40),
  whatsapp: optStr(40),
  birthDate: optStr(10),
  gender: z.preprocess(emptyToUndef, z.enum(["M", "F", "O"]).optional()),
  maritalStatus: z.preprocess(
    emptyToUndef,
    z
      .enum(["solteiro", "casado", "divorciado", "viuvo", "uniao_estavel"])
      .optional(),
  ),
  profession: optStr(120),
  nationality: optStr(60),
  company: optStr(180),
  companyCnpj: optDigits,
  zipCode: optStr(12),
  address: optStr(255),
  number: optStr(20),
  complement: optStr(120),
  neighborhood: optStr(120),
  city: optStr(120),
  state: optStr(40),
  country: optStr(60),
  isUnderprivileged: z.boolean().optional(),
  monthlyIncome: optNumber,
  dependents: optInt,
  isActive: z.boolean().optional(),
  notes: optStr(5000),
});

interface DocumentFields {
  type?: "PF" | "PJ" | null;
  cpf?: string | null;
  cnpj?: string | null;
  companyCnpj?: string | null;
}

/** Regras cross-field reaproveitadas no create e no update (e, com o estado
 * pós-merge, pelo assistente de importação em massa — ver `src/lib/dados`). */
export function validateDocuments(
  data: DocumentFields,
  ctx: z.RefinementCtx,
): void {
  if (data.cpf && !isValidCpf(data.cpf)) {
    ctx.addIssue({ code: "custom", path: ["cpf"], message: "CPF inválido" });
  }
  if (data.cnpj && !isValidCnpj(data.cnpj)) {
    ctx.addIssue({ code: "custom", path: ["cnpj"], message: "CNPJ inválido" });
  }
  if (data.companyCnpj && !isValidCnpj(data.companyCnpj)) {
    ctx.addIssue({
      code: "custom",
      path: ["companyCnpj"],
      message: "CNPJ inválido",
    });
  }
  if (data.type === "PJ" && !data.cnpj) {
    ctx.addIssue({
      code: "custom",
      path: ["cnpj"],
      message: "CNPJ é obrigatório para Pessoa Jurídica",
    });
  }
}

export const createClientSchema = clientObject.superRefine(validateDocuments);
export const updateClientSchema = clientObject
  .partial()
  .superRefine(validateDocuments);

export type ClientCreateInput = z.infer<typeof createClientSchema>;
export type ClientUpdateInput = z.infer<typeof updateClientSchema>;

/**
 * Variante do update que distingue "não mexer" (`undefined`) de "limpar o
 * campo" (`null`) — usada só pelo assistente de importação em massa
 * (Configurações), quando o usuário escolhe a política "limpar células
 * vazias". O formulário normal de cliente continua usando `updateClientSchema`
 * (2 estados: não mexe / novo valor) — ele não tem como o usuário expressar
 * "limpar de propósito" distinto de "deixei em branco sem querer".
 */
const nullableStr = (max = 255) =>
  z.preprocess(emptyToNull, z.string().trim().max(max).nullable().optional());

const nullableDigits = z.preprocess((v) => {
  const pre = emptyToNull(v);
  if (pre === undefined || pre === null) return pre;
  const d = String(pre).replace(/\D/g, "");
  return d === "" ? null : d;
}, z.string().nullable().optional());

const nullableEmail = z.preprocess(
  emptyToNull,
  z
    .string()
    .trim()
    .refine((v) => EMAIL_RE.test(v), "E-mail inválido")
    .nullable()
    .optional(),
);

const nullableNumber = z.preprocess((v) => {
  const pre = emptyToNull(v);
  if (pre === undefined || pre === null) return pre;
  return typeof pre === "string" ? parseMoneyInput(pre) : pre;
}, z.number().nonnegative("Valor inválido").nullable().optional());

const nullableInt = z.preprocess((v) => {
  const pre = emptyToNull(v);
  if (pre === undefined || pre === null) return pre;
  return typeof pre === "string" ? parseInt(pre, 10) : pre;
}, z.number().int().nonnegative().nullable().optional());

/** "" / null → null (limpar); undefined (chave ausente) → undefined (não mexe); outro valor mantém. */
function emptyToNull(v: unknown): unknown {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  return v;
}

const clientObjectNullable = z.object({
  type: z.enum(["PF", "PJ"]),
  name: z.string().trim().min(2, "Informe o nome completo").max(255),
  cpf: nullableDigits,
  cnpj: nullableDigits,
  rg: nullableStr(40),
  email: nullableEmail,
  phone: nullableStr(40),
  cellphone: nullableStr(40),
  whatsapp: nullableStr(40),
  birthDate: nullableStr(10),
  gender: z.preprocess(
    emptyToNull,
    z.enum(["M", "F", "O"]).nullable().optional(),
  ),
  maritalStatus: z.preprocess(
    emptyToNull,
    z
      .enum(["solteiro", "casado", "divorciado", "viuvo", "uniao_estavel"])
      .nullable()
      .optional(),
  ),
  profession: nullableStr(120),
  nationality: nullableStr(60),
  company: nullableStr(180),
  companyCnpj: nullableDigits,
  zipCode: nullableStr(12),
  address: nullableStr(255),
  number: nullableStr(20),
  complement: nullableStr(120),
  neighborhood: nullableStr(120),
  city: nullableStr(120),
  state: nullableStr(40),
  country: nullableStr(60),
  isUnderprivileged: z.boolean().optional(),
  monthlyIncome: nullableNumber,
  dependents: nullableInt,
  isActive: z.boolean().optional(),
  notes: nullableStr(5000),
});

export const updateClientNullableSchema = clientObjectNullable
  .partial()
  .superRefine(validateDocuments);

export type ClientUpdateNullableInput = z.infer<
  typeof updateClientNullableSchema
>;
