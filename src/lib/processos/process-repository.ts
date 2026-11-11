/**
 * Repositório do módulo de Processos — PostgreSQL (Prisma).
 * CRUD de processos (paginado + stats) e dos sub-recursos prazos (Deadline) e
 * audiências (Hearing). O status do prazo é derivado em `computeDeadlineStatus`.
 */

import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { saoPauloDateRange } from "@/lib/dashboard/date";
import { parseBrazilDate } from "@/lib/acordos/status";
import { parseDateTimeInput } from "@/lib/datas";
import { decimalToNumberOrNull } from "@/lib/money";
import type {
  Deadline,
  Hearing,
  Prisma,
  PrismaClient,
  Process,
} from "@prisma/client";
import { isValidCnjFormat, onlyDigits } from "./cnj";
import { processNumberRuleViolation, ritoRuleViolation } from "./process-rules";
import { resolveRemindersByTarget } from "@/lib/reminders/repository";
import { computeDeadlineStatus } from "./deadline-status";
import type {
  DeadlineDTO,
  HearingDTO,
  ProcessDetailDTO,
  ProcessDTO,
  ProcessListFilters,
  ProcessListResult,
} from "./types";
import type {
  DeadlineCreateInput,
  DeadlineUpdateInput,
  HearingCreateInput,
  HearingUpdateInput,
  ProcessCreateInput,
  ProcessUpdateInput,
} from "./validation";

const PAGE_SIZE = 20;

type ProcessDb = PrismaClient | Prisma.TransactionClient;

/** Erro de recurso inexistente — `handleApiError` o mapeia para HTTP 404. */
export class NotFoundError extends Error {
  status = 404;
  constructor(message = "Recurso não encontrado") {
    super(message);
  }
}

/** Vínculo existente impede a exclusão — mesmo espírito de `ClientConflictError`. */
export class ProcessConflictError extends Error {
  status = 409;
}

/** Violação de regra de negócio na validação de processNumber/status. */
export class ProcessValidationError extends Error {
  status = 400;
}

/** CNJ obrigatório só nos status de processo efetivamente protocolado (D1 —
 * regra em process-rules.ts). Verificado aqui, não no Zod: um PATCH parcial
 * pode mudar só um dos dois campos — só o repositório sabe a combinação
 * efetiva (novo valor ou o que já está salvo). */
function assertProcessNumberRule(
  status: string,
  processNumber: string | null | undefined,
) {
  const violation = processNumberRuleViolation(status, processNumber);
  if (violation) throw new ProcessValidationError(violation);
}

/** Rito válido para a área efetiva (D4 — process-rules.ts). */
function assertRitoRule(area: string, rito: string | null | undefined) {
  const violation = ritoRuleViolation(area, rito);
  if (violation) throw new ProcessValidationError(violation);
}

/** Caso RAIZ que controla este Process (WorkflowInstance.rootProcessId —
 * no máximo um, UNIQUE). `null` = processo avulso/legado. */
export async function findRootCaseOfProcess(
  db: ProcessDb,
  processId: number,
): Promise<{ id: number } | null> {
  return db.workflowInstance.findUnique({
    where: { rootProcessId: processId },
    select: { id: true },
  });
}

/**
 * Process de um CASO: a fronteira do pré-processo é do workflow — sair de
 * (ou voltar a) `pre_protocolo` e gravar o CNJ do pré-processo só pela
 * operação do caso, nunca pela ficha. Campos administrativos (vara, notas,
 * prioridade...) e o mesmo status reenviado pelo formulário seguem livres.
 */
async function assertNotCaseControlledChange(
  db: ProcessDb,
  processId: number,
  current: { status: string; processNumber: string | null },
  next: { status: string; processNumber: string | null | undefined },
): Promise<void> {
  const crossesPreProtocol =
    next.status !== current.status &&
    (current.status === "pre_protocolo" || next.status === "pre_protocolo");
  const numberOfPreProcess =
    current.status === "pre_protocolo" &&
    onlyDigits(next.processNumber) !== onlyDigits(current.processNumber);
  if (!crossesPreProtocol && !numberOfPreProcess) return;
  const caseRoot = await findRootCaseOfProcess(db, processId);
  if (!caseRoot) return;
  throw new ProcessConflictError(
    `Este processo pertence ao caso #${caseRoot.id}: o protocolo e a mudança de fase do pré-processo são feitos pelo caso (workflow), não pela ficha do processo.`,
  );
}

