import { z } from "zod";
import { parseMoneyInput } from "@/lib/money";
import { AGREEMENT_AGGREGATE_STATUSES } from "./status";
import { confirmField } from "@/lib/financeiro/confirmations";
import { futurePaymentError } from "@/lib/financeiro/date-guards";
import { PAYMENT_METHODS } from "@/lib/financeiro/types";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const requiredId = (message: string) =>
  z.preprocess((value) => Number(value), z.number().int().positive(message));

const optionalId = z.preprocess(
  (value) => (value == null || value === "" ? undefined : Number(value)),
  z.number().int().positive().optional(),
);

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const money = z.preprocess(
  (value) => (typeof value === "string" ? parseMoneyInput(value) : value),
  z.number().positive("Informe um valor maior que zero"),
);

const nonNegativeMoney = z.preprocess(
  (value) =>
    typeof value === "string"
      ? parseMoneyInput(value)
      : value === undefined
        ? 0
        : value,
  z.number().min(0, "O valor não pode ser negativo"),
);

const date = z
  .string()
  .min(1, "Informe a data")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Data inválida");

const periodMonth = z.preprocess(
  emptyToUndefined,
  z.coerce.number().int().min(1).max(12).optional(),
);
const periodYear = z.preprocess(
  emptyToUndefined,
  z.coerce.number().int().min(2000).max(2100).optional(),
);

export const AGREEMENT_SORT_KEYS = [
  "client",
  "amount",
  "dueDate",
  "installmentCount",
  "status",
  "createdAt",
  "agreementNumber",
] as const;

export const agreementFiltersSchema = z.object({
  q: optionalText(120),
  clientId: optionalId,
  processId: optionalId,
  responsibleId: optionalId,
  // Filtro "A receber/A pagar" removido da UI (módulo é exclusivamente
  // receita) — o parâmetro fica aceito no backend por compatibilidade com
  // integrações existentes e registros legados marcados como "despesa".
  type: z.enum(["receita", "despesa"]).optional(),
  // Status agregado do acordo (deriva de todas as parcelas — ver
  // computeAgreementAggregateStatus), não o status por parcela.
  status: z.enum(AGREEMENT_AGGREGATE_STATUSES).optional(),
  from: z.preprocess(emptyToUndefined, date.optional()),
  to: z.preprocess(emptyToUndefined, date.optional()),
  createdFrom: z.preprocess(emptyToUndefined, date.optional()),
  createdTo: z.preprocess(emptyToUndefined, date.optional()),
  sort: z.enum(AGREEMENT_SORT_KEYS).default("client"),
  direction: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).default(1),
  // Período global dos indicadores (independente do filtro de vencimento da
  // tabela). Sem periodMonth nem periodYear -> mês atual. Só periodYear
  // (sem mês) -> ano inteiro.
  periodMonth,
  periodYear,
});

/** Uma linha da tabela de parcelas editável no formulário (ver AcordoForm).
 * `feeAmount`/`succumbencyFeeAmount` são opcionais: quando omitidos, o
 * backend assume feeAmount = valor final da parcela (100% honorário — o
 * mesmo comportamento de sempre) e succumbencyFeeAmount = 0. */
/** Justificativa para honorário acima do valor final da parcela — exceção
 * consciente, gravada na parcela e no AuditLog. */
const feeOverrideReason = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .trim()
    .min(
      10,
      "Justifique em pelo menos 10 caracteres por que o honorário passa do valor da parcela",
    )
    .max(500)
    .optional(),
);

export const FEE_ABOVE_INSTALLMENT_MESSAGE =
  "Honorários não podem ultrapassar o valor final da parcela — corrija o valor ou informe a justificativa (feeOverrideReason).";

const installmentInput = z
  .object({
    dueDate: date,
    baseAmount: money,
    adjustmentAmount: nonNegativeMoney.default(0),
    discountAmount: nonNegativeMoney.default(0),
    customNote: optionalText(300),
    feeAmount: nonNegativeMoney.optional(),
    succumbencyFeeAmount: nonNegativeMoney.optional(),
    feeOverrideReason,
  })
  .strict()
  .superRefine((value, ctx) => {
    const final =
      value.baseAmount + value.adjustmentAmount - value.discountAmount;
    if (final <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["discountAmount"],
        message: "O valor final da parcela deve ser maior que zero",
      });
    }
    // Sucumbência é valor adicional pago pela parte contrária (arbitrado
    // pelo juiz) — não sai do valor acordado, então não entra nesta conta.
    // Só o honorário contratual é uma fatia do valor final da parcela.
    const fee = value.feeAmount ?? final;
    if (fee > final + 0.005 && !value.feeOverrideReason) {
      ctx.addIssue({
        code: "custom",
        path: ["feeAmount"],
        message: FEE_ABOVE_INSTALLMENT_MESSAGE,
      });
    }
  });

