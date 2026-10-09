/**
 * Despesas recorrentes (F2) — repositório PostgreSQL (Prisma).
 *
 * FinancialRecurrence é a REGRA; cada ocorrência é um FinancialEntry normal
 * (recurrenceId + recurrencePeriod), que segue sendo a fonte de baixa,
 * cancelamento, relatórios e Rentabilidade — nenhum cálculo financeiro
 * existente muda: a ocorrência entra neles como qualquer despesa.
 *
 * Garantias:
 * - Idempotência no BANCO: UNIQUE (recurrenceId, recurrencePeriod) + INSERT
 *   ... ON CONFLICT DO NOTHING (`createMany skipDuplicates`). Período já
 *   materializado — inclusive cancelado ("pular este mês") — nunca é recriado,
 *   e sincronização concorrente não gera P2002 nem aborta a transação.
 *   `lastGeneratedAt` é só observabilidade.
 * - Toda operação que escreve trava a(s) regra(s) com SELECT ... FOR UPDATE
 *   antes de ler o estado: pausar/encerrar/editar/excluir e sincronizar ficam
 *   serializados por regra (uma sync nunca gera ocorrência numa regra que
 *   acabou de ser pausada).
 * - Toda função recebe `db` (PrismaClient ou TransactionClient) e usa SÓ o
 *   `tx` da transação — este módulo não importa o `prisma` global.
 * - Sempre filtrado pelo tenant; regra de outro tenant = 404.
 * - Sem retroativo: só períodos >= o de `generateFrom` (criação: max(início,
 *   hoje); reativação: hoje) e só até o fim de M+2. Nenhum vencimento antes
 *   de `startDate` — nem gerado (schedule.ts) nem movido pela edição do dia.
 * - Ocorrência "futura" = período posterior ao período ATUAL; o período
 *   atual nunca é cancelado/alterado automaticamente.
 */

import { Prisma, type FinancialRecurrence } from "@prisma/client";
import { recordAudit } from "@/lib/audit";
import { dateOnlyKey, saoPauloDateKey, toDateOnlyInstant } from "@/lib/datas";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import { computeEntryStatus } from "../entry-status";
import { recurrenceCompetence } from "../competence";
import { FinanceError } from "../finance-repository";
import {
  RECURRENCE_CANCEL_REASON,
  RECURRENCE_CANCEL_SOURCE,
  RECURRENCE_MESSAGES,
  isFuturePeriod,
  transitionError,
  type RecurrenceAction,
  type RecurrenceStatus,
} from "./rules";
import {
  creationDueDay,
  defaultDueDay,
  dueDateForPeriod,
  endOfPeriod,
  generationStart,
  plannedOccurrences,
  recurrencePeriodOf,
  type RecurrenceFrequency,
  type RecurrenceOccurrence,
  type RecurrenceSchedule,
} from "./schedule";
import type {
  RecurrenceCounts,
  RecurrenceDTO,
  RecurrenceDetailDTO,
  RecurrenceOccurrenceDTO,
  RecurrenceSyncResult,
} from "./types";
import {
  createRecurrenceSchema,
  updateRecurrenceSchema,
  validateIntervalFor,
  type RecurrenceCreateInput,
  type RecurrenceUpdateInput,
} from "./validation";

type Tx = Prisma.TransactionClient;
/** `horizonMonths`: horizonte de geração (padrão: `../horizon`). */
type Options = { now?: Date; horizonMonths?: number };

/** Postgres em Docker (Windows) passa do timeout padrão de 5 s com folga. */
const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 };

const ENTITY = "FinancialRecurrence";

/* -------------------------------- helpers --------------------------------- */

function keyOf(date: Date): string {
  const key = dateOnlyKey(date);
  if (!key) throw new RangeError("Data inválida na recorrência");
  return key;
}

function scheduleOf(rule: FinancialRecurrence): RecurrenceSchedule {
  return {
    frequency: rule.frequency as RecurrenceFrequency,
    interval: rule.interval,
    startDate: keyOf(rule.startDate),
    endDate: rule.endDate ? keyOf(rule.endDate) : null,
    dueDay: rule.dueDay,
  };
}

function parseOrThrow<T>(
  schema: {
    safeParse: (v: unknown) => {
      success: boolean;
      data?: T;
      error?: { issues: { message: string }[] };
    };
  },
  value: unknown,
): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new FinanceError(
      parsed.error?.issues[0]?.message ?? "Dados inválidos",
    );
  }
  return parsed.data as T;
}

function assertAllowed(status: string, action: RecurrenceAction): void {
  const error = transitionError(status, action);
  if (error) throw new FinanceError(error, 409);
}

/** Trava a regra (FOR UPDATE) e devolve o estado JÁ travado. Outro tenant ou
 * inexistente → 404 (sem revelar que existe). */
