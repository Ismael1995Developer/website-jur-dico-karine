/**
 * Adapter de Clientes para o motor de importação/exportação — liga o motor
 * genérico às regras REAIS do módulo de clientes (nunca reimplementa
 * validação/criação). Fonte de verdade: `src/lib/clientes/*`.
 */
import { prisma } from "@/lib/prisma";
import {
  createClient,
  countClientDependents,
  deleteClient,
  getClient,
  updateClient,
} from "@/lib/clientes/client-repository";
import { formatCpf, formatCnpj } from "@/lib/clientes/cpf-cnpj";
import {
  createClientSchema,
  updateClientNullableSchema,
  validateDocuments,
} from "@/lib/clientes/validation";
import type { ClientDTO } from "@/lib/clientes/types";
import {
  formatBrDate,
  parseBooleanCell,
  parseBrDateToDateKey,
  parseDigitsCell,
  parseIntCell,
  parseMoneyCell,
  parseTextCell,
  resolveLabeledCell,
} from "../br-format";
import { cellPolicyValue, requiredCellValue } from "../cell-policy";
import { resolveIdentity } from "../identity-resolution";
import { computeFieldChanges } from "../diff";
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
import type { z } from "zod";
import { formatInstantDateBR } from "@/lib/datas";

const TYPE_OPTIONS = [
  { value: "PF", label: "Pessoa Física" },
  { value: "PJ", label: "Pessoa Jurídica" },
];
const GENDER_OPTIONS = [
  { value: "M", label: "Masculino" },
  { value: "F", label: "Feminino" },
  { value: "O", label: "Outro" },
];
const MARITAL_OPTIONS = [
  { value: "solteiro", label: "Solteiro(a)" },
  { value: "casado", label: "Casado(a)" },
  { value: "divorciado", label: "Divorciado(a)" },
  { value: "viuvo", label: "Viúvo(a)" },
  { value: "uniao_estavel", label: "União estável" },
];
const YES_NO_OPTIONS = [
  { value: "true", label: "Sim" },
  { value: "false", label: "Não" },
];

