"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  Upload,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import {
  BATCH_STATUS_LABELS,
  ENTITY_LABELS,
  ENTITY_SLUGS,
  IMPORT_MODE_LABELS,
  IMPORT_MODES,
  type ColumnDef,
  type EmptyCellPolicy,
  type EntityKind,
  type ImportMode,
} from "@/lib/dados/types";

interface SubBatchUpload {
  batchId: number;
  entityType: EntityKind;
  headers: string[];
  suggestedMapping: Record<string, string | null>;
  columns: ColumnDef[];
  totalRowsDetected: number;
}

interface BatchSummary {
  id: number;
  entityType: string;
  status: string;
  totalRows: number;
  validRows: number;
  createdRows: number;
  updatedRows: number;
  skippedRows: number;
  errorRows: number;
  warningRows?: number;
  errorMessage: string | null;
}

type Step = "upload" | "mapear" | "preview" | "resultado";

async function readJson(response: Response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

export default function FullImportWizard() {
  const [step, setStep] = useState<Step>("upload");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [groupId, setGroupId] = useState<string | null>(null);
  const [subBatches, setSubBatches] = useState<SubBatchUpload[]>([]);
  const [mappings, setMappings] = useState<
    Record<string, Record<string, string | null>>
  >({});
  const [mode, setMode] = useState<ImportMode>("UPSERT");
  const [policy, setPolicy] = useState<EmptyCellPolicy>("IGNORE");
  const [confirmClear, setConfirmClear] = useState(false);
  const [blockOnAnyError, setBlockOnAnyError] = useState(true);

  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/painel/dados/completo/importar/upload", {
        method: "POST",
        body: form,
      });
      const data = await readJson(res);
      if (!res.ok) throw new Error(data.error || "Falha ao enviar o arquivo.");
      setGroupId(data.groupId);
      setSubBatches(data.batches);
      setMappings(
        Object.fromEntries(
          (data.batches as SubBatchUpload[]).map((b) => [
            b.entityType,
            b.suggestedMapping,
          ]),
        ),
      );
      setStep("mapear");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Erro ao enviar o arquivo.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function waitUntil(statuses: string[]): Promise<BatchSummary[]> {
    for (;;) {
      const res = await fetch(
        `/api/painel/dados/completo/importar/${groupId}`,
        { cache: "no-store" },
      );
      const data = await readJson(res);
      const current = data.batches as BatchSummary[];
      setBatches(current);
      if (current.every((b) => statuses.includes(b.status))) return current;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }

  async function submitMapping() {
    if (!groupId) return;
    if (policy === "CLEAR" && !confirmClear) {
      setError(
        'Marque a confirmação de "limpar campos vazios" para continuar.',
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/painel/dados/completo/importar/${groupId}/mapear`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mappings,
            mode,
            emptyCellPolicy: policy,
            confirmClearEmptyFields: confirmClear,
          }),
        },
      );
      const data = await readJson(res);
      if (!res.ok) throw new Error(data.error || "Falha ao validar.");
      let finalBatches = data.batches as BatchSummary[];
      if (data.async) finalBatches = await waitUntil(["VALIDATED", "FAILED"]);
      setBatches(finalBatches);
      if (finalBatches.some((b) => b.status === "FAILED")) {
        setError("Uma ou mais planilhas falharam na validação.");
        return;
      }
      setStep("preview");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao validar.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm() {
    if (!groupId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/painel/dados/completo/importar/${groupId}/confirmar`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ blockOnAnyError }),
        },
      );
      const data = await readJson(res);
      if (!res.ok) throw new Error(data.error || "Falha ao confirmar.");
      let finalBatches = data.batches as BatchSummary[];
      if (data.async) {
        finalBatches = await waitUntil([
          "COMPLETED",
          "COMPLETED_WITH_ERRORS",
          "FAILED",
          "CANCELED",
          "ROLLED_BACK",
        ]);
      }
      setBatches(finalBatches);
      setStep("resultado");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao confirmar.");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setStep("upload");
    setGroupId(null);
    setSubBatches([]);
    setMappings({});
    setBatches([]);
    setError(null);
    setConfirmClear(false);
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {step === "upload" && (
        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <p className="text-sm text-gray-600">
            Envie um único arquivo .xlsx contendo as planilhas{" "}
            <strong>Clientes</strong>, <strong>Processos</strong> e{" "}
            <strong>Acordos</strong> (use o modelo completo). A ordem de
            processamento é sempre Clientes → Processos → Acordos.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="outline" asChild>
              <a href="/api/painel/dados/modelo-completo">
                <Download className="h-4 w-4" /> Baixar modelo completo
              </a>
            </Button>
            <Button
              onClick={() => inputRef.current?.click()}
              loading={busy}
              leftIcon={<Upload className="h-4 w-4" />}
            >
              Selecionar arquivo .xlsx
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) handleFile(file);
                event.target.value = "";
              }}
            />
          </div>
        </div>
      )}

      {step === "mapear" && (
        <div className="space-y-5">
          {subBatches.map((sub) => (
            <div
              key={sub.entityType}
              className="rounded-xl border border-gray-200 bg-white p-4"
            >
              <h3 className="text-sm font-semibold text-gray-900">
                {ENTITY_LABELS[sub.entityType]} — {sub.totalRowsDetected}{" "}
                linha(s)
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {sub.headers.map((header) => (
                  <label
                    key={header}
                    className="flex flex-col gap-1 text-xs text-gray-600"
                  >
                    <span className="font-medium text-gray-700">{header}</span>
                    <Select
                      compact
                      value={mappings[sub.entityType]?.[header] ?? ""}
                      onChange={(event) =>
                        setMappings({
                          ...mappings,
                          [sub.entityType]: {
                            ...mappings[sub.entityType],
                            [header]: event.target.value || null,
                          },
                        })
                      }
                      placeholder="Não importar esta coluna"
                      options={sub.columns
                        .filter((c) => !c.readOnly)
                        .map((c) => ({ value: c.key, label: c.header }))}
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}

          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-gray-900">
              Modo e política (compartilhados pelas 3 planilhas)
            </h3>
            <div className="mt-2 space-y-2">
              {IMPORT_MODES.map((m) => (
                <label
                  key={m}
                  className="flex items-start gap-2 text-sm text-gray-700"
                >
                  <input
                    type="radio"
                    checked={mode === m}
                    onChange={() => setMode(m)}
                    className="mt-0.5"
                  />
                  {IMPORT_MODE_LABELS[m]}
                </label>
              ))}
            </div>
            <div className="mt-3 space-y-2 text-sm text-gray-700">
              <label className="flex items-start gap-2">
                <input
                  type="radio"
                  checked={policy === "IGNORE"}
                  onChange={() => setPolicy("IGNORE")}
                  className="mt-0.5"
                />
                Ignorar células vazias (padrão)
              </label>
              <label className="flex items-start gap-2">
                <input
                  type="radio"
                  checked={policy === "CLEAR"}
                  onChange={() => setPolicy("CLEAR")}
                  className="mt-0.5"
                />
                Limpar campos vazios
              </label>
            </div>
            {policy === "CLEAR" && (
              <label className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <input
                  type="checkbox"
                  checked={confirmClear}
                  onChange={(e) => setConfirmClear(e.target.checked)}
                  className="mt-0.5"
                />
                Entendo que células vazias vão apagar dados existentes.
              </label>
            )}
          </div>

          <div className="flex justify-between">
            <Button variant="secondary" onClick={reset}>
              Cancelar
            </Button>
            <Button onClick={submitMapping} loading={busy}>
              Validar as 3 planilhas
            </Button>
          </div>
        </div>
      )}

      {step === "preview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {batches.map((b) => (
              <div
                key={b.entityType}
                className="rounded-xl border border-gray-200 bg-white p-4"
              >
                <p className="text-xs font-semibold uppercase text-gray-500">
                  {ENTITY_LABELS[b.entityType as EntityKind]}
                </p>
                <p className="mt-1 text-sm text-gray-700">
                  Válidos: <strong>{b.validRows}</strong> · Erros:{" "}
                  <strong className="text-red-700">{b.errorRows}</strong>
                </p>
              </div>
            ))}
          </div>
          <label className="flex items-start gap-2 rounded-lg border border-gray-200 bg-white p-3 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={blockOnAnyError}
              onChange={(e) => setBlockOnAnyError(e.target.checked)}
              className="mt-0.5"
            />
            Bloquear toda a importação se qualquer planilha tiver erro
            (recomendado)
          </label>
          <div className="flex justify-between">
            <Button variant="secondary" onClick={() => setStep("mapear")}>
              Voltar
            </Button>
            <Button onClick={handleConfirm} loading={busy}>
              Confirmar importação completa
            </Button>
          </div>
        </div>
      )}

      {step === "resultado" && (
        <div className="space-y-4">
          {batches.map((b) => {
            const slug = ENTITY_SLUGS[b.entityType as EntityKind];
            const ok = b.status === "COMPLETED";
            return (
              <div
                key={b.entityType}
                className="rounded-xl border border-gray-200 bg-white p-4"
              >
                <div className="flex items-center gap-2">
                  {ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <XCircle className="h-4 w-4 text-red-600" />
                  )}
                  <p className="font-semibold text-gray-900">
                    {ENTITY_LABELS[b.entityType as EntityKind]}
                  </p>
                  <span className="text-xs text-gray-500">
                    {BATCH_STATUS_LABELS[
                      b.status as keyof typeof BATCH_STATUS_LABELS
                    ] ?? b.status}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gray-600">
                  Criados: {b.createdRows} · Atualizados: {b.updatedRows} ·
                  Erros: {b.errorRows}
                </p>
                <div className="mt-2 flex gap-2">
                  <a
                    href={`/api/painel/dados/${slug}/importar/${b.id}/relatorio`}
                    className="text-xs font-medium text-primary-dark hover:underline"
                  >
                    Relatório
                  </a>
                  {(b.errorRows > 0 || (b.warningRows ?? 0) > 0) && (
                    <a
                      href={`/api/painel/dados/${slug}/importar/${b.id}/relatorio-erros`}
                      className="text-xs font-medium text-primary-dark hover:underline"
                    >
                      Linhas com erro ou para revisar
                    </a>
                  )}
                </div>
              </div>
            );
          })}
          <Button onClick={reset}>Nova importação completa</Button>
        </div>
      )}

      {(step === "mapear" || step === "preview") &&
        batches.some((b) =>
          ["VALIDATING", "PROCESSING"].includes(b.status),
        ) && (
          <p className="flex items-center gap-2 text-sm text-blue-700">
            <Loader2 className="h-4 w-4 animate-spin" /> Processando…
          </p>
        )}
    </div>
  );
}
