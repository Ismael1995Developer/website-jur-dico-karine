"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Pencil, Handshake, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { LawyerDTO } from "@/lib/parceiros/types";

const inputCls =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent";

export default function ParceirosManager() {
  const [lawyers, setLawyers] = useState<LawyerDTO[] | null>(null);
  const [editing, setEditing] = useState<LawyerDTO | "new" | null>(null);

  const load = useCallback(() => {
    fetch("/api/painel/advogados-parceiros?includeInactive=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setLawyers(d?.lawyers ?? []))
      .catch(() => setLawyers([]));
  }, []);

  useEffect(() => load(), [load]);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-gray-500">
          Advogados externos ao escritório que participam de processos
          (percentual ou valor fixo sobre honorários/sucumbência). Sem exclusão
          física — cadastros sem uso podem ser desativados.
        </p>
        <Button
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => setEditing("new")}
        >
          Novo parceiro
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Nome</th>
              <th className="px-4 py-3 font-medium">OAB</th>
              <th className="px-4 py-3 font-medium">Contato</th>
              <th className="px-4 py-3 text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {lawyers === null ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-gray-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : lawyers.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-gray-400">
                  Nenhum advogado parceiro cadastrado.
                </td>
              </tr>
            ) : (
              lawyers.map((l) => (
                <tr key={l.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-primary/10 p-1.5 text-primary">
                        <Handshake className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-medium text-gray-900">{l.name}</p>
                        {l.defaultPercentage != null && (
                          <p className="text-xs text-gray-500">
                            Padrão {l.defaultPercentage}%
                            {l.defaultIncludeSuccumbency
                              ? " (com sucumbência)"
                              : " (sem sucumbência)"}
                          </p>
                        )}
                        {l.notes && (
                          <p className="max-w-xs truncate text-xs text-gray-400">
                            {l.notes}
                          </p>
                        )}
                      </div>
                      {!l.active && (
                        <span className="rounded-full bg-gray-200 px-1.5 py-0.5 text-[10px] text-gray-600">
                          inativo
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {l.oab ? (
                      <code className="rounded bg-gray-100 px-1.5 py-0.5 text-xs">
                        {l.oab}
                      </code>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    <div className="flex flex-col">
                      {l.email && <span>{l.email}</span>}
                      {l.phone && (
                        <span className="text-xs text-gray-400">{l.phone}</span>
                      )}
                      {!l.email && !l.phone && "—"}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setEditing(l)}
                        title="Editar"
                        className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-primary"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <LawyerModal
          lawyer={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function LawyerModal({
  lawyer,
  onClose,
  onSaved,
}: {
  lawyer: LawyerDTO | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(lawyer?.name ?? "");
  const [oab, setOab] = useState(lawyer?.oab ?? "");
  const [email, setEmail] = useState(lawyer?.email ?? "");
  const [phone, setPhone] = useState(lawyer?.phone ?? "");
  const [notes, setNotes] = useState(lawyer?.notes ?? "");
  const [active, setActive] = useState(lawyer?.active ?? true);
  const [defaultPercentage, setDefaultPercentage] = useState(
    lawyer?.defaultPercentage != null ? String(lawyer.defaultPercentage) : "",
  );
  const [defaultIncludeSuccumbency, setDefaultIncludeSuccumbency] = useState(
    lawyer?.defaultIncludeSuccumbency ?? true,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    const res = await fetch(
      lawyer
        ? `/api/painel/advogados-parceiros/${lawyer.id}`
        : "/api/painel/advogados-parceiros",
      {
        method: lawyer ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          oab: oab || undefined,
          email: email || undefined,
          phone: phone || undefined,
          notes: notes || undefined,
          defaultPercentage: defaultPercentage
            ? Number(defaultPercentage)
            : lawyer
              ? null
              : undefined,
          defaultIncludeSuccumbency,
          ...(lawyer ? { active } : {}),
        }),
      },
    );
    setSaving(false);
    if (res.ok) {
      onSaved();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Não foi possível salvar o parceiro.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <h2 className="text-lg font-bold text-gray-900">
            {lawyer ? "Editar advogado parceiro" : "Novo advogado parceiro"}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Nome
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              OAB <span className="font-normal text-gray-400">(opcional)</span>
            </label>
            <input
              value={oab}
              onChange={(e) => setOab(e.target.value)}
              placeholder="123456/RS"
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              E-mail{" "}
              <span className="font-normal text-gray-400">(opcional)</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Telefone{" "}
              <span className="font-normal text-gray-400">(opcional)</span>
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Observações{" "}
              <span className="font-normal text-gray-400">(opcional)</span>
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Percentual padrão de participação{" "}
              <span className="font-normal text-gray-400">
                (sugerido ao vincular a um processo)
              </span>
            </label>
            <input
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={defaultPercentage}
              onChange={(e) => setDefaultPercentage(e.target.value)}
              placeholder="Ex.: 50"
              className={inputCls}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={defaultIncludeSuccumbency}
              onChange={(e) => setDefaultIncludeSuccumbency(e.target.checked)}
              className="rounded"
            />
            Sucumbência entra na divisão por padrão
          </label>
          {lawyer && (
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="rounded"
              />
              Parceiro ativo
            </label>
          )}

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button type="submit" loading={saving} fullWidth>
              Salvar
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