export const CLIENT_COLUMNS: ColumnDef[] = [
  {
    key: "id",
    header: "ID do sistema",
    description:
      "Identificador único do cliente no sistema. Preencha ao atualizar; nunca altere o valor exportado.",
    valueType: "int",
    readOnly: true,
    identifier: true,
  },
  {
    key: "externalCode",
    header: "Código externo",
    description:
      "Identificador de outro sistema (opcional). Depois de definido, pode ser usado para localizar o cliente em vez do ID.",
    valueType: "string",
    identifier: true,
    example: "CLI-0001",
  },
  {
    key: "type",
    header: "Tipo de pessoa",
    description: "Pessoa física ou jurídica.",
    valueType: "enum",
    required: true,
    listSource: {
      kind: "enum",
      values: TYPE_OPTIONS.map((o) => o.value),
      labels: Object.fromEntries(TYPE_OPTIONS.map((o) => [o.value, o.label])),
    },
    example: "Pessoa Física",
  },
  {
    key: "name",
    header: "Nome completo / Razão social",
    description:
      "Nome completo (pessoa física) ou razão social (pessoa jurídica).",
    valueType: "string",
    required: true,
    example: "Maria da Silva",
  },
  {
    key: "cpf",
    header: "CPF",
    description: "Somente para pessoa física. Com ou sem pontuação.",
    valueType: "string",
    identifier: true,
    example: "123.456.789-00",
  },
  {
    key: "cnpj",
    header: "CNPJ",
    description: "Obrigatório para pessoa jurídica. Com ou sem pontuação.",
    requiredNote: "Obrigatório para Pessoa Jurídica",
    valueType: "string",
    identifier: true,
    example: "11.222.333/0001-81",
  },
  {
    key: "rg",
    header: "RG",
    description: "Documento de identidade (pessoa física).",
    valueType: "string",
  },
  {
    key: "email",
    header: "E-mail",
    description: "E-mail de contato.",
    valueType: "string",
    example: "maria@email.com",
  },
  {
    key: "phone",
    header: "Telefone",
    description: "Telefone fixo, com DDD.",
    valueType: "string",
    example: "(54) 3000-0000",
  },
  {
    key: "cellphone",
    header: "Celular",
    description: "Celular, com DDD.",
    valueType: "string",
    example: "(54) 99999-0000",
  },
  {
    key: "whatsapp",
    header: "WhatsApp",
    description: "Número de WhatsApp, com DDD.",
    valueType: "string",
  },
  {
    key: "zipCode",
    header: "CEP",
    description: "CEP do endereço.",
    valueType: "string",
    example: "95000-000",
  },
  {
    key: "address",
    header: "Logradouro",
    description: "Rua/avenida do endereço.",
    valueType: "string",
  },
  {
    key: "number",
    header: "Número",
    description: "Número do endereço.",
    valueType: "string",
  },
  {
    key: "complement",
    header: "Complemento",
    description: "Complemento do endereço.",
    valueType: "string",
  },
  {
    key: "neighborhood",
    header: "Bairro",
    description: "Bairro do endereço.",
    valueType: "string",
  },
  {
    key: "city",
    header: "Cidade",
    description: "Cidade do endereço.",
    valueType: "string",
  },
  {
    key: "state",
    header: "Estado",
    description: "UF do endereço (ex.: RS).",
    valueType: "string",
    example: "RS",
  },
  {
    key: "country",
    header: "País",
    description: "País do endereço.",
    valueType: "string",
    example: "Brasil",
  },
  {
    key: "birthDate",
    header: "Data de nascimento",
    description: "Data de nascimento (pessoa física).",
    valueType: "date",
    example: "05/08/1990",
  },
  {
    key: "gender",
    header: "Sexo",
    description: "Sexo (pessoa física).",
    valueType: "enum",
    listSource: {
      kind: "enum",
      values: GENDER_OPTIONS.map((o) => o.value),
      labels: Object.fromEntries(GENDER_OPTIONS.map((o) => [o.value, o.label])),
    },
  },
  {
    key: "maritalStatus",
    header: "Estado civil",
    description: "Estado civil (pessoa física).",
    valueType: "enum",
    listSource: {
      kind: "enum",
      values: MARITAL_OPTIONS.map((o) => o.value),
      labels: Object.fromEntries(
        MARITAL_OPTIONS.map((o) => [o.value, o.label]),
      ),
    },
  },
  {
    key: "profession",
    header: "Profissão",
    description: "Profissão (pessoa física).",
    valueType: "string",
  },
  {
    key: "nationality",
    header: "Nacionalidade",
    description: "Nacionalidade (pessoa física).",
    valueType: "string",
    example: "Brasileira",
  },
  {
    key: "company",
    header: "Empresa / Nome fantasia",
    description: "Empresa onde trabalha (PF) ou nome fantasia (PJ).",
    valueType: "string",
  },
  {
    key: "companyCnpj",
    header: "CNPJ da empresa",
    description: "CNPJ da empresa onde trabalha (quando aplicável).",
    valueType: "string",
  },
  {
    key: "isUnderprivileged",
    header: "Gratuidade de justiça",
    description: "Indica hipossuficiência econômica.",
    valueType: "boolean",
    listSource: {
      kind: "enum",
      values: YES_NO_OPTIONS.map((o) => o.value),
      labels: Object.fromEntries(YES_NO_OPTIONS.map((o) => [o.value, o.label])),
    },
  },
  {
    key: "monthlyIncome",
    header: "Renda mensal",
    description: "Renda mensal aproximada.",
    valueType: "money",
    example: "1.500,00",
  },
  {
    key: "dependents",
    header: "Dependentes",
    description: "Quantidade de dependentes.",
    valueType: "int",
    example: "2",
  },
  {
    key: "isActive",
    header: "Ativo",
    description: "Cliente ativo no escritório.",
    valueType: "boolean",
    listSource: {
      kind: "enum",
      values: YES_NO_OPTIONS.map((o) => o.value),
      labels: Object.fromEntries(YES_NO_OPTIONS.map((o) => [o.value, o.label])),
    },
  },
  {
    key: "notes",
    header: "Observações",
    description: "Anotações livres sobre o cliente.",
    valueType: "string",
  },
  {
    key: "createdAt",
    header: "Data de cadastro",
    description: "Data em que o cliente foi cadastrado no sistema.",
    valueType: "date",
    readOnly: true,
  },
];

