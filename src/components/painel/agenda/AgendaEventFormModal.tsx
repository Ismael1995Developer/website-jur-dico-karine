"use client";

import { useEffect, useState } from "react";
import {
  X,
  Loader2,
  Video,
  CalendarPlus,
  CheckCircle2,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import {
  AGENDA_CATEGORIES,
  AGENDA_CATEGORY_LABELS,
  AGENDA_STATUS_LABELS,
  AGENDA_STATUSES,
  REMINDER_OFFSET_PRESETS,
  STANDALONE_EVENT_CATEGORIES,
  reminderOffsetLabel,
  type AgendaCategory,
  type AgendaStatus,
} from "@/lib/agenda/labels";
import { EntityCombobox, type ComboboxOption } from "./EntityCombobox";
import {
  fetchActiveUsers,
  fetchClientOptions,
  fetchProcessOptions,
  type BasicUser,
} from "./pickers";
import { BrDateInput } from "@/components/ui/BrDateInput";

const inputCls =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";
const labelCls = "block text-sm font-medium text-gray-700 mb-1";

interface EventDetail {
  id: number;
  title: string;
  description: string | null;
  start: string;
  end: string | null;
  allDay: boolean;
  category: string;
  status: string;
  priority: string;
  modality: string | null;
  location: string | null;
  notes: string | null;
  responsibleId: number | null;
  client: { id: number; name: string } | null;
  process: { id: number; processNumber: string } | null;
  participants: { id: number; name: string }[];
  reminders: { offsetMinutes: number }[];
}

function toYmd(iso: string): string {
  return iso.slice(0, 10);
}
function toHm(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function AgendaEventFormModal({
  mode,
  eventId,
  defaultDate,
  onClose,
  onSaved,
  onDeleted,
}: {
  mode: "create" | "edit";
  /** Obrigatório em modo "edit". */
  eventId?: number;
  /** Usado em modo "create" para pré-selecionar o dia clicado. */
  defaultDate?: string;
  onClose: () => void;
  onSaved: () => void;
  onDeleted?: () => void;
}) {
  const [loadingDetail, setLoadingDetail] = useState(mode === "edit");
  const [users, setUsers] = useState<BasicUser[]>([]);

  const [category, setCategory] = useState<AgendaCategory>("REUNIAO");
  // Criação oferece as categorias de evento avulso (Agendamento fica de fora
  // — é sempre um Booking do site); edição aceita todas, pois uma "sombra"
  // do Google pode ter sido classificada em qualquer uma delas e precisa
  // poder ser corrigida.
  const categoryOptions =
    mode === "create" ? STANDALONE_EVENT_CATEGORIES : AGENDA_CATEGORIES;
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(defaultDate ?? "");
  const [allDay, setAllDay] = useState(false);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [modality, setModality] = useState<"presencial" | "online">(
    "presencial",
  );
  const [location, setLocation] = useState("");
  const [createMeet, setCreateMeet] = useState(true);
  const [priority, setPriority] = useState("normal");
  const [status, setStatus] = useState<AgendaStatus>("A_FAZER");
  const [responsibleId, setResponsibleId] = useState<number | "">("");
  const [client, setClient] = useState<ComboboxOption | null>(null);
  const [proc, setProc] = useState<ComboboxOption | null>(null);
  const [participantIds, setParticipantIds] = useState<number[]>([]);
  const [reminderOffsets, setReminderOffsets] = useState<number[]>([]);
  const [customReminderMinutes, setCustomReminderMinutes] = useState("");
  const [notes, setNotes] = useState("");

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [meetLink, setMeetLink] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetchActiveUsers().then((list) => {
      setUsers(list);
      // Padrão: responsável é o próprio usuário logado, quando ainda não definido.
      if (mode === "create") {
        fetch("/api/auth/me")
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.user?.id) setResponsibleId(d.user.id);
          })
          .catch(() => {});
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mode !== "edit" || !eventId) return;
    let cancelled = false;
    (async () => {
      setLoadingDetail(true);
      try {
        const res = await fetch(`/api/painel/agenda/eventos/${eventId}`);
        if (!res.ok) return;
        const { event }: { event: EventDetail } = await res.json();
        if (cancelled) return;
        setTitle(event.title);
        setDescription(event.description ?? "");
        setCategory(
          (AGENDA_CATEGORIES as readonly string[]).includes(event.category)
            ? (event.category as AgendaCategory)
            : "OUTRO",
        );
        setDate(toYmd(event.start));
        setAllDay(event.allDay);
        setStartTime(event.allDay ? "09:00" : toHm(event.start));
        setEndTime(
          event.allDay ? "10:00" : event.end ? toHm(event.end) : "10:00",
        );
        setModality(
          (event.modality as "online" | "presencial") ?? "presencial",
        );
        setLocation(event.location ?? "");
        setPriority(event.priority);
        setStatus(
          AGENDA_STATUSES.includes(event.status as AgendaStatus)
            ? (event.status as AgendaStatus)
            : "A_FAZER",
        );
        setResponsibleId(event.responsibleId ?? "");
        setClient(
          event.client
            ? { id: event.client.id, label: event.client.name }
            : null,
        );
        setProc(
          event.process
            ? { id: event.process.id, label: event.process.processNumber }
            : null,
        );
        setParticipantIds(event.participants.map((p) => p.id));
        setReminderOffsets(event.reminders.map((r) => r.offsetMinutes));
        setNotes(event.notes ?? "");
      } finally {
        if (!cancelled) setLoadingDetail(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, eventId]);

  const toggleParticipant = (id: number) => {
    setParticipantIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    );
  };

  const toggleReminder = (minutes: number) => {
    setReminderOffsets((prev) =>
      prev.includes(minutes)
        ? prev.filter((m) => m !== minutes)
        : [...prev, minutes],
    );
  };

  const addCustomReminder = () => {
    const minutes = Number(customReminderMinutes);
    if (Number.isInteger(minutes) && minutes > 0) {
      setReminderOffsets((prev) =>
        prev.includes(minutes) ? prev : [...prev, minutes],
      );
      setCustomReminderMinutes("");
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || undefined,
        category,
        date,
        allDay,
        startTime: allDay ? undefined : startTime,
        endTime: allDay ? undefined : endTime,
        modality,
        location: modality === "presencial" ? location.trim() : undefined,
        createMeet: modality === "online" && createMeet,
        priority,
        responsibleId: responsibleId === "" ? undefined : responsibleId,
        clientId: client?.id ?? null,
        processId: proc?.id ?? null,
        participantIds,
        reminderOffsets,
        notes: notes.trim() || undefined,
        ...(mode === "edit" ? { status } : {}),
      };

      const res = await fetch(
        mode === "create"
          ? "/api/painel/agenda/eventos"
          : `/api/painel/agenda/eventos/${eventId}`,
        {
          method: mode === "create" ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Não foi possível salvar o evento.");
        return;
      }
      if (mode === "create") {
        setMeetLink(data.meetLink ?? null);
        setDone(true);
      }
      onSaved();
      if (mode === "edit") onClose();
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!eventId) return;
    if (!confirm(`Excluir "${title}"? Esta ação não pode ser desfeita.`))
      return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/painel/agenda/eventos/${eventId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Não foi possível excluir o evento.");
        return;
      }
      onDeleted?.();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 sticky top-0 bg-white rounded-t-2xl z-10">
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <CalendarPlus className="w-5 h-5 text-primary" />
            {mode === "create" ? "Novo evento" : "Editar evento"}
          </h2>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loadingDetail ? (
          <div className="flex items-center justify-center gap-2 text-gray-400 py-16">
            <Loader2 className="w-5 h-5 animate-spin" /> Carregando…
          </div>
        ) : done ? (
          <div className="p-6 space-y-4 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
            <p className="text-sm text-gray-700">Evento salvo com sucesso.</p>
            {meetLink && (
              <a
                href={meetLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 text-white px-4 py-2 text-sm font-semibold hover:bg-emerald-700"
              >
                <Video className="w-4 h-4" /> Abrir link do Meet
              </a>
            )}
            <div>
              <Button type="button" onClick={onClose} className="mt-2">
                Concluir
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="p-6 space-y-4">
            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2">
                {error}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Categoria</label>
                <Select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as AgendaCategory)
                  }
                  placeholder=""
                >
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {AGENDA_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="col-span-2">
                <label className={labelCls}>Título</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  autoFocus
                  placeholder="Ex.: Reunião com cliente"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Responsável *</label>
                <Select
                  value={responsibleId}
                  onChange={(e) =>
                    setResponsibleId(
                      e.target.value ? Number(e.target.value) : "",
                    )
                  }
                  required
                  placeholder="Selecione…"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className={labelCls}>Prioridade</label>
                <Select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  placeholder=""
                >
                  <option value="baixa">Baixa</option>
                  <option value="normal">Normal</option>
                  <option value="alta">Alta</option>
                  <option value="urgente">Urgente</option>
                </Select>
              </div>
            </div>

            {mode === "edit" && (
              <div>
                <label className={labelCls}>Status</label>
                <Select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AgendaStatus)}
                  placeholder=""
                >
                  {AGENDA_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {AGENDA_STATUS_LABELS[s]}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div>
              <label className={labelCls}>Descrição</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Detalhes, pauta, observações…"
                className={inputCls}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Cliente (opcional)</label>
                <EntityCombobox
                  value={client}
                  onChange={(opt) => {
                    setClient(opt);
                    // Troca (ou remoção) do cliente invalida o processo
                    // selecionado antes — ele pode pertencer a outro cliente.
                    setProc(null);
                  }}
                  fetchOptions={fetchClientOptions}
                  placeholder="Buscar cliente…"
                />
              </div>
              <div>
                <label className={labelCls}>Processo (opcional)</label>
                <EntityCombobox
                  key={client?.id ?? "all"}
                  value={proc}
                  onChange={setProc}
                  fetchOptions={(q) => fetchProcessOptions(q, client?.id)}
                  placeholder="Buscar processo…"
                  emptyLabel={
                    client
                      ? "Nenhum processo vinculado a este cliente."
                      : "Nenhum resultado."
                  }
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>Participantes (opcional)</label>
              <div className="max-h-28 overflow-y-auto rounded-lg border border-gray-200 p-2 space-y-1">
                {users.length === 0 && (
                  <p className="text-xs text-gray-400 px-1">
                    Nenhum usuário ativo encontrado.
                  </p>
                )}
                {users.map((u) => (
                  <label
                    key={u.id}
                    className="flex items-center gap-2 text-sm text-gray-700 px-1 py-0.5"
                  >
                    <input
                      type="checkbox"
                      checked={participantIds.includes(u.id)}
                      onChange={() => toggleParticipant(u.id)}
                      className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/40"
                    />
                    {u.name}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className={labelCls}>
                Lembretes por e-mail (opcional)
              </label>
              <div className="flex flex-wrap gap-2">
                {REMINDER_OFFSET_PRESETS.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    disabled={saving}
                    onClick={() => toggleReminder(minutes)}
                    aria-pressed={reminderOffsets.includes(minutes)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      reminderOffsets.includes(minutes)
                        ? "border-brand-primary bg-brand-primary-light text-brand-primary-active"
                        : "border-gray-300 bg-white text-gray-700 hover:border-gray-400 hover:bg-gray-100"
                    }`}
                  >
                    {reminderOffsetLabel(minutes)}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={customReminderMinutes}
                  onChange={(e) => setCustomReminderMinutes(e.target.value)}
                  disabled={saving}
                  placeholder="Personalizado (minutos)"
                  className={`${inputCls} w-44 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400`}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addCustomReminder}
                  disabled={saving || !customReminderMinutes}
                >
                  Adicionar
                </Button>
                {reminderOffsets
                  .filter(
                    (m) =>
                      !(REMINDER_OFFSET_PRESETS as readonly number[]).includes(
                        m,
                      ),
                  )
                  .map((m) => (
                    <span
                      key={m}
                      className="inline-flex items-center gap-1 rounded-full border border-brand-primary bg-brand-primary-light px-3 py-1 text-xs font-semibold text-brand-primary-active"
                    >
                      {reminderOffsetLabel(m)}
                      <button
                        type="button"
                        onClick={() => toggleReminder(m)}
                        disabled={saving}
                        aria-label="Remover lembrete"
                        className="text-brand-primary-active hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Data</label>
                <BrDateInput
                  value={date}
                  onChange={(value) => setDate(value)}
                  required
                  className={inputCls}
                />
              </div>
              <label className="flex items-end gap-2 pb-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/40"
                />
                Dia inteiro
              </label>
            </div>

            {!allDay && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Início</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Fim</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            <div>
              <label className={labelCls}>Modalidade</label>
              <div className="flex gap-2">
                {(["presencial", "online"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModality(m)}
                    className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium capitalize transition-colors ${
                      modality === m
                        ? "border-brand-primary bg-brand-primary-light text-brand-primary-active"
                        : "border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {modality === "presencial" ? (
              <div>
                <label className={labelCls}>Local</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Ex.: Escritório, Fórum de Caxias do Sul…"
                  className={inputCls}
                />
              </div>
            ) : (
              mode === "create" && (
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={createMeet}
                    onChange={(e) => setCreateMeet(e.target.checked)}
                    disabled={allDay}
                    className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/40"
                  />
                  <Video className="w-4 h-4 text-gray-500" />
                  Gerar link do Google Meet
                  {allDay && (
                    <span className="text-xs text-gray-400">
                      (indisponível em dia inteiro)
                    </span>
                  )}
                </label>
              )
            )}

            <div>
              <label className={labelCls}>Observações (opcional)</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className={inputCls}
              />
            </div>

            <div className="rounded-lg bg-sky-50 border border-sky-200 text-sky-800 text-xs px-3 py-2">
              O evento é salvo no sistema e sincronizado com o{" "}
              <strong>Google Agenda</strong> quando conectado (a sincronização
              não impede salvar).
            </div>

            <div className="flex gap-3 pt-1">
              {mode === "edit" && (
                <Button
                  type="button"
                  variant="danger"
                  onClick={remove}
                  loading={deleting}
                  className="!flex-none"
                  aria-label="Excluir evento"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="flex-1"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={saving}
                className="flex-1 !bg-primary hover:!bg-primary-dark"
              >
                {mode === "create"
                  ? "Agendar e sincronizar"
                  : "Salvar alterações"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
