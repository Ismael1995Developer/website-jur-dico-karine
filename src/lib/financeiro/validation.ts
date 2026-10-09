/**
 * Schemas de validação (Zod) do módulo Financeiro — fonte única para API e
 * formulário. Campos vazios viram `undefined`; `installmentCount` > 1 indica
 * um título parcelado (o repositório gera as parcelas).
 *
 * Todos os schemas de escrita são ESTRITOS: campo desconhecido é 400, nunca
 * descartado em silêncio (antes um PATCH com `status` respondia 200 sem
 * mudar nada).
 */

import { z } from "zod";
import { ENTRY_SORT_KEYS, ENTRY_TYPES, PAYMENT_METHODS } from "./types";
import { parseMoneyInput } from "@/lib/money";
import { dateOnlyKey } from "@/lib/datas";
import { confirmField } from "./confirmations";
import { futurePaymentError } from "./date-guards";
import { COMPETENCE_FORMAT_MESSAGE, parseCompetenceMonth } from "./competence";

const emptyToUndef = (v: unknown): unknown =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

export const optStr = (max = 255) =>
  z.preprocess(emptyToUndef, z.string().trim().max(max).optional());

const optId = z.preprocess(
  (v) => (v === "" || v == null ? undefined : Number(v)),
  z.number().int().positive().optional(),
);

const requiredDate = (msg: string) =>
  z.preprocess(
    (v) => (v == null ? "" : v),
    z
      .string()
      .min(1, msg)
      .refine((v) => !Number.isNaN(new Date(v).getTime()), "Data inválida"),
  );

const optDate = z.preprocess(
  emptyToUndef,
  z
    .string()
    .refine((v) => !Number.isNaN(new Date(v).getTime()), "Data inválida")
    .optional(),
);

export const toMoney = (v: unknown): unknown => {
  if (v === "" || v == null) return undefined;
  if (typeof v === "string") return parseMoneyInput(v);
  return v;
};

export const optMethod = z.preprocess(
  emptyToUndef,
  z.enum(PAYMENT_METHODS).optional(),
);

/** Situação de pagamento aceita na criação (o resto é derivado). */
export const CREATE_PAYMENT_STATUSES = ["pendente", "pago", "parcial"] as const;

/** Tolerância de meio centavo nas comparações de valor. */
const CENT = 0.005;

type IssueCtx = z.RefinementCtx;

/** Mês de competência "MM-AAAA" (ou "MM/AAAA") → "AAAA-MM-01". */
const competenceField = z.preprocess(
  emptyToUndef,
  z
    .string()
    .transform((value, ctx) => {
      const key = parseCompetenceMonth(value);
      if (!key) {
        ctx.addIssue({ code: "custom", message: COMPETENCE_FORMAT_MESSAGE });
        return z.NEVER;
      }
      return key;
    })
    .optional(),
);

const PARTNER_PAYOUT_HINT =
  "Repasse a parceiro não é lançado pelo Financeiro: use POST /api/painel/acordos/{id}/parcelas/{parcelaId}/repasses (botão “Repasse” na parcela do acordo). Assim ele abate a parte do parceiro uma vez só e não conta como despesa do escritório.";

/** Orientação no 400 quando chegam campos de repasse no POST/PATCH do
 * Financeiro (item 15). */
export const FINANCE_FIELD_HINTS: Record<string, string> = {
  partnerPayoutInstallmentId: PARTNER_PAYOUT_HINT,
  partnerLawyerId: PARTNER_PAYOUT_HINT,
  partnerId: PARTNER_PAYOUT_HINT,
};

function refuseFuturePayment(paidAt: string | undefined, ctx: IssueCtx) {
  const error = futurePaymentError(paidAt);
  if (error) ctx.addIssue({ code: "custom", path: ["paidAt"], message: error });
}

export const createEntrySchema = z
  .object({
    type: z.enum(ENTRY_TYPES),
    description: z.string().trim().min(2, "Informe a descrição").max(255),
    amount: z.preprocess(
      toMoney,
      z.number().positive("Informe um valor válido"),
    ),
    dueDate: requiredDate("Informe o vencimento"),
    category: optStr(60),
    paymentMethod: optMethod,
    /** Obrigatório só para receita — despesa administrativa (pró-labore,
     * aluguel, softwares…) não tem cliente vinculado (Épico 01). */
    clientId: optId,
    /** Só faz sentido junto de um cliente — validado no repositório. */
    processId: optId,
    notes: optStr(2000),
    /** > 1 gera um título parcelado a partir de `amount` (valor total). */
    installmentCount: z.preprocess(
      (v) => (v === "" || v == null ? undefined : Number(v)),
      z.number().int().min(1).max(120).optional(),
    ),
    /** Criar já pago/parcial (só lançamento avulso). Sem `status`, é
     * deduzido de `paidAt`/`paidAmount`; sem nenhum deles, pendente. */
    status: z.preprocess(
      emptyToUndef,
      z.enum(CREATE_PAYMENT_STATUSES).optional(),
    ),
    paidAt: optDate,
    paidAmount: z.preprocess(
      toMoney,
      z.number().positive("Informe o valor efetivamente pago").optional(),
    ),
    /** "MM-AAAA". Omitido = mês do vencimento. */
    competenceMonth: competenceField,
    confirm: confirmField,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.type === "receita" && !value.clientId) {
      ctx.addIssue({
        code: "custom",
        path: ["clientId"],
        message: "Selecione o cliente",
      });
    }
    const wantsPayment =
      value.status === "pago" ||
      value.status === "parcial" ||
      value.paidAt !== undefined ||
      value.paidAmount !== undefined;
    if (!wantsPayment) return;

    if (value.status === "pendente") {
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message:
          'Lançamento "pendente" não leva data nem valor pago — use "pago" ou "parcial".',
      });
      return;
    }
    if ((value.installmentCount ?? 1) > 1) {
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message:
          "Baixa na criação só vale para lançamento avulso — dê baixa em cada parcela depois.",
      });
    }
    if (!value.paidAt) {
      ctx.addIssue({
        code: "custom",
        path: ["paidAt"],
        message: "Informe a data efetiva do pagamento",
      });
    }
    refuseFuturePayment(value.paidAt, ctx);
    const paid = value.paidAmount ?? value.amount;
    if (value.status === "parcial") {
      if (value.paidAmount === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["paidAmount"],
          message: "Informe o valor pago no pagamento parcial",
        });
      } else if (paid >= value.amount - CENT) {
        ctx.addIssue({
          code: "custom",
          path: ["paidAmount"],
          message:
            'No pagamento parcial o valor pago deve ser menor que o valor — se quitou, use "pago".',
        });
      }
    }
    if (value.status === "pago" && paid < value.amount - CENT) {
      ctx.addIssue({
        code: "custom",
        path: ["paidAmount"],
        message:
          'Valor pago menor que o valor do lançamento — use "parcial" (o saldo fica em aberto).',
      });
    }
  });