const partnerPercentage = z.preprocess(
  (value) => (typeof value === "string" ? parseMoneyInput(value) : value),
  z.number().min(0, "Mínimo 0%").max(100, "Máximo 100%"),
);

/** Tipos percentuais aceitos no acordo. `fixo` não é rateado por parcela —
 * só pela aba Parceiros do processo. `percentual_ambos` equivale, no
 * cálculo, a `percentual_contratual` com `includeSuccumbency: true`. */
export const AGREEMENT_PARTICIPATION_TYPES = [
  "percentual_contratual",
  "percentual_sucumbencia",
  "percentual_ambos",
] as const;

/** Parceiro no acordo: gravado no vínculo do PROCESSO do acordo (vale para
 * todos os acordos do processo). Só CRIA ou ATUALIZA os advogados enviados —
 * nunca remove quem não veio na lista (remoção: aba Parceiros do processo).
 * Sem `percentage`/`includeSuccumbency`/`participationType`, valem os do
 * vínculo existente ou, se o advogado ainda não está no processo, o padrão
 * do cadastro (Juliano 40, demais 50, com sucumbência,
 * `percentual_contratual`). */
const agreementPartners = z
  .array(
    z
      .object({
        lawyerId: requiredId("Selecione o advogado parceiro"),
        percentage: partnerPercentage.optional(),
        includeSuccumbency: z.boolean().optional(),
        participationType: z
          .enum(AGREEMENT_PARTICIPATION_TYPES, {
            error:
              "participationType: use percentual_contratual, percentual_sucumbencia ou percentual_ambos (fixo só pela aba Parceiros do processo)",
          })
          .optional(),
      })
      .strict(),
  )
  .max(10, "Máximo de 10 parceiros")
  .refine(
    (list) =>
      new Set(list.map((partner) => partner.lawyerId)).size === list.length,
    "O mesmo advogado aparece mais de uma vez",
  );

// `type` não vem do cliente: todo acordo novo nasce como receita. Por
// compatibilidade ele é aceito e descartado. `agreementNumber`, se vier e
// for único no tenant, é gravado; senão o backend gera. Qualquer outro
// campo desconhecido é recusado.
export const createAgreementSchema = z
  .object({
    clientId: requiredId("Selecione o cliente"),
    processId: optionalId,
    responsibleId: optionalId,
    notes: optionalText(2000),
    installments: z
      .array(installmentInput)
      .min(1, "Informe ao menos uma parcela")
      .max(120, "Máximo de 120 parcelas"),
    partners: agreementPartners.optional(),
    confirm: confirmField,
    type: z.unknown().optional(),
    agreementNumber: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .min(1, "Informe o número do acordo")
        .max(40, "Número do acordo com no máximo 40 caracteres")
        .optional(),
    ),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.partners?.length && !value.processId) {
      ctx.addIssue({
        code: "custom",
        path: ["partners"],
        message:
          "Parceiro é regra do processo — vincule o acordo a um processo para informar parceiros.",
      });
    }
  })
  .transform((value) => {
    const data = { ...value };
    delete data.type;
    return data as Omit<typeof value, "type">;
  });

/** `partners` é gravado no vínculo do processo do acordo (o informado aqui
 * ou o atual) — ver `applyAgreementPartners`. */
export const updateAgreementSchema = z
  .object({
    processId: optionalId.nullable().optional(),
    responsibleId: optionalId.nullable().optional(),
    notes: optionalText(2000).nullable().optional(),
    partners: agreementPartners.optional(),
  })
  .strict();

export const updateAgreementInstallmentSchema = z
  .object({
    baseAmount: money.optional(),
    adjustmentAmount: nonNegativeMoney.optional(),
    discountAmount: nonNegativeMoney.optional(),
    customNote: optionalText(300).nullable().optional(),
    dueDate: date.optional(),
    feeAmount: nonNegativeMoney.optional(),
    succumbencyFeeAmount: nonNegativeMoney.optional(),
    feeOverrideReason,
    paid: z.boolean().optional(),
    /** `null` limpa a baixa, como `paid: false`. */
    paidAt: z.union([
      z.null(),
      z.preprocess(emptyToUndefined, date.optional()),
    ]),
    paidAmount: money.optional(),
    canceled: z.boolean().optional(),
    cancelReason: optionalText(500),
    // Exigido pelo backend quando a parcela já foi recebida e a alteração
    // muda valor/vencimento — evita sobrescrever silenciosamente um recebimento.
    confirmPaidEdit: z.boolean().optional(),
    confirm: confirmField,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.paid === true && !value.paidAt) {
      ctx.addIssue({
        code: "custom",
        path: ["paidAt"],
        message: "Informe a data efetiva do pagamento",
      });
    }
    if (value.paid === true) {
      const error = futurePaymentError(value.paidAt);
      if (error)
        ctx.addIssue({ code: "custom", path: ["paidAt"], message: error });
    }
    if (value.paid && value.canceled) {
      ctx.addIssue({
        code: "custom",
        path: ["canceled"],
        message: "Uma parcela paga não pode ser cancelada",
      });
    }
  });

