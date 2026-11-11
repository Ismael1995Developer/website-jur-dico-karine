"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Loader2, X } from "lucide-react";
import type { LegalActionStageDTO } from "@/lib/acoes/types";
import {
  ACTION_STAGE_COLORS,
  TERMINAL_ACTION_STAGE_KEYS,
} from "@/lib/acoes/constants";
import { Select } from "@/components/ui/Select";
import { STAGE_COLOR_CLASSES } from "./stage-colors";
import { stageNameTaken } from "./kanban-utils";

const inputClass =
  "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
const errorClass =
  "rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800";

async function readError(response: Response, fallback: string) {
  try {
    const body = await response.json();
    return typeof body?.error === "string" ? body.error : fallback;
  } catch {
    return fallback;
  }
}

function Modal({
  title,
  onClose,
  busy,
  children,
}: {
  title: string;
  onClose: () => void;
  busy: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  const latest = useRef({ onClose, busy });
  useEffect(() => {
    latest.current = { onClose, busy };
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !latest.current.busy)
        latest.current.onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        aria-hidden
        className="absolute inset-0 bg-gray-900/40"
        onClick={() => !busy && onClose()}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-md rounded-t-2xl bg-white shadow-xl sm:rounded-xl"
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
          <h3 id={titleId} className="text-base font-semibold text-gray-900">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Footer({
  busy,
  onClose,
  submitLabel,
  danger,
  disabled,
}: {
  busy: boolean;
  onClose: () => void;
  submitLabel: string;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-gray-100 bg-gray-50 px-5 py-3 sm:flex-row sm:justify-end sm:rounded-b-xl">
      <button
        type="button"
        onClick={onClose}
        disabled={busy}
        className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
      >
        Cancelar
      </button>
      <button
        type="submit"
        disabled={busy || disabled}
        className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
          danger
            ? "bg-rose-700 hover:bg-rose-800"
            : "bg-primary hover:bg-primary-dark"
        }`}
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        {submitLabel}
      </button>
    </div>
  );
}

interface StageFormDialogProps {
  /** Ausente = criar. */
  stage?: LegalActionStageDTO;
  stages: readonly LegalActionStageDTO[];
  onClose: () => void;
  onSaved: (stage: LegalActionStageDTO, created: boolean) => void;
}

export function StageFormDialog({
  stage,
  stages,
  onClose,
  onSaved,
}: StageFormDialogProps) {
  const editing = Boolean(stage);
  const [name, setName] = useState(stage?.name ?? "");
  const [color, setColor] = useState(stage?.color ?? "gray");
  // Índice de inserção: padrão = ao final.
  const [position, setPosition] = useState(String(stages.length));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameId = useId();

  const trimmed = name.trim();
  const duplicate =
    trimmed.length > 0 && stageNameTaken(stages, trimmed, stage?.id);
  const tooShort = trimmed.length < 2;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (tooShort || duplicate) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        editing
          ? `/api/painel/acoes/etapas/${stage!.id}`
          : "/api/painel/acoes/etapas",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            editing
              ? { name: trimmed, color }
              : {
                  name: trimmed,
                  color,
                  position: Number(position),
                  // Etapa nova entra no pipeline do quadro aberto.
                  pipelineId: stages[0]?.pipelineId,
                },
          ),
        },
      );
      if (!response.ok)
        throw new Error(
          await readError(response, "Não foi possível salvar a etapa"),
        );
      const result = await response.json();
      onSaved(result.stage, !editing);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao salvar");
      setBusy(false);
    }
  }

  return (
    <Modal
      title={editing ? "Editar etapa" : "Nova etapa"}
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={submit} noValidate>
        <div className="space-y-4 px-5 py-4">
          <div>
            <label
              htmlFor={nameId}
              className="mb-1 block text-sm font-medium text-gray-700"
            >
              Nome da etapa <span className="text-rose-700">*</span>
            </label>
            <input
              id={nameId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              autoFocus
              className={inputClass}
              placeholder="Ex.: Aguardando documentos"
              aria-invalid={duplicate || undefined}
            />
            {duplicate && (
              <p className="mt-1 text-xs text-rose-700">
                Já existe uma etapa com esse nome neste quadro.
              </p>
            )}
          </div>

          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-gray-700">
              Cor de identificação
            </legend>
            <div className="flex flex-wrap gap-2">
              {ACTION_STAGE_COLORS.map((value) => {
                const swatch = STAGE_COLOR_CLASSES[value];
                const selected = color === value;
                return (
                  <label
                    key={value}
                    className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 ${
                      selected ? "border-gray-800" : "border-transparent"
                    } has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary`}
                    title={swatch.label}
                  >
                    <input
                      type="radio"
                      name="stage-color"
                      value={value}
                      checked={selected}
                      onChange={() => setColor(value)}
                      className="sr-only"
                      aria-label={swatch.label}
                    />
                    <span className={`h-5 w-5 rounded-full ${swatch.dot}`} />
                  </label>
                );
              })}
            </div>
          </fieldset>

          {!editing && (
            <div>
              <span className="mb-1 block text-sm font-medium text-gray-700">
                Posição no quadro
              </span>
              <Select
                value={position}
                onChange={(event) => setPosition(event.target.value)}
                aria-label="Posição no quadro"
                placeholder=""
              >
                <option value="0">No início</option>
                {stages.map((item, index) => (
                  <option key={item.id} value={String(index + 1)}>
                    {index === stages.length - 1
                      ? `No final (depois de ${item.name})`
                      : `Depois de ${item.name}`}
                  </option>
                ))}
              </Select>
            </div>
          )}

          {error && <p className={errorClass}>{error}</p>}
        </div>
        <Footer
          busy={busy}
          onClose={onClose}
          submitLabel={editing ? "Salvar" : "Criar etapa"}
          disabled={tooShort || duplicate}
        />
      </form>
    </Modal>
  );
}

