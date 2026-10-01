/**
 * Adapter de Processos para o motor de importação/exportação — liga o motor
 * genérico às regras REAIS do módulo de processos. Fonte de verdade:
 * `src/lib/processos/*`. O vínculo com o cliente é resolvido por ID/código
 * externo/CPF-CNPJ do CLIENTE (nunca pelo nome) — ver `resolveClientReference`.
 */
import { prisma } from "@/lib/prisma";
import {
  countProcessDependents,
  createProcess,
  deleteProcess,
  getProcessDetail,
  updateProcess,
} from "@/lib/processos/process-repository";
import {
  createProcessSchema,
  updateProcessNullableSchema,
} from "@/lib/processos/validation";
import {
  AREA_LABELS,
  PRIORITY_LABELS,
  PROCESS_STATUS_LABELS,
} from "@/lib/processos/labels";
import {
  PROCESS_AREAS,
  PROCESS_PRIORITIES,
  PROCESS_STATUSES,
} from "@/lib/processos/types";
import type { ProcessDetailDTO } from "@/lib/processos/types";
import { formatCnj } from "@/lib/processos/cnj";
import { listOptions } from "@/lib/config/options-repository";
import { formatBRL } from "@/lib/financeiro/labels";
import {
  parseDigitsCell,
  parseIntCell,
  parseMoneyCell,
  parseTextCell,
  resolveLabeledCell,
} from "../br-format";
import { cellPolicyValue, requiredCellValue } from "../cell-policy";
import { computeFieldChanges } from "../diff";
import {
  resolveClientReference,
  resolveIdentity,
} from "../identity-resolution";
import type {
  ColumnDef,
  EmptyCellPolicy,
  EntityAdapter,
  FieldChange,
  IdentityResolution,
  MappedRow,
} from "../types";
import { zodErrors } from "../zod-helpers";
import { formatInstantDateBR } from "@/lib/datas";

const STATUS_OPTIONS = PROCESS_STATUSES.map((s) => ({
  value: s,
  label: PROCESS_STATUS_LABELS[s] ?? s,
}));
const PRIORITY_OPTIONS = PROCESS_PRIORITIES.map((p) => ({
  value: p,
  label: PRIORITY_LABELS[p] ?? p,
}));
const AREA_FALLBACK = PROCESS_AREAS.map((a) => ({
  value: a,
  label: AREA_LABELS[a] ?? a,
}));

