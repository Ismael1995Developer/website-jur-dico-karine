"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import { FeedbackMessage } from "@/components/painel/recorrencias/FeedbackMessage";
import type { ApiKeyDTO, ApiKeyStatus } from "@/lib/api-keys/types";
import { formatDateTimeBR, formatInstantDateBR } from "@/lib/datas";

const inputCls =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent";

const EXPIRY_OPTIONS = [
  { value: "30", label: "30 dias" },
  { value: "90", label: "90 dias" },
  { value: "365", label: "1 ano" },
  { value: "never", label: "Sem validade" },
];

const STATUS_PILL: Record<ApiKeyStatus, { label: string; cls: string }> = {
  ACTIVE: { label: "Ativa", cls: "bg-emerald-100 text-emerald-800" },
  EXPIRED: { label: "Expirada", cls: "bg-gray-200 text-gray-600" },
  REVOKED: { label: "Revogada", cls: "bg-gray-200 text-gray-600" },
};

/**
 * Chaves de API de um agente de IA (só aparece na edição de conta de IA, e a
 * tela de Usuários já é só de Administrador). O segredo aparece uma única
 * vez, logo após gerar; depois só o prefixo. Ver docs/agentes-ia-api.md.
 */
export default function AgentApiKeysPanel({
  userId,
  agentActive,
}: {
  userId: number;
  agentActive: boolean;
}) {
  const [keys, setKeys] = useState<ApiKeyDTO[] | null>(null);
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState("90");
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [revealed, setRevealed] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/painel/usuarios/${userId}/chaves-api`)
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error);
        setKeys(data.keys ?? []);
      })
      .catch((e: Error) => {
        setKeys([]);
        setError(e.message || "Não foi possível carregar as chaves.");
      });
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate() {
    setError("");
    setCreating(true);
    try {
      const res = await fetch(`/api/painel/usuarios/${userId}/chaves-api`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          expiresInDays: expiry === "never" ? null : Number(expiry),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Não foi possível gerar a chave.");
        return;
      }
      setRevealed(data.key);
      setName("");
      load();
    } catch {
      setError(
        "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(key: ApiKeyDTO) {
    if (
      !confirm(
        `Revogar a chave "${key.name}" (${key.prefix}…)? Ela para de funcionar na próxima requisição e não pode ser reativada.`,
      )
    )
      return;
    setError("");
    setRevokingId(key.id);
    try {
      const res = await fetch(
        `/api/painel/usuarios/${userId}/chaves-api/${key.id}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Não foi possível revogar a chave.");
        return;
      }
      load();
    } catch {
      setError(
        "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
      );
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <div className="space-y-3 border-t border-gray-100 pt-4">
      <div>
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
          <KeyRound className="h-4 w-4" /> Chaves de API
        </h3>
        <p className="mt-0.5 text-xs text-gray-500">
          O agente chama a API com o header{" "}
          <code className="rounded bg-gray-100 px-1">
            Authorization: Bearer &lt;chave&gt;
          </code>{" "}
          e faz o que o cargo e as permissões acima liberarem — tudo fica
          registrado no nome dele. Revogue a chave na hora se ela vazar.
        </p>
      </div>

      {error && <FeedbackMessage tone="error">{error}</FeedbackMessage>}

      {revealed && (
        <RevealedKey value={revealed} onDone={() => setRevealed(null)} />
      )}

      {agentActive ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[12rem] flex-1">
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Nome da chave
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Claude — financeiro"
              maxLength={80}
              className={inputCls}
            />
          </div>
          <div className="w-36">
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Validade
            </label>
            <Select
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
              placeholder=""
            >
              {EXPIRY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </div>
          <Button
            type="button"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            loading={creating}
            disabled={name.trim().length < 2}
            onClick={handleCreate}
          >
            Gerar chave
          </Button>
        </div>
      ) : (
        <p className="flex items-center gap-1.5 text-xs text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Agente inativo: nenhuma chave dele funciona, e só dá para gerar outra
          depois de reativá-lo.
        </p>
      )}

      {keys === null ? (
        <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
      ) : keys.length === 0 ? (
        <p className="text-xs text-gray-400">Nenhuma chave gerada ainda.</p>
      ) : (
        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
          {keys.map((k) => (
            <li
              key={k.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-gray-900">
                  {k.name}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${STATUS_PILL[k.status].cls}`}
                  >
                    {STATUS_PILL[k.status].label}
                  </span>
                </p>
                <p className="text-xs text-gray-500">
                  <code>{k.prefix}…</code> · criada em{" "}
                  {formatInstantDateBR(k.createdAt)} ·{" "}
                  {k.status === "REVOKED"
                    ? `revogada em ${formatInstantDateBR(k.revokedAt)}`
                    : k.expiresAt
                      ? `vence em ${formatInstantDateBR(k.expiresAt)}`
                      : "sem validade"}{" "}
                  · último uso:{" "}
                  {k.lastUsedAt ? formatDateTimeBR(k.lastUsedAt) : "nunca"}
                </p>
              </div>
              {k.status === "ACTIVE" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-rose-700 hover:text-rose-800"
                  loading={revokingId === k.id}
                  onClick={() => handleRevoke(k)}
                >
                  Revogar
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RevealedKey({ value, onDone }: { value: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
      <p className="flex items-center gap-1.5 text-sm font-medium text-amber-900">
        <AlertTriangle className="h-4 w-4" /> Copie a chave agora
      </p>
      <p className="mt-0.5 text-xs text-amber-700">
        Ela não será exibida novamente. Guarde no cofre/variável de ambiente do
        agente — nunca em código, prompt ou mensagem.
      </p>
      <div className="mt-2 flex items-center gap-2">
        <code className="flex-1 select-all break-all rounded border border-amber-200 bg-white px-2 py-1.5 font-mono text-xs text-gray-800">
          {value}
        </code>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-label="Copiar chave"
          onClick={() => {
            navigator.clipboard.writeText(value).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? (
            <Check className="h-4 w-4" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
        </Button>
      </div>
      <button
        type="button"
        onClick={onDone}
        className="mt-2 text-xs text-amber-800 underline hover:text-amber-900"
      >
        Já copiei
      </button>
    </div>
  );
}
