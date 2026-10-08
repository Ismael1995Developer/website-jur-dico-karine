/**
 * Adapter de Acordos para o motor de importação/exportação — liga o motor
 * genérico às regras REAIS do módulo de acordos. Fonte de verdade:
 * `src/lib/acordos/*`.
 *
 * Granularidade do cabeçalho: a importação cria/atualiza o ACORDO (cliente,
 * processo, responsável, nº, plano de parcelamento ao criar). Parcelas
 * individuais (pagamento, valor/vencimento de UMA parcela) não são editáveis
 * em massa por Excel nesta funcionalidade — use a tela do acordo para isso.
 * A exportação ainda mostra o total e a situação das parcelas, só como
 * referência de leitura (reimportar essas colunas não faz nada).
 */
import { prisma } from "@/lib/prisma";
import {
  collectCreateWarnings,
  createAgreement,
  deleteAgreement,
  getAgreement,
  updateAgreement,
} from "@/lib/acordos/repository";
import {
  createAgreementSchema,
  updateAgreementSchema,
} from "@/lib/acordos/validation";
import type {
  AgreementDTO,
  AgreementInstallmentDTO,
} from "@/lib/acordos/types";
import {
  buildUniformInstallments,
  type AgreementFrequency,
  type AgreementStatus,
} from "@/lib/acordos/status";
import { formatCnj } from "@/lib/processos/cnj";
import { formatBRL } from "@/lib/financeiro/labels";
import {
  formatBrDate,
  parseBrDateToDateKey,
  parseDigitsCell,
  parseIntCell,
  parseMoneyCell,
  parseTextCell,
  resolveLabeledCell,
} from "../br-format";
import { cellPolicyValue } from "../cell-policy";
import { computeFieldChanges } from "../diff";
import {
  resolveClientReference,
  resolveIdentity,
  resolveProcessReference,
} from "../identity-resolution";
import type {
  ColumnDef,
  EmptyCellPolicy,
  EntityAdapter,
  FieldChange,
  IdentityResolution,
  MappedRow,
  ValidationResult,
} from "../types";
import { zodErrors } from "../zod-helpers";
import { formatInstantDateBR } from "@/lib/datas";

const TYPE_OPTIONS = [
  { value: "receita", label: "A receber" },
  { value: "despesa", label: "A pagar" },
];
const FREQUENCY_OPTIONS = [
  { value: "weekly", label: "Semanal" },
  { value: "fortnightly", label: "Quinzenal" },
  { value: "monthly", label: "Mensal" },
];
const STATUS_LABELS: Record<AgreementStatus, string> = {
  previsto: "Previsto",
  pendente: "Pendente",
  parcial: "Parcial",
  pago: "Pago",
  atrasado: "Atrasado",
  cancelado: "Cancelado",
};

