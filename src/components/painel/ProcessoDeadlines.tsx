"use client";

import { useState } from "react";
import { CheckCircle2, Circle, Trash2, Plus, Loader2 } from "lucide-react";
import { DEADLINE_STATUS_META } from "@/lib/processos/labels";
import type { DeadlineDTO } from "@/lib/processos/types";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { formatDateBR } from "@/lib/datas";

function sortByDue(list: DeadlineDTO[]): DeadlineDTO[] {
  return [...list].sort(
    (a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime(),
  );
}

export default function ProcessoDeadlines({
  processId,
  initial,
}: {
  processId: number;
  initial: DeadlineDTO[];
}) {
  const [items, setItems] = useState<DeadlineDTO[]>(sortByDue(initial));
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (!title.trim() || !dueDate) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/painel/processos/${processId}/prazos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), dueDate }),
      });
      if (res.ok) {
        const { deadline } = await res.json();
        setItems((p) => sortByDue([deadline, ...p]));
        setTitle("");
        setDueDate("");
        setAdding(false);
      } else {
        const d = await res.json().catch(() => ({}));
        alert(d.error || "Não foi possível adicionar o prazo.");
      }
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (d: DeadlineDTO) => {
    const completed = d.status !== "concluido";
    const res = await fetch(
      `/api/painel/processos/${processId}/prazos/${d.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed }),
      },
    );
    if (res.ok) {
      const { deadline } = await res.json();
      setItems((p) => p.map((x) => (x.id === d.id ? deadline : x)));
    }
  };

  const remove = async (d: DeadlineDTO) => {
    if (!confirm(`Excluir o prazo "${d.title}"?`)) return;
    const res = await fetch(
      `/api/painel/processos/${processId}/prazos/${d.id}`,
      { method: "DELETE" },
    );
    if (res.ok) setItems((p) => p.filter((x) => x.id !== d.id));
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-900">Prazos</h2>
        <button
          onClick={() => setAdding((a) => !a)}
          className="inline-flex items-center gap-1 text-sm text-primary-dark hover:underline"
        >
          <Plus className="w-4 h-4" /> Adicionar
        </button>
      </div>

      {adding && (
        <div className="flex flex-wrap items-end gap-2 mb-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
          <div className="flex-1 min-w-[160px]">
            <label className="block text-xs text-gray-500 mb-1">Título</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Contestação"
              className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">
              Data fatal
            </label>
            <BrDateInput
              value={dueDate}
              onChange={(value) => setDueDate(value)}
              className="px-3 py-2 rounded-lg border border-gray-200 text-sm"
            />
          </div>
          <button
            onClick={add}
            disabled={busy || !title.trim() || !dueDate}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-50"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            Salvar
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-gray-400">Nenhum prazo cadastrado.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {items.map((d) => {
            const meta = DEADLINE_STATUS_META[d.status];
            const done = d.status === "concluido";
            return (
              <li key={d.id} className="flex items-center gap-3 py-2.5">
                <button
                  onClick={() => toggle(d)}
                  title={done ? "Reabrir" : "Concluir"}
                  className="text-gray-400 hover:text-emerald-600 shrink-0"
                >
                  {done ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  ) : (
                    <Circle className="w-5 h-5" />
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <p
                    className={`text-sm ${done ? "text-gray-400 line-through" : "text-gray-800"}`}
                  >
                    {d.title}
                  </p>
                  <p className="text-xs text-gray-400">
                    Vencimento {formatDateBR(d.dueDate)}
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-medium ${meta.badge}`}
                >
                  {meta.label}
                </span>
                <button
                  onClick={() => remove(d)}
                  title="Excluir"
                  className="text-gray-300 hover:text-red-600 shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
