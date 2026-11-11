/**
 * Sincronização SIJ → `CourtPublication` (cron 2x/dia + botão do Admin).
 *
 * - Janela incremental: fim da última execução OK/PARTIAL − 3 dias (cobre
 *   publicação tardia); primeira execução = 30 dias; teto de 90 dias.
 * - Idempotente: upsert por (provider, externalId). Repetir não duplica
 *   publicação nem sugestão.
 * - Nunca desfaz trabalho humano: em publicação já existente só atualiza
 *   metadados do provedor (lastSeenAt, remoteViewed e texto se o hash mudou).
 *   Status/processo/triagem são da pessoa. Única exceção: publicação ainda
 *   NOVA cujo CNJ agora corresponde a UM processo é vinculada.
 * - Uma execução por vez: índice único parcial (status = RUNNING) — a
 *   segunda chamada recebe P2002 e volta SKIPPED.
 * - Sem transação no lote (mesmo princípio do meta-sync): falha num item não
 *   apaga o que já foi gravado; a execução termina PARTIAL.
 * - Nunca loga nem grava o token: mensagens de erro são as do SijApiError.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { addDaysToDateKey, saoPauloDateKey } from "@/lib/datas";
import { getSijConfig, type SijConfig } from "@/lib/sij/config";
import { fetchSijCases, SijApiError } from "@/lib/sij/client";
import { sijCaseItemSchema } from "@/lib/sij/schema";
import { normalizeSijItem, SIJ_PROVIDER } from "@/lib/sij/normalize";
import { applyRulesForPublication, getAutomationSwitches } from "./rules";
import { extractValuesForPublication } from "@/lib/processos/value-repository";

export const FIRST_SYNC_DAYS = 30;
export const MAX_WINDOW_DAYS = 90;
export const OVERLAP_DAYS = 3;
export const PAGE_SIZE = 500;
export const MAX_PAGES = 20;
/** RUNNING mais velho que isso é tratado como execução abandonada (crash). */
export const STALE_RUN_MS = 15 * 60 * 1000;

export type SyncTrigger = "CRON" | "MANUAL";

export interface SyncCounters {
  fetched: number;
  created: number;
  updated: number;
  skipped: number;
  linked: number;
  suggested: number;
  /** Movidas na hora por regra AUTOMATICO (com "Desfazer"). */
  applied: number;
}

export interface SyncResult {
  runId: number | null;
  status: "OK" | "PARTIAL" | "FAILED" | "SKIPPED";
  skippedReason?: "RUNNING" | "NOT_CONFIGURED" | "PAUSED";
  windowFrom: string | null;
  windowTo: string | null;
  counters: SyncCounters;
  errorCode: string | null;
  errorMessage: string | null;
}

const emptyCounters = (): SyncCounters => ({
  fetched: 0,
  created: 0,
  updated: 0,
  skipped: 0,
  linked: 0,
  suggested: 0,
  applied: 0,
});

export interface SyncOptions {
  trigger: SyncTrigger;
  actorId?: number | null;
  db?: DbClient;
  /** Injetável nos testes. `undefined` = lê do ambiente. */
  config?: SijConfig | null;
  now?: Date;
  retryBaseMs?: number;
}

/** Janela [from, to] em chaves YYYY-MM-DD (fuso de São Paulo). */
export function computeWindow(
  lastWindowTo: string | null,
  now: Date,
): { from: string; to: string } {
  const to = saoPauloDateKey(now);
  const floor = addDaysToDateKey(to, -MAX_WINDOW_DAYS);
  const from = lastWindowTo
    ? addDaysToDateKey(lastWindowTo, -OVERLAP_DAYS)
    : addDaysToDateKey(to, -FIRST_SYNC_DAYS);
  return { from: from < floor ? floor : from > to ? to : from, to };
}

/** CNJ → processId só quando há EXATAMENTE um processo (CNJ não é único no
 * banco — decisão D10); ambíguo fica sem vínculo para triagem humana. */
async function resolveProcesses(
  numbers: string[],
  db: DbClient,
): Promise<Map<string, number>> {
  const unique = [...new Set(numbers)];
  if (!unique.length) return new Map();
  const rows = await db.process.findMany({
    where: { processNumber: { in: unique } },
    select: { id: true, processNumber: true },
  });
  const grouped = new Map<string, number[]>();
  for (const row of rows) {
    if (!row.processNumber) continue;
    grouped.set(row.processNumber, [
      ...(grouped.get(row.processNumber) ?? []),
      row.id,
    ]);
  }
  const result = new Map<string, number>();
  for (const [number, ids] of grouped)
    if (ids.length === 1) result.set(number, ids[0]);
  return result;
}

