"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Upload,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  BATCH_STATUS_LABELS,
  IMPORT_MODE_LABELS,
  IMPORT_MODES,
  ROW_STATUS_LABELS,
  type ColumnDef,
  type EmptyCellPolicy,
  type ImportMode,
  type RowStatus,
} from "@/lib/dados/types";
import { formatDateTimeBR } from "@/lib/datas";

interface UploadResult {
  batchId: number;
  headers: string[];
  suggestedMapping: Record<string, string | null>;
  columns: ColumnDef[];
  totalRowsDetected: number;
  duplicateWarning: {
    previousBatchId: number;
    importedAt: string;
    createdRows: number;
    updatedRows: number;
  } | null;
}

interface BatchDTO {
  id: number;
  status: string;
  mode: string;
  emptyCellPolicy: string;
  totalRows: number;
  validRows: number;
  createdRows: number;
  updatedRows: number;
  skippedRows: number;
  errorRows: number;
  warningRows: number;
  errorMessage: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}

interface RowDTO {
  id: number;
  rowNumber: number;
  status: RowStatus;
  matchedBy: string | null;
  errorMessage: string | null;
  fieldChanges:
    | { field: string; label: string; before: unknown; after: unknown }[]
    | null;
}

type Step = "upload" | "mapear" | "preview" | "resultado";

const ROW_STATUS_CLASS: Record<RowStatus, string> = {
  VALID: "bg-blue-50 text-blue-700",
  CREATED: "bg-emerald-50 text-emerald-700",
  UPDATED: "bg-emerald-50 text-emerald-700",
  SKIPPED_NO_CHANGE: "bg-gray-100 text-gray-500",
  SKIPPED_EXISTING: "bg-gray-100 text-gray-500",
  WARNING: "bg-amber-50 text-amber-700",
  ERROR: "bg-red-50 text-red-700",
};

const TERMINAL_IMPORT_STATUSES = [
  "COMPLETED",
  "COMPLETED_WITH_ERRORS",
  "FAILED",
  "CANCELED",
  "ROLLED_BACK",
];

