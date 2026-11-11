"use client";

/**
 * Caixa de publicações (SIJ) — publicações importadas e PERSISTIDAS, com
 * triagem humana: vincular a processo, cadastrar processo a partir da
 * publicação, tratar, descartar, reabrir e decidir as sugestões de etapa do
 * Kanban. Nada muda de etapa sem alguém clicar em "Confirmar".
 */

import { notifyDataChanged } from "@/lib/painel-events";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Unlink,
  X,
} from "lucide-react";
import { formatDateBR, formatDateTimeBR } from "@/lib/datas";
import type { PublicationDTO } from "@/lib/publicacoes/repository";
import {
  PUBLICATION_CATEGORIES,
  PUBLICATION_CATEGORY_LABELS,
} from "@/lib/publicacoes/classify";

type Tab = "ABERTAS" | "NOVA" | "VINCULADA" | "TRATADA" | "DESCARTADA";

const TABS: Array<{ key: Tab; label: string }> = [
  { key: "ABERTAS", label: "Em aberto" },
  { key: "NOVA", label: "Sem processo" },
  { key: "VINCULADA", label: "Vinculadas" },
  { key: "TRATADA", label: "Tratadas" },
  { key: "DESCARTADA", label: "Descartadas" },
];

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  NOVA: { label: "Sem processo", className: "bg-amber-50 text-amber-800" },
  VINCULADA: { label: "Vinculada", className: "bg-sky-50 text-sky-800" },
  TRATADA: { label: "Tratada", className: "bg-emerald-50 text-emerald-800" },
  DESCARTADA: { label: "Descartada", className: "bg-gray-100 text-gray-600" },
};

const SUGGESTION_STATUS: Record<string, string> = {
  DESFEITA: "Movimento automático desfeito",
  OBSERVADA: "Observação (a regra só registra — nada foi movido)",
  ACEITA: "Aceita",
  RECUSADA: "Recusada",
  OBSOLETA: "Obsoleta (a ação já mudou de etapa)",
};

interface LastRun {
  status: string;
  trigger: string;
  startedAt: string;
  finishedAt: string | null;
  created: number;
  errorMessage: string | null;
}

interface CaixaResponse {
  items: PublicationDTO[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<string, number>;
  lastRun: LastRun | null;
  configured: boolean;
}

async function send(
  url: string,
  method: "PATCH" | "POST",
  body?: unknown,
): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, data };
}