async function lockRecurrence(
  tx: Tx,
  tenantId: string,
  id: number,
): Promise<FinancialRecurrence> {
  const locked = await tx.$queryRaw<{ id: number }[]>`
    SELECT "id" FROM "FinancialRecurrence"
    WHERE "id" = ${id} AND "tenantId" = ${tenantId}
    FOR UPDATE`;
  if (locked.length === 0) {
    throw new FinanceError(RECURRENCE_MESSAGES.notFound, 404);
  }
  return tx.financialRecurrence.findUniqueOrThrow({ where: { id } });
}

/** Escritório existe e está ativo; usuário ativo e membro ativo dele. */
async function assertTenantAndActor(
  tx: Tx,
  tenantId: string,
  actorId: number,
): Promise<void> {
  const tenant = await tx.tenant.findUnique({
    where: { id: tenantId },
    select: { status: true },
  });
  if (!tenant) throw new FinanceError("Escritório não encontrado", 404);
  if (tenant.status !== "ACTIVE") {
    throw new FinanceError("Escritório inativo", 403);
  }
  const membership = await tx.tenantMembership.findUnique({
    where: { tenantId_userId: { tenantId, userId: actorId } },
    select: { active: true, user: { select: { active: true } } },
  });
  if (!membership?.active || !membership.user.active) {
    throw new FinanceError("Usuário sem acesso a este escritório", 403);
  }
}

/** FinancialEntry de uma ocorrência — os mesmos campos que `createEntries`
 * grava num lançamento avulso de despesa (sem cliente/processo), mais o
 * vínculo com a regra. Não reutiliza `createEntries` de propósito: ele faz
 * INSERT simples (um período repetido viraria P2002 e abortaria a transação
 * PostgreSQL); aqui o INSERT é ON CONFLICT DO NOTHING. */
function occurrenceData(
  rule: FinancialRecurrence,
  occurrence: RecurrenceOccurrence,
): Prisma.FinancialEntryCreateManyInput {
  return {
    tenantId: rule.tenantId,
    type: rule.type,
    description: rule.description,
    amount: rule.amount,
    category: rule.category,
    paymentMethod: rule.paymentMethod,
    notes: rule.notes,
    dueDate: toDateOnlyInstant(occurrence.dueDate),
    competenceMonth: recurrenceCompetence(
      occurrence.dueDate,
      rule.competenceOffsetMonths,
    ),
    clientId: null,
    processId: null,
    installmentNumber: 1,
    installmentTotal: 1,
    recurrenceId: rule.id,
    recurrencePeriod: occurrence.period,
    createdById: rule.createdById,
  };
}

/**
 * Materializa as ocorrências da regra (ATIVA) da janela [período de
 * `generateFrom`, fim de M+2]. Idempotente: períodos existentes (abertos,
 * pagos ou cancelados) são ignorados pelo ON CONFLICT DO NOTHING. A regra
 * precisa estar travada pelo chamador.
 */
async function materialize(
  tx: Tx,
  rule: FinancialRecurrence,
  now: Date,
  horizonMonths?: number,
): Promise<number> {
  if (rule.status !== "ATIVA") return 0;
  const occurrences = plannedOccurrences(
    scheduleOf(rule),
    keyOf(rule.generateFrom),
    saoPauloDateKey(now),
    horizonMonths,
  );
  if (occurrences.length === 0) return 0;
  // ON CONFLICT DO NOTHING consome um id da sequência por linha repetida
  // (lacunas como 297–299); por isso os períodos existentes saem antes. O
  // skipDuplicates fica como garantia.
  const existing = await tx.financialEntry.findMany({
    where: {
      recurrenceId: rule.id,
      recurrencePeriod: { in: occurrences.map((item) => item.period) },
    },
    select: { recurrencePeriod: true },
  });
  const taken = new Set(existing.map((row) => row.recurrencePeriod));
  const missing = occurrences.filter((item) => !taken.has(item.period));
  if (missing.length === 0) return 0;
  const { count } = await tx.financialEntry.createMany({
    data: missing.map((occurrence) => occurrenceData(rule, occurrence)),
    skipDuplicates: true,
  });
  if (count > 0) {
    await tx.financialRecurrence.update({
      where: { id: rule.id },
      data: { lastGeneratedAt: now },
    });
  }
  return count;
}

const occurrenceSelect = {
  id: true,
  recurrencePeriod: true,
  description: true,
  amount: true,
  category: true,
  paymentMethod: true,
  notes: true,
  dueDate: true,
  paidAt: true,
  paidAmount: true,
  canceledAt: true,
  cancelReason: true,
  cancelSource: true,
} satisfies Prisma.FinancialEntrySelect;

type OccurrenceRow = Prisma.FinancialEntryGetPayload<{
  select: typeof occurrenceSelect;
}>;

