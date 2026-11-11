"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Loader2,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  CalendarClock,
  Megaphone,
  Scale,
  FileSpreadsheet,
  Handshake,
  ChevronLeft,
  Briefcase,
  FileText,
  Tags,
  Columns3,
  Wallet,
  CreditCard,
  MessageCircle,
  Inbox,
  type LucideIcon,
} from "lucide-react";
import WhatsAppSettings from "@/components/painel/WhatsAppSettings";
import SijSettingsCard from "@/components/painel/publicacoes/SijSettingsCard";
import PipelineSettings from "@/components/painel/acoes/PipelineSettings";
import { type OptionDTO, type OptionKind } from "@/lib/config/options";
import type { LegalActionStageDTO } from "@/lib/acoes/types";
import type { TagDTO } from "@/lib/tags/types";
import { formatDateTimeBR } from "@/lib/datas";

type SectionId =
  | OptionKind
  | "tags"
  | "stages"
  | "pipelines"
  | "djen"
  | "sij"
  | "google"
  | "meta"
  | "whatsapp";

const TILES: {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  tone: string;
  href?: string;
  section?: SectionId;
}[] = [
  {
    id: "importacao",
    label: "Importação e exportação",
    description: "Importe e exporte clientes, processos e acordos em Excel.",
    icon: FileSpreadsheet,
    tone: "bg-emerald-50 text-emerald-600",
    href: "/painel/configuracoes/importacao-exportacao",
  },
  {
    id: "parceiros",
    label: "Gestão de parceiros",
    description: "Advogados parceiros vinculados aos processos.",
    icon: Handshake,
    tone: "bg-amber-50 text-amber-600",
    href: "/painel/configuracoes/parceiros",
  },
  {
    id: "area",
    label: "Áreas de atuação",
    description: "Áreas usadas no cadastro de processos.",
    icon: Briefcase,
    tone: "bg-sky-50 text-sky-600",
    section: "area",
  },
  {
    id: "document_type",
    label: "Tipos de documento",
    description: "Tipos disponíveis ao anexar um documento.",
    icon: FileText,
    tone: "bg-violet-50 text-violet-600",
    section: "document_type",
  },
  {
    id: "tags",
    label: "Tags de processos",
    description:
      "Marcações como urgente ou aguardando cliente. Arquivar não apaga o histórico.",
    icon: Tags,
    tone: "bg-rose-50 text-rose-600",
    section: "tags",
  },
  {
    id: "stages",
    label: "Etapas das ações",
    description:
      "Ordem e disponibilidade das colunas do Kanban. Etapas com ações podem ser desativadas.",
    icon: Columns3,
    tone: "bg-indigo-50 text-indigo-600",
    section: "stages",
  },
  {
    id: "pipelines",
    label: "Fluxos por área",
    description:
      "Pipelines do Kanban por área do Direito e distribuição das ações existentes.",
    icon: Columns3,
    tone: "bg-violet-50 text-violet-700",
    section: "pipelines",
  },
  {
    id: "financial_category",
    label: "Categorias financeiras",
    description: "Categorias dos lançamentos de receita e despesa.",
    icon: Wallet,
    tone: "bg-amber-50 text-amber-700",
    section: "financial_category",
  },
  {
    id: "payment_method",
    label: "Formas de pagamento",
    description: "Formas aceitas ao dar baixa em um lançamento.",
    icon: CreditCard,
    tone: "bg-teal-50 text-teal-600",
    section: "payment_method",
  },
  {
    id: "djen",
    label: "Publicações e intimações",
    description: "Intimações do Diário de Justiça pela OAB do escritório.",
    icon: Scale,
    tone: "bg-emerald-50 text-emerald-700",
    section: "djen",
  },
  {
    id: "sij",
    label: "SIJ — caixa de publicações",
    description:
      "Importação das publicações e regras de sugestão de etapa no Kanban.",
    icon: Inbox,
    tone: "bg-indigo-50 text-indigo-700",
    section: "sij",
  },
  {
    id: "google",
    label: "Google Agenda",
    description: "Sincroniza prazos e audiências com o Google Calendar.",
    icon: CalendarClock,
    tone: "bg-sky-50 text-sky-700",
    section: "google",
  },
  {
    id: "whatsapp",
    label: "WhatsApp",
    description: "Conecte o número do escritório lendo o QR Code.",
    icon: MessageCircle,
    tone: "bg-emerald-50 text-emerald-600",
    section: "whatsapp",
  },
  {
    id: "meta",
    label: "Meta Ads",
    description: "Campanhas e investimento do Meta Ads.",
    icon: Megaphone,
    tone: "bg-indigo-50 text-indigo-700",
    section: "meta",
  },
];