export default function CaixaPublicacoes({
  isAdmin,
  initialProcessId,
}: {
  isAdmin: boolean;
  /** Filtra pelas publicações de um processo (link do badge do Kanban). */
  initialProcessId?: number;
}) {
  const [tab, setTab] = useState<Tab>("ABERTAS");
  const [processId, setProcessId] = useState<number | undefined>(
    initialProcessId,
  );
  const [category, setCategory] = useState("");
  const [automaticOnly, setAutomaticOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<CaixaResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ status: tab, page: String(page) });
    if (category) params.set("category", category);
    if (automaticOnly) params.set("automatic", "1");
    if (processId) params.set("processId", String(processId));
    if (appliedQuery) params.set("q", appliedQuery);
    try {
      const res = await fetch(`/api/painel/publicacoes/caixa?${params}`);
      if (!res.ok) throw new Error();
      setData(await res.json());
      setLoadError(null);
    } catch {
      setLoadError("Não foi possível carregar as publicações.");
    }
  }, [tab, page, category, automaticOnly, appliedQuery, processId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function syncNow() {
    setSyncing(true);
    setSyncMessage(null);
    const { ok, data: body } = await send(
      "/api/painel/publicacoes/sincronizar",
      "POST",
    );
    setSyncing(false);
    if (ok) notifyDataChanged("publicacoes:sincronizar");
    const result = body.result as
      | {
          status: string;
          counters: {
            created: number;
            linked: number;
            suggested: number;
            applied: number;
          };
          errorMessage: string | null;
          skippedReason?: string;
        }
      | undefined;
    if (!ok || !result) {
      setSyncMessage(String(body.error ?? "Falha ao sincronizar."));
    } else if (result.status === "SKIPPED") {
      setSyncMessage(result.errorMessage ?? "Sincronização já em andamento.");
    } else if (result.status === "FAILED") {
      setSyncMessage(result.errorMessage ?? "A sincronização falhou.");
    } else {
      const c = result.counters;
      setSyncMessage(
        `${c.created} nova(s), ${c.linked} vinculada(s) automaticamente, ${c.suggested} sugestão(ões) de etapa, ${c.applied ?? 0} movida(s) automaticamente.` +
          (result.status === "PARTIAL"
            ? " Algumas publicações falharam — veja o histórico em Configurações."
            : ""),
      );
    }
    void load();
  }

  const replace = (updated: PublicationDTO) =>
    setData((current) =>
      current
        ? {
            ...current,
            items: current.items.map((item) =>
              item.id === updated.id ? updated : item,
            ),
          }
        : current,
    );

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">
            Caixa de publicações (SIJ)
          </h2>
          <p className="mt-0.5 text-xs text-gray-500">
            Publicações e intimações importadas do SIJ. Vincule ao processo,
            trate ou descarte — sugestões de etapa só valem depois de
            confirmadas.
          </p>
          {data?.lastRun && (
            <p className="mt-1 text-xs text-gray-400">
              Última sincronização: {formatDateTimeBR(data.lastRun.startedAt)} ·{" "}
              {data.lastRun.status === "OK"
                ? "concluída"
                : data.lastRun.status === "RUNNING"
                  ? "em andamento"
                  : data.lastRun.status === "PARTIAL"
                    ? "parcial"
                    : "falhou"}
              {data.lastRun.trigger === "MANUAL" ? " (manual)" : ""}
            </p>
          )}
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={syncNow}
            disabled={syncing || data?.configured === false}
            title={
              data?.configured === false
                ? "Token do SIJ não configurado no servidor"
                : undefined
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {syncing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Sincronizar agora
          </button>
        )}
      </div>

      {syncMessage && (
        <p className="border-b border-gray-100 bg-gray-50 px-4 py-2 text-xs text-gray-700">
          {syncMessage}
        </p>
      )}
      {data?.configured === false && (
        <p className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-800">
          A integração com o SIJ não está configurada no servidor (variável
          SIJ_API_TOKEN). As publicações já importadas continuam disponíveis.
        </p>
      )}

      {processId && (
        <p className="flex flex-wrap items-center gap-2 border-b border-sky-100 bg-sky-50 px-4 py-2 text-xs text-sky-900">
          Mostrando só as publicações de um processo.
          <button
            type="button"
            onClick={() => {
              setProcessId(undefined);
              setPage(1);
            }}
            className="underline hover:no-underline"
          >
            Ver todas
          </button>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-2">
        <div className="flex flex-wrap gap-1">
          {TABS.map((item) => {
            const count =
              item.key === "ABERTAS"
                ? (data?.counts.NOVA ?? 0) + (data?.counts.VINCULADA ?? 0)
                : (data?.counts[item.key] ?? 0);
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setTab(item.key);
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1 text-xs ${active ? "bg-sky-100 text-sky-900 ring-1 ring-sky-200" : "text-gray-600 hover:bg-gray-50"}`}
              >
                {item.label}
                <span className="ml-1 text-gray-400">{count}</span>
              </button>
            );
          })}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1 text-xs text-gray-600">
            <input
              type="checkbox"
              checked={automaticOnly}
              onChange={(event) => {
                setAutomaticOnly(event.target.checked);
                setPage(1);
              }}
            />
            Movidas automaticamente
          </label>
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-gray-200 px-2 py-1 text-xs"
            aria-label="Filtrar por categoria"
          >
            <option value="">Todas as categorias</option>
            {PUBLICATION_CATEGORIES.map((key) => (
              <option key={key} value={key}>
                {PUBLICATION_CATEGORY_LABELS[key]}
              </option>
            ))}
          </select>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setAppliedQuery(query.trim());
              setPage(1);
            }}
            className="flex items-center gap-1"
          >
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nº do processo ou texto"
              className="w-48 rounded-lg border border-gray-200 px-2 py-1 text-xs"
            />
            <button
              type="submit"
              className="rounded-lg border border-gray-200 p-1.5 text-gray-500 hover:bg-gray-50"
              aria-label="Buscar"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>

      {loadError ? (
        <p className="px-4 py-6 text-center text-sm text-rose-700">
          {loadError}
        </p>
      ) : data === null ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando publicações…
        </div>
      ) : data.items.length === 0 ? (
        <div className="py-10 text-center">
          <FileText className="mx-auto mb-2 h-6 w-6 text-gray-300" />
          <p className="text-sm text-gray-400">
            Nenhuma publicação nesta lista.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-gray-100">
          {data.items.map((publication) => (
            <PublicationItem
              key={publication.id}
              publication={publication}
              onChange={(updated) => {
                replace(updated);
                void load();
              }}
              onReload={load}
            />
          ))}
        </ul>
      )}

      {data && totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 border-t border-gray-100 p-3 text-xs text-gray-600">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((value) => value - 1)}
            className="rounded-lg border border-gray-200 px-3 py-1 disabled:opacity-40"
          >
            Anterior
          </button>
          Página {page} de {totalPages}
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((value) => value + 1)}
            className="rounded-lg border border-gray-200 px-3 py-1 disabled:opacity-40"
          >
            Próxima
          </button>
        </div>
      )}
    </section>
  );
}

function PublicationItem({
  publication,
  onChange,
  onReload,
}: {
  publication: PublicationDTO;
  onChange: (updated: PublicationDTO) => void;
  onReload: () => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<"idle" | "link" | "handle" | "dismiss">(
    "idle",
  );
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isOpen =
    publication.status === "NOVA" || publication.status === "VINCULADA";
  const badge = STATUS_BADGE[publication.status];

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const { ok, data } = await send(
      `/api/painel/publicacoes/${publication.id}`,
      "PATCH",
      body,
    );
    setBusy(false);
    if (!ok) {
      setError(String(data.error ?? "Não foi possível salvar."));
      return;
    }
    setMode("idle");
    setNote("");
    notifyDataChanged("publicacoes:triagem");
    onChange(data.publication as PublicationDTO);
  }

  return (
    <li className="px-4 py-3">
      <div className="flex items-start gap-3">
        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-violet-700">
              {publication.categoryLabel}
            </span>
            {publication.tribunal && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                {publication.tribunal}
              </span>
            )}
            {badge && (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${badge.className}`}
              >
                {badge.label}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm font-medium text-gray-800">
            {publication.tipoDocumento ??
              publication.tipoComunicacao ??
              "Publicação"}
            <span className="font-normal text-gray-400">
              {publication.processNumberMasked
                ? ` · ${publication.processNumberMasked}`
                : ""}
            </span>
          </p>
          <p className="text-xs text-gray-400">
            Disponibilizada em {formatDateBR(publication.availableAt)}
            {publication.orgao ? ` · ${publication.orgao}` : ""}
            {publication.classe ? ` · ${publication.classe}` : ""}
          </p>
          {publication.process && (
            <p className="mt-1 text-xs text-gray-600">
              Processo:{" "}
              <Link
                href={`/painel/processos/${publication.process.id}`}
                className="font-medium text-primary-dark hover:underline"
              >
                {publication.processNumberMasked ??
                  `#${publication.process.id}`}
              </Link>{" "}
              · {publication.process.client.name}
            </p>
          )}
          {publication.text && (
            <p
              className={`mt-1 text-xs leading-5 text-gray-600 ${expanded ? "whitespace-pre-wrap" : "line-clamp-2"}`}
            >
              {publication.text}
            </p>
          )}
          {publication.handleNote && (
            <p className="mt-1 text-xs text-gray-500">
              Nota: {publication.handleNote}
              {publication.handledBy ? ` — ${publication.handledBy.name}` : ""}
            </p>
          )}

          <SuggestionList
            publication={publication}
            onDecided={() => void onReload()}
          />

          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
            {publication.text && (
              <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                className="inline-flex items-center gap-1 font-medium text-primary-dark hover:underline"
              >
                {expanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                {expanded ? "Ocultar texto" : "Ver texto completo"}
              </button>
            )}
            {isOpen && publication.status === "NOVA" && (
              <>
                <button
                  type="button"
                  onClick={() => setMode(mode === "link" ? "idle" : "link")}
                  className="inline-flex items-center gap-1 font-medium text-primary-dark hover:underline"
                >
                  <Link2 className="h-3.5 w-3.5" /> Vincular a processo
                </button>
                {publication.prefill && (
                  <Link
                    href={`/painel/processos/novo?publicacaoId=${publication.id}`}
                    className="inline-flex items-center gap-1 font-medium text-primary-dark hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" /> Cadastrar processo
                  </Link>
                )}
              </>
            )}
            {publication.process && publication.category === "AUDIENCIA" && (
              <Link
                href={`/painel/processos/${publication.process.id}?${new URLSearchParams(
                  publication.hearingHint
                    ? {
                        novaAudiencia: publication.hearingHint.date,
                        ...(publication.hearingHint.time
                          ? { hora: publication.hearingHint.time }
                          : {}),
                      }
                    : { novaAudiencia: "" },
                )}`}
                className="inline-flex items-center gap-1 font-medium text-primary-dark hover:underline"
                title="Abre o formulário de audiência do processo — confira antes de salvar"
              >
                <Plus className="h-3.5 w-3.5" /> Registrar audiência
              </Link>
            )}
            {publication.status === "VINCULADA" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => act({ action: "unlink" })}
                className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-800"
              >
                <Unlink className="h-3.5 w-3.5" /> Desvincular
              </button>
            )}
            {isOpen && (
              <>
                <button
                  type="button"
                  onClick={() => setMode(mode === "handle" ? "idle" : "handle")}
                  className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                >
                  <Check className="h-3.5 w-3.5" /> Marcar como tratada
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setMode(mode === "dismiss" ? "idle" : "dismiss")
                  }
                  className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-800"
                >
                  <X className="h-3.5 w-3.5" /> Descartar
                </button>
              </>
            )}
            {!isOpen && (
              <button
                type="button"
                disabled={busy}
                onClick={() => act({ action: "reopen" })}
                className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-800"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reabrir
              </button>
            )}
            {publication.link && (
              <a
                href={publication.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-gray-500 hover:text-primary"
              >
                Abrir no tribunal <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          {mode === "link" && (
            <ProcessLinker
              initialQuery={publication.processNumber ?? ""}
              busy={busy}
              onPick={(processId) => act({ action: "link", processId })}
            />
          )}
          {(mode === "handle" || mode === "dismiss") && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void act({ action: mode, note: note.trim() || null });
              }}
              className="mt-2 space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-3"
            >
              <label className="block text-xs font-medium text-gray-700">
                {mode === "handle"
                  ? "O que foi feito? (opcional — ex.: prazo lançado na agenda)"
                  : "Motivo do descarte (opcional)"}
                <textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={2}
                  maxLength={2000}
                  className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-primary px-3 py-1 text-xs text-white disabled:opacity-50"
                >
                  {mode === "handle" ? "Marcar como tratada" : "Descartar"}
                </button>
                <button
                  type="button"
                  onClick={() => setMode("idle")}
                  className="rounded-lg border border-gray-200 px-3 py-1 text-xs"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
          {error && <p className="mt-2 text-xs text-rose-700">{error}</p>}
        </div>
      </div>
    </li>
  );
}

function ProcessLinker({
  initialQuery,
  busy,
  onPick,
}: {
  initialQuery: string;
  busy: boolean;
  onPick: (processId: number) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<
    Array<{
      id: number;
      processNumber: string | null;
      clientName: string | null;
    }>
  >([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 3) {
      setResults([]);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/painel/processos?q=${encodeURIComponent(term)}`,
        );
        if (res.ok) {
          const body = await res.json();
          setResults(body.processes ?? []);
        }
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div className="mt-2 rounded-lg border border-gray-200 bg-gray-50 p-3">
      <label className="block text-xs font-medium text-gray-700">
        Buscar processo (número ou cliente)
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs"
        />
      </label>
      {searching ? (
        <p className="mt-2 text-xs text-gray-400">Buscando…</p>
      ) : results.length === 0 ? (
        <p className="mt-2 text-xs text-gray-400">
          {query.trim().length < 3
            ? "Digite ao menos 3 caracteres."
            : "Nenhum processo encontrado — use “Cadastrar processo”."}
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-gray-100 rounded-lg border border-gray-100 bg-white">
          {results.slice(0, 8).map((process) => (
            <li
              key={process.id}
              className="flex items-center justify-between gap-2 px-2 py-1.5 text-xs"
            >
              <span className="min-w-0 truncate">
                {process.processNumber ?? `Processo #${process.id}`}
                <span className="text-gray-400">
                  {" "}
                  · {process.clientName ?? "—"}
                </span>
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => onPick(process.id)}
                className="shrink-0 rounded-lg bg-primary px-2 py-0.5 font-medium text-white disabled:opacity-50"
              >
                Vincular
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SuggestionList({
  publication,
  onDecided,
}: {
  publication: PublicationDTO;
  onDecided: () => void;
}) {
  const [confirming, setConfirming] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!publication.suggestions.length) return null;

  async function decide(id: number, decision: "accept" | "reject" | "revert") {
    setBusy(true);
    setError(null);
    const { ok, data } = await send(
      `/api/painel/publicacoes/sugestoes/${id}`,
      "POST",
      { decision },
    );
    setBusy(false);
    setConfirming(null);
    if (!ok)
      setError(String(data.error ?? "Não foi possível registrar a decisão."));
    else notifyDataChanged("publicacoes:sugestao");
    onDecided();
  }

  return (
    <div className="mt-2 space-y-1.5 rounded-lg border border-sky-100 bg-sky-50/50 p-2">
      <p className="text-[11px] font-semibold uppercase text-sky-800">
        Sugestões de etapa
      </p>
      {publication.suggestions.map((suggestion) => (
        <div
          key={suggestion.id}
          className="flex flex-wrap items-center gap-2 text-xs text-gray-700"
        >
          <Link
            href={`/painel/acoes/${suggestion.action.id}`}
            className="font-medium text-primary-dark hover:underline"
          >
            {suggestion.action.title}
          </Link>
          <span className="inline-flex items-center gap-1 text-gray-500">
            {suggestion.fromStage.name} <ArrowRight className="h-3 w-3" />{" "}
            <strong className="text-gray-800">{suggestion.toStage.name}</strong>
          </span>
          {suggestion.status === "APLICADA" ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="text-emerald-700">Movida automaticamente</span>
              {confirming === suggestion.id ? (
                <>
                  <span className="text-gray-600">
                    Voltar para “{suggestion.fromStage.name}”?
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => decide(suggestion.id, "revert")}
                    className="rounded-lg bg-primary px-2 py-0.5 text-white disabled:opacity-50"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirming(null)}
                    className="rounded-lg border border-gray-200 bg-white px-2 py-0.5"
                  >
                    Voltar
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirming(suggestion.id)}
                  className="rounded-lg bg-white px-2 py-0.5 text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50"
                >
                  Desfazer
                </button>
              )}
            </span>
          ) : suggestion.status === "PENDENTE" ? (
            confirming === suggestion.id ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="text-gray-600">
                  Mover de “{suggestion.fromStage.name}” para “
                  {suggestion.toStage.name}”?
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => decide(suggestion.id, "accept")}
                  className="rounded-lg bg-primary px-2 py-0.5 font-medium text-white disabled:opacity-50"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirming(null)}
                  className="rounded-lg border border-gray-200 bg-white px-2 py-0.5"
                >
                  Voltar
                </button>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirming(suggestion.id)}
                  className="rounded-lg bg-white px-2 py-0.5 font-medium text-sky-800 ring-1 ring-sky-200 hover:bg-sky-50"
                >
                  Aceitar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => decide(suggestion.id, "reject")}
                  className="rounded-lg px-2 py-0.5 text-gray-500 hover:text-gray-800"
                >
                  Recusar
                </button>
              </span>
            )
          ) : (
            <span className="text-gray-400">
              {SUGGESTION_STATUS[suggestion.status] ?? suggestion.status}
            </span>
          )}
          {suggestion.status === "PENDENTE" && suggestion.reason && (
            <span className="w-full text-[11px] text-amber-800">
              Regra automática virou sugestão: {suggestion.reason}
            </span>
          )}
        </div>
      ))}
      {error && <p className="text-xs text-rose-700">{error}</p>}
    </div>
  );
}