async function occurrenceRows(
  tx: Tx | DbClient,
  rule: FinancialRecurrence,
): Promise<OccurrenceRow[]> {
  return tx.financialEntry.findMany({
    where: { recurrenceId: rule.id, tenantId: rule.tenantId },
    select: occurrenceSelect,
    orderBy: { dueDate: "asc" },
  });
}

const isPauseCanceled = (row: OccurrenceRow) =>
  row.cancelSource === RECURRENCE_CANCEL_SOURCE.PAUSE;

/** Futura, não paga e "em aberto para a regra": não cancelada, ou cancelada
 * AUTOMATICAMENTE pela pausa (volta na reativação — então recebe as edições
 * da regra). Cancelamento manual nunca é elegível. */
function isEligibleFuture(
  row: OccurrenceRow,
  currentPeriod: string,
  includeCurrent = false,
): boolean {
  const period = row.recurrencePeriod ?? "";
  return (
    !row.paidAt &&
    (!row.canceledAt || isPauseCanceled(row)) &&
    (isFuturePeriod(period, currentPeriod) ||
      (includeCurrent && period === currentPeriod))
  );
}

/** Mesma elegibilidade, reconferida DENTRO do UPDATE (uma baixa ou um
 * cancelamento manual concorrente — que não trava a regra — faz a linha sair
 * do conjunto atomicamente). */
const eligibleRowWhere = {
  paidAt: null,
  OR: [{ canceledAt: null }, { cancelSource: RECURRENCE_CANCEL_SOURCE.PAUSE }],
} satisfies Prisma.FinancialEntryWhereInput;

function countsOf(rows: Pick<OccurrenceRow, "paidAt" | "canceledAt">[]) {
  const counts: RecurrenceCounts = { total: 0, open: 0, paid: 0, canceled: 0 };
  for (const row of rows) {
    counts.total += 1;
    if (row.canceledAt) counts.canceled += 1;
    else if (row.paidAt) counts.paid += 1;
    else counts.open += 1;
  }
  return counts;
}

function nextDueDateOf(
  rows: Pick<OccurrenceRow, "paidAt" | "canceledAt" | "dueDate">[],
): string | null {
  let next: string | null = null;
  for (const row of rows) {
    if (row.paidAt || row.canceledAt) continue;
    const key = keyOf(row.dueDate);
    if (next === null || key < next) next = key;
  }
  return next;
}

function toDTO(
  rule: FinancialRecurrence,
  rows: Pick<OccurrenceRow, "paidAt" | "canceledAt" | "dueDate">[],
): RecurrenceDTO {
  return {
    id: rule.id,
    type: "despesa",
    description: rule.description,
    amount: decimalToNumber(rule.amount),
    category: rule.category,
    paymentMethod: rule.paymentMethod,
    notes: rule.notes,
    frequency: rule.frequency as RecurrenceFrequency,
    interval: rule.interval,
    startDate: keyOf(rule.startDate),
    endDate: rule.endDate ? keyOf(rule.endDate) : null,
    dueDay: rule.dueDay,
    competenceOffsetMonths: rule.competenceOffsetMonths,
    generateFrom: keyOf(rule.generateFrom),
    status: rule.status as RecurrenceStatus,
    pausedAt: rule.pausedAt?.toISOString() ?? null,
    endedAt: rule.endedAt?.toISOString() ?? null,
    lastGeneratedAt: rule.lastGeneratedAt?.toISOString() ?? null,
    createdById: rule.createdById,
    createdAt: rule.createdAt.toISOString(),
    updatedAt: rule.updatedAt.toISOString(),
    counts: countsOf(rows),
    nextDueDate: nextDueDateOf(rows),
  };
}

function toOccurrenceDTO(
  row: OccurrenceRow,
  now: Date,
): RecurrenceOccurrenceDTO {
  return {
    id: row.id,
    period: row.recurrencePeriod ?? "",
    description: row.description,
    amount: decimalToNumber(row.amount),
    dueDate: row.dueDate.toISOString(),
    paidAt: row.paidAt?.toISOString() ?? null,
    paidAmount: decimalToNumberOrNull(row.paidAmount),
    canceledAt: row.canceledAt?.toISOString() ?? null,
    cancelReason: row.cancelReason,
    cancelSource: row.cancelSource,
    status: computeEntryStatus(row.dueDate, row.paidAt, now, row.canceledAt),
  };
}

async function loadDetail(
  client: Tx | DbClient,
  tenantId: string,
  id: number,
  now: Date,
): Promise<RecurrenceDetailDTO | null> {
  const rule = await client.financialRecurrence.findFirst({
    where: { id, tenantId },
  });
  if (!rule) return null;
  const rows = await occurrenceRows(client, rule);
  return {
    ...toDTO(rule, rows),
    occurrences: rows.map((row) => toOccurrenceDTO(row, now)),
  };
}