/** Partes contrárias precisam existir NESTE escritório (connect por id
 * sozinho aceitaria a de outro tenant). */
export async function assertAdversePartiesInTenant(
  db: ProcessDb,
  tenantId: string | null,
  adversePartyIds: readonly number[],
): Promise<void> {
  const ids = [...new Set(adversePartyIds)];
  if (ids.length === 0) return;
  const found = await db.adverseParty.count({
    where: { id: { in: ids }, ...(tenantId ? { tenantId } : {}) },
  });
  if (found !== ids.length) {
    throw new ProcessValidationError(
      "Parte contrária não encontrada neste escritório.",
    );
  }
}

/** Outro processo do MESMO tenant já com este CNJ — base da checagem de
 * duplicidade do protocolo pelo caso (Rodada 4B.4). Sem unique no banco
 * (D10); CNJ comparado em dígitos, como é gravado. */
export async function findProcessByNumberInTenant(
  db: ProcessDb,
  tenantId: string | null,
  processNumber: string,
  excludeProcessId?: number,
): Promise<{ id: number } | null> {
  const digits = onlyDigits(processNumber);
  if (digits.length === 0) return null;
  return db.process.findFirst({
    where: {
      processNumber: digits,
      ...(tenantId ? { tenantId } : {}),
      ...(excludeProcessId !== undefined && {
        id: { not: excludeProcessId },
      }),
    },
    select: { id: true },
    orderBy: { id: "asc" },
  });
}

export interface AdversePartyRef {
  id: number;
  name: string;
  type: string;
  document: string | null;
}

type ProcessWithRels = Process & {
  client?: { name: string } | null;
  responsibleLawyer?: { name: string } | null;
  adverseParties?: AdversePartyRef[];
  tags?: { id: number; name: string; color: string; archived: boolean }[];
};

const adversePartySelect = {
  select: { id: true, name: true, type: true, document: true },
} as const;
type HearingWithRel = Hearing & { responsible?: { name: string } | null };
type DeadlineWithRel = Deadline & { responsible?: { name: string } | null };

function toProcessDTO(p: ProcessWithRels): ProcessDTO {
  const {
    client,
    responsibleLawyer,
    adverseParties,
    tags,
    createdAt,
    updatedAt,
    claimValue,
    ...rest
  } = p;
  return {
    ...rest,
    claimValue: decimalToNumberOrNull(claimValue),
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    clientName: client?.name ?? null,
    responsibleLawyerName: responsibleLawyer?.name ?? null,
    adverseParties: adverseParties ?? [],
    tags: tags ?? [],
  };
}

function toDeadlineDTO(d: DeadlineWithRel, now = new Date()): DeadlineDTO {
  const { dueDate, completedAt, createdAt, updatedAt, responsible, ...rest } =
    d;
  return {
    ...rest,
    dueDate: dueDate.toISOString(),
    completedAt: completedAt ? completedAt.toISOString() : null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    status: computeDeadlineStatus(dueDate, completedAt, now),
    responsibleName: responsible?.name ?? null,
  };
}

function toHearingDTO(h: HearingWithRel): HearingDTO {
  const { date, createdAt, updatedAt, responsible, ...rest } = h;
  return {
    ...rest,
    date: date.toISOString(),
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    responsibleName: responsible?.name ?? null,
  };
}

async function ensureProcess(
  processId: number,
  db: ProcessDb = prisma,
): Promise<void> {
  const exists = await db.process.findUnique({
    where: { id: processId },
    select: { id: true },
  });
  if (!exists) throw new NotFoundError("Processo não encontrado");
}

/** Dono do processo (`responsibleLawyerId`) — usado pela checagem de escopo
 * (RBAC) antes de criar prazo/audiência num processo existente, sem precisar
 * carregar a ficha completa (`getProcessDetail`). */
export async function getProcessOwner(
  processId: number,
): Promise<{ responsibleLawyerId: number | null } | null> {
  return prisma.process.findUnique({
    where: { id: processId },
    select: { responsibleLawyerId: true },
  });
}

