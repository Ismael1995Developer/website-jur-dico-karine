"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Plus, RefreshCw, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/Select";
import { formatDateBR, saoPauloDateKey } from "@/lib/datas";
import { CATEGORY_LABELS, formatBRL } from "@/lib/financeiro/labels";
import {
  listRecurrences,
  syncRecurrences,
} from "@/lib/financeiro/recurrence/api-client";
import {
  RECURRENCE_STATUS_META,
  SYNC_EXPLANATION,
  frequencyDescription,
  syncResultMessage,
  type FinanceUiPermissions,
} from "@/lib/financeiro/recurrence/presentation";
import { nextDueForList } from "@/lib/financeiro/recurrence/preview";
import {
  RECURRENCE_STATUSES,
  type RecurrenceStatus,
} from "@/lib/financeiro/recurrence/rules";
import type { RecurrenceDTO } from "@/lib/financeiro/recurrence/types";
import { FeedbackMessage } from "./FeedbackMessage";
import { RecurrenceStatusBadge } from "./RecurrenceBadges";

/**
 * Despesas recorrentes do Financeiro. Abrir a tela SÓ lê (GET). Os próximos
 * lançamentos são mantidos pela rotina agendada (/api/cron/financial-recurrences,
 * quando configurada) e pela ação explícita "Sincronizar recorrências" —
 * fallback/antecipação, visível só para quem tem finance:CREATE.
 */