async function loadDetailOrThrow(
  tx: Tx,
  tenantId: string,
  id: number,
  now: Date,
): Promise<RecurrenceDetailDTO> {
  const detail = await loadDetail(tx, tenantId, id, now);
  if (!detail) throw new FinanceError(RECURRENCE_MESSAGES.notFound, 404);
  return detail;
}

function ruleSummary(rule: FinancialRecurrence): Prisma.InputJsonObject {
  return {
    description: rule.description,
    amount: decimalToNumber(rule.amount),
    category: rule.category,
    frequency: rule.frequency,
    interval: rule.interval,
    startDate: keyOf(rule.startDate),
    endDate: rule.endDate ? keyOf(rule.endDate) : null,
    dueDay: rule.dueDay,
    competenceOffsetMonths: rule.competenceOffsetMonths,
  };
}

/* -------------------------------- leitura --------------------------------- */

export async function listFinancialRecurrences(
  db: DbClient,
  tenantId: string,
  filters: { status?: RecurrenceStatus } = {},
): Promise<RecurrenceDTO[]> {
  const rules = await db.financialRecurrence.findMany({
    where: { tenantId, ...(filters.status ? { status: filters.status } : {}) },
    orderBy: [{ description: "asc" }, { id: "asc" }],
  });
  if (rules.length === 0) return [];
  const rows = await db.financialEntry.findMany({
    where: { tenantId, recurrenceId: { in: rules.map((rule) => rule.id) } },
    select: {
      recurrenceId: true,
      paidAt: true,
      canceledAt: true,
      dueDate: true,
    },
  });
  const byRule = new Map<number, typeof rows>();
  for (const row of rows) {
    const list = byRule.get(row.recurrenceId!) ?? [];
    list.push(row);
    byRule.set(row.recurrenceId!, list);
  }
  return rules.map((rule) => toDTO(rule, byRule.get(rule.id) ?? []));
}

export async function getFinancialRecurrence(
  db: DbClient,
  tenantId: string,
  id: number,
  options: Options = {},
): Promise<RecurrenceDetailDTO | null> {
  return loadDetail(db, tenantId, id, options.now ?? new Date());
}

/* --------------------------------- escrita -------------------------------- */

/**
 * Cria a regra e materializa as ocorrências até M+2 — tudo na MESMA
 * transação: se a geração falhar, a regra não fica criada. `dueDay`
 * (MONTHLY/YEARLY) já vale na primeira ocorrência; omitido = dia do início.
 */
export async function createFinancialRecurrence(
  db: DbClient,
  input: { tenantId: string; actorId: number; data: RecurrenceCreateInput },
  options: Options = {},
): Promise<RecurrenceDetailDTO> {
  const data = parseOrThrow<RecurrenceCreateInput>(
    createRecurrenceSchema,
    input.data,
  );
  const now = options.now ?? new Date();
  const todayKey = saoPauloDateKey(now);

  return runInTransaction(
    db,
    async (tx) => {
      await assertTenantAndActor(tx, input.tenantId, input.actorId);
      const rule = await tx.financialRecurrence.create({
        data: {
          tenantId: input.tenantId,
          type: "despesa",
          description: data.description,
          amount: data.amount,
          category: data.category,
          paymentMethod: data.paymentMethod ?? null,
          notes: data.notes ?? null,
          frequency: data.frequency,
          interval: data.interval,
          startDate: toDateOnlyInstant(data.startDate),
          endDate: data.endDate ? toDateOnlyInstant(data.endDate) : null,
          dueDay: creationDueDay(data.frequency, data.startDate, data.dueDay),
          generateFrom: toDateOnlyInstant(
            generationStart(data.startDate, todayKey),
          ),
          competenceOffsetMonths: data.competenceOffsetMonths ?? 0,
          status: "ATIVA",
          createdById: input.actorId,
        },
      });
      const generated = await materialize(tx, rule, now, options.horizonMonths);
      await recordAudit(
        {
          actorId: input.actorId,
          tenantId: input.tenantId,
          action: "CREATE",
          entityType: ENTITY,
          entityId: rule.id,
          changes: { ...ruleSummary(rule), generated },
        },
        tx,
      );
      return loadDetailOrThrow(tx, input.tenantId, rule.id, now);
    },
    TX_OPTIONS,
  );
}

/**
 * Sincroniza as regras ATIVAS do tenant até M+2. Idempotente e segura em
 * concorrência: trava as regras em ordem de id (sem deadlock entre duas
 * syncs); a segunda espera a primeira e, ao seguir, o ON CONFLICT ignora o
 * que já existe. Regra pausada/encerrada no meio sai do conjunto (o
 * PostgreSQL reavalia o WHERE do FOR UPDATE na versão nova da linha).
 * Sem AuditLog por geração automática (ruído): a criação dos lançamentos fica
 * rastreável pelo vínculo recurrenceId e por `lastGeneratedAt`.
 */