const TERMINAL: readonly string[] = TERMINAL_ACTION_STAGE_KEYS;

interface DeleteStageDialogProps {
  stage: LegalActionStageDTO;
  stages: readonly LegalActionStageDTO[];
  onClose: () => void;
  onDeleted: (stageId: number, transferToStageId: number | null) => void;
}

/**
 * Exclusão com transferência. A contagem vem do servidor SEM filtros nem
 * escopo (o quadro pode estar filtrado e mostrar 0 cards numa etapa que tem
 * ações). Nenhuma ação é apagada: a etapa é desativada depois de esvaziada.
 */
export function DeleteStageDialog({
  stage,
  stages,
  onClose,
  onDeleted,
}: DeleteStageDialogProps) {
  const [count, setCount] = useState<number | null>(null);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const targets = stages.filter(
    (item) => item.id !== stage.id && !TERMINAL.includes(item.key),
  );

  useEffect(() => {
    let cancelled = false;
    fetch(
      `/api/painel/acoes/etapas?withCounts=1&pipelineId=${stage.pipelineId}`,
      { cache: "no-store" },
    )
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => {
        if (cancelled) return;
        const found = (
          result?.stages as LegalActionStageDTO[] | undefined
        )?.find((item) => item.id === stage.id);
        if (found?.actionCount === undefined) {
          setError("Não foi possível conferir as ações desta etapa.");
          return;
        }
        setCount(found.actionCount);
      })
      .catch(() => {
        if (!cancelled)
          setError("Não foi possível conferir as ações desta etapa.");
      });
    return () => {
      cancelled = true;
    };
  }, [stage.id, stage.pipelineId]);

  const needsTarget = (count ?? 0) > 0;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (count === null || (needsTarget && !target)) return;
    setBusy(true);
    setError(null);
    try {
      const query = needsTarget ? `?transferTo=${target}` : "";
      const response = await fetch(
        `/api/painel/acoes/etapas/${stage.id}${query}`,
        { method: "DELETE" },
      );
      if (!response.ok)
        throw new Error(
          await readError(response, "Não foi possível excluir a etapa"),
        );
      onDeleted(stage.id, needsTarget ? Number(target) : null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao excluir");
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Excluir etapa “${stage.name}”`}
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={submit}>
        <div className="space-y-3 px-5 py-4 text-sm text-gray-700">
          {count === null && !error ? (
            <p className="flex items-center gap-2 text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Conferindo ações da
              etapa…
            </p>
          ) : count === 0 ? (
            <p>
              A etapa está vazia. Ela sairá do quadro; o histórico de
              movimentações continua preservado.
            </p>
          ) : count !== null ? (
            <>
              <p>
                Esta etapa tem <strong>{count}</strong>{" "}
                {count === 1 ? "ação" : "ações"} (contando as que não aparecem
                nos filtros atuais). Nenhuma será apagada: escolha para onde
                transferi-las.
              </p>
              <Select
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                aria-label="Transferir ações para"
                placeholder="Transferir para…"
              >
                {targets.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </>
          ) : null}
          {error && <p className={errorClass}>{error}</p>}
        </div>
        <Footer
          busy={busy}
          onClose={onClose}
          danger
          submitLabel={needsTarget ? "Transferir e excluir" : "Excluir etapa"}
          disabled={count === null || (needsTarget && !target)}
        />
      </form>
    </Modal>
  );
}