/** Baixa do repasse ao parceiro na parcela (POST .../parcelas/[id]/repasses).
 * Sem `amount`, usa todo o saldo devido ao parceiro naquela parcela. */
export const installmentPartnerPayoutSchema = z
  .object({
    partnerId: requiredId("Selecione o parceiro"),
    amount: money.optional(),
    paidAt: date,
    paymentMethod: z.preprocess(
      emptyToUndefined,
      z.enum(PAYMENT_METHODS).optional(),
    ),
    notes: optionalText(2000),
    /** Passa do devido na parcela. Exige aboveDueReason. */
    aboveDue: z.boolean().optional(),
    aboveDueReason: optionalText(500),
    /** Quitado sem sair do caixa. Exige paidOutsideReason. */
    paidOutside: z.boolean().optional(),
    paidOutsideReason: optionalText(500),
    confirm: confirmField,
  })
  .strict()
  .superRefine((value, ctx) => {
    const error = futurePaymentError(value.paidAt);
    if (error)
      ctx.addIssue({ code: "custom", path: ["paidAt"], message: error });
    if (value.aboveDue && !value.aboveDueReason) {
      ctx.addIssue({
        code: "custom",
        path: ["aboveDueReason"],
        message: "Informe o motivo do repasse acima do devido.",
      });
    }
    if (value.aboveDueReason && value.aboveDueReason.length < 3) {
      ctx.addIssue({
        code: "custom",
        path: ["aboveDueReason"],
        message: "O motivo precisa ter pelo menos 3 caracteres.",
      });
    }
    if (!value.aboveDue && value.aboveDueReason) {
      ctx.addIssue({
        code: "custom",
        path: ["aboveDue"],
        message: "Marque aboveDue para registrar o motivo da exceção.",
      });
    }
    if (value.paidOutside && !value.paidOutsideReason) {
      ctx.addIssue({
        code: "custom",
        path: ["paidOutsideReason"],
        message: "Informe o motivo do repasse pago por fora.",
      });
    }
    if (value.paidOutsideReason && value.paidOutsideReason.length < 3) {
      ctx.addIssue({
        code: "custom",
        path: ["paidOutsideReason"],
        message: "O motivo precisa ter pelo menos 3 caracteres.",
      });
    }
    if (!value.paidOutside && value.paidOutsideReason) {
      ctx.addIssue({
        code: "custom",
        path: ["paidOutside"],
        message: "Marque paidOutside para registrar o motivo da exceção.",
      });
    }
  });

/** Liga uma receita já lançada a um acordo, sem criar outro lançamento. */
export const linkExistingRevenueSchema = z
  .object({
    financialEntryId: requiredId("Informe o lançamento"),
    feeAmount: nonNegativeMoney.optional(),
    succumbencyFeeAmount: nonNegativeMoney.optional(),
    feeOverrideReason,
  })
  .strict();

export const cancelAgreementSchema = z
  .object({
    reason: z
      .string({ error: "Informe o motivo do cancelamento" })
      .trim()
      .min(3, "Informe o motivo do cancelamento")
      .max(500),
  })
  .strict();

export type AgreementFilters = z.infer<typeof agreementFiltersSchema>;
export type AgreementSortKey = (typeof AGREEMENT_SORT_KEYS)[number];
export type CancelAgreementInput = z.infer<typeof cancelAgreementSchema>;
export type AgreementInstallmentInput = z.infer<typeof installmentInput>;
export type AgreementCreateInput = z.infer<typeof createAgreementSchema>;
export type AgreementUpdateInput = z.infer<typeof updateAgreementSchema>;
export type AgreementInstallmentUpdateInput = z.infer<
  typeof updateAgreementInstallmentSchema
>;
export type LinkExistingRevenueInput = z.infer<
  typeof linkExistingRevenueSchema
>;
export type InstallmentPartnerPayoutInput = z.infer<
  typeof installmentPartnerPayoutSchema
>;