export async function syncFinancialRecurrences(
  db: DbClient,
  input: { tenantId: string },
  options: Options = {},
): Promise<RecurrenceSyncResult> {
  const now = options.now ?? new Date();
  return runInTransaction(
    db,
    async (tx) => {
      const locked = await tx.$queryRaw<{ id: number }[]>`
        SELECT "id" FROM "FinancialRecurrence"
        WHERE "tenantId" = ${input.tenantId} AND "status" = 'ATIVA'
        ORDER BY "id"
        FOR UPDATE`;
      if (locked.length === 0) return { recurrences: 0, created: 0 };
      const rules = await tx.financialRecurrence.findMany({
        where: {
          id: { in: locked.map((row) => row.id) },
          tenantId: input.tenantId,
        },
        orderBy: { id: "asc" },
      });
      let created = 0;
      for (const rule of rules)
        created += await materialize(tx, rule, now, options.horizonMonths);
      return { recurrences: rules.length, created };
    },
    TX_OPTIONS,
  );
}

/**
 * Edita a regra. Campos simples (descrição, valor, categoria, forma de
 * pagamento, observações) e o dia de vencimento propagam para as ocorrências
 * FUTURAS elegíveis (não pagas, não canceladas pelo usuário) — campo a campo,
 * só onde a ocorrência ainda tem o valor ANTIGO da regra: o que foi
 * personalizado no lançamento é preservado. Pagas, canceladas manualmente e
 * passados nunca mudam; o período atual só muda com
 * `applyTo: "current_and_future"`.
 * Frequência/intervalo/início só mudam enquanto a regra não gerou nada.
 */