/* ------------------------------ Processo ----------------------------- */

export async function listProcesses(
  filters: ProcessListFilters,
  tenantId: string,
  scopeWhere?: Prisma.ProcessWhereInput,
): Promise<ProcessListResult> {
  const page = Math.max(1, filters.page ?? 1);

  const where: Prisma.ProcessWhereInput = { tenantId };
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.area) where.area = filters.area;
  if (filters.status) where.status = filters.status;
  else if (filters.excludeArchived) where.status = { not: "arquivado" };
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }
  if (filters.q) {
    const q = filters.q.trim();
    const digits = q.replace(/\D/g, "");
    where.OR = [
      { processNumber: { contains: digits || q } },
      { opposingParty: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { client: { name: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (filters.tagIds && filters.tagIds.length > 0) {
    where.tags = { some: { id: { in: filters.tagIds } } };
  }
  // Escopo (RBAC) combinado por AND — nunca deixar o OR da busca por texto
  // "engolir" o filtro de escopo (Épico 41: sempre filtrar na query).
  const scopedWhere: Prisma.ProcessWhereInput = scopeWhere
    ? { AND: [where, scopeWhere] }
    : where;
  // Fase 1.2: base para os contadores de estatística abaixo — sempre
  // tenantId + escopo, nunca só escopo (senão viraria estatística
  // cross-tenant), independente do texto livre digitado na busca.
  const statsBaseWhere: Prisma.ProcessWhereInput = scopeWhere
    ? { AND: [{ tenantId }, scopeWhere] }
    : { tenantId };

  const [total, rows, statsTotal, emAndamento, arquivado, finalizado] =
    await Promise.all([
      prisma.process.count({ where: scopedWhere }),
      prisma.process.findMany({
        where: scopedWhere,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          processNumber: true,
          clientId: true,
          area: true,
          status: true,
          priority: true,
          createdAt: true,
          client: { select: { name: true } },
          responsibleLawyer: { select: { name: true } },
          tags: {
            select: { id: true, name: true, color: true, archived: true },
          },
        },
      }),
      prisma.process.count({ where: statsBaseWhere }),
      prisma.process.count({
        where: { AND: [statsBaseWhere, { status: "em_andamento" }] },
      }),
      prisma.process.count({
        where: { AND: [statsBaseWhere, { status: "arquivado" }] },
      }),
      prisma.process.count({
        where: { AND: [statsBaseWhere, { status: "finalizado" }] },
      }),
    ]);

  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    stats: { total: statsTotal, emAndamento, arquivado, finalizado },
    processes: rows.map((r) => ({
      id: r.id,
      processNumber: r.processNumber,
      clientId: r.clientId,
      clientName: r.client?.name ?? null,
      area: r.area,
      status: r.status,
      priority: r.priority,
      responsibleLawyerName: r.responsibleLawyer?.name ?? null,
      tags: r.tags,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function getProcessDetail(
  id: number,
  tenantId: string | null,
): Promise<ProcessDetailDTO | null> {
  const p = await prisma.process.findFirst({
    where: tenantId ? { id, tenantId } : { id },
    include: {
      client: { select: { name: true } },
      responsibleLawyer: { select: { name: true } },
      adverseParties: adversePartySelect,
      tags: { select: { id: true, name: true, color: true, archived: true } },
      deadlines: {
        orderBy: { dueDate: "asc" },
        include: { responsible: { select: { name: true } } },
      },
      hearings: {
        orderBy: { date: "desc" },
        include: { responsible: { select: { name: true } } },
      },
    },
  });
  if (!p) return null;

  const now = new Date();
  const { deadlines, hearings, ...processOnly } = p;
  return {
    ...toProcessDTO(processOnly),
    deadlines: deadlines.map((d) => toDeadlineDTO(d, now)),
    hearings: hearings.map(toHearingDTO),
  };
}

export async function createProcess(
  input: ProcessCreateInput,
  tenantId: string | null,
  userId?: number,
  db: ProcessDb = prisma,
): Promise<ProcessDTO> {
  assertProcessNumberRule(input.status ?? "em_andamento", input.processNumber);
  assertRitoRule(input.area, input.rito);
  if (tenantId) {
    // Fase 1.2O: cliente precisa pertencer ao MESMO tenant — FK sozinha só
    // garante que o cliente existe, não que é deste tenant.
    const client = await db.client.findFirst({
      where: { id: input.clientId, tenantId },
      select: { id: true },
    });
    if (!client) throw new NotFoundError("Cliente não encontrado");
  }
  const { adversePartyIds, tagIds, ...data } = input;
  const p = await db.process.create({
    data: {
      ...data,
      tenantId,
      createdById: userId ?? null,
      ...(adversePartyIds && adversePartyIds.length
        ? { adverseParties: { connect: adversePartyIds.map((id) => ({ id })) } }
        : {}),
      ...(tagIds && tagIds.length
        ? { tags: { connect: tagIds.map((id) => ({ id })) } }
        : {}),
    },
    include: {
      client: { select: { name: true } },
      responsibleLawyer: { select: { name: true } },
      adverseParties: adversePartySelect,
      tags: { select: { id: true, name: true, color: true, archived: true } },
    },
  });
  return toProcessDTO(p);
}

export async function updateProcess(
  id: number,
  tenantId: string | null,
  input: ProcessUpdateInput | Prisma.ProcessUncheckedUpdateInput,
  db: ProcessDb = prisma,
): Promise<ProcessDTO> {
  const { adversePartyIds, tagIds, ...data } = input as ProcessUpdateInput &
    Prisma.ProcessUncheckedUpdateInput;

  if (tenantId) {
    const owned = await db.process.findFirst({
      where: { id, tenantId },
      select: { id: true },
    });
    if (!owned) throw new NotFoundError("Processo não encontrado");
  }

  const touchesProtocol =
    data.status !== undefined || data.processNumber !== undefined;
  const touchesRito = data.rito !== undefined || data.area !== undefined;
  if (touchesProtocol || touchesRito) {
    const existing = await db.process.findUnique({
      where: { id },
      select: { status: true, processNumber: true, area: true, rito: true },
    });
    if (!existing) throw new NotFoundError("Processo não encontrado");
    if (touchesProtocol) {
      const next = {
        status: (data.status as string | undefined) ?? existing.status,
        processNumber:
          data.processNumber !== undefined
            ? (data.processNumber as string | null)
            : existing.processNumber,
      };
      assertProcessNumberRule(next.status, next.processNumber);
      await assertNotCaseControlledChange(db, id, existing, next);
    }
    if (touchesRito) {
      assertRitoRule(
        (data.area as string | undefined) ?? existing.area,
        data.rito !== undefined ? (data.rito as string | null) : existing.rito,
      );
    }
  }

  const p = await db.process.update({
    where: { id },
    data: {
      ...data,
      ...(adversePartyIds !== undefined
        ? {
            adverseParties: {
              set: (adversePartyIds as number[]).map((pid) => ({ id: pid })),
            },
          }
        : {}),
      ...(tagIds !== undefined
        ? { tags: { set: (tagIds as number[]).map((tid) => ({ id: tid })) } }
        : {}),
    },
    include: {
      client: { select: { name: true } },
      responsibleLawyer: { select: { name: true } },
      adverseParties: adversePartySelect,
      tags: { select: { id: true, name: true, color: true, archived: true } },
    },
  });
  return toProcessDTO(p);
}

/** Dados judiciais gravados no protocolo. Só `processNumber` é obrigatório;
 * nos demais, `undefined` = não mexe. São os dados que o protocolo PELO
 * CASO vai mandar (Rodada 4B.4) — o protocolo legado da ficha manda só o
 * CNJ. `adversePartyIds` substitui as partes vinculadas (`[]` limpa). */
export interface ProtocolData {
  processNumber: string;
  court?: string | null;
  state?: string | null;
  district?: string | null;
  rito?: string | null;
  segredoJustica?: boolean;
  claimValue?: number | null;
  adversePartyIds?: number[];
}

/** Process já TRAVADO, como o núcleo do protocolo o enxerga. */
export interface ProtocolTarget {
  id: number;
  tenantId: string | null;
  status: string;
  area: string;
  contractId: number | null;
}

export interface ApplyProtocolInput extends ProtocolData {
  processId: number;
  /** O Process precisa ser deste tenant (nulo = sem filtro). */
  tenantId: string | null;
  actorId: number;
  /** Regra extra do CHAMADOR, com a linha já travada e antes de qualquer
   * escrita (o legado recusa processo de caso; o caso exigirá o seu). */
  assertAllowed?: (
    tx: Prisma.TransactionClient,
    target: ProtocolTarget,
  ) => Promise<void>;
}

/** Um protocolo concorrente ESPERA a trava do Process: folga além dos 5 s
 * padrão da transação interativa. Só vale quando a chamada abre a transação. */
const PROTOCOL_TRANSACTION = { maxWait: 10_000, timeout: 20_000 };

/** Trava a linha do Process (FOR NO KEY UPDATE — mesmo modo das travas do
 * workflow) até o fim da transação. `false` = não existe neste tenant. */
async function lockProcessRow(
  tx: Prisma.TransactionClient,
  processId: number,
  tenantId: string | null,
): Promise<boolean> {
  const rows = tenantId
    ? await tx.$queryRaw<{ id: number }[]>`
        SELECT "id" FROM "Process"
        WHERE "id" = ${processId} AND "tenantId" = ${tenantId}
        FOR NO KEY UPDATE`
    : await tx.$queryRaw<{ id: number }[]>`
        SELECT "id" FROM "Process" WHERE "id" = ${processId}
        FOR NO KEY UPDATE`;
  return rows.length > 0;
}

/**
 * NÚCLEO do protocolo (pré-processo → em andamento), compartilhado pelo
 * protocolo legado da ficha e, na Rodada 4B.4, pelo protocolo do caso.
 * Componível: com TransactionClient roda na transação do chamador (sem
 * transação aninhada).
 *
 * Ordem: CNJ (formato) → TRAVA o Process no tenant → regra do chamador →
 * `pre_protocolo`? → rito da área / partes do tenant → UPDATE condicional
 * (status pre_protocolo no WHERE: 0 linhas = estado mudou) → AuditLog. Dois
 * protocolos simultâneos: o segundo espera a trava e encontra o processo já
 * protocolado (400) — nunca grava por cima.
 */
export async function applyProtocol(
  db: DbClient,
  input: ApplyProtocolInput,
): Promise<ProtocolTarget & { processNumber: string }> {
  const digits = onlyDigits(input.processNumber);
  if (!isValidCnjFormat(digits)) {
    throw new ProcessValidationError("Número CNJ deve ter 20 dígitos");
  }
  return runInTransaction(
    db,
    async (tx) => {
      if (!(await lockProcessRow(tx, input.processId, input.tenantId))) {
        throw new NotFoundError("Processo não encontrado");
      }
      const target = await tx.process.findUniqueOrThrow({
        where: { id: input.processId },
        select: {
          id: true,
          tenantId: true,
          status: true,
          area: true,
          contractId: true,
        },
      });
      await input.assertAllowed?.(tx, target);
      if (target.status !== "pre_protocolo") {
        throw new ProcessValidationError(
          "Este processo não está aguardando protocolo.",
        );
      }
      assertRitoRule(target.area, input.rito);
      const adversePartyIds =
        input.adversePartyIds !== undefined
          ? [...new Set(input.adversePartyIds)]
          : undefined;
      if (adversePartyIds) {
        await assertAdversePartiesInTenant(
          tx,
          target.tenantId,
          adversePartyIds,
        );
      }

      const judicial = {
        ...(input.court !== undefined && { court: input.court }),
        ...(input.state !== undefined && { state: input.state }),
        ...(input.district !== undefined && { district: input.district }),
        ...(input.rito !== undefined && { rito: input.rito }),
        ...(input.segredoJustica !== undefined && {
          segredoJustica: input.segredoJustica,
        }),
        ...(input.claimValue !== undefined && {
          claimValue: input.claimValue,
        }),
      };
      const { count } = await tx.process.updateMany({
        where: { id: input.processId, status: "pre_protocolo" },
        data: { processNumber: digits, status: "em_andamento", ...judicial },
      });
      if (count !== 1) {
        throw new ProcessConflictError(
          "O processo mudou de estado durante o protocolo — recarregue e tente de novo.",
        );
      }
      if (adversePartyIds) {
        await tx.process.update({
          where: { id: input.processId },
          data: {
            adverseParties: { set: adversePartyIds.map((id) => ({ id })) },
          },
        });
      }

      await recordAudit(
        {
          actorId: input.actorId,
          action: "PROCESS_PROTOCOL_NUMBER_ADDED",
          entityType: "Process",
          entityId: input.processId,
          changes: { processNumber: digits },
        },
        tx,
      );
      await recordAudit(
        {
          actorId: input.actorId,
          action: "PROCESS_PROTOCOLLED",
          entityType: "Process",
          entityId: input.processId,
          changes: { ...judicial, ...(adversePartyIds && { adversePartyIds }) },
        },
        tx,
      );
      return { ...target, status: "em_andamento", processNumber: digits };
    },
    PROTOCOL_TRANSACTION,
  );
}

/** Processo de CASO não é protocolado pela ficha: dessincronizaria o
 * workflow (o caso continuaria parado na tarefa de protocolo). */
async function refuseCaseProcess(
  tx: Prisma.TransactionClient,
  target: ProtocolTarget,
): Promise<void> {
  const caseRoot = await findRootCaseOfProcess(tx, target.id);
  if (caseRoot) {
    throw new ProcessConflictError(
      `Este processo pertence ao caso #${caseRoot.id}: protocole pela tarefa "Protocolar petição inicial" do caso, não pela ficha do processo.`,
    );
  }
}

/**
 * Protocolo LEGADO da ficha do processo (Épico 10): núcleo `applyProtocol`
 * e — quando o pré-processo nasceu de um contrato assinado — a Ação
 * "Protocolar inicial" vai para a etapa "Protocolada" DO MESMO TENANT e os
 * lembretes dela são resolvidos. Tudo numa transação: ou a transição
 * inteira acontece, ou nada. Processo sem contrato de origem só tem
 * status/CNJ atualizados. Processo de caso ⇒ 409.
 */
export async function protocolProcess(
  id: number,
  processNumber: string,
  actorId: number,
  tenantId: string | null,
): Promise<ProcessDetailDTO> {
  await runInTransaction(
    prisma,
    async (tx) => {
      const target = await applyProtocol(tx, {
        processId: id,
        tenantId,
        actorId,
        processNumber,
        assertAllowed: refuseCaseProcess,
      });

      if (!target.contractId) return;
      const legalAction = await tx.legalAction.findUnique({
        where: { contractId: target.contractId },
        select: {
          id: true,
          stageId: true,
          stage: { select: { pipelineId: true } },
        },
      });
      if (!legalAction) return;

      // "Protocolada" do MESMO pipeline da ação (nunca troca de pipeline) e
      // do tenant do processo — nunca a de outro escritório.
      const stage = await tx.legalActionStage.findFirst({
        where: {
          key: "PROTOCOLADA",
          pipelineId: legalAction.stage.pipelineId,
          ...(target.tenantId
            ? { OR: [{ tenantId: target.tenantId }, { tenantId: null }] }
            : {}),
        },
        select: { id: true },
      });
      if (!stage) return;

      await tx.legalAction.update({
        where: { id: legalAction.id },
        data: { stageId: stage.id },
      });
      await tx.legalActionStageHistory.create({
        data: {
          actionId: legalAction.id,
          fromStageId: legalAction.stageId,
          toStageId: stage.id,
          changedById: actorId,
        },
      });
      await recordAudit(
        {
          actorId,
          action: "INITIAL_ACTION_COMPLETED",
          entityType: "LegalAction",
          entityId: legalAction.id,
          changes: { processId: id },
        },
        tx,
      );

      await resolveRemindersByTarget(
        "LEGAL_ACTION",
        legalAction.id,
        actorId,
        tx,
      );
    },
    PROTOCOL_TRANSACTION,
  );

  const result = await getProcessDetail(id, tenantId);
  if (!result) throw new NotFoundError("Processo não encontrado");
  return result;
}

/** Exclusão bloqueada se houver qualquer vínculo — mesmo padrão de `deleteClient`.
 * Antes desta função o `deleteProcess` não tinha essa guarda (confiava só no
 * `onDelete` do banco); a rota manual de exclusão nunca chamou esse caminho
 * sem confirmação, mas a reversão de importação em massa precisa da checagem
 * explícita para nunca apagar um processo que já ganhou vínculos. */
export async function countProcessDependents(
  id: number,
  tenantId: string | null,
): Promise<number> {
  const process = await prisma.process.findFirst({
    where: tenantId ? { id, tenantId } : { id },
    select: {
      _count: {
        select: {
          deadlines: true,
          hearings: true,
          financialEntries: true,
          generatedDocuments: true,
          attendances: true,
          agendaEvents: true,
          agreements: true,
          legalActions: true,
          // Workflow jurídico: FKs RESTRICT — contar aqui mantém o 409
          // amigável em vez de um erro de FK.
          workflowInstances: true,
          judicialEvents: true,
          // Valores jurídicos (Fase E): FK RESTRICT, mesmo critério.
          processValues: true,
        },
      },
    },
  });
  if (!process) return 0;
  return Object.values(process._count).reduce(
    (total, count) => total + count,
    0,
  );
}

export async function deleteProcess(
  id: number,
  tenantId: string | null,
  actorId?: number,
): Promise<void> {
  const process = await prisma.process.findFirst({
    where: tenantId ? { id, tenantId } : { id },
    select: { processNumber: true },
  });
  if (!process) throw new NotFoundError("Processo não encontrado");

  const linked = await countProcessDependents(id, tenantId);
  if (linked > 0) {
    throw new ProcessConflictError(
      "O processo possui vínculos (prazos, audiências, financeiro, documentos, acordos, etc.). Não é possível excluir.",
    );
  }

  await prisma.$transaction(async (tx) => {
    if (actorId) {
      await recordAudit(
        {
          actorId,
          action: "DELETE",
          entityType: "Process",
          entityId: id,
          changes: { processNumber: process.processNumber },
        },
        tx,
      );
    }
    await tx.process.delete({ where: { id } });
  });
}

/* ------------------------------- Prazos ------------------------------ */

/** `db` opcional (mesmo padrão de createProcess): permite criar o prazo
 * dentro da transação de um chamador (efeitos futuros do workflow). */
export async function addDeadline(
  processId: number,
  input: DeadlineCreateInput,
  db: ProcessDb = prisma,
): Promise<DeadlineDTO> {
  await ensureProcess(processId, db);
  const d = await db.deadline.create({
    data: {
      processId,
      title: input.title,
      description: input.description ?? null,
      // Data civil (sem hora) — ancorada ao meio-dia -03:00, não meia-noite
      // UTC, senão o prazo exibe/vence um dia antes em São Paulo (BUG-005).
      // Mesmo helper já usado pelo Financeiro/Acordos.
      dueDate: parseBrazilDate(input.dueDate),
      priority: input.priority,
      responsibleId: input.responsibleId ?? null,
    },
    include: { responsible: { select: { name: true } } },
  });
  return toDeadlineDTO(d);
}

export async function updateDeadline(
  processId: number,
  deadlineId: number,
  input: DeadlineUpdateInput,
  userId?: number,
): Promise<DeadlineDTO> {
  const existing = await prisma.deadline.findFirst({
    where: { id: deadlineId, processId },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Prazo não encontrado");

  const data: Prisma.DeadlineUncheckedUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined)
    data.description = input.description ?? null;
  if (input.dueDate !== undefined)
    data.dueDate = parseBrazilDate(input.dueDate); // BUG-005
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.responsibleId !== undefined)
    data.responsibleId = input.responsibleId ?? null;
  if (input.completed !== undefined) {
    data.completedAt = input.completed ? new Date() : null;
    data.completedById = input.completed ? (userId ?? null) : null;
  }

  const d = await prisma.deadline.update({
    where: { id: deadlineId },
    data,
    include: { responsible: { select: { name: true } } },
  });
  return toDeadlineDTO(d);
}

/** Dono efetivo do prazo, pra checagem de escopo antes de editar/excluir:
 * `responsibleId` do prazo quando setado (alguém específico cuida dele);
 * senão cai pro `responsibleLawyerId` do processo — a maioria dos prazos
 * não tem responsável próprio (campo opcional, pensado pra delegar a
 * alguém diferente do advogado do processo), e sem esse fallback um prazo
 * "de ninguém" fica intocável até por quem já responde pelo processo
 * inteiro (achado real ao validar a Rodada 6a: Secretaria do mesmo
 * departamento não conseguia editar prazo sem responsável). */
export async function getDeadlineOwner(
  processId: number,
  deadlineId: number,
): Promise<{ ownerId: number | null } | null> {
  const deadline = await prisma.deadline.findFirst({
    where: { id: deadlineId, processId },
    select: {
      responsibleId: true,
      process: { select: { responsibleLawyerId: true } },
    },
  });
  if (!deadline) return null;
  return {
    ownerId: deadline.responsibleId ?? deadline.process.responsibleLawyerId,
  };
}

export async function deleteDeadline(
  processId: number,
  deadlineId: number,
): Promise<void> {
  const existing = await prisma.deadline.findFirst({
    where: { id: deadlineId, processId },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Prazo não encontrado");
  await prisma.deadline.delete({ where: { id: deadlineId } });
}

/* ----------------------------- Audiências ---------------------------- */

/** Data/hora da audiência → instante. O formulário envia o valor do
 * `datetime-local` ("2026-09-30T14:30", sem fuso): é hora de SÃO PAULO.
 * `new Date(...)` usava o fuso do servidor — em produção (UTC) gravava
 * 14:30Z e a tela mostrava 11:30. Texto com fuso (ISO "…Z") segue valendo. */
function hearingInstant(value: string): Date {
  const instant = parseDateTimeInput(value);
  if (!instant) {
    throw new RangeError(`Data/hora da audiência inválida: ${value}`);
  }
  return instant;
}

/** `db` opcional — mesmo motivo de `addDeadline`. */
export async function addHearing(
  processId: number,
  input: HearingCreateInput,
  db: ProcessDb = prisma,
): Promise<HearingDTO> {
  await ensureProcess(processId, db);
  const h = await db.hearing.create({
    data: {
      processId,
      date: hearingInstant(input.date),
      type: input.type,
      location: input.location ?? null,
      court: input.court ?? null,
      status: input.status ?? undefined,
      result: input.result ?? null,
      notes: input.notes ?? null,
      responsibleId: input.responsibleId ?? null,
      priority: input.priority,
    },
    include: { responsible: { select: { name: true } } },
  });
  return toHearingDTO(h);
}

/** Dono efetivo da audiência — mesmo fallback de `getDeadlineOwner` (ver
 * comentário lá): `responsibleId` da audiência quando setado, senão o
 * `responsibleLawyerId` do processo. */
export async function getHearingOwner(
  processId: number,
  hearingId: number,
): Promise<{ ownerId: number | null } | null> {
  const hearing = await prisma.hearing.findFirst({
    where: { id: hearingId, processId },
    select: {
      responsibleId: true,
      process: { select: { responsibleLawyerId: true } },
    },
  });
  if (!hearing) return null;
  return {
    ownerId: hearing.responsibleId ?? hearing.process.responsibleLawyerId,
  };
}

export async function updateHearing(
  processId: number,
  hearingId: number,
  input: HearingUpdateInput,
): Promise<HearingDTO> {
  const existing = await prisma.hearing.findFirst({
    where: { id: hearingId, processId },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Audiência não encontrada");

  const data: Prisma.HearingUncheckedUpdateInput = {};
  if (input.date !== undefined) data.date = hearingInstant(input.date);
  if (input.type !== undefined) data.type = input.type;
  if (input.location !== undefined) data.location = input.location ?? null;
  if (input.court !== undefined) data.court = input.court ?? null;
  if (input.status !== undefined) data.status = input.status;
  if (input.result !== undefined) data.result = input.result ?? null;
  if (input.notes !== undefined) data.notes = input.notes ?? null;
  if (input.responsibleId !== undefined)
    data.responsibleId = input.responsibleId ?? null;
  if (input.priority !== undefined) data.priority = input.priority;

  const h = await prisma.hearing.update({
    where: { id: hearingId },
    data,
    include: { responsible: { select: { name: true } } },
  });
  return toHearingDTO(h);
}

export async function deleteHearing(
  processId: number,
  hearingId: number,
): Promise<void> {
  const existing = await prisma.hearing.findFirst({
    where: { id: hearingId, processId },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Audiência não encontrada");
  await prisma.hearing.delete({ where: { id: hearingId } });
}