async function readJson(response: Response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

export default function ImportWizard({
  entidade,
  label,
}: {
  entidade: string;
  label: string;
}) {
  const base = `/api/painel/dados/${entidade}`;
  const [step, setStep] = useState<Step>("upload");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [upload, setUpload] = useState<UploadResult | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [mode, setMode] = useState<ImportMode>("UPSERT");
  const [policy, setPolicy] = useState<EmptyCellPolicy>("IGNORE");
  const [confirmClear, setConfirmClear] = useState(false);

  const [batch, setBatch] = useState<BatchDTO | null>(null);
  const [rows, setRows] = useState<RowDTO[]>([]);
  const [rowsPage, setRowsPage] = useState(1);
  const [rowStatusFilter, setRowStatusFilter] = useState<string>("");

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);
  useEffect(() => stopPolling, [stopPolling]);

  function reset() {
    stopPolling();
    setStep("upload");
    setUpload(null);
    setMapping({});
    setMode("UPSERT");
    setPolicy("IGNORE");
    setConfirmClear(false);
    setBatch(null);
    setRows([]);
    setError(null);
  }

  /* --------------------------- Etapa 2: envio do arquivo --------------------------- */

  async function handleFile(file: File) {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${base}/importar/upload`, {
        method: "POST",
        body: form,
      });
      const data = await readJson(res);
      if (!res.ok) throw new Error(data.error || "Falha ao enviar o arquivo.");
      setUpload(data as UploadResult);
      setMapping((data as UploadResult).suggestedMapping);
      setStep("mapear");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Erro ao enviar o arquivo.",
      );
    } finally {
      setBusy(false);
    }
  }

  /* ------------------------- Etapas 3+4: mapeamento e modo ------------------------- */

  async function submitMapping() {
    if (!upload) return;
    if (policy === "CLEAR" && !confirmClear) {
      setError(
        'Marque a confirmação de "limpar campos vazios" para continuar, ou volte para "Ignorar".',
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${base}/importar/${upload.batchId}/mapear`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mapping,
          mode,
          emptyCellPolicy: policy,
          confirmClearEmptyFields: confirmClear,
        }),
      });
      const data = await readJson(res);
      if (!res.ok) throw new Error(data.error || "Falha ao validar o arquivo.");
      setBatch(data.batch as BatchDTO);
      if (data.async) {
        pollBatch(upload.batchId, ["VALIDATED", "FAILED"]);
      } else {
        await afterValidated(upload.batchId, data.batch as BatchDTO);
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Erro ao validar o arquivo.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function afterValidated(batchId: number, finalBatch: BatchDTO) {
    if (finalBatch.status === "FAILED") {
      setError(finalBatch.errorMessage || "Falha ao validar o arquivo.");
      return;
    }
    await loadRows(batchId, 1, "");
    setStep("preview");
  }

  /* --------------------------------- Polling --------------------------------- */

  function pollBatch(batchId: number, stopStatuses: string[]) {
    stopPolling();
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`${base}/importar/${batchId}`, {
          cache: "no-store",
        });
        const data = await readJson(res);
        if (!res.ok) return;
        const current = data.batch as BatchDTO;
        setBatch(current);
        if (stopStatuses.includes(current.status)) {
          stopPolling();
          if (stopStatuses.includes("VALIDATED")) {
            await afterValidated(batchId, current);
          } else {
            setStep("resultado");
          }
        }
      } catch {
        // mantém tentando no próximo tick
      }
    }, 2000);
  }

  /* ------------------------------ Etapa 5: pré-visualização ------------------------------ */

  async function loadRows(batchId: number, page: number, status: string) {
    const params = new URLSearchParams({ page: String(page) });
    if (status) params.set("status", status);
    const res = await fetch(`${base}/importar/${batchId}/linhas?${params}`, {
      cache: "no-store",
    });
    const data = await readJson(res);
    if (res.ok) {
      setRows(data.rows ?? []);
      setRowsPage(page);
    }
  }

  useEffect(() => {
    if (step === "preview" && upload) {
      loadRows(upload.batchId, rowsPage, rowStatusFilter);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowStatusFilter]);

  /* --------------------------------- Etapa 6: confirmar --------------------------------- */

  async function handleConfirm() {
    if (!upload || !batch) return;
    const willCreate = batch.validRows; // aproximação: linhas válidas na pré-visualização
    void willCreate;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${base}/importar/${upload.batchId}/confirmar`, {
        method: "POST",
      });
      const data = await readJson(res);
      if (!res.ok)
        throw new Error(data.error || "Falha ao confirmar a importação.");
      setBatch(data.batch as BatchDTO);
      if (data.async) {
        pollBatch(upload.batchId, TERMINAL_IMPORT_STATUSES);
      } else {
        setStep("resultado");
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Erro ao confirmar a importação.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelBatch() {
    if (!upload) return;
    await fetch(`${base}/importar/${upload.batchId}/cancelar`, {
      method: "POST",
    });
    stopPolling();
    const res = await fetch(`${base}/importar/${upload.batchId}`, {
      cache: "no-store",
    });
    const data = await readJson(res);
    setBatch(data.batch as BatchDTO);
    setStep("resultado");
  }

  async function handleRollback() {
    if (!upload) return;
    confirm({
      title: "Reverter importação",
      message:
        "Isso remove os registros CRIADOS por este lote (nunca desfaz atualizações), quando ainda for seguro — " +
        "registros que já ganharam vínculos depois não são removidos. Deseja continuar?",
      variant: "danger",
      confirmText: "Reverter",
      onConfirm: async () => {
        const res = await fetch(`${base}/importar/${upload.batchId}/reverter`, {
          method: "POST",
        });
        const data = await readJson(res);
        if (res.ok) {
          const statusRes = await fetch(`${base}/importar/${upload.batchId}`, {
            cache: "no-store",
          });
          const statusData = await readJson(statusRes);
          setBatch(statusData.batch as BatchDTO);
          setError(null);
          alert(
            `Reversão concluída: ${data.results.filter((r: { status: string }) => r.status === "REVERTED").length} de ${data.results.length} linha(s) revertida(s).`,
          );
        } else {
          setError(data.error || "Falha ao reverter.");
        }
      },
    });
  }

  const columns = upload?.columns ?? [];

  return (
    <div className="space-y-6">
      <StepIndicator step={step} />

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {step === "upload" && (
        <UploadStep
          label={label}
          busy={busy}
          onFile={handleFile}
          templateUrl={`${base}/modelo`}
        />
      )}

      {step === "mapear" && upload && (
        <MappingStep
          upload={upload}
          mapping={mapping}
          setMapping={setMapping}
          mode={mode}
          setMode={setMode}
          policy={policy}
          setPolicy={setPolicy}
          confirmClear={confirmClear}
          setConfirmClear={setConfirmClear}
          busy={busy}
          onSubmit={submitMapping}
          onBack={reset}
        />
      )}

      {(step === "mapear" || step === "preview") &&
        batch &&
        !["VALIDATED", "PENDING"].includes(batch.status) && (
          <ProcessingBanner batch={batch} onCancel={handleCancelBatch} />
        )}

      {step === "preview" && batch && (
        <PreviewStep
          batch={batch}
          rows={rows}
          columns={columns}
          statusFilter={rowStatusFilter}
          onStatusFilter={setRowStatusFilter}
          onPageChange={(p) =>
            upload && loadRows(upload.batchId, p, rowStatusFilter)
          }
          page={rowsPage}
          mode={mode}
          busy={busy}
          onConfirm={handleConfirm}
          onBack={() => setStep("mapear")}
        />
      )}

      {step === "resultado" && batch && (
        <ResultStep
          batch={batch}
          entidade={entidade}
          onReset={reset}
          onRollback={handleRollback}
        />
      )}

      {ConfirmDialog}
    </div>
  );
}

/* ================================ Subcomponentes ================================ */

function StepIndicator({ step }: { step: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: "upload", label: "Arquivo" },
    { key: "mapear", label: "Mapeamento e modo" },
    { key: "preview", label: "Pré-visualização" },
    { key: "resultado", label: "Resultado" },
  ];
  const currentIndex = steps.findIndex((s) => s.key === step);
  return (
    <ol className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
      {steps.map((s, index) => (
        <li key={s.key} className="flex items-center gap-2">
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
              index < currentIndex
                ? "bg-emerald-600 text-white"
                : index === currentIndex
                  ? "bg-primary text-white"
                  : "bg-gray-100 text-gray-400"
            }`}
          >
            {index + 1}
          </span>
          <span
            className={`text-sm ${index === currentIndex ? "font-semibold text-gray-900" : "text-gray-500"}`}
          >
            {s.label}
          </span>
        </li>
      ))}
    </ol>
  );
}