export async function updateFinancialRecurrence(
  db: DbClient,
  input: {
    tenantId: string;
    id: number;
    actorId: number;
    data: RecurrenceUpdateInput;
  },
  options: Options = {},
): Promise<RecurrenceDetailDTO> {
  const patch = parseOrThrow<RecurrenceUpdateInput>(
    updateRecurrenceSchema,
    input.data,
  );
  const now = options.now ?? new Date();
  const todayKey = saoPauloDateKey(now);

  return runInTransaction(
    db,
    async (tx) => {
      const rule = await lockRecurrence(tx, input.tenantId, input.id);
      assertAllowed(rule.status, "EDIT");
      const before = scheduleOf(rule);
      const rows = await occurrenceRows(tx, rule);

      const structural =
        (patch.frequency !== undefined &&
          patch.frequency !== before.frequency) ||
        (patch.interval !== undefined && patch.interval !== before.interval) ||
        (patch.startDate !== undefined && patch.startDate !== before.startDate);
      if (structural && rows.length > 0) {
        throw new FinanceError(RECURRENCE_MESSAGES.structuralLocked, 409);
      }

      const frequency = patch.frequency ?? before.frequency;
      const interval = patch.interval ?? before.interval;
      const startDate = patch.startDate ?? before.startDate;
      const intervalError = validateIntervalFor(frequency, interval);
      if (intervalError) throw new FinanceError(intervalError);
      if (frequency === "WEEKLY" && patch.dueDay !== undefined) {
        throw new FinanceError(RECURRENCE_MESSAGES.weeklyDueDay);
      }
      if (before.endDate && before.endDate < startDate) {
        throw new FinanceError("A data final não pode ser anterior ao início");
      }
      let dueDay: number | null;
      if (frequency === "WEEKLY") dueDay = null;
      else if (patch.dueDay !== undefined) dueDay = patch.dueDay;
      else if (patch.startDate !== undefined || before.frequency === "WEEKLY") {
        // Âncora nova (regra ainda sem lançamentos): o dia vem dela.
        dueDay = defaultDueDay(frequency, startDate);
      } else dueDay = before.dueDay;
      const after: RecurrenceSchedule = {
        frequency,
        interval,
        startDate,
        endDate: before.endDate,
        dueDay,
      };

      const currentPeriod = recurrencePeriodOf(frequency, todayKey);
      const fromMonth = patch.fromPeriod;
      if (fromMonth && fromMonth < todayKey.slice(0, 7)) {
        throw new FinanceError(RECURRENCE_MESSAGES.fromPeriodPast);
      }
      const includeCurrent = patch.applyTo === "current_and_future";
      // "Esta e as próximas": em aberto com vencimento do mês escolhido em
      // diante; o resto da regra de elegibilidade é a mesma.
      const eligible = rows.filter((row) =>
        fromMonth
          ? isEligibleFuture(row, currentPeriod, true) &&
            keyOf(row.dueDate).slice(0, 7) >= fromMonth
          : isEligibleFuture(row, currentPeriod, includeCurrent),
      );
      const eligibleIds = eligible.map((row) => row.id);
      const propagated: Record<string, number> = {};
      const changes: Record<string, { from: unknown; to: unknown }> = {};

      const simpleFields = [
        ["description", rule.description, patch.description],
        ["amount", rule.amount, patch.amount],
        ["category", rule.category, patch.category],
        ["paymentMethod", rule.paymentMethod, patch.paymentMethod],
        ["notes", rule.notes, patch.notes],
      ] as const;
      for (const [field, previous, requested] of simpleFields) {
        if (requested === undefined) continue;
        const next = requested ?? null;
        const previousValue =
          previous instanceof Prisma.Decimal
            ? decimalToNumber(previous)
            : previous;
        if (previousValue === next) continue;
        changes[field] = { from: previousValue, to: next };
        if (eligibleIds.length === 0) continue;
        // Só onde a ocorrência ainda tem o valor ANTIGO da regra.
        const { count } = await tx.financialEntry.updateMany({
          where: {
            id: { in: eligibleIds },
            recurrenceId: rule.id,
            ...eligibleRowWhere,
            [field]: previous,
          } as Prisma.FinancialEntryWhereInput,
          data: {
            [field]: next,
          } as Prisma.FinancialEntryUpdateManyMutationInput,
        });
        propagated[field] = count;
      }

      if (dueDay !== before.dueDay) {
        changes.dueDay = { from: before.dueDay, to: dueDay };
        if (frequency !== "WEEKLY" && !structural) {
          let count = 0;
          let keptBeforeStart = 0;
          for (const row of eligible) {
            const period = row.recurrencePeriod ?? "";
            // Vencimento personalizado no lançamento: preserva.
            if (keyOf(row.dueDate) !== dueDateForPeriod(before, period)) {
              continue;
            }
            const nextDueDate = dueDateForPeriod(after, period);
            // Nunca antes do início (F3.1): no período do início, um dia
            // menor que o dia do início manteria o vencimento atual (válido).
            if (nextDueDate < after.startDate) {
              keptBeforeStart += 1;
              continue;
            }
            const result = await tx.financialEntry.updateMany({
              where: { id: row.id, dueDate: row.dueDate, ...eligibleRowWhere },
              data: { dueDate: toDateOnlyInstant(nextDueDate) },
            });
            count += result.count;
          }
          propagated.dueDay = count;
          if (keptBeforeStart > 0) {
            propagated.dueDayKeptBeforeStart = keptBeforeStart;
          }
        }
      }
      if (
        patch.competenceOffsetMonths !== undefined &&
        patch.competenceOffsetMonths !== rule.competenceOffsetMonths
      ) {
        const offset = patch.competenceOffsetMonths;
        changes.competenceOffsetMonths = {
          from: rule.competenceOffsetMonths,
          to: offset,
        };
        let count = 0;
        for (const row of eligible) {
          const dueKey = keyOf(row.dueDate);
          // Competência editada à mão no lançamento: preserva.
          const derived = recurrenceCompetence(
            dueKey,
            rule.competenceOffsetMonths,
          );
          const result = await tx.financialEntry.updateMany({
            where: {
              id: row.id,
              competenceMonth: derived,
              ...eligibleRowWhere,
            },
            data: { competenceMonth: recurrenceCompetence(dueKey, offset) },
          });
          count += result.count;
        }
        propagated.competenceOffsetMonths = count;
      }
      if (structural) {
        changes.schedule = {
          from: { ...before },
          to: { frequency, interval, startDate },
        };
      }

      const updated = await tx.financialRecurrence.update({
        where: { id: rule.id },
        data: {
          ...(patch.description !== undefined
            ? { description: patch.description }
            : {}),
          ...(patch.amount !== undefined ? { amount: patch.amount } : {}),
          ...(patch.category !== undefined ? { category: patch.category } : {}),
          ...(patch.paymentMethod !== undefined
            ? { paymentMethod: patch.paymentMethod ?? null }
            : {}),
          ...(patch.notes !== undefined ? { notes: patch.notes ?? null } : {}),
          ...(patch.competenceOffsetMonths !== undefined
            ? { competenceOffsetMonths: patch.competenceOffsetMonths }
            : {}),
          frequency,
          interval,
          startDate: toDateOnlyInstant(startDate),
          dueDay,
          ...(structural
            ? {
                generateFrom: toDateOnlyInstant(
                  generationStart(startDate, todayKey),
                ),
              }
            : {}),
        },
      });
      // Âncora nova pode cair dentro do horizonte: materializa agora.
      const generated = structural
        ? await materialize(tx, updated, now, options.horizonMonths)
        : 0;

      await recordAudit(
        {
          actorId: input.actorId,
          tenantId: input.tenantId,
          action: "UPDATE",
          entityType: ENTITY,
          entityId: rule.id,
          changes: {
            changes,
            applyTo: fromMonth
              ? `from:${fromMonth}`
              : (patch.applyTo ?? "future"),
            propagated,
            generated,
          } as Prisma.InputJsonObject,
        },
        tx,
      );
      return loadDetailOrThrow(tx, input.tenantId, rule.id, now);
    },
    TX_OPTIONS,
  );
}

