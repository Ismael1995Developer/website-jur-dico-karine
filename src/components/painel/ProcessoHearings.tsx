"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, Loader2, MapPin, User as UserIcon } from "lucide-react";
import {
  HEARING_STATUS_LABELS,
  HEARING_STATUS_CLASS,
} from "@/lib/processos/labels";
import {
  HEARING_TYPES,
  HEARING_STATUSES,
  type HearingDTO,
} from "@/lib/processos/types";
import { Select } from "@/components/ui/Select";
import { formatDateTimeBR, saoPauloDateTimeToInstant } from "@/lib/datas";
import { BrDateInput } from "@/components/ui/BrDateInput";

export default function ProcessoHearings({
  processId,
  initial,
}: {
  processId: number;
  initial: HearingDTO[];
}) {
  const [items, setItems] = useState<HearingDTO[]>(initial);
  const [lawyers, setLawyers] = useState<{ id: number; name: string }[]>([]);
  const [adding, setAdding] = useState(false);
  // "Registrar audiência" vindo da caixa de publicações:
  // ?novaAudiencia=YYYY-MM-DD[&hora=HH:mm] abre o formulário pré-preenchido.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("novaAudiencia")) return;
    const suggestedDate = params.get("novaAudiencia") ?? "";
    const suggestedTime = params.get("hora") ?? "";
    setAdding(true);
    if (/^\d{4}-\d{2}-\d{2}$/.test(suggestedDate)) setDate(suggestedDate);
    if (/^\d{2}:\d{2}$/.test(suggestedTime)) setTime(suggestedTime);
    document
      .getElementById("audiencias")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  // Data (YYYY-MM-DD, digitada em DD/MM/AAAA) + hora de São Paulo (HH:mm):
  // o instante é montado por saoPauloDateTimeToInstant — nunca pelo fuso
  // do navegador (o antigo datetime-local).
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [type, setType] =
    useState<(typeof HEARING_TYPES)[number]>("Conciliação");
  const [location, setLocation] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/painel/advogados")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setLawyers(d.users))
      .catch(() => {});
  }, []);

  const add = async () => {
    if (!date || !time) return;
    let instant: string;
    try {
      instant = saoPauloDateTimeToInstant(date, time).toISOString();
    } catch {
      alert("Data ou hora inválida. Use DD/MM/AAAA e HH:mm.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/painel/processos/${processId}/audiencias`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: instant,
          type,
          location: location.trim() || undefined,
          responsibleId: responsibleId || undefined,
        }),
      });
      if (res.ok) {
        const { hearing } = await res.json();
        setItems((p) => [hearing, ...p]);
        setDate("");
        setTime("");
        setType("Conciliação");
        setLocation("");
        setResponsibleId("");
        setAdding(false);
      } else {
        const d = await res.json().catch(() => ({}));
        alert(d.error || "Não foi possível adicionar a audiência.");
      }
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (h: HearingDTO, status: string) => {
    const res = await fetch(
      `/api/painel/processos/${processId}/audiencias/${h.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      },
    );
    if (res.ok) {
      const { hearing } = await res.json();
      setItems((p) => p.map((x) => (x.id === h.id ? hearing : x)));
    }
  };

  const remove = async (h: HearingDTO) => {
    if (!confirm("Excluir esta audiência?")) return;
    const res = await fetch(
      `/api/painel/processos/${processId}/audiencias/${h.id}`,
      { method: "DELETE" },
    );
    if (res.ok) setItems((p) => p.filter((x) => x.id !== h.id));
  };

  const inputCls = "w-full px-3 py-2 rounded-lg border border-gray-200 text-sm";

  return (
    <div
      id="audiencias"
      className="bg-white rounded-xl border border-gray-200 p-4 scroll-mt-20"
    >
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-900">Audiências</h2>
        <button
          onClick={() => setAdding((a) => !a)}
          className="inline-flex items-center gap-1 text-sm text-primary-dark hover:underline"
        >
          <Plus className="w-4 h-4" /> Adicionar
        </button>
      </div>

      {adding && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <div>
              <label
                htmlFor="audiencia-data"
                className="block text-xs text-gray-500 mb-1"
              >
                Data
              </label>
              <BrDateInput
                id="audiencia-data"
                value={date}
                onChange={setDate}
                className={inputCls}
              />
            </div>
            <div>
              <label
                htmlFor="audiencia-hora"
                className="block text-xs text-gray-500 mb-1"
              >
                Hora
              </label>
              {/* Valor técnico sempre HH:mm (24 h), hora de São Paulo. */}
              <input
                id="audiencia-hora"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Tipo</label>
            <Select
              value={type}
              onChange={(e) =>
                setType(e.target.value as (typeof HEARING_TYPES)[number])
              }
              placeholder=""
            >
              {HEARING_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Local</label>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">
              Responsável
            </label>
            <Select
              value={responsibleId}
              onChange={(e) => setResponsibleId(e.target.value)}
              placeholder="—"
            >
              {lawyers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-2">
            <button
              onClick={add}
              disabled={busy || !date || !time}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-50"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Salvar
            </button>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-gray-400">Nenhuma audiência cadastrada.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {items.map((h) => (
            <li key={h.id} className="flex items-center gap-3 py-2.5">
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-800">
                  {formatDateTimeBR(h.date)} · {h.type}
                </p>
                <p className="text-xs text-gray-400 flex flex-wrap items-center gap-x-3">
                  {h.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {h.location}
                    </span>
                  )}
                  {h.responsibleName && (
                    <span className="inline-flex items-center gap-1">
                      <UserIcon className="w-3 h-3" />
                      {h.responsibleName}
                    </span>
                  )}
                </p>
              </div>
              <select
                value={h.status}
                onChange={(e) => changeStatus(h, e.target.value)}
                className={`text-xs font-medium rounded-full px-2 py-1 border-0 cursor-pointer ${HEARING_STATUS_CLASS[h.status] || "bg-gray-100 text-gray-600"}`}
              >
                {HEARING_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {HEARING_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
              <button
                onClick={() => remove(h)}
                title="Excluir"
                className="text-gray-300 hover:text-red-600 shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