export const updateEntrySchema = z
  .object({
    description: optStr(255),
    amount: z.preprocess(
      toMoney,
      z.number().positive("Informe um valor válido").optional(),
    ),
    dueDate: optDate,
    category: optStr(60),
    paymentMethod: optMethod,
    notes: optStr(2000),
    clientId: optId,
    processId: optId.nullable().optional(),
    paid: z.boolean().optional(),
    paidAt: optDate,
    paidAmount: z.preprocess(
      toMoney,
      z.number().positive("Informe o valor efetivamente pago").optional(),
    ),
    canceled: z.boolean().optional(),
    cancelReason: optStr(500),
    /** "MM-AAAA"; `null` limpa (volta a valer o mês do vencimento). */
    competenceMonth: z.union([z.null(), competenceField]),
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
    if (value.paid === true) refuseFuturePayment(value.paidAt, ctx);
    if (value.canceled === true && !value.cancelReason) {
      ctx.addIssue({
        code: "custom",
        path: ["cancelReason"],
        message: "Informe o motivo do cancelamento",
      });
    }
    if (value.paid === true && value.canceled === true) {
      ctx.addIssue({
        code: "custom",
        path: ["canceled"],
        message: "Não é possível dar baixa e cancelar na mesma operação",
      });
    }
  });

/* ------------------------------ listagem ------------------------------ */

export const ENTRY_LIST_STATUSES = [
  "pago",
  "parcial",
  "vencido",
  "pendente",
  "cancelado",
  "aberto",
] as const;

const optDateKey = z.preprocess(
  emptyToUndef,
  z
    .string()
    .refine((v) => dateOnlyKey(v) === v, "Use o formato AAAA-MM-DD")
    .optional(),
);

const booleanParam = z.preprocess(
  emptyToUndef,
  z.enum(["true", "false"]).optional(),
);

/** Query string de GET /api/painel/financeiro. Estrita: parâmetro
 * desconhecido ou valor inválido é 400 (antes era ignorado em silêncio). */
export const listEntriesQuerySchema = z
  .object({
    q: optStr(120),
    type: z.preprocess(emptyToUndef, z.enum(ENTRY_TYPES).optional()),
    status: z.preprocess(emptyToUndef, z.enum(ENTRY_LIST_STATUSES).optional()),
    clientId: optId,
    from: optDateKey,
    to: optDateKey,
    page: z.preprocess(emptyToUndef, z.coerce.number().int().min(1).optional()),
    pageSize: z.preprocess(
      emptyToUndef,
      z.coerce.number().int().min(1).max(100).optional(),
    ),
    sort: z.preprocess(
      emptyToUndef,
      z.enum(ENTRY_SORT_KEYS).default("dueDate"),
    ),
    order: z.preprocess(emptyToUndef, z.enum(["asc", "desc"]).default("asc")),
    /** Padrão `true` (comportamento de sempre da tela). `false` exclui
     * cancelados — exceto quando `status=cancelado`, que pede justamente
     * eles. */
    includeCanceled: booleanParam.transform((v) => v !== "false"),
    /** Paginação por cursor (estável): devolvido em `nextCursor`. Não se
     * combina com `page`. */
    cursor: optStr(500),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.cursor && value.page) {
      ctx.addIssue({
        code: "custom",
        path: ["cursor"],
        message: "Use `cursor` ou `page`, não os dois.",
      });
    }
    refinePeriod(value, ctx);
  });

function refinePeriod(
  value: { from?: string; to?: string },
  ctx: z.RefinementCtx,
): void {
  if (value.from && value.to && value.from > value.to) {
    ctx.addIssue({
      code: "custom",
      path: ["to"],
      message: "`to` não pode ser anterior a `from`.",
    });
  }
}

/** `GET /financeiro/resumo` — os cards da tela, com o mesmo recorte de
 * período (por vencimento) e cliente opcional. */
export const financeSummaryQuerySchema = z
  .object({
    from: optDateKey,
    to: optDateKey,
    clientId: optId,
  })
  .strict()
  .superRefine(refinePeriod);

export type EntryCreateInput = z.infer<typeof createEntrySchema>;
export type EntryUpdateInput = z.infer<typeof updateEntrySchema>;
export type EntryListQuery = z.infer<typeof listEntriesQuerySchema>;