function UploadStep({
  label,
  busy,
  onFile,
  templateUrl,
}: {
  label: string;
  busy: boolean;
  onFile: (file: File) => void;
  templateUrl: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6">
      <p className="text-sm text-gray-600">
        Envie um arquivo <strong>.xlsx</strong> de {label.toLowerCase()}. Use o
        modelo oficial para que o mapeamento das colunas seja automático.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="outline" asChild>
          <a href={templateUrl}>
            <Download className="h-4 w-4" /> Baixar modelo Excel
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
            if (file) onFile(file);
            event.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

function MappingStep({
  upload,
  mapping,
  setMapping,
  mode,
  setMode,
  policy,
  setPolicy,
  confirmClear,
  setConfirmClear,
  busy,
  onSubmit,
  onBack,
}: {
  upload: UploadResult;
  mapping: Record<string, string | null>;
  setMapping: (m: Record<string, string | null>) => void;
  mode: ImportMode;
  setMode: (m: ImportMode) => void;
  policy: EmptyCellPolicy;
  setPolicy: (p: EmptyCellPolicy) => void;
  confirmClear: boolean;
  setConfirmClear: (v: boolean) => void;
  busy: boolean;
  onSubmit: () => void;
  onBack: () => void;
}) {
  const availableColumns = upload.columns.filter((c) => !c.readOnly);
  return (
    <div className="space-y-5">
      {upload.duplicateWarning && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Este mesmo arquivo já foi importado em{" "}
          {formatDateTimeBR(upload.duplicateWarning.importedAt)} (
          {upload.duplicateWarning.createdRows} criados,{" "}
          {upload.duplicateWarning.updatedRows} atualizados). Você pode
          continuar — registros já existentes não serão duplicados.
        </div>
      )}

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-gray-900">
          Mapeamento de colunas
        </h3>
        <p className="mt-1 text-xs text-gray-500">
          {upload.totalRowsDetected} linha(s) detectada(s). Colunas do modelo
          oficial já vêm mapeadas automaticamente.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {upload.headers.map((header) => (
            <label
              key={header}
              className="flex flex-col gap-1 text-xs text-gray-600"
            >
              <span className="font-medium text-gray-700">{header}</span>
              <Select
                compact
                value={mapping[header] ?? ""}
                onChange={(event) =>
                  setMapping({
                    ...mapping,
                    [header]: event.target.value || null,
                  })
                }
                placeholder="Não importar esta coluna"
                options={availableColumns.map((c) => ({
                  value: c.key,
                  label: c.header,
                }))}
              />
            </label>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-gray-900">
          Modo de importação
        </h3>
        <div className="mt-2 space-y-2">
          {IMPORT_MODES.map((m) => (
            <label
              key={m}
              className="flex items-start gap-2 text-sm text-gray-700"
            >
              <input
                type="radio"
                name="mode"
                checked={mode === m}
                onChange={() => setMode(m)}
                className="mt-0.5"
              />
              {IMPORT_MODE_LABELS[m]}
            </label>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-gray-900">Células vazias</h3>
        <div className="mt-2 space-y-2 text-sm text-gray-700">
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name="policy"
              checked={policy === "IGNORE"}
              onChange={() => setPolicy("IGNORE")}
              className="mt-0.5"
            />
            Ignorar — campos vazios na planilha não alteram os dados atuais
            (padrão)
          </label>
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name="policy"
              checked={policy === "CLEAR"}
              onChange={() => setPolicy("CLEAR")}
              className="mt-0.5"
            />
            Limpar — campos vazios removem o conteúdo existente (campos
            obrigatórios nunca são apagados)
          </label>
        </div>
        {policy === "CLEAR" && (
          <label className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <input
              type="checkbox"
              checked={confirmClear}
              onChange={(event) => setConfirmClear(event.target.checked)}
              className="mt-0.5"
            />
            Entendo que células vazias vão apagar dados existentes nos registros
            atualizados.
          </label>
        )}
      </div>

      <div className="flex justify-between">
        <Button variant="secondary" onClick={onBack}>
          Cancelar
        </Button>
        <Button onClick={onSubmit} loading={busy}>
          Validar arquivo
        </Button>
      </div>
    </div>
  );
}

function ProcessingBanner({
  batch,
  onCancel,
}: {
  batch: BatchDTO;
  onCancel: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
      <span className="flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        {BATCH_STATUS_LABELS[
          batch.status as keyof typeof BATCH_STATUS_LABELS
        ] ?? batch.status}
        {batch.totalRows > 0 &&
          ` — ${batch.createdRows + batch.updatedRows + batch.skippedRows + batch.errorRows} de ${batch.totalRows} linhas`}
      </span>
      <Button variant="ghost" size="sm" onClick={onCancel}>
        Cancelar
      </Button>
    </div>
  );
}

function PreviewStep({
  batch,
  rows,
  columns,
  statusFilter,
  onStatusFilter,
  onPageChange,
  page,
  mode,
  busy,
  onConfirm,
  onBack,
}: {
  batch: BatchDTO;
  rows: RowDTO[];
  columns: ColumnDef[];
  statusFilter: string;
  onStatusFilter: (v: string) => void;
  onPageChange: (page: number) => void;
  page: number;
  mode: ImportMode;
  busy: boolean;
  onConfirm: () => void;
  onBack: () => void;
}) {
  void columns;
  const noChange =
    batch.totalRows - batch.validRows - batch.errorRows - batch.warningRows;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <StatCard label="Total" value={batch.totalRows} />
        <StatCard
          label="Válidas"
          value={batch.validRows}
          tone="text-emerald-700"
        />
        <StatCard label="Sem alteração" value={Math.max(noChange, 0)} />
        <StatCard
          label="Avisos"
          value={batch.warningRows}
          tone="text-amber-700"
        />
        <StatCard
          label="Com erro"
          value={batch.errorRows}
          tone="text-red-700"
        />
      </div>

      <p className="text-sm text-gray-700">
        {mode === "VALIDATE_ONLY"
          ? "Modo de validação — nada será gravado. Confira as linhas abaixo."
          : `Serão cadastrados/atualizados os registros válidos. Confira o detalhamento por linha antes de confirmar.`}
      </p>

      <div className="flex items-center gap-2">
        <Select
          compact
          value={statusFilter}
          onChange={(event) => onStatusFilter(event.target.value)}
          placeholder="Todos os status"
          options={Object.entries(ROW_STATUS_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-3 py-2">Linha</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Detalhe</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="px-3 py-2 text-gray-500">{row.rowNumber}</td>
                <td className="px-3 py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${ROW_STATUS_CLASS[row.status]}`}
                  >
                    {ROW_STATUS_LABELS[row.status]}
                  </span>
                </td>
                <td className="px-3 py-2 text-gray-600">
                  {row.errorMessage ||
                    (row.fieldChanges && row.fieldChanges.length > 0
                      ? row.fieldChanges
                          .map(
                            (f) =>
                              `${f.label}: "${String(f.before ?? "—")}" → "${String(f.after ?? "—")}"`,
                          )
                          .join("; ")
                      : "—")}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-6 text-center text-gray-400">
                  Nenhuma linha nesse filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
        >
          Anterior
        </Button>
        <span className="text-xs text-gray-500">Página {page}</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={rows.length < 50}
        >
          Próxima
        </Button>
      </div>

      <div className="flex justify-between">
        <Button variant="secondary" onClick={onBack}>
          Voltar ao mapeamento
        </Button>
        {mode !== "VALIDATE_ONLY" && (
          <Button
            onClick={onConfirm}
            loading={busy}
            disabled={batch.status !== "VALIDATED"}
          >
            Serão cadastrados {batch.validRows} registro(s) válido(s) —
            Confirmar importação
          </Button>
        )}
      </div>
    </div>
  );
}

function ResultStep({
  batch,
  entidade,
  onReset,
  onRollback,
}: {
  batch: BatchDTO;
  entidade: string;
  onReset: () => void;
  onRollback: () => void;
}) {
  const ok = batch.status === "COMPLETED";
  const withErrors = batch.status === "COMPLETED_WITH_ERRORS";
  const canRollback = (ok || withErrors) && batch.createdRows > 0;
  return (
    <div className="space-y-4">
      <div
        className={`flex items-start gap-3 rounded-xl border p-4 ${
          ok
            ? "border-emerald-200 bg-emerald-50"
            : withErrors
              ? "border-amber-200 bg-amber-50"
              : "border-red-200 bg-red-50"
        }`}
      >
        {ok ? (
          <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-700" />
        ) : (
          <XCircle className="mt-0.5 h-5 w-5 text-red-700" />
        )}
        <div>
          <p className="font-semibold text-gray-900">
            {BATCH_STATUS_LABELS[
              batch.status as keyof typeof BATCH_STATUS_LABELS
            ] ?? batch.status}
          </p>
          {batch.errorMessage && (
            <p className="mt-1 text-sm text-gray-700">{batch.errorMessage}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="Criados"
          value={batch.createdRows}
          tone="text-emerald-700"
        />
        <StatCard
          label="Atualizados"
          value={batch.updatedRows}
          tone="text-emerald-700"
        />
        <StatCard label="Ignorados" value={batch.skippedRows} />
        <StatCard
          label="Com erro"
          value={batch.errorRows}
          tone="text-red-700"
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <Button variant="outline" asChild>
          <a
            href={`/api/painel/dados/${entidade}/importar/${batch.id}/relatorio`}
          >
            <Download className="h-4 w-4" /> Baixar relatório
          </a>
        </Button>
        {(batch.errorRows > 0 || batch.warningRows > 0) && (
          <Button variant="outline" asChild>
            <a
              href={`/api/painel/dados/${entidade}/importar/${batch.id}/relatorio-erros`}
            >
              <FileSpreadsheet className="h-4 w-4" /> Baixar linhas com erro ou
              para revisar
            </a>
          </Button>
        )}
        {canRollback && (
          <Button variant="danger" onClick={onRollback}>
            <RotateCcw className="h-4 w-4" /> Reverter importação
          </Button>
        )}
        <Button onClick={onReset}>Nova importação</Button>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: string;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
        {label}
      </p>
      <p className={`text-xl font-bold ${tone ?? "text-gray-900"}`}>{value}</p>
    </div>
  );
}