export async function syncSijPublications(
  options: SyncOptions,
): Promise<SyncResult> {
  const db = options.db ?? prisma;
  const now = options.now ?? new Date();
  const config = options.config === undefined ? getSijConfig() : options.config;
  const counters = emptyCounters();

  if (!config) {
    return {
      runId: null,
      status: "SKIPPED",
      skippedReason: "NOT_CONFIGURED",
      windowFrom: null,
      windowTo: null,
      counters,
      errorCode: "NOT_CONFIGURED",
      errorMessage: "Token do SIJ não configurado (SIJ_API_TOKEN).",
    };
  }

  // Sincronização pausada pelo Admin (Configurações → SIJ): nada é buscado.
  if ((await getAutomationSwitches()).syncPaused) {
    return {
      runId: null,
      status: "SKIPPED",
      skippedReason: "PAUSED",
      windowFrom: null,
      windowTo: null,
      counters,
      errorCode: "PAUSED",
      errorMessage: "Sincronização com o SIJ pausada em Configurações.",
    };
  }

  // Execução abandonada (processo morreu no meio) não pode travar para sempre.
  await db.integrationSyncRun.updateMany({
    where: {
      provider: SIJ_PROVIDER,
      status: "RUNNING",
      startedAt: { lt: new Date(now.getTime() - STALE_RUN_MS) },
    },
    data: {
      status: "FAILED",
      finishedAt: now,
      errorCode: "ABANDONED",
      errorMessage: "Execução interrompida antes de terminar.",
    },
  });

  const last = await db.integrationSyncRun.findFirst({
    where: { provider: SIJ_PROVIDER, status: { in: ["OK", "PARTIAL"] } },
    orderBy: { startedAt: "desc" },
    select: { windowTo: true },
  });
  const window = computeWindow(last?.windowTo ?? null, now);

  let runId: number;
  try {
    const run = await db.integrationSyncRun.create({
      data: {
        provider: SIJ_PROVIDER,
        trigger: options.trigger,
        status: "RUNNING",
        startedAt: now,
        windowFrom: window.from,
        windowTo: window.to,
        triggeredById: options.actorId ?? null,
      },
      select: { id: true },
    });
    runId = run.id;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        runId: null,
        status: "SKIPPED",
        skippedReason: "RUNNING",
        windowFrom: window.from,
        windowTo: window.to,
        counters,
        errorCode: "RUNNING",
        errorMessage: "Já existe uma sincronização em andamento.",
      };
    }
    throw error;
  }

  const itemErrors: string[] = [];
  let fatal: { code: string; message: string } | null = null;

  try {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const response = await fetchSijCases(
        { dateFrom: window.from, dateTo: window.to, page, pageSize: PAGE_SIZE },
        config,
        { retryBaseMs: options.retryBaseMs },
      );
      await processPage(response.cases, counters, itemErrors, db);
      if (!response.pagination.hasMore || response.cases.length === 0) break;
      if (page === MAX_PAGES) {
        itemErrors.push(
          `Limite de ${MAX_PAGES} páginas atingido — o restante entra na próxima execução.`,
        );
      }
    }
  } catch (error) {
    fatal =
      error instanceof SijApiError
        ? { code: error.code, message: error.message }
        : {
            code: "INTERNAL",
            message: "Erro interno durante a sincronização.",
          };
    if (!(error instanceof SijApiError)) {
      console.error("[sij-sync] erro interno:", error);
    }
  }

  const status: SyncResult["status"] = fatal
    ? "FAILED"
    : itemErrors.length
      ? "PARTIAL"
      : "OK";
  const errorMessage =
    [fatal?.message, ...itemErrors.slice(0, 5)].filter(Boolean).join(" | ") ||
    null;
  const errorCode = fatal?.code ?? (itemErrors.length ? "ITEM_ERRORS" : null);

  await db.integrationSyncRun.update({
    where: { id: runId },
    data: {
      status,
      finishedAt: new Date(),
      ...counters,
      errorCode,
      errorMessage: errorMessage?.slice(0, 1000) ?? null,
    },
  });
  await recordAudit(
    {
      actorId: options.actorId ?? null,
      action: "SIJ_PUBLICATIONS_SYNC",
      entityType: "IntegrationSyncRun",
      entityId: runId,
      changes: { status, trigger: options.trigger, ...window, ...counters },
    },
    db,
  );
  // console.warn: next.config remove console.log em produção.
  console.warn(
    JSON.stringify({
      event: "SIJ_SYNC",
      runId,
      status,
      errorCode,
      ...counters,
    }),
  );

  return {
    runId,
    status,
    windowFrom: window.from,
    windowTo: window.to,
    counters,
    errorCode,
    errorMessage,
  };
}