const FIELD_LABELS = Object.fromEntries(
  CLIENT_COLUMNS.map((c) => [c.key, c.header]),
);

function buildCreateCandidate(row: MappedRow) {
  return {
    type: resolveLabeledCell(row.type, TYPE_OPTIONS),
    name: parseTextCell(row.name),
    cpf: parseDigitsCell(row.cpf),
    cnpj: parseDigitsCell(row.cnpj),
    rg: parseTextCell(row.rg),
    email: parseTextCell(row.email),
    phone: parseTextCell(row.phone),
    cellphone: parseTextCell(row.cellphone),
    whatsapp: parseTextCell(row.whatsapp),
    birthDate: parseBrDateToDateKey(row.birthDate) ?? undefined,
    gender: resolveLabeledCell(row.gender, GENDER_OPTIONS),
    maritalStatus: resolveLabeledCell(row.maritalStatus, MARITAL_OPTIONS),
    profession: parseTextCell(row.profession),
    nationality: parseTextCell(row.nationality),
    company: parseTextCell(row.company),
    companyCnpj: parseDigitsCell(row.companyCnpj),
    zipCode: parseDigitsCell(row.zipCode),
    address: parseTextCell(row.address),
    number: parseTextCell(row.number),
    complement: parseTextCell(row.complement),
    neighborhood: parseTextCell(row.neighborhood),
    city: parseTextCell(row.city),
    state: parseTextCell(row.state),
    country: parseTextCell(row.country),
    isUnderprivileged: parseBooleanCell(row.isUnderprivileged),
    monthlyIncome: parseMoneyCell(row.monthlyIncome) ?? undefined,
    dependents: parseIntCell(row.dependents),
    isActive: parseBooleanCell(row.isActive),
    notes: parseTextCell(row.notes),
    externalCode: parseTextCell(row.externalCode),
  };
}

function buildUpdateCandidate(row: MappedRow, policy: EmptyCellPolicy) {
  const clearable = <T>(key: string, parse: (raw: unknown) => T | undefined) =>
    cellPolicyValue(row, key, parse, policy);
  const required = <T>(key: string, parse: (raw: unknown) => T | undefined) =>
    requiredCellValue(row, key, parse);

  return {
    type: required("type", (v) => resolveLabeledCell(v, TYPE_OPTIONS)),
    name: required("name", parseTextCell),
    cpf: clearable("cpf", parseDigitsCell),
    cnpj: clearable("cnpj", parseDigitsCell),
    rg: clearable("rg", parseTextCell),
    email: clearable("email", parseTextCell),
    phone: clearable("phone", parseTextCell),
    cellphone: clearable("cellphone", parseTextCell),
    whatsapp: clearable("whatsapp", parseTextCell),
    birthDate: clearable(
      "birthDate",
      (v) => parseBrDateToDateKey(v) ?? undefined,
    ),
    gender: clearable("gender", (v) => resolveLabeledCell(v, GENDER_OPTIONS)),
    maritalStatus: clearable("maritalStatus", (v) =>
      resolveLabeledCell(v, MARITAL_OPTIONS),
    ),
    profession: clearable("profession", parseTextCell),
    nationality: clearable("nationality", parseTextCell),
    company: clearable("company", parseTextCell),
    companyCnpj: clearable("companyCnpj", parseDigitsCell),
    zipCode: clearable("zipCode", parseDigitsCell),
    address: clearable("address", parseTextCell),
    number: clearable("number", parseTextCell),
    complement: clearable("complement", parseTextCell),
    neighborhood: clearable("neighborhood", parseTextCell),
    city: clearable("city", parseTextCell),
    state: clearable("state", parseTextCell),
    country: clearable("country", parseTextCell),
    isUnderprivileged: required("isUnderprivileged", parseBooleanCell),
    monthlyIncome: clearable("monthlyIncome", parseMoneyCell),
    dependents: clearable("dependents", parseIntCell),
    isActive: required("isActive", parseBooleanCell),
    notes: clearable("notes", parseTextCell),
  };
}