export const AGREEMENT_COLUMNS: ColumnDef[] = [
  {
    key: "id",
    header: "ID do sistema",
    description:
      "Identificador único do acordo. Preencha ao atualizar; nunca altere o valor exportado.",
    valueType: "int",
    readOnly: true,
    identifier: true,
  },
  {
    key: "externalCode",
    header: "Código externo",
    description:
      "Identificador de outro sistema (opcional). Depois de definido, localiza o acordo em vez do ID.",
    valueType: "string",
    identifier: true,
  },
  {
    key: "agreementNumber",
    header: "Número do acordo",
    description:
      "Gerado automaticamente pelo sistema ao criar (não editável). Serve para localizar o acordo numa atualização.",
    valueType: "string",
    identifier: true,
    readOnly: true,
  },
  {
    key: "clientId",
    header: "Cliente ID",
    description:
      "ID do sistema do cliente. Prioridade 1. Usado só ao CRIAR — o cliente de um acordo não muda depois.",
    valueType: "int",
    identifier: true,
    createOnly: true,
  },
  {
    key: "clientExternalCode",
    header: "Código externo do cliente",
    description: "Código externo do cliente. Prioridade 2.",
    valueType: "string",
    identifier: true,
    createOnly: true,
  },
  {
    key: "clientDocument",
    header: "CPF/CNPJ do cliente",
    description:
      "CPF ou CNPJ do cliente. Prioridade 3. Nunca relacione só pelo nome.",
    valueType: "string",
    identifier: true,
    createOnly: true,
    example: "123.456.789-00",
  },
  {
    key: "clientName",
    header: "Nome do cliente",
    description: "Só para conferência visual — não é usado para localizar.",
    valueType: "string",
    readOnly: true,
  },
  {
    key: "processId",
    header: "Processo ID",
    description:
      "ID do sistema do processo vinculado (opcional). Prioridade 1.",
    valueType: "int",
    identifier: true,
  },
  {
    key: "processExternalCode",
    header: "Código externo do processo",
    description: "Código externo do processo (opcional). Prioridade 2.",
    valueType: "string",
    identifier: true,
  },
  {
    key: "processNumberRef",
    header: "Número do processo",
    description: "Número do processo vinculado (opcional). Prioridade 3.",
    valueType: "string",
    identifier: true,
  },
  {
    key: "type",
    header: "Tipo",
    description:
      "Somente leitura — todo acordo novo é sempre uma receita a receber.",
    valueType: "enum",
    readOnly: true,
    listSource: {
      kind: "enum",
      values: TYPE_OPTIONS.map((o) => o.value),
      labels: Object.fromEntries(TYPE_OPTIONS.map((o) => [o.value, o.label])),
    },
  },
  {
    key: "installmentCount",
    header: "Quantidade de parcelas",
    description: "Número de parcelas do acordo (1 a 120). Usado só ao CRIAR.",
    valueType: "int",
    required: true,
    createOnly: true,
    example: "6",
  },
  {
    key: "installmentAmount",
    header: "Valor da parcela",
    description:
      "Valor de CADA parcela, em reais (todas as parcelas nascem com o mesmo valor). Usado só ao CRIAR.",
    valueType: "money",
    required: true,
    createOnly: true,
    example: "500,00",
  },
  {
    key: "totalAmount",
    header: "Valor total (bruto)",
    description:
      "Quantidade de parcelas × valor da parcela — informativo, calculado pelo sistema.",
    valueType: "money",
    readOnly: true,
  },
  {
    key: "totalFeeAmount",
    header: "Honorários",
    description:
      "Soma dos honorários contratuais de todas as parcelas (parte do escritório).",
    valueType: "money",
    readOnly: true,
  },
  {
    key: "totalSuccumbencyFeeAmount",
    header: "Honorários sucumbenciais",
    description:
      "Soma dos honorários sucumbenciais de todas as parcelas (parte do escritório).",
    valueType: "money",
    readOnly: true,
  },
  {
    key: "totalClientAmount",
    header: "Valor líquido do cliente",
    description:
      "Valor total menos honorários e honorários sucumbenciais — parte destinada ao cliente (nunca é receita do escritório).",
    valueType: "money",
    readOnly: true,
  },
  {
    key: "firstDueDate",
    header: "Data da primeira parcela",
    description: "Vencimento da 1ª parcela. Usado só ao CRIAR.",
    valueType: "date",
    required: true,
    createOnly: true,
    example: "05/09/2026",
  },
  {
    key: "frequency",
    header: "Periodicidade das parcelas",
    description: "Intervalo entre as parcelas. Usado só ao CRIAR.",
    valueType: "enum",
    createOnly: true,
    listSource: {
      kind: "enum",
      values: FREQUENCY_OPTIONS.map((o) => o.value),
      labels: Object.fromEntries(
        FREQUENCY_OPTIONS.map((o) => [o.value, o.label]),
      ),
    },
    example: "Mensal",
  },
  {
    key: "responsibleId",
    header: "Responsável",
    description:
      "Nome de um usuário ativo responsável pelo acordo, ou o ID dele.",
    valueType: "enum",
    listSource: { kind: "userLookup" },
  },
  {
    key: "notes",
    header: "Observações",
    description: "Anotações livres sobre o acordo.",
    valueType: "string",
  },
  {
    key: "status",
    header: "Situação das parcelas",
    description:
      'Resumo somente leitura (ex.: "2 pagas, 4 previstas") — parcelas não são editadas em massa por aqui.',
    valueType: "string",
    readOnly: true,
  },
  {
    key: "lastPaymentDate",
    header: "Último pagamento",
    description:
      "Data do pagamento mais recente entre as parcelas (vazio se nenhuma foi paga ainda).",
    valueType: "date",
    readOnly: true,
  },
  {
    key: "createdAt",
    header: "Data de cadastro",
    description: "Data em que o acordo foi cadastrado no sistema.",
    valueType: "date",
    readOnly: true,
  },
];

const FIELD_LABELS = Object.fromEntries(
  AGREEMENT_COLUMNS.map((c) => [c.key, c.header]),
);

interface UserResolution {
  value: number | undefined;
  error?: string;
}