/**
 * ATIVA → PAUSADA. Cancela (nunca exclui) as ocorrências FUTURAS não pagas e
 * não canceladas, marcando `cancelSource = RECURRENCE_PAUSE` — só essas
 * voltam na reativação. A ocorrência do período atual permanece.
 */
export async function pauseFinancialRecurrence(
  db: DbClient,
  input: { tenantId: string; id: number; actorId: number },
  options: Options = {},
): Promise<RecurrenceDetailDTO> {
  const now = options.now ?? new Date();
  const todayKey = saoPauloDateKey(now);
  return runInTransaction(
    db,
    async (tx) => {
      const rule = await lockRecurrence(tx, input.tenantId, input.id);
      assertAllowed(rule.status, "PAUSE");
      const currentPeriod = recurrencePeriodOf(
        rule.frequency as RecurrenceFrequency,
        todayKey,
      );
      const ids = (await occurrenceRows(tx, rule))
        .filter(
          (row) =>
            !row.paidAt &&
            !row.canceledAt &&
            isFuturePeriod(row.recurrencePeriod ?? "", currentPeriod),
        )
        .map((row) => row.id);
      const { count } =
        ids.length > 0
          ? await tx.financialEntry.updateMany({
              where: {
                id: { in: ids },
                recurrenceId: rule.id,
                paidAt: null,
                canceledAt: null,
              },
              data: {
                canceledAt: now,
                cancelReason: RECURRENCE_CANCEL_REASON.PAUSE,
                cancelSource: RECURRENCE_CANCEL_SOURCE.PAUSE,
              },
            })
          : { count: 0 };
      await tx.financialRecurrence.update({
        where: { id: rule.id },
        data: { status: "PAUSADA", pausedAt: now },
      });
      await recordAudit(
        {
          actorId: input.actorId,
          tenantId: input.tenantId,
          action: "PAUSE",
          entityType: ENTITY,
          entityId: rule.id,
          changes: { currentPeriod, canceledOccurrences: count },
        },
        tx,
      );
      return loadDetailOrThrow(tx, input.tenantId, rule.id, now);
    },
    TX_OPTIONS,
  );
}

/**
 * PAUSADA → ATIVA. Reabre SÓ o que a pausa cancelou (cancelSource =
 * RECURRENCE_PAUSE) a partir do período atual — cancelamento manual nunca
 * (a marca é zerada em toda mudança manual de cancelamento/baixa). Períodos
 * que passaram durante a pausa ficam cancelados e não são gerados
 * (`generateFrom` = hoje); os futuros faltantes são gerados até M+2.
 */
export async function resumeFinancialRecurrence(
  db: DbClient,
  input: { tenantId: string; id: number; actorId: number },
  options: Options = {},
): Promise<RecurrenceDetailDTO> {
  const now = options.now ?? new Date();
  const todayKey = saoPauloDateKey(now);
  return runInTransaction(
    db,
    async (tx) => {
      const rule = await lockRecurrence(tx, input.tenantId, input.id);
      assertAllowed(rule.status, "RESUME");
      const currentPeriod = recurrencePeriodOf(
        rule.frequency as RecurrenceFrequency,
        todayKey,
      );
      const ids = (await occurrenceRows(tx, rule))
        .filter(
          (row) =>
            isPauseCanceled(row) &&
            !row.paidAt &&
            (row.recurrencePeriod ?? "") >= currentPeriod,
        )
        .map((row) => row.id);
      const { count: reopened } =
        ids.length > 0
          ? await tx.financialEntry.updateMany({
              where: {
                id: { in: ids },
                recurrenceId: rule.id,
                paidAt: null,
                cancelSource: RECURRENCE_CANCEL_SOURCE.PAUSE,
              },
              data: {
                canceledAt: null,
                cancelReason: null,
                cancelSource: null,
              },
            })
          : { count: 0 };
      const updated = await tx.financialRecurrence.update({
        where: { id: rule.id },
        data: {
          status: "ATIVA",
          pausedAt: null,
          generateFrom: toDateOnlyInstant(
            generationStart(keyOf(rule.startDate), todayKey),
          ),
        },
      });
      const generated = await materialize(
        tx,
        updated,
        now,
        options.horizonMonths,
      );
      await recordAudit(
        {
          actorId: input.actorId,
          tenantId: input.tenantId,
          action: "RESUME",
          entityType: ENTITY,
          entityId: rule.id,
          changes: {
            pausedAt: rule.pausedAt?.toISOString() ?? null,
            currentPeriod,
            reopenedOccurrences: reopened,
            generated,
          },
        },
        tx,
      );
      return loadDetailOrThrow(tx, input.tenantId, rule.id, now);
    },
    TX_OPTIONS,
  );
}