export default function RecorrenciasList({
  permissions,
  initialData = null,
  todayKey: todayProp,
}: {
  permissions: FinanceUiPermissions;
  /** Só testes: lista já carregada (a tela busca na API). */
  initialData?: RecurrenceDTO[] | null;
  todayKey?: string;
}) {
  const todayKey = todayProp ?? saoPauloDateKey();
  const [status, setStatus] = useState<RecurrenceStatus | "">("");
  const [items, setItems] = useState<RecurrenceDTO[] | null>(initialData);
  const [loading, setLoading] = useState(initialData === null);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  // Lista já entregue pronta (testes) dispensa a primeira busca.
  const skipFirstLoad = useRef(initialData !== null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await listRecurrences(status || undefined);
    if (result.ok) {
      setItems(result.data.recurrences);
      setError(null);
    } else {
      setError(result.message);
    }
    setLoading(false);
  }, [status]);

  // Só leitura: carrega na abertura e ao trocar o filtro — nunca sincroniza.
  useEffect(() => {
    if (skipFirstLoad.current) {
      skipFirstLoad.current = false;
      return;
    }
    void load();
  }, [load]);

  async function sync() {
    setSyncing(true);
    setSyncMessage(null);
    const result = await syncRecurrences();
    if (result.ok) {
      setSyncMessage({ tone: "success", text: syncResultMessage(result.data) });
      await load();
    } else {
      setSyncMessage({ tone: "error", text: result.message });
    }
    setSyncing(false);
  }

  return (
    <div className="space-y-6">
      <Link
        href="/painel/financeiro"
        className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> Financeiro
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-gray-900">
            <Repeat className="h-5 w-5 text-gray-500" aria-hidden />
            Despesas recorrentes
          </h1>
          <p className="text-sm text-gray-500">
            OpenAI, hospedagem, contador, aluguel… Cada vencimento vira um
            lançamento normal do Financeiro.
          </p>
          <p className="mt-1 text-xs text-gray-500">{SYNC_EXPLANATION}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {permissions.canCreate && (
            <Button
              variant="secondary"
              size="sm"
              loading={syncing}
              onClick={() => void sync()}
              title="Gera agora os próximos lançamentos que ainda faltam nas recorrências ativas"
            >
              {!syncing && <RefreshCw className="h-4 w-4" aria-hidden />}
              Sincronizar recorrências
            </Button>
          )}
          {permissions.canCreate && (
            <Button asChild>
              <Link href="/painel/financeiro/recorrencias/nova">
                <Plus className="h-4 w-4" aria-hidden /> Nova despesa recorrente
              </Link>
            </Button>
          )}
        </div>
      </div>

      <div aria-live="polite">
        {syncMessage && (
          <FeedbackMessage tone={syncMessage.tone}>
            {syncMessage.text}
          </FeedbackMessage>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white p-3">
        <FilterSelect
          aria-label="Status da recorrência"
          placeholder="Todos os status"
          value={status}
          onChange={(e) => setStatus(e.target.value as RecurrenceStatus | "")}
        >
          {RECURRENCE_STATUSES.map((value) => (
            <option key={value} value={value}>
              {RECURRENCE_STATUS_META[value].label}
            </option>
          ))}
        </FilterSelect>
      </div>

      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white py-12 text-gray-500"
        >
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> Carregando
          despesas recorrentes…
        </div>
      ) : error ? (
        <FeedbackMessage tone="error" className="px-4 py-6 text-center">
          {error}
        </FeedbackMessage>
      ) : !items || items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white px-4 py-12 text-center">
          <p className="text-sm text-gray-600">
            {status
              ? "Nenhuma despesa recorrente com este status."
              : "Nenhuma despesa recorrente cadastrada."}
          </p>
          {permissions.canCreate && !status && (
            <Link
              href="/painel/financeiro/recorrencias/nova"
              className="mt-2 inline-block text-sm font-medium text-primary-dark hover:underline"
            >
              Cadastrar a primeira (ex.: OpenAI, R$ 100,00, mensal)
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* Desktop/tablet: tabela */}
          <div className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white md:block">
            <table className="w-full text-sm">
              <caption className="sr-only">Despesas recorrentes</caption>
              <thead className="bg-gray-50 text-left text-gray-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Descrição
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Frequência
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Próximo vencimento
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Vigência
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Valor
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <Link
                        href={`/painel/financeiro/recorrencias/${item.id}`}
                        className="font-medium text-gray-900 hover:underline"
                      >
                        {item.description}
                      </Link>
                      <p className="text-xs text-gray-500">
                        {CATEGORY_LABELS[item.category] ?? item.category}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {frequencyDescription(item.frequency, item.interval)}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      <NextDue item={item} todayKey={todayKey} />
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      <Validity item={item} />
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-red-600">
                      − {formatBRL(item.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <RecurrenceStatusBadge status={item.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Celular: cards */}
          <ul className="space-y-3 md:hidden">
            {items.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-gray-200 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <Link
                    href={`/painel/financeiro/recorrencias/${item.id}`}
                    className="min-w-0 break-words font-medium text-gray-900 hover:underline"
                  >
                    {item.description}
                  </Link>
                  <RecurrenceStatusBadge status={item.status} />
                </div>
                <p className="mt-1 text-sm font-medium text-red-600">
                  − {formatBRL(item.amount)} ·{" "}
                  <span className="font-normal text-gray-700">
                    {frequencyDescription(item.frequency, item.interval)}
                  </span>
                </p>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  <dt className="text-gray-500">Próximo vencimento</dt>
                  <dd className="text-gray-800">
                    <NextDue item={item} todayKey={todayKey} />
                  </dd>
                  <dt className="text-gray-500">Vigência</dt>
                  <dd className="text-gray-800">
                    <Validity item={item} />
                  </dd>
                  <dt className="text-gray-500">Categoria</dt>
                  <dd className="text-gray-800">
                    {CATEGORY_LABELS[item.category] ?? item.category}
                  </dd>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function NextDue({
  item,
  todayKey,
}: {
  item: RecurrenceDTO;
  todayKey: string;
}) {
  const next = nextDueForList(item, todayKey);
  if (!next) return <span className="text-gray-400">—</span>;
  return (
    <span>
      {formatDateBR(next.date)}
      {next.overdue && (
        <span className="ml-1.5 rounded-full border border-red-300 px-1.5 py-0.5 text-[11px] font-medium text-red-700">
          vencido
        </span>
      )}
      {next.kind === "previsto" && (
        <span className="ml-1.5 text-[11px] text-gray-500">(previsto)</span>
      )}
    </span>
  );
}

function Validity({ item }: { item: RecurrenceDTO }) {
  return (
    <span>
      desde {formatDateBR(item.startDate)}
      {item.endDate ? ` até ${formatDateBR(item.endDate)}` : ""}
    </span>
  );
}