const tileClassName =
  "flex min-h-[8.75rem] flex-col items-center justify-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-6 text-center transition-colors hover:border-gray-300 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40";

export default function ConfiguracoesHome() {
  const [section, setSection] = useState<SectionId | null>(null);
  const open = TILES.find((tile) => tile.section === section);

  return (
    <div className="space-y-6">
      <header>
        {open ? (
          <button
            type="button"
            onClick={() => setSection(null)}
            className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            Configurações
          </button>
        ) : null}
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">
          {open ? open.label : "Configurações"}
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-gray-500">
          {open ? open.description : "Integrações e ajustes do sistema."}
        </p>
      </header>

      {open?.section ? (
        <div className="max-w-3xl">
          <SectionBody id={open.section} />
        </div>
      ) : (
        <nav aria-label="Ajustes do sistema">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {TILES.map((tile) => {
              const Icon = tile.icon;
              const inner = (
                <>
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-full ${tile.tone}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="text-sm font-medium leading-snug text-gray-800">
                    {tile.label}
                  </span>
                </>
              );
              return (
                <li key={tile.id}>
                  {tile.href ? (
                    <Link href={tile.href} className={tileClassName}>
                      {inner}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => tile.section && setSection(tile.section)}
                      className={`${tileClassName} w-full`}
                    >
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}

function SectionBody({ id }: { id: SectionId }) {
  switch (id) {
    case "area":
    case "document_type":
    case "financial_category":
    case "payment_method":
      return <OptionList kind={id} />;
    case "tags":
      return <TagSettings />;
    case "stages":
      return <ActionStageSettings />;
    case "pipelines":
      return <PipelineSettings />;
    case "djen":
      return <DjenCard />;
    case "sij":
      return <SijSettingsCard />;
    case "google":
      return <GoogleCard />;
    case "meta":
      return <MetaAdsCard />;
    case "whatsapp":
      return <WhatsAppSettings />;
  }
}

/* --------------------------- Tags de processos --------------------------- */

function TagSettings() {
  const [tags, setTags] = useState<TagDTO[] | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#8b0000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/painel/tags?includeArchived=1")
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => setTags(result?.tags ?? []))
      .catch(() => setTags([]));
  }, []);

  useEffect(() => load(), [load]);

  async function add() {
    const label = name.trim();
    if (!label) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/painel/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: label, color }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Erro ao criar tag");
      setName("");
      load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao criar tag");
    } finally {
      setBusy(false);
    }
  }

  async function update(tag: TagDTO, patch: Partial<TagDTO>) {
    await fetch(`/api/painel/tags/${tag.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    load();
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      {error && <p className="mb-2 text-xs text-danger">{error}</p>}
      {tags === null ? (
        <div className="flex items-center gap-2 py-4 text-sm text-gray-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </div>
      ) : (
        <ul className="my-3 divide-y divide-gray-100">
          {tags.map((tag) => (
            <li key={tag.id} className="flex items-center gap-2 py-2">
              <input
                type="color"
                defaultValue={tag.color}
                onBlur={(event) =>
                  event.target.value !== tag.color &&
                  update(tag, { color: event.target.value })
                }
                className="h-7 w-7 shrink-0 cursor-pointer rounded border border-gray-200"
                aria-label={`Cor de ${tag.name}`}
              />
              <input
                defaultValue={tag.name}
                onBlur={(event) =>
                  event.target.value.trim() !== tag.name &&
                  event.target.value.trim() &&
                  update(tag, { name: event.target.value.trim() })
                }
                className={`min-w-0 flex-1 rounded px-2 py-1 text-sm ${tag.archived ? "text-gray-400 line-through" : "text-gray-800"}`}
              />
              <span className="shrink-0 text-xs text-gray-400">
                {tag.processCount} processo{tag.processCount === 1 ? "" : "s"}
              </span>
              <button
                type="button"
                onClick={() => update(tag, { archived: !tag.archived })}
                className="rounded p-1.5 text-gray-400 hover:text-brand-primary"
                title={tag.archived ? "Reativar" : "Arquivar"}
                aria-label={
                  tag.archived ? `Reativar ${tag.name}` : `Arquivar ${tag.name}`
                }
              >
                {tag.archived ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          type="color"
          value={color}
          onChange={(event) => setColor(event.target.value)}
          className="h-9 w-9 shrink-0 cursor-pointer rounded border border-gray-200"
          aria-label="Cor da nova tag"
        />
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && add()}
          placeholder="Nova tag"
          className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={add}
          disabled={busy || !name.trim()}
          className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> Adicionar
        </button>
      </div>
    </section>
  );
}

function ActionStageSettings() {
  const [stages, setStages] = useState<LegalActionStageDTO[] | null>(null);
  // Etapas são por pipeline (fluxo): a tela edita as do fluxo escolhido.
  const [pipelines, setPipelines] = useState<
    { id: number; key: string; name: string }[]
  >([]);
  const [pipelineId, setPipelineId] = useState("");
  useEffect(() => {
    fetch("/api/painel/acoes/pipelines")
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => {
        const list = result?.pipelines ?? [];
        setPipelines(list);
        const general = list.find((p: { key: string }) => p.key === "GERAL");
        setPipelineId(String((general ?? list[0])?.id ?? ""));
      })
      .catch(() => {});
  }, []);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  // A API recusa, por exemplo, desativar etapa com ações (sumiriam do
  // Kanban) ou nome duplicado — a mensagem precisa aparecer.
  const [stageError, setStageError] = useState<string | null>(null);
  async function reportFailure(response: Response) {
    if (response.ok) return setStageError(null);
    const body = await response.json().catch(() => null);
    setStageError(body?.error ?? "Não foi possível salvar a etapa.");
  }

  const load = useCallback(() => {
    if (!pipelineId) return;
    fetch(`/api/painel/acoes/etapas?pipelineId=${pipelineId}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => setStages(result?.stages ?? []))
      .catch(() => setStages([]));
  }, [pipelineId]);

  useEffect(() => load(), [load]);

  async function add() {
    const label = name.trim();
    if (!label) return;
    const key = label
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    setBusy(true);
    const response = await fetch("/api/painel/acoes/etapas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pipelineId: Number(pipelineId),
        name: label,
        key,
        color: "gray",
        sortOrder: (stages?.length ?? 0) * 10 + 100,
      }),
    });
    await reportFailure(response);
    if (response.ok) setName("");
    setBusy(false);
    load();
  }

  async function update(
    stage: LegalActionStageDTO,
    patch: Partial<LegalActionStageDTO>,
  ) {
    const response = await fetch(`/api/painel/acoes/etapas/${stage.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    await reportFailure(response);
    load();
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <label className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
        Fluxo
        <select
          value={pipelineId}
          onChange={(event) => {
            setStages(null);
            setPipelineId(event.target.value);
          }}
          className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
        >
          {pipelines.map((pipeline) => (
            <option key={pipeline.id} value={pipeline.id}>
              {pipeline.name}
            </option>
          ))}
        </select>
      </label>
      {stages === null ? (
        <div className="flex items-center gap-2 py-4 text-sm text-gray-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </div>
      ) : (
        <ul className="my-3 divide-y divide-gray-100">
          {stages.map((stage) => (
            <li key={stage.id} className="flex items-center gap-2 py-2">
              <input
                defaultValue={stage.name}
                onBlur={(event) =>
                  event.target.value.trim() !== stage.name &&
                  update(stage, { name: event.target.value.trim() })
                }
                className={`min-w-0 flex-1 rounded px-2 py-1 text-sm ${stage.active ? "text-gray-800" : "text-gray-400 line-through"}`}
              />
              <input
                type="number"
                aria-label={`Ordem de ${stage.name}`}
                defaultValue={stage.sortOrder}
                onBlur={(event) =>
                  Number(event.target.value) !== stage.sortOrder &&
                  update(stage, { sortOrder: Number(event.target.value) })
                }
                className="w-20 rounded border border-gray-200 px-2 py-1 text-sm"
              />
              <button
                type="button"
                onClick={() => update(stage, { active: !stage.active })}
                className="rounded p-1.5 text-gray-400 hover:text-primary"
                title={stage.active ? "Desativar" : "Ativar"}
                aria-label={
                  stage.active
                    ? `Desativar ${stage.name}`
                    : `Ativar ${stage.name}`
                }
              >
                {stage.active ? (
                  <Eye className="h-4 w-4" />
                ) : (
                  <EyeOff className="h-4 w-4" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {stageError && (
        <p
          className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
          role="alert"
        >
          {stageError}
        </p>
      )}
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && add()}
          placeholder="Nova etapa"
          className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={add}
          disabled={busy || !name.trim()}
          className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> Adicionar
        </button>
      </div>
    </section>
  );
}

/* ----------------------------- Integrações ----------------------------- */

const META_STATUS_LABELS: Record<string, string> = {
  CONNECTED: "Conectado",
  INVALID_TOKEN: "Token inválido",
  TOKEN_EXPIRED: "Token expirado",
  MISSING_PERMISSION: "Permissão insuficiente",
  ACCOUNT_NOT_FOUND: "Conta não encontrada",
  RATE_LIMITED: "Limite de requisições da Meta atingido",
  CONFIGURATION_ERROR: "Não configurado",
  UNKNOWN_ERROR: "Erro desconhecido",
};

interface MetaHealth {
  status: string;
  message?: string;
  account?: { id: string; name: string; currency: string; timezone: string };
}

interface MetaSyncLogEntry {
  account: {
    name: string | null;
    lastSyncedAt: string | null;
    lastSyncError: string | null;
  } | null;
}

function MetaAdsCard() {
  const [health, setHealth] = useState<MetaHealth | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      fetch("/api/painel/integracoes/meta/health").then((r) =>
        r.ok ? (r.json() as Promise<MetaHealth>) : null,
      ),
      fetch("/api/painel/integracoes/meta/sync-log?limit=1").then((r) =>
        r.ok ? (r.json() as Promise<MetaSyncLogEntry>) : null,
      ),
    ])
      .then(([h, log]) => {
        setHealth(h);
        setLastSyncedAt(log?.account?.lastSyncedAt ?? null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function sync() {
    setSyncing(true);
    setMsg(null);
    try {
      const res = await fetch("/api/painel/integracoes/meta/sync", {
        method: "POST",
      });
      const d = await res.json();
      setMsg(
        res.ok
          ? `${d.recordsCreated} novo(s), ${d.recordsUpdated} atualizado(s).`
          : (d.error ?? "Falha ao sincronizar."),
      );
      load();
    } finally {
      setSyncing(false);
    }
  }

  const connected = health?.status === "CONNECTED";

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <div className="flex items-start gap-3">
        <span className="p-2 rounded-lg bg-indigo-100 text-indigo-700 shrink-0">
          <Megaphone className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900 flex items-center gap-1.5">
            Meta Ads
            {!loading && health && (
              <span
                className={`inline-flex items-center gap-1 text-xs ${
                  connected ? "text-emerald-700" : "text-amber-700"
                }`}
              >
                {connected ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
                {META_STATUS_LABELS[health.status] ?? health.status}
              </span>
            )}
          </p>
          <p className="text-xs text-gray-500">
            Sincroniza campanhas, ad sets, ads e investimento real do Meta Ads.
            Credenciais configuradas via variável de ambiente (só leitura —
            ads_read).
          </p>
          {connected && health?.account && (
            <p className="text-xs text-gray-500 mt-0.5">
              Conta: {health.account.name} ({health.account.currency})
            </p>
          )}
          {!loading && (
            <p className="text-xs text-gray-400 mt-0.5">
              Última sincronização:{" "}
              {lastSyncedAt ? formatDateTimeBR(lastSyncedAt) : "nunca"}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={sync}
          disabled={syncing || !connected}
          className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
        >
          {syncing ? "Sincronizando…" : "Sincronizar agora"}
        </button>
        {msg && <p className="text-xs text-gray-500">{msg}</p>}
      </div>
    </div>
  );
}

function DjenCard() {
  const [data, setData] = useState<{
    numero: string;
    uf: string;
    fonte: string;
  } | null>(null);
  const [numero, setNumero] = useState("");
  const [uf, setUf] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/painel/integracoes/djen")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setData(d))
      .catch(() => {});
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/painel/integracoes/djen", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ numero, uf: uf || "RS" }),
      });
      if (res.ok) {
        setData(await res.json());
        setNumero("");
        setUf("");
        setMsg("OAB atualizada.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <div className="flex items-start gap-3">
        <span className="p-2 rounded-lg bg-emerald-100 text-emerald-700 shrink-0">
          <Scale className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900 flex items-center gap-1.5">
            Publicações / Intimações (DJEN){" "}
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </p>
          <p className="text-xs text-gray-500">
            Traz as intimações do Diário de Justiça Eletrônico Nacional pela
            OAB. Aparecem no dashboard.
          </p>
          {data && (
            <p className="text-xs text-gray-500 mt-1">
              Buscando pela{" "}
              <strong>
                OAB {data.numero}/{data.uf}
              </strong>{" "}
              <span className="text-gray-400">
                (
                {data.fonte === "config"
                  ? "configurada"
                  : "padrão do escritório"}
                )
              </span>
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Número OAB</label>
          <input
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
            inputMode="numeric"
            placeholder="137760"
            className="w-36 px-3 py-2 rounded-lg border border-gray-200 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">UF</label>
          <input
            value={uf}
            onChange={(e) => setUf(e.target.value.toUpperCase())}
            maxLength={2}
            placeholder="RS"
            className="w-16 px-3 py-2 rounded-lg border border-gray-200 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-50"
        >
          {saving ? "Salvando…" : "Salvar OAB"}
        </button>
      </div>
      <p className="text-xs text-gray-400 mt-1">
        Deixe o número em branco e salve para voltar à OAB do escritório.
      </p>
      {msg && <p className="text-xs text-emerald-600 mt-1">{msg}</p>}
    </div>
  );
}

interface GoogleStatus {
  configured: boolean;
  connected: boolean;
  calendarId: string;
  redirectUri: string;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
}

function GoogleCard() {
  const [status, setStatus] = useState<GoogleStatus | null>(null);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [calendarId, setCalendarId] = useState("");
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/painel/integracoes/google")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: GoogleStatus | null) => {
        if (d) {
          setStatus(d);
          setCalendarId((c) => c || d.calendarId);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/painel/integracoes/google", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId, clientSecret, calendarId }),
      });
      if (res.ok) {
        setStatus(await res.json());
        setClientSecret("");
        setMsg("Credenciais salvas.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function sync() {
    setSyncing(true);
    setMsg(null);
    try {
      const res = await fetch("/api/painel/integracoes/google/sync", {
        method: "POST",
      });
      const d = await res.json();
      setMsg(
        res.ok
          ? `${d.created} evento(s) enviados ao Google Agenda.`
          : (d.error ?? "Falha ao sincronizar."),
      );
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <div className="flex items-start gap-3">
        <span className="p-2 rounded-lg bg-sky-100 text-sky-700 shrink-0">
          <CalendarClock className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900 flex items-center gap-1.5">
            Google Agenda
            {status?.connected && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> conectado
              </span>
            )}
          </p>
          <p className="text-xs text-gray-500">
            Sincroniza prazos e audiências com o Google Calendar. Requer
            credenciais OAuth de um projeto no Google Cloud.
          </p>
          {status?.connected && (
            <p
              className={`text-xs mt-0.5 ${status.lastSyncError ? "text-red-600" : "text-gray-400"}`}
            >
              {status.lastSyncError
                ? `Falha na última leitura: ${status.lastSyncError}`
                : status.lastSyncedAt
                  ? `Última leitura: ${formatDateTimeBR(status.lastSyncedAt)}`
                  : "Ainda não sincronizado."}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 space-y-2">
        <input
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          placeholder={
            status?.configured ? "Client ID (já salvo)" : "Client ID"
          }
          className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
        />
        <input
          value={clientSecret}
          onChange={(e) => setClientSecret(e.target.value)}
          type="password"
          placeholder={
            status?.configured
              ? "Client Secret (deixe em branco p/ manter)"
              : "Client Secret"
          }
          className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
        />
        <input
          value={calendarId}
          onChange={(e) => setCalendarId(e.target.value)}
          placeholder="ID do calendário (ou 'primary')"
          className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
        />
        {status?.redirectUri && (
          <p className="text-xs text-gray-400">
            URI de redirecionamento (registre no Google Cloud):{" "}
            <code className="bg-gray-100 px-1 rounded break-all">
              {status.redirectUri}
            </code>
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="px-3 py-1.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-50"
          >
            {saving ? "Salvando…" : "Salvar credenciais"}
          </button>
          <a
            href="/api/painel/integracoes/google/connect"
            className={`px-3 py-1.5 rounded-lg border text-sm font-medium ${
              status?.configured
                ? "border-gray-200 text-gray-700 hover:bg-gray-50"
                : "border-gray-200 text-gray-300 pointer-events-none"
            }`}
          >
            {status?.connected ? "Reconectar" : "Conectar"}
          </a>
          <button
            type="button"
            onClick={sync}
            disabled={syncing || !status?.connected}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
          >
            {syncing ? "Sincronizando…" : "Sincronizar agenda"}
          </button>
        </div>
        {msg && <p className="text-xs text-gray-500">{msg}</p>}
      </div>
    </div>
  );
}

function OptionList({ kind }: { kind: OptionKind }) {
  const [items, setItems] = useState<OptionDTO[] | null>(null);
  const [novo, setNovo] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/painel/config/opcoes?kind=${kind}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setItems(d?.options ?? []))
      .catch(() => setItems([]));
  }, [kind]);

  useEffect(() => {
    load();
  }, [load]);

  async function add() {
    const label = novo.trim();
    if (!label) return;
    setBusy(true);
    try {
      const res = await fetch("/api/painel/config/opcoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, label }),
      });
      if (res.ok) {
        setNovo("");
        load();
      } else {
        alert("Não foi possível adicionar (apenas admin).");
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggle(o: OptionDTO) {
    await fetch(`/api/painel/config/opcoes/${o.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !o.active }),
    });
    load();
  }

  async function rename(o: OptionDTO, label: string) {
    if (label.trim() === o.label || !label.trim()) return;
    await fetch(`/api/painel/config/opcoes/${o.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label }),
    });
    load();
  }

  async function remove(o: OptionDTO) {
    if (!confirm(`Remover "${o.label}"?`)) return;
    await fetch(`/api/painel/config/opcoes/${o.id}`, { method: "DELETE" });
    load();
  }

  return (
    <section className="bg-white border border-gray-200 rounded-xl p-4">
      {items === null ? (
        <div className="flex items-center gap-2 text-gray-400 py-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando…
        </div>
      ) : (
        <ul className="divide-y divide-gray-100 mb-3">
          {items.map((o) => (
            <li key={o.id} className="flex items-center gap-2 py-2">
              <input
                defaultValue={o.label}
                onBlur={(e) => rename(o, e.target.value)}
                className={`flex-1 text-sm bg-transparent focus:outline-none focus:bg-gray-50 rounded px-2 py-1 ${
                  o.active ? "text-gray-800" : "text-gray-400 line-through"
                }`}
              />
              <button
                onClick={() => toggle(o)}
                title={o.active ? "Desativar" : "Ativar"}
                aria-label={
                  o.active ? `Desativar ${o.label}` : `Ativar ${o.label}`
                }
                className="p-1.5 text-gray-400 hover:text-primary"
              >
                {o.active ? (
                  <Eye className="w-4 h-4" />
                ) : (
                  <EyeOff className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={() => remove(o)}
                title="Remover"
                aria-label={`Remover ${o.label}`}
                className="p-1.5 text-gray-400 hover:text-red-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
          {items.length === 0 && (
            <li className="text-sm text-gray-400 py-2">Nenhum item.</li>
          )}
        </ul>
      )}

      <div className="flex items-center gap-2">
        <input
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="Adicionar item…"
          className="flex-1 px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
        />
        <button
          onClick={add}
          disabled={busy || !novo.trim()}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-50 transition-colors"
        >
          <Plus className="w-4 h-4" /> Adicionar
        </button>
      </div>
    </section>
  );
}