async function resolveResponsibleValue(raw: unknown): Promise<UserResolution> {
  const text = parseTextCell(raw);
  if (text === undefined) return { value: undefined };
  const direct = parseIntCell(raw);
  if (direct !== undefined) return { value: direct };
  const users = await prisma.user.findMany({
    where: { active: true },
    select: { id: true, name: true },
  });
  const match = resolveLabeledCell(
    raw,
    users.map((u) => ({ value: String(u.id), label: u.name })),
  );
  if (!match)
    return {
      value: undefined,
      error: `Responsável "${text}" não encontrado entre os usuários ativos.`,
    };
  return { value: Number(match) };
}

type ClientRefResult =
  | { ok: true; clientId: number }
  | { ok: false; error: { field: string; message: string } };

async function resolveClientForCreate(
  row: MappedRow,
): Promise<ClientRefResult> {
  const providedId = parseIntCell(row.clientId) ?? null;
  const externalCode = parseTextCell(row.clientExternalCode) ?? null;
  const naturalKey = parseDigitsCell(row.clientDocument) ?? null;
  const resolution = await resolveClientReference({
    providedId,
    externalCode,
    naturalKey,
  });
  return interpretClientResolution(resolution);
}

function interpretClientResolution(
  resolution: IdentityResolution,
): ClientRefResult {
  if (resolution.status === "found")
    return { ok: true, clientId: resolution.id };
  if (resolution.status === "invalid_id") {
    return {
      ok: false,
      error: {
        field: "clientId",
        message: `Cliente com ID "${resolution.providedId}" não encontrado.`,
      },
    };
  }
  if (resolution.status === "ambiguous") {
    return {
      ok: false,
      error: {
        field: "clientId",
        message: "Duplicidade ambígua ao localizar o cliente — informe o ID.",
      },
    };
  }
  return {
    ok: false,
    error: {
      field: "clientId",
      message:
        "Cliente não encontrado — confira Cliente ID, código externo do cliente ou CPF/CNPJ do cliente.",
    },
  };
}

type ProcessRefResult =
  | { ok: true; processId: number }
  | { ok: false; error: { field: string; message: string } }
  | { ok: "skip" }
  | { ok: "clear" };

async function resolveProcessForRow(
  row: MappedRow,
  mode: "create" | "update",
  policy: EmptyCellPolicy,
): Promise<ProcessRefResult> {
  const providedId = parseIntCell(row.processId) ?? null;
  const externalCode = parseTextCell(row.processExternalCode) ?? null;
  const naturalKey = parseDigitsCell(row.processNumberRef) ?? null;
  const anyValue =
    providedId != null || Boolean(externalCode) || Boolean(naturalKey);

  if (!anyValue) {
    if (mode === "create") return { ok: "skip" };
    const anyMapped =
      "processId" in row ||
      "processExternalCode" in row ||
      "processNumberRef" in row;
    if (!anyMapped) return { ok: "skip" };
    return policy === "CLEAR" ? { ok: "clear" } : { ok: "skip" };
  }

  const resolution = await resolveProcessReference({
    providedId,
    externalCode,
    naturalKey,
  });
  if (resolution.status === "found")
    return { ok: true, processId: resolution.id };
  if (resolution.status === "invalid_id") {
    return {
      ok: false,
      error: {
        field: "processId",
        message: `Processo com ID "${resolution.providedId}" não encontrado.`,
      },
    };
  }
  if (resolution.status === "ambiguous") {
    return {
      ok: false,
      error: {
        field: "processId",
        message: "Duplicidade ambígua ao localizar o processo — informe o ID.",
      },
    };
  }
  return {
    ok: false,
    error: {
      field: "processId",
      message:
        "Processo não encontrado — confira Processo ID, código externo do processo ou número do processo.",
    },
  };
}

