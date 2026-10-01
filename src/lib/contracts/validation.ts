import { z } from "zod";
import { parseMoneyInput } from "@/lib/money";
import { PROCESS_AREAS, PROCESS_PRIORITIES } from "@/lib/processos/types";

const emptyToUndef = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optStr = (max: number) =>
  z.preprocess(emptyToUndef, z.string().trim().max(max).optional());

const optionalId = z.preprocess(
  (value) => (value == null || value === "" ? undefined : Number(value)),
  z.number().int().positive().optional(),
);

const optNumber = z.preprocess((value) => {
  if (value === "" || value == null) return undefined;
  if (typeof value === "string") return parseMoneyInput(value);
  return value;
}, z.number().nonnegative("Valor inválido").optional());

const date = z
  .string()
  .min(1, "Informe a data da assinatura")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Data inválida");

/** Forma da assinatura do contrato. Opcional: a UI atual não pergunta, e
 * contratos antigos ficam sem valor (nunca inferido). */
export const CONTRACT_SIGNATURE_METHODS = ["FISICA", "DIGITAL"] as const;
const signatureMethod = z.preprocess(
  emptyToUndef,
  z.enum(CONTRACT_SIGNATURE_METHODS).optional(),
);

/** Assinatura do contrato — dispara automaticamente Ação "Protocolar
 * inicial" + Pré-processo + Lembrete (ver signContract). Exige um prazo de
 * lembrete: ou um número de dias a partir da assinatura, ou uma data
 * específica — nunca os dois, nunca nenhum. */
export const signContractSchema = z
  .object({
    clientId: z.coerce.number().int().positive("Selecione o cliente"),
    area: z.enum(PROCESS_AREAS),
    description: optStr(2000),
    opposingParty: optStr(180),
    claimValue: optNumber,
    priority: z.enum(PROCESS_PRIORITIES).default("normal"),
    responsibleLawyerId: optionalId,
    signedAt: date,
    signatureMethod,
    notes: optStr(2000),
    reminderDays: z.preprocess(
      emptyToUndef,
      z.coerce.number().int().positive().max(365).optional(),
    ),
    reminderDate: z.preprocess(emptyToUndef, date.optional()),
  })
  .superRefine((value, ctx) => {
    if (!value.reminderDays && !value.reminderDate) {
      ctx.addIssue({
        code: "custom",
        path: ["reminderDays"],
        message: "Escolha um prazo de lembrete ou uma data específica",
      });
    }
    if (value.reminderDays && value.reminderDate) {
      ctx.addIssue({
        code: "custom",
        path: ["reminderDate"],
        message: "Escolha só um: prazo em dias OU data específica",
      });
    }
  });

/** Edição de um contrato já assinado — só os campos do próprio Contract.
 * NUNCA re-executa a automação (Ação/Pré-processo/Lembrete já existem desde
 * a criação) — reprocessar/editar não duplica nada porque nem tenta criar. */
export const updateContractSchema = z.object({
  area: z.enum(PROCESS_AREAS).optional(),
  description: optStr(2000).nullable(),
  opposingParty: optStr(180).nullable(),
  claimValue: optNumber.nullable(),
  priority: z.enum(PROCESS_PRIORITIES).optional(),
  responsibleLawyerId: optionalId.nullable(),
  notes: optStr(2000).nullable(),
  signatureMethod: signatureMethod.nullable(),
});

/** Chave de idempotência da confirmação de assinatura (Contract.requestKey):
 * gerada pela tela por envio (UUID), como no "Abrir caso". Preparada para a
 * assinatura pelo caso (Rodada 4B.3) — o POST avulso não a recebe. */
export const contractRequestKeySchema = z.string().trim().min(8).max(200);

export type SignContractInput = z.infer<typeof signContractSchema>;
export type UpdateContractInput = z.infer<typeof updateContractSchema>;