export const PROCESS_COLUMNS: ColumnDef[] = [
  {
    key: "id",
    header: "ID do sistema",
    description:
      "Identificador único do processo. Preencha ao atualizar; nunca altere o valor exportado.",
    valueType: "int",
    readOnly: true,
    identifier: true,
  },
  {
    key: "externalCode",
    header: "Código externo",
    description:
      "Identificador de outro sistema (opcional). Depois de definido, localiza o processo em vez do ID.",
    valueType: "string",
    identifier: true,
  },
  {
    key: "processNumber",
    header: "Número do processo (CNJ)",
    description: "Número único do processo — 20 dígitos, com ou sem máscara.",
    valueType: "string",
    required: true,
    identifier: true,
    example: "0001234-56.2026.8.21.0011",
  },
  {
    key: "internalNumber",
    header: "Número interno",
    description: "Número/pasta interna do escritório (opcional).",
    valueType: "string",
  },
  {
    key: "clientId",
    header: "Cliente ID",
    description:
      "ID do sistema do cliente já cadastrado. Prioridade 1 para localizar o cliente.",
    valueType: "int",
    identifier: true,
  },
  {
    key: "clientExternalCode",
    header: "Código externo do cliente",
    description:
      "Código externo do cliente. Prioridade 2 (usado se o Cliente ID estiver vazio).",
    valueType: "string",
    identifier: true,
  },
  {
    key: "clientDocument",
    header: "CPF/CNPJ do cliente",
    description:
      "CPF ou CNPJ do cliente. Prioridade 3. Nunca relacione só pelo nome — use um destes três.",
    valueType: "string",
    identifier: true,
    example: "123.456.789-00",
  },
  {
    key: "clientName",
    header: "Nome do cliente",
    description:
      "Só para conferência visual — não é usado para localizar o cliente.",
    valueType: "string",
    readOnly: true,
  },
  {
    key: "area",
    header: "Área jurídica",
    description:
      "Área de atuação do processo (lista configurável em Configurações).",
    valueType: "enum",
    required: true,
    listSource: {
      kind: "systemOption",
      optionKind: "area",
      fallback: AREA_FALLBACK,
    },
    example: "Trabalhista",
  },
  {
    key: "court",
    header: "Tribunal / Vara",
    description: "Tribunal ou vara do processo.",
    valueType: "string",
  },
  {
    key: "state",
    header: "UF",
    description: "Sigla do estado (UF) da comarca — ex.: RS, SP.",
    valueType: "string",
    example: "RS",
  },
  {
    key: "district",
    header: "Comarca",
    description: "Comarca do processo.",
    valueType: "string",
  },
  {
    key: "opposingParty",
    header: "Parte contrária",
    description: "Nome da parte contrária (texto livre).",
    valueType: "string",
  },
  {
    key: "status",
    header: "Status",
    description: "Situação atual do processo.",
    valueType: "enum",
    listSource: {
      kind: "enum",
      values: PROCESS_STATUSES,
      labels: PROCESS_STATUS_LABELS,
    },
  },
  {
    key: "priority",
    header: "Prioridade",
    description: "Prioridade do processo.",
    valueType: "enum",
    listSource: {
      kind: "enum",
      values: PROCESS_PRIORITIES,
      labels: PRIORITY_LABELS,
    },
  },
  {
    key: "claimValue",
    header: "Valor da causa",
    description: "Valor da causa, em reais.",
    valueType: "money",
    example: "10.000,00",
  },
  {
    key: "responsibleLawyerId",
    header: "Advogado responsável",
    description: "Nome de um usuário ativo (advogado) ou o ID dele.",
    valueType: "enum",
    listSource: { kind: "userLookup" },
  },
  {
    key: "description",
    header: "Descrição",
    description: "Descrição do processo.",
    valueType: "string",
  },
  {
    key: "notes",
    header: "Observações",
    description: "Anotações livres sobre o processo.",
    valueType: "string",
  },
  {
    key: "createdAt",
    header: "Data de cadastro",
    description: "Data em que o processo foi cadastrado no sistema.",
    valueType: "date",
    readOnly: true,
  },
];

const FIELD_LABELS = Object.fromEntries(
  PROCESS_COLUMNS.map((c) => [c.key, c.header]),
);

type ClientRefResult =
  | { ok: true; clientId: number }
  | { ok: false; error: { field: string; message: string } }
  | { ok: "skip" };