function summarizeStatuses(installments: AgreementInstallmentDTO[]): string {
  if (installments.length === 0) return "Sem parcelas";
  const counts = new Map<AgreementStatus, number>();
  for (const installment of installments) {
    counts.set(installment.status, (counts.get(installment.status) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([status, count]) => `${count} ${STATUS_LABELS[status].toLowerCase()}`)
    .join(", ");
}

export const agreementAdapter: EntityAdapter<
  AgreementDTO,
  Record<string, unknown>,
  Record<string, unknown>
> = {
  kind: "Agreement",
  label: "Acordos",
  sheetName: "Acordos",
  columns: AGREEMENT_COLUMNS,
  instructions: [
    {
      title: "O que a atualização por Excel altera",
      lines: [
        "Só campos do cabeçalho do acordo: processo vinculado, responsável, número e observações. " +
          "Parcelas (valor, vencimento, pagamento) não são alteradas em massa por aqui — edite pela tela do acordo.",
      ],
    },
    {
      title: "Como relacionar ao cliente e ao processo",
      lines: [
        "Cliente: ID/código externo/CPF-CNPJ do cliente — só ao criar (o cliente de um acordo não muda depois). " +
          "Processo: ID/código externo/número do processo — opcional, pode ser definido ou trocado a qualquer momento.",
      ],
    },
    {
      title: "Duplicidade",
      lines: ["Verificada por ID, código externo e número do acordo."],
    },
  ],

  async resolveIdentity(row: MappedRow): Promise<IdentityResolution> {
    const id = parseIntCell(row.id) ?? null;
    const externalCode = parseTextCell(row.externalCode) ?? null;
    const agreementNumber = parseTextCell(row.agreementNumber) ?? null;

    return resolveIdentity({
      providedId: id,
      externalCode,
      lookupById: (lookupId) =>
        prisma.agreement.findUnique({
          where: { id: lookupId },
          select: { id: true },
        }),
      lookupByExternalCode: (code) =>
        prisma.agreement.findMany({
          where: { externalCode: code },
          select: { id: true },
        }),
      lookupByNaturalKey: () => {
        if (!agreementNumber) return Promise.resolve([]);
        return prisma.agreement.findMany({
          where: { agreementNumber },
          select: { id: true },
        });
      },
      naturalKeyMatchedBy: "NUMBER",
    });
  },

  async buildCreateInput(
    row,
  ): Promise<ValidationResult<Record<string, unknown>>> {
    const errors: { field: string; message: string }[] = [];

    const clientResult = await resolveClientForCreate(row);
    if (clientResult.ok === false) errors.push(clientResult.error);

    const processResult = await resolveProcessForRow(row, "create", "IGNORE");
    if (processResult.ok === false) errors.push(processResult.error);

    const responsible = await resolveResponsibleValue(row.responsibleId);
    if (responsible.error)
      errors.push({ field: "responsibleId", message: responsible.error });

    const installmentCount = parseIntCell(row.installmentCount);
    const installmentAmount =
      parseMoneyCell(row.installmentAmount) ?? undefined;
    const firstDueDate = parseBrDateToDateKey(row.firstDueDate) ?? undefined;
    if (!installmentCount)
      errors.push({
        field: "installmentCount",
        message: "Informe a quantidade de parcelas.",
      });
    if (installmentAmount === undefined)
      errors.push({
        field: "installmentAmount",
        message: "Informe o valor da parcela.",
      });
    if (!firstDueDate)
      errors.push({
        field: "firstDueDate",
        message: "Informe a data da primeira parcela.",
      });

    if (errors.length > 0) return { success: false, errors };

    // Importação em massa não personaliza parcela a parcela — todas nascem
    // iguais (mesmo comportamento de antes). Reforço/desconto por parcela é
    // feito na tela do acordo depois de criado.
    const installments = buildUniformInstallments(
      installmentCount!,
      installmentAmount!,
      firstDueDate!,
      (resolveLabeledCell(row.frequency, FREQUENCY_OPTIONS) as
        | AgreementFrequency
        | undefined) ?? "monthly",
    );

    const candidate = {
      clientId: clientResult.ok === true ? clientResult.clientId : undefined,
      processId:
        processResult.ok === true ? processResult.processId : undefined,
      responsibleId: responsible.value,
      notes: parseTextCell(row.notes),
      installments,
    };

    const parsed = createAgreementSchema.safeParse(candidate);
    if (!parsed.success)
      return { success: false, errors: zodErrors(parsed.error) };
    const externalCode = parseTextCell(row.externalCode);
    return {
      success: true,
      data: {
        ...parsed.data,
        ...(externalCode !== undefined ? { externalCode } : {}),
      },
    };
  },

  async buildUpdateInput(
    row,
    _existing,
    policy,
  ): Promise<ValidationResult<Record<string, unknown>>> {
    const errors: { field: string; message: string }[] = [];

    const processResult = await resolveProcessForRow(row, "update", policy);
    if (processResult.ok === false) errors.push(processResult.error);

    let responsibleId: number | null | undefined;
    if ("responsibleId" in row) {
      const responsible = await resolveResponsibleValue(row.responsibleId);
      if (responsible.error)
        errors.push({ field: "responsibleId", message: responsible.error });
      responsibleId =
        responsible.value ?? (policy === "CLEAR" ? null : undefined);
    }

    if (errors.length > 0) return { success: false, errors };

    const processId =
      processResult.ok === true
        ? processResult.processId
        : processResult.ok === "clear"
          ? null
          : undefined;

    const candidate = {
      processId,
      responsibleId,
      notes: cellPolicyValue(row, "notes", parseTextCell, policy),
    };

    const parsed = updateAgreementSchema.safeParse(candidate);
    if (!parsed.success)
      return { success: false, errors: zodErrors(parsed.error) };
    const externalCode = cellPolicyValue(
      row,
      "externalCode",
      parseTextCell,
      policy,
    );
    return {
      success: true,
      data: {
        ...parsed.data,
        ...(externalCode !== undefined ? { externalCode } : {}),
      },
    };
  },

  diffFields(existing, input): FieldChange[] {
    const flatExisting: Record<string, unknown> = {
      processId: existing.processId,
      responsibleId: existing.responsibleId,
      notes: existing.notes,
    };
    return computeFieldChanges(flatExisting, input, FIELD_LABELS);
  },

  async createWarnings(input) {
    const warnings = await collectCreateWarnings(
      input as unknown as Parameters<typeof collectCreateWarnings>[0],
      null,
    );
    return warnings.map((warning) => warning.message);
  },

  // Fase 1.2: importação/exportação em massa ainda não migrada para tenant
  // context (onda MT-4) — `null` preserva o comportamento atual. Os avisos
  // já viraram "revisar" na linha (`createWarnings` + row-processor).
  async create(input, actorId) {
    return createAgreement(
      input as unknown as Parameters<typeof createAgreement>[0],
      null,
      actorId,
      { skipWarnings: true },
    );
  },

  async update(id, input, actorId) {
    return updateAgreement(
      id,
      null,
      input as unknown as Parameters<typeof updateAgreement>[2],
      actorId,
    );
  },

  async getById(id) {
    return getAgreement(id, null);
  },

  /** Nada referencia Agreement por FK — mas uma parcela já paga/cancelada representa dinheiro que já se moveu; não é seguro reverter silenciosamente. */
  async countDependents(id) {
    const agreement = await prisma.agreement.findUnique({
      where: { id },
      select: {
        installments: {
          select: {
            financialEntry: { select: { paidAt: true, canceledAt: true } },
          },
        },
      },
    });
    if (!agreement) return 0;
    return agreement.installments.filter(
      (i) => i.financialEntry.paidAt || i.financialEntry.canceledAt,
    ).length;
  },

  async remove(id, actorId) {
    await deleteAgreement(id, null, actorId);
  },

  toExportRow(record: AgreementDTO): Record<string, unknown> {
    const total = record.installments.reduce((sum, i) => sum + i.amount, 0);
    const totalFee = record.installments.reduce(
      (sum, i) => sum + i.feeAmount,
      0,
    );
    const totalSuccumbencyFee = record.installments.reduce(
      (sum, i) => sum + i.succumbencyFeeAmount,
      0,
    );
    const totalClient = record.installments.reduce(
      (sum, i) => sum + i.clientAmount,
      0,
    );
    const paidDates = record.installments
      .map((i) => i.paidAt)
      .filter((d): d is string => Boolean(d));
    const lastPaymentDate = paidDates.length
      ? paidDates.reduce((latest, d) => (d > latest ? d : latest))
      : null;
    const first = record.installments[0];
    return {
      id: record.id,
      externalCode:
        (record as unknown as { externalCode?: string | null }).externalCode ??
        "",
      agreementNumber: record.agreementNumber ?? "",
      clientId: record.clientId,
      clientExternalCode: "",
      clientDocument: "",
      clientName: record.clientName,
      processId: record.processId ?? "",
      processExternalCode: "",
      processNumberRef: record.processNumber
        ? formatCnj(record.processNumber)
        : "",
      type:
        TYPE_OPTIONS.find((o) => o.value === record.type)?.label ?? record.type,
      installmentCount: record.installments.length,
      installmentAmount: first ? formatBRL(first.amount) : "",
      totalAmount: formatBRL(total),
      totalFeeAmount: formatBRL(totalFee),
      totalSuccumbencyFeeAmount: formatBRL(totalSuccumbencyFee),
      totalClientAmount: formatBRL(totalClient),
      firstDueDate: first ? formatBrDate(first.dueDate) : "",
      frequency: "",
      responsibleId: record.responsibleName ?? "",
      notes: record.notes ?? "",
      status: summarizeStatuses(record.installments),
      lastPaymentDate: lastPaymentDate ? formatBrDate(lastPaymentDate) : "",
      createdAt: formatInstantDateBR(record.createdAt, ""),
    };
  },
};