/**
 * ATIVA/PAUSADA → ENCERRADA (definitivo). Cancela as ocorrências FUTURAS não
 * pagas (as canceladas pela pausa passam a "encerrada"); histórico e período
 * atual preservados. `endDate` passa a ser o fim do período atual (ou o
 * `endDate` já menor) — numa regra que ainda nem começou, fica como estava.
 */
export async function endFinancialRecurrence(
  db: DbClient,
  input: { tenantId: string; id: number; actorId: number },
  options: Options = {},
): Promise<RecurrenceDetailDTO> {
  const now = options.now ?? new Date();
  const todayKey = saoPauloDateKey(now);
  return runInTransaction(
    db,
    async (tx) => {
      const rule = await lockRecurrence(tx, input.tenantId, input.id);
      assertAllowed(rule.status, "END");
      const schedule = scheduleOf(rule);
      const currentPeriod = recurrencePeriodOf(schedule.frequency, todayKey);
      const future = (await occurrenceRows(tx, rule)).filter((row) =>
        isEligibleFuture(row, currentPeriod),
      );
      const openIds = future
        .filter((row) => !row.canceledAt)
        .map((row) => row.id);
      const pausedIds = future.filter(isPauseCanceled).map((row) => row.id);
      const endData = {
        cancelReason: RECURRENCE_CANCEL_REASON.END,
        cancelSource: RECURRENCE_CANCEL_SOURCE.END,
      };
      const { count: canceled } =
        openIds.length > 0
          ? await tx.financialEntry.updateMany({
              where: {
                id: { in: openIds },
                recurrenceId: rule.id,
                paidAt: null,
                canceledAt: null,
              },
              data: { ...endData, canceledAt: now },
            })
          : { count: 0 };
      if (pausedIds.length > 0) {
        await tx.financialEntry.updateMany({
          where: {
            id: { in: pausedIds },
            recurrenceId: rule.id,
            paidAt: null,
            cancelSource: RECURRENCE_CANCEL_SOURCE.PAUSE,
          },
          data: endData,
        });
      }

      const periodEnd = endOfPeriod(schedule.frequency, todayKey);
      let endDate =
        schedule.endDate && schedule.endDate < periodEnd
          ? schedule.endDate
          : periodEnd;
      if (endDate < schedule.startDate) endDate = schedule.endDate ?? "";
      await tx.financialRecurrence.update({
        where: { id: rule.id },
        data: {
          status: "ENCERRADA",
          endedAt: now,
          endDate: endDate ? toDateOnlyInstant(endDate) : null,
        },
      });
      await recordAudit(
        {
          actorId: input.actorId,
          tenantId: input.tenantId,
          action: "END",
          entityType: ENTITY,
          entityId: rule.id,
          changes: {
            previousStatus: rule.status,
            currentPeriod,
            endDate: endDate || null,
            canceledOccurrences: canceled + pausedIds.length,
          },
        },
        tx,
      );
      return loadDetailOrThrow(tx, input.tenantId, rule.id, now);
    },
    TX_OPTIONS,
  );
}

/**
 * Exclusão física SÓ de regra que nunca gerou lançamento. Com ocorrência →
 * 409 ("Encerre a recorrência"); a FK RESTRICT de FinancialEntry é a segunda
 * barreira (P2003 → o mesmo 409). Nunca cascade.
 */
export async function deleteFinancialRecurrence(
  db: DbClient,
  input: { tenantId: string; id: number; actorId: number },
): Promise<void> {
  await runInTransaction(
    db,
    async (tx) => {
      const rule = await lockRecurrence(tx, input.tenantId, input.id);
      const entries = await tx.financialEntry.count({
        where: { recurrenceId: rule.id },
      });
      if (entries > 0) {
        throw new FinanceError(RECURRENCE_MESSAGES.deleteWithEntries, 409);
      }
      await recordAudit(
        {
          actorId: input.actorId,
          tenantId: input.tenantId,
          action: "DELETE",
          entityType: ENTITY,
          entityId: rule.id,
          changes: ruleSummary(rule),
        },
        tx,
      );
      try {
        await tx.financialRecurrence.delete({ where: { id: rule.id } });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2003"
        ) {
          throw new FinanceError(RECURRENCE_MESSAGES.deleteWithEntries, 409);
        }
        throw error;
      }
    },
    TX_OPTIONS,
  );
}