async function resolveClientForRow(
  row: MappedRow,
  mode: "create" | "update",
): Promise<ClientRefResult> {
  const providedId = parseIntCell(row.clientId) ?? null;
  const externalCode = parseTextCell(row.clientExternalCode) ?? null;
  const naturalKey = parseDigitsCell(row.clientDocument) ?? null;

  if (mode === "update" && providedId == null && !externalCode && !naturalKey) {
    return { ok: "skip" };
  }

  const resolution = await resolveClientReference({
    providedId,
    externalCode,
    naturalKey,
  });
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
        message:
          "Duplicidade ambígua ao localizar o cliente pelo identificador informado — informe o ID.",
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

async function resolveAreaValue(raw: unknown): Promise<string | undefined> {
  const text = parseTextCell(raw);
  if (text === undefined) return undefined;
  const dbOptions = await listOptions("area", { activeOnly: true });
  const options =
    dbOptions.length > 0
      ? dbOptions.map((o) => ({ value: o.value, label: o.label }))
      : AREA_FALLBACK;
  // Área não é um enum estrito no sistema real (campo texto livre) — se não
  // bater com a lista configurada, aceita o texto como está, sem inventar
  // uma restrição que o formulário normal também não tem.
  return resolveLabeledCell(raw, options) ?? text;
}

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

export const processAdapter: EntityAdapter<
  ProcessDetailDTO,
  Record<string, unknown>,
  Record<string, unknown>
> = {
  kind: "Process",
  label: "Processos",
  sheetName: "Processos",
  columns: PROCESS_COLUMNS,
  instructions: [
    {
      title: "Como relacionar ao cliente",
      lines: [
        'Preencha "Cliente ID" (prioridade 1), "Código externo do cliente" (prioridade 2) ou "CPF/CNPJ do cliente" ' +
          '(prioridade 3). "Nome do cliente" é só conferência — nunca é usado para localizar.',
      ],
    },
    {
      title: "Duplicidade",
      lines: ["Verificada por ID, código externo e número do processo (CNJ)."],
    },
  ],

  async resolveIdentity(row: MappedRow): Promise<IdentityResolution> {
    const id = parseIntCell(row.id) ?? null;
    const externalCode = parseTextCell(row.externalCode) ?? null;
    const processNumber = parseDigitsCell(row.processNumber) ?? null;

    return resolveIdentity({
      providedId: id,
      externalCode,
      lookupById: (lookupId) =>
        prisma.process.findUnique({
          where: { id: lookupId },
          select: { id: true },
        }),
      lookupByExternalCode: (code) =>
        prisma.process.findMany({
          where: { externalCode: code },
          select: { id: true },
        }),
      lookupByNaturalKey: () => {
        if (!processNumber) return Promise.resolve([]);
        return prisma.process.findMany({
          where: { processNumber },
          select: { id: true },
        });
      },
      naturalKeyMatchedBy: "NUMBER",
    });
  },

  async buildCreateInput(row) {
    const errors: { field: string; message: string }[] = [];

    const clientResult = await resolveClientForRow(row, "create");
    if (clientResult.ok === false) errors.push(clientResult.error);

    const area = await resolveAreaValue(row.area);
    const responsible = await resolveResponsibleValue(row.responsibleLawyerId);
    if (responsible.error)
      errors.push({ field: "responsibleLawyerId", message: responsible.error });

    if (errors.length > 0) return { success: false, errors };

    const candidate = {
      processNumber: parseDigitsCell(row.processNumber),
      internalNumber: parseTextCell(row.internalNumber),
      clientId: clientResult.ok === true ? clientResult.clientId : undefined,
      area,
      court: parseTextCell(row.court),
      state: parseTextCell(row.state),
      district: parseTextCell(row.district),
      status: resolveLabeledCell(row.status, STATUS_OPTIONS),
      priority: resolveLabeledCell(row.priority, PRIORITY_OPTIONS),
      claimValue: parseMoneyCell(row.claimValue) ?? undefined,
      opposingParty: parseTextCell(row.opposingParty),
      responsibleLawyerId: responsible.value,
      description: parseTextCell(row.description),
      notes: parseTextCell(row.notes),
      externalCode: parseTextCell(row.externalCode),
    };

    const parsed = createProcessSchema.safeParse(candidate);
    if (!parsed.success)
      return { success: false, errors: zodErrors(parsed.error) };
    // `createProcessSchema` não conhece `externalCode` (schema Zod não-strict
    // descarta chaves desconhecidas) — reanexado depois de validar o resto.
    const externalCode = parseTextCell(row.externalCode);
    return {
      success: true,
      data: {
        ...parsed.data,
        ...(externalCode !== undefined ? { externalCode } : {}),
      },
    };
  },

  async buildUpdateInput(row, _existing, policy: EmptyCellPolicy) {
    const errors: { field: string; message: string }[] = [];
    const clearable = <T>(
      key: string,
      parse: (raw: unknown) => T | undefined,
    ) => cellPolicyValue(row, key, parse, policy);
    const required = <T>(key: string, parse: (raw: unknown) => T | undefined) =>
      requiredCellValue(row, key, parse);

    const clientResult = await resolveClientForRow(row, "update");
    if (clientResult.ok === false) errors.push(clientResult.error);

    let area: string | undefined;
    if ("area" in row) area = await resolveAreaValue(row.area);

    let responsibleId: number | null | undefined;
    if ("responsibleLawyerId" in row) {
      const responsible = await resolveResponsibleValue(
        row.responsibleLawyerId,
      );
      if (responsible.error)
        errors.push({
          field: "responsibleLawyerId",
          message: responsible.error,
        });
      responsibleId =
        responsible.value ?? (policy === "CLEAR" ? null : undefined);
    }

    if (errors.length > 0) return { success: false, errors };

    const candidate = {
      processNumber: required("processNumber", parseDigitsCell),
      clientId: clientResult.ok === true ? clientResult.clientId : undefined,
      area: required("area", () => area),
      internalNumber: clearable("internalNumber", parseTextCell),
      court: clearable("court", parseTextCell),
      state: clearable("state", parseTextCell),
      district: clearable("district", parseTextCell),
      status: required("status", (v) => resolveLabeledCell(v, STATUS_OPTIONS)),
      priority: required("priority", (v) =>
        resolveLabeledCell(v, PRIORITY_OPTIONS),
      ),
      claimValue: clearable("claimValue", parseMoneyCell),
      opposingParty: clearable("opposingParty", parseTextCell),
      responsibleLawyerId: responsibleId,
      description: clearable("description", parseTextCell),
      notes: clearable("notes", parseTextCell),
    };

    const parsed = updateProcessNullableSchema.safeParse(candidate);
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
    return computeFieldChanges(
      existing as unknown as Record<string, unknown>,
      input,
      FIELD_LABELS,
    );
  },

  // Fase 1.2: importação/exportação em massa ainda não migrada para tenant
  // context (onda MT-4) — `null` preserva o comportamento atual.
  async create(input, actorId) {
    const created = await createProcess(
      input as unknown as Parameters<typeof createProcess>[0],
      null,
      actorId,
    );
    return (await getProcessDetail(created.id, null))!;
  },

  async update(id, input, actorId) {
    void actorId;
    await updateProcess(id, null, input as Parameters<typeof updateProcess>[2]);
    return (await getProcessDetail(id, null))!;
  },

  async getById(id) {
    return getProcessDetail(id, null);
  },

  async countDependents(id) {
    return countProcessDependents(id, null);
  },

  async remove(id, actorId) {
    await deleteProcess(id, null, actorId);
  },

  toExportRow(record: ProcessDetailDTO): Record<string, unknown> {
    return {
      id: record.id,
      externalCode: record.externalCode ?? "",
      processNumber: formatCnj(record.processNumber),
      internalNumber: record.internalNumber ?? "",
      clientId: record.clientId,
      clientExternalCode: "",
      clientDocument: "",
      clientName: record.clientName ?? "",
      area:
        AREA_LABELS[record.area as (typeof PROCESS_AREAS)[number]] ??
        record.area,
      court: record.court ?? "",
      state: record.state ?? "",
      district: record.district ?? "",
      opposingParty: record.opposingParty ?? "",
      status:
        PROCESS_STATUS_LABELS[
          record.status as (typeof PROCESS_STATUSES)[number]
        ] ?? record.status,
      priority:
        PRIORITY_LABELS[
          record.priority as (typeof PROCESS_PRIORITIES)[number]
        ] ?? record.priority,
      claimValue: record.claimValue != null ? formatBRL(record.claimValue) : "",
      responsibleLawyerId: record.responsibleLawyerName ?? "",
      description: record.description ?? "",
      notes: record.notes ?? "",
      createdAt: formatInstantDateBR(record.createdAt, ""),
    };
  },
};
