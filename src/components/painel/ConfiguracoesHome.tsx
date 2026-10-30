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
  ChevronRight,
  Briefcase,
  FileText,
  Tags,
  Columns3,
  Wallet,
  CreditCard,
  LayoutGrid,
  Building2,
  Plug,
  type LucideIcon,
} from "lucide-react";
import {
  OPTION_KIND_LABELS,
  type OptionDTO,
  type OptionKind,
} from "@/lib/config/options";
import type { LegalActionStageDTO } from "@/lib/acoes/types";
import type { TagDTO } from "@/lib/tags/types";
import { formatDateTimeBR } from "@/lib/datas";
import PanelBreadcrumbs from "@/components/painel/PanelBreadcrumbs";

const GROUPS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "atalhos", label: "Atalhos", icon: LayoutGrid },
  { id: "escritorio", label: "Escritório", icon: Building2 },
  { id: "financeiro", label: "Financeiro", icon: Wallet },
  { id: "integracoes", label: "Integrações", icon: Plug },
];

const OPTION_KIND_META: Record<
  OptionKind,
  { icon: LucideIcon; description: string }
> = {
  area: {
    icon: Briefcase,
    description: "Áreas de atuação usadas no cadastro de processos.",
  },
  document_type: {
    icon: FileText,
    description: "Tipos disponíveis ao anexar um documento.",
  },
  financial_category: {
    icon: Wallet,
    description: "Categorias dos lançamentos de receita e despesa.",
  },
  payment_method: {
    icon: CreditCard,
    description: "Formas aceitas ao dar baixa em um lançamento.",
  },
};

export default function ConfiguracoesHome() {
  const [active, setActive] = useState(GROUPS[0].id);

  useEffect(() => {
    const sections = GROUPS.map((group) =>
      document.getElementById(group.id),
    ).filter((section): section is HTMLElement => section != null);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target.id) setActive(visible.target.id);
      },
      { rootMargin: "-30% 0px -55% 0px", threshold: [0.15, 0.4] },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="space-y-6">
      <header>
        <PanelBreadcrumbs
          items={[
            { label: "Início", href: "/painel" },
            { label: "Configurações" },
          ]}
        />
        <h1 className="mt-2 text-xl font-bold text-gray-900">Configurações</h1>
        <p className="mt-1 max-w-2xl text-sm text-gray-500">
          Área do administrador para listas, parceiros e integrações.
        </p>
      </header>

      <div className="lg:grid lg:grid-cols-[14rem_minmax(0,42rem)] lg:items-start lg:gap-8">
        <nav
          aria-label="Seções de configurações"
          className="sticky top-16 z-20 -mx-4 flex gap-1 overflow-x-auto border-b border-gray-200 bg-white px-4 py-2 lg:top-20 lg:mx-0 lg:flex-col lg:overflow-visible lg:border-0 lg:bg-transparent lg:p-0"
        >
          {GROUPS.map((group) => {
            const Icon = group.icon;
            const current = active === group.id;
            return (
              <a
                key={group.id}
                href={`#${group.id}`}
                aria-current={current ? "true" : undefined}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  current
                    ? "bg-primary/10 text-primary"
                    : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                {group.label}
              </a>
            );
          })}
        </nav>

        <div className="space-y-10">
          <section id="atalhos" className="scroll-mt-32 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
              Atalhos
            </h2>
            <ImportacaoExportacaoCard />
            <ParceirosCard />
          </section>

          <section id="escritorio" className="scroll-mt-32 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
              Escritório
            </h2>
            <OptionList kind="area" />
            <OptionList kind="document_type" />
            <TagSettings />
            <ActionStageSettings />
          </section>

          <section id="financeiro" className="scroll-mt-32 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
              Financeiro
            </h2>
            <OptionList kind="financial_category" />
            <OptionList kind="payment_method" />
          </section>

          <section id="integracoes" className="scroll-mt-32 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
              Integrações
            </h2>
            <DjenCard />
            <GoogleCard />
            <MetaAdsCard />
          </section>
        </div>
      </div>
    </div>
  );
}

function SettingsHeading({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-3 flex items-start gap-3">
      <span className="shrink-0 rounded-lg bg-primary/10 p-2 text-primary">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
        <p className="mt-0.5 text-xs text-gray-500">{description}</p>
      </div>
    </div>
  );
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
      <SettingsHeading
        icon={Tags}
        title="Tags de processos"
        description="Use para marcar processos (urgente, aguardando cliente, alto valor…). Arquivar uma tag não remove o histórico dos processos já marcados."
      />
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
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
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch("/api/painel/acoes/etapas")
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => setStages(result?.stages ?? []))
      .catch(() => setStages([]));
  }, []);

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
    await fetch("/api/painel/acoes/etapas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: label,
        key,
        color: "gray",
        sortOrder: (stages?.length ?? 0) * 10 + 100,
      }),
    });
    setName("");
    setBusy(false);
    load();
  }

  async function update(
    stage: LegalActionStageDTO,
    patch: Partial<LegalActionStageDTO>,
  ) {
    await fetch(`/api/painel/acoes/etapas/${stage.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    load();
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <SettingsHeading
        icon={Columns3}
        title="Etapas das ações"
        description="Ordem e disponibilidade das colunas do Kanban. Etapas com ações não são excluídas; podem ser desativadas."
      />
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

/* ------------------------ Importação e exportação de dados ------------------------ */

function ImportacaoExportacaoCard() {
  return (
    <Link
      href="/painel/configuracoes/importacao-exportacao"
      className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-4 transition-colors hover:border-primary hover:bg-primary/5"
    >
      <span className="shrink-0 rounded-lg bg-primary/10 p-2 text-primary">
        <FileSpreadsheet className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-gray-900">
          Importação e exportação de dados
        </p>
        <p className="text-xs text-gray-500">
          Importe, atualize e exporte clientes, processos e acordos em massa
          utilizando arquivos Excel.
        </p>
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-gray-400" />
    </Link>
  );
}

/* --------------------------- Gestão de parceiros --------------------------- */

function ParceirosCard() {
  return (
    <Link
      href="/painel/configuracoes/parceiros"
      className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-4 transition-colors hover:border-primary hover:bg-primary/5"
    >
      <span className="shrink-0 rounded-lg bg-primary/10 p-2 text-primary">
        <Handshake className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-gray-900">Gestão de parceiros</p>
        <p className="text-xs text-gray-500">
          Cadastre advogados parceiros externos para vincular aos processos
          (participação em honorários e sucumbência).
        </p>
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-gray-400" />
    </Link>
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

  const meta = OPTION_KIND_META[kind];

  return (
    <section className="bg-white border border-gray-200 rounded-xl p-4">
      <SettingsHeading
        icon={meta.icon}
        title={OPTION_KIND_LABELS[kind]}
        description={meta.description}
      />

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