async function processPage(
  rawItems: unknown[],
  counters: SyncCounters,
  itemErrors: string[],
  db: DbClient,
): Promise<void> {
  counters.fetched += rawItems.length;
  const items = [];
  for (const raw of rawItems) {
    const parsed = sijCaseItemSchema.safeParse(raw);
    const normalized = parsed.success ? normalizeSijItem(parsed.data) : null;
    if (!normalized) {
      counters.skipped++;
      continue;
    }
    items.push(normalized);
  }
  if (!items.length) return;

  const existing = await db.courtPublication.findMany({
    where: {
      provider: SIJ_PROVIDER,
      externalId: { in: items.map((item) => item.externalId) },
    },
    select: {
      id: true,
      externalId: true,
      textHash: true,
      status: true,
      processId: true,
    },
  });
  const byExternal = new Map(existing.map((row) => [row.externalId, row]));
  const processes = await resolveProcesses(
    items.map((item) => item.processNumber).filter((n): n is string => !!n),
    db,
  );
  const now = new Date();

  for (const item of items) {
    try {
      const current = byExternal.get(item.externalId);
      const processId = item.processNumber
        ? (processes.get(item.processNumber) ?? null)
        : null;

      if (!current) {
        const created = await db.courtPublication.create({
          data: {
            provider: item.provider,
            externalId: item.externalId,
            processNumber: item.processNumber,
            processId,
            status: processId ? "VINCULADA" : "NOVA",
            availableAt: item.availableAt,
            tribunal: item.tribunal,
            orgao: item.orgao,
            classe: item.classe,
            tipoComunicacao: item.tipoComunicacao,
            tipoDocumento: item.tipoDocumento,
            link: item.link,
            text: item.text,
            textHash: item.textHash,
            payload: item.payload,
            remoteViewed: item.remoteViewed,
            category: item.category,
            firstSeenAt: now,
            lastSeenAt: now,
          },
          select: {
            id: true,
            processId: true,
            category: true,
            availableAt: true,
          },
        });
        counters.created++;
        if (processId) {
          counters.linked++;
          const outcome = await applyRulesForPublication(created, db);
          counters.suggested += outcome.suggested;
          counters.applied += outcome.applied;
          // Valores citados no texto (A_CONFERIR — nunca confirmados sozinhos).
          await extractValuesForPublication(
            { ...created, text: item.text },
            db,
          );
        }
        continue;
      }

      const textChanged = current.textHash !== item.textHash;
      const linkNow = current.status === "NOVA" && processId !== null;
      await db.courtPublication.update({
        where: { id: current.id },
        data: {
          lastSeenAt: now,
          remoteViewed: item.remoteViewed,
          ...(textChanged
            ? {
                text: item.text,
                textHash: item.textHash,
                payload: item.payload,
                category: item.category,
              }
            : {}),
          ...(linkNow ? { processId, status: "VINCULADA" } : {}),
        },
      });
      if (textChanged) counters.updated++;
      if (linkNow) {
        counters.linked++;
        const outcome = await applyRulesForPublication(
          {
            id: current.id,
            processId,
            category: item.category,
            availableAt: item.availableAt,
          },
          db,
        );
        counters.suggested += outcome.suggested;
        counters.applied += outcome.applied;
        await extractValuesForPublication(
          {
            id: current.id,
            processId,
            text: item.text,
            availableAt: item.availableAt,
          },
          db,
        );
      }
    } catch (error) {
      // Item isolado: registra e segue (execução termina PARTIAL).
      console.error("[sij-sync] falha no item", item.externalId, error);
      itemErrors.push(`Falha ao gravar a publicação ${item.externalId}.`);
    }
  }
}