/** Revalida `validateDocuments` contra o estado PÓS-MERGE (existente + entrada) — não só a entrada isolada, porque CNPJ só é obrigatório quando o tipo (existente ou novo) é PJ. */
function revalidateMerged(
  existing: ClientDTO,
  input: Record<string, unknown>,
): { field: string; message: string }[] {
  const pick = (key: "type" | "cpf" | "cnpj" | "companyCnpj") => {
    const value = input[key];
    if (value === undefined)
      return (existing as unknown as Record<string, unknown>)[key];
    return value;
  };
  const merged = {
    type: pick("type"),
    cpf: pick("cpf"),
    cnpj: pick("cnpj"),
    companyCnpj: pick("companyCnpj"),
  } as Parameters<typeof validateDocuments>[0];

  const issues: { field: string; message: string }[] = [];
  const ctx = {
    addIssue: (issue: { path: (string | number)[]; message: string }) => {
      issues.push({ field: issue.path.join("."), message: issue.message });
    },
  } as unknown as z.RefinementCtx;
  validateDocuments(merged, ctx);
  return issues;
}

export const clientAdapter: EntityAdapter<
  ClientDTO,
  Record<string, unknown>,
  Record<string, unknown>
> = {
  kind: "Client",
  label: "Clientes",
  sheetName: "Clientes",
  columns: CLIENT_COLUMNS,
  instructions: [
    {
      title: "Duplicidade",
      lines: [
        "Verificada por ID, código externo, CPF e CNPJ. O e-mail NÃO é usado para localizar — só como validação adicional de formato.",
      ],
    },
    {
      title: "Pessoa física x jurídica",
      lines: [
        'Use CPF para "Pessoa Física" e CNPJ (obrigatório) para "Pessoa Jurídica". O sistema valida os dígitos verificadores.',
      ],
    },
  ],

  async resolveIdentity(row: MappedRow): Promise<IdentityResolution> {
    const id = parseIntCell(row.id) ?? null;
    const externalCode = parseTextCell(row.externalCode) ?? null;
    const cpf = parseDigitsCell(row.cpf);
    const cnpj = parseDigitsCell(row.cnpj);

    return resolveIdentity({
      providedId: id,
      externalCode,
      lookupById: (lookupId) =>
        prisma.client.findUnique({
          where: { id: lookupId },
          select: { id: true },
        }),
      lookupByExternalCode: (code) =>
        prisma.client.findMany({
          where: { externalCode: code },
          select: { id: true },
        }),
      lookupByNaturalKey: () => {
        if (!cpf && !cnpj) return Promise.resolve([]);
        return prisma.client.findMany({
          where: {
            OR: [...(cpf ? [{ cpf }] : []), ...(cnpj ? [{ cnpj }] : [])],
          },
          select: { id: true },
        });
      },
      naturalKeyMatchedBy: "DOCUMENT",
    });
  },

  async buildCreateInput(
    row: MappedRow,
  ): Promise<ValidationResult<Record<string, unknown>>> {
    const parsed = createClientSchema.safeParse(buildCreateCandidate(row));
    if (!parsed.success)
      return { success: false, errors: zodErrors(parsed.error) };
    // `createClientSchema` não conhece `externalCode` (campo só de import/export,
    // de propósito fora do schema usado pelo formulário normal) — schemas Zod
    // não-strict descartam chaves desconhecidas, então ele precisa ser
    // reanexado depois da validação, não dentro do candidate validado por ela.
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
    row: MappedRow,
    existing: ClientDTO,
    policy: EmptyCellPolicy,
  ): Promise<ValidationResult<Record<string, unknown>>> {
    const candidate = buildUpdateCandidate(row, policy);
    const parsed = updateClientNullableSchema.safeParse(candidate);
    if (!parsed.success)
      return { success: false, errors: zodErrors(parsed.error) };
    const merged = revalidateMerged(
      existing,
      parsed.data as Record<string, unknown>,
    );
    if (merged.length > 0) return { success: false, errors: merged };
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

  diffFields(
    existing: ClientDTO,
    input: Record<string, unknown>,
  ): FieldChange[] {
    return computeFieldChanges(
      existing as unknown as Record<string, unknown>,
      input,
      FIELD_LABELS,
    );
  },

  // Fase 1.2: importação/exportação em massa ainda não migrada para tenant
  // context (fora do escopo da onda MT-1, é a onda MT-4) — `null` preserva o
  // comportamento atual, registrado em docs/legispro/FASE_1_2_EXECUCAO.md.
  async create(input, actorId) {
    return createClient(
      input as unknown as Parameters<typeof createClient>[0],
      null,
      actorId,
    );
  },

  async update(id, input, actorId) {
    // client-repository não audita update internamente (só Acordos fazem
    // isso hoje) — a auditoria IMPORT_UPDATE é gravada pelo row-processor.
    void actorId;
    return updateClient(id, null, input as Parameters<typeof updateClient>[2]);
  },

  async getById(id) {
    return getClient(id, null);
  },

  async countDependents(id) {
    return countClientDependents(id, null);
  },

  async remove(id, actorId) {
    await deleteClient(id, null, actorId);
  },

  toExportRow(record: ClientDTO): Record<string, unknown> {
    return {
      id: record.id,
      externalCode: record.externalCode ?? "",
      type:
        TYPE_OPTIONS.find((o) => o.value === record.type)?.label ?? record.type,
      name: record.name,
      cpf: record.cpf ? formatCpf(record.cpf) : "",
      cnpj: record.cnpj ? formatCnpj(record.cnpj) : "",
      rg: record.rg ?? "",
      email: record.email ?? "",
      phone: record.phone ?? "",
      cellphone: record.cellphone ?? "",
      whatsapp: record.whatsapp ?? "",
      zipCode: record.zipCode ?? "",
      address: record.address ?? "",
      number: record.number ?? "",
      complement: record.complement ?? "",
      neighborhood: record.neighborhood ?? "",
      city: record.city ?? "",
      state: record.state ?? "",
      country: record.country ?? "",
      birthDate: record.birthDate ? formatBrDate(record.birthDate) : "",
      gender:
        GENDER_OPTIONS.find((o) => o.value === record.gender)?.label ??
        record.gender ??
        "",
      maritalStatus:
        MARITAL_OPTIONS.find((o) => o.value === record.maritalStatus)?.label ??
        record.maritalStatus ??
        "",
      profession: record.profession ?? "",
      nationality: record.nationality ?? "",
      company: record.company ?? "",
      companyCnpj: record.companyCnpj ? formatCnpj(record.companyCnpj) : "",
      isUnderprivileged: record.isUnderprivileged ? "Sim" : "Não",
      monthlyIncome: record.monthlyIncome ?? "",
      dependents: record.dependents,
      isActive: record.isActive ? "Sim" : "Não",
      notes: record.notes ?? "",
      createdAt: formatInstantDateBR(record.createdAt, ""),
    };
  },
};
