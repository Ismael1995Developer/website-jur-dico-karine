"use client";

import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useState,
} from "react";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Search, X } from "lucide-react";
import { createProcessSchema } from "@/lib/processos/validation";
import { maskCnj } from "@/lib/processos/cnj";
import { useSystemOptions } from "@/hooks/useSystemOptions";
import AdversePartyPicker, { type AdversePartyRef } from "./AdversePartyPicker";
import TagPicker from "./TagPicker";
import type { TagRefDTO } from "@/lib/tags/types";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { parseMoneyInput } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  AREA_LABELS,
  PROCESS_STATUS_LABELS,
  PRIORITY_LABELS,
} from "@/lib/processos/labels";
import {
  PROCESS_AREAS,
  PROCESS_STATUSES,
  PROCESS_PRIORITIES,
  type ProcessArea,
  type ProcessStatus,
  type ProcessPriority,
} from "@/lib/processos/types";
import { BRAZILIAN_STATES, getCitiesByState } from "@/data/br-locations";

interface FormValues {
  processNumber: string;
  internalNumber: string;
  area: ProcessArea;
  court: string;
  state: string;
  district: string;
  status: ProcessStatus;
  priority: ProcessPriority;
  claimValue: string;
  opposingParty: string;
  responsibleLawyerId: string;
  description: string;
  notes: string;
}

const EMPTY: FormValues = {
  processNumber: "",
  internalNumber: "",
  area: "civil",
  court: "",
  state: "",
  district: "",
  status: "em_andamento",
  priority: "normal",
  claimValue: "",
  opposingParty: "",
  responsibleLawyerId: "",
  description: "",
  notes: "",
};

interface Lawyer {
  id: number;
  name: string;
}
interface ClientOption {
  id: number;
  name: string;
}

const inputClass =
  "w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

export default function ProcessoForm({
  processId,
  initialClientId,
  fromPublicationId,
}: {
  processId?: number;
  initialClientId?: number;
  /** Publicação do SIJ que originou o cadastro: pré-preenche e, ao salvar,
   * vincula a publicação ao processo criado. */
  fromPublicationId?: number;
}) {
  const router = useRouter();
  const isEdit = processId != null;

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    setError,
    clearErrors,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ defaultValues: EMPTY });
  const claimValueText = watch("claimValue");
  const stateValue = watch("state");
  const cityOptions = getCitiesByState(stateValue);

  // Áreas configuráveis (Configurações) com fallback nas internas.
  const areaOptions = useSystemOptions(
    "area",
    PROCESS_AREAS.map((a) => ({ value: a, label: AREA_LABELS[a] ?? a })),
  );

  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [lawyers, setLawyers] = useState<Lawyer[]>([]);

  // Cliente (combobox)
  const [clientId, setClientId] = useState<number | null>(null);
  const [clientName, setClientName] = useState("");
  const [parties, setParties] = useState<AdversePartyRef[]>([]);
  const [tags, setTags] = useState<TagRefDTO[]>([]);
  const [clientQuery, setClientQuery] = useState("");
  const [clientResults, setClientResults] = useState<ClientOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  // Carrega advogados (responsável)
  useEffect(() => {
    fetch("/api/painel/advogados")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setLawyers(d.users))
      .catch(() => {});
  }, []);

  // Edição: carrega o processo
  useEffect(() => {
    if (!isEdit) {
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/painel/processos/${processId}`);
        if (res.ok && active) {
          const { process } = await res.json();
          reset({
            processNumber: maskCnj(process.processNumber),
            internalNumber: process.internalNumber ?? "",
            area: process.area,
            court: process.court ?? "",
            state: process.state ?? "",
            district: process.district ?? "",
            status: process.status,
            priority: process.priority,
            claimValue:
              process.claimValue != null ? String(process.claimValue) : "",
            opposingParty: process.opposingParty ?? "",
            responsibleLawyerId:
              process.responsibleLawyerId != null
                ? String(process.responsibleLawyerId)
                : "",
            description: process.description ?? "",
            notes: process.notes ?? "",
          });
          setClientId(process.clientId);
          setClientName(process.clientName ?? `Cliente #${process.clientId}`);
          setParties(process.adverseParties ?? []);
          setTags(process.tags ?? []);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [processId, isEdit, reset]);

  // Pré-preenchimento a partir de uma publicação do SIJ (só campos que a
  // publicação traz; a pessoa confere tudo e escolhe o cliente).
  const [publicationLabel, setPublicationLabel] = useState<string | null>(null);
  useEffect(() => {
    if (isEdit || !fromPublicationId) return;
    fetch(`/api/painel/publicacoes/${fromPublicationId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const prefill = d?.publication?.prefill;
        if (!prefill) return;
        setValue("processNumber", maskCnj(prefill.processNumber));
        if (prefill.area) setValue("area", prefill.area);
        if (prefill.state) setValue("state", prefill.state);
        if (prefill.court) setValue("court", prefill.court);
        if (prefill.description) setValue("description", prefill.description);
        setPublicationLabel(
          [d.publication.tribunal, d.publication.categoryLabel]
            .filter(Boolean)
            .join(" · "),
        );
      })
      .catch(() => {});
  }, [fromPublicationId, isEdit, setValue]);

  // Pré-vínculo de cliente (novo processo a partir da ficha do cliente)
  useEffect(() => {
    if (isEdit || !initialClientId) return;
    fetch(`/api/painel/clientes/${initialClientId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.client) {
          setClientId(d.client.id);
          setClientName(d.client.name);
        }
      })
      .catch(() => {});
  }, [initialClientId, isEdit]);

  // Busca de clientes (combobox)
  useEffect(() => {
    if (clientId) return; // já selecionado
    const term = clientQuery.trim();
    if (!term) {
      setClientResults([]);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/painel/clientes?status=active&q=${encodeURIComponent(term)}`,
        );
        if (res.ok) {
          const d = await res.json();
          setClientResults(
            d.clients.map((c: { id: number; name: string }) => ({
              id: c.id,
              name: c.name,
            })),
          );
        }
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [clientQuery, clientId]);

  const selectClient = (c: ClientOption) => {
    setClientId(c.id);
    setClientName(c.name);
    setClientQuery("");
    setClientResults([]);
    setClientError(null);
  };

  const clearClient = () => {
    setClientId(null);
    setClientName("");
  };

  const onSubmit = async (values: FormValues) => {
    clearErrors();
    setSubmitError(null);
    setClientError(null);

    if (!clientId) {
      setClientError("Selecione o cliente do processo.");
      return;
    }

    const parsed = createProcessSchema.safeParse({
      ...values,
      clientId,
      adversePartyIds: parties.map((p) => p.id),
      tagIds: tags.map((t) => t.id),
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && key in EMPTY) {
          setError(key as keyof FormValues, { message: issue.message });
        }
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        isEdit ? `/api/painel/processos/${processId}` : "/api/painel/processos",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "Não foi possível salvar o processo.");
        return;
      }
      if (!isEdit && fromPublicationId) {
        // Vincula a publicação de origem; falha aqui não desfaz o processo
        // (a publicação continua na caixa para vincular à mão).
        await fetch(`/api/painel/publicacoes/${fromPublicationId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "link", processId: data.process.id }),
        }).catch(() => {});
      }
      router.push(`/painel/processos/${data.process.id}`);
      router.refresh();
    } catch {
      setSubmitError("Erro de rede ao salvar o processo.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-gray-400 py-20 justify-center">
        <Loader2 className="w-5 h-5 animate-spin" /> Carregando processo…
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {isEdit ? "Editar processo" : "Novo processo"}
          </h1>
          <p className="text-sm text-gray-500">
            Dados do processo e vínculo com o cliente.
          </p>
          {publicationLabel && (
            <p className="mt-2 rounded-lg border border-sky-100 bg-sky-50 px-3 py-2 text-xs text-sky-900">
              Preenchido a partir da publicação ({publicationLabel}). Confira os
              dados e escolha o cliente — ao salvar, a publicação fica vinculada
              a este processo.
            </p>
          )}
        </div>
        <Link
          href={isEdit ? `/painel/processos/${processId}` : "/painel/processos"}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          Cancelar
        </Link>
      </div>

      <section className="bg-white rounded-xl border border-gray-200 p-4 space-y-4">
        <h2 className="text-sm font-semibold text-gray-900">Cliente</h2>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Cliente
          </label>
          {clientId ? (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-gray-50">
              <span className="text-sm text-gray-800">{clientName}</span>
              <button
                type="button"
                onClick={clearClient}
                className="text-gray-400 hover:text-gray-700"
                title="Trocar cliente"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={clientQuery}
                onChange={(e) => setClientQuery(e.target.value)}
                placeholder="Buscar cliente por nome, e-mail ou CPF/CNPJ…"
                className={`${inputClass} pl-9`}
              />
              {(clientResults.length > 0 || searching) && (
                <ul className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-56 overflow-auto">
                  {searching && (
                    <li className="px-3 py-2 text-sm text-gray-400">
                      Buscando…
                    </li>
                  )}
                  {clientResults.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => selectClient(c)}
                        className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                      >
                        {c.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {clientError && (
            <p className="text-xs text-red-600 mt-1">{clientError}</p>
          )}
        </div>
      </section>

      <section className="bg-white rounded-xl border border-gray-200 p-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 text-sm font-semibold text-gray-900">
          Identificação
        </h2>
        <Field
          label="Número do processo (CNJ)"
          error={errors.processNumber?.message}
        >
          <input
            {...register("processNumber")}
            onChange={(e) => setValue("processNumber", maskCnj(e.target.value))}
            inputMode="numeric"
            className={inputClass}
            placeholder="0000000-00.0000.0.00.0000"
          />
        </Field>
        <Field label="Número interno" error={errors.internalNumber?.message}>
          <input {...register("internalNumber")} className={inputClass} />
        </Field>

        <Field label="Área" error={errors.area?.message}>
          <Select {...register("area")} placeholder="">
            {areaOptions.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Advogado responsável"
          error={errors.responsibleLawyerId?.message}
        >
          <Select {...register("responsibleLawyerId")} placeholder="—">
            {lawyers.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </Select>
        </Field>
      </section>

      <section className="bg-white rounded-xl border border-gray-200 p-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 text-sm font-semibold text-gray-900">
          Localização
        </h2>
        <Field full label="Vara / Tribunal" error={errors.court?.message}>
          <input {...register("court")} className={inputClass} />
        </Field>

        <Field label="Estado (UF)" error={errors.state?.message}>
          <Select
            {...register("state")}
            placeholder="Selecione o estado"
            onChange={(e) => {
              setValue("state", e.target.value);
              setValue("district", "");
            }}
          >
            {BRAZILIAN_STATES.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Comarca" error={errors.district?.message}>
          <input
            {...register("district")}
            list="processo-comarca-opcoes"
            disabled={!stateValue}
            placeholder={
              stateValue ? "Buscar comarca…" : "Selecione o estado primeiro"
            }
            className={cn(
              inputClass,
              "disabled:bg-gray-50 disabled:text-gray-400",
            )}
          />
          <datalist id="processo-comarca-opcoes">
            {cityOptions.map((c) => (
              <option key={c.name} value={c.name} />
            ))}
          </datalist>
        </Field>
      </section>

      <section className="bg-white rounded-xl border border-gray-200 p-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 text-sm font-semibold text-gray-900">
          Valores e classificação
        </h2>
        <Field label="Valor da causa" error={errors.claimValue?.message}>
          <CurrencyInput
            value={claimValueText ? parseMoneyInput(claimValueText) : 0}
            onChange={(value) =>
              setValue("claimValue", value ? String(value) : "")
            }
          />
        </Field>
        <Field label="Partes contrárias (réus)">
          <AdversePartyPicker value={parties} onChange={setParties} />
        </Field>
        <Field label="Tags">
          <TagPicker value={tags} onChange={setTags} />
        </Field>

        <Field label="Prioridade" error={errors.priority?.message}>
          <Select {...register("priority")} placeholder="">
            {PROCESS_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </Select>
        </Field>
        {isEdit && (
          <Field label="Status" error={errors.status?.message}>
            <Select {...register("status")} placeholder="">
              {PROCESS_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PROCESS_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </section>

      <section className="bg-white rounded-xl border border-gray-200 p-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 text-sm font-semibold text-gray-900">
          Detalhes
        </h2>
        <Field
          full
          label="Descrição / objeto"
          error={errors.description?.message}
        >
          <textarea
            {...register("description")}
            rows={3}
            className={inputClass}
          />
        </Field>
        <Field full label="Observações internas" error={errors.notes?.message}>
          <textarea {...register("notes")} rows={3} className={inputClass} />
        </Field>
      </section>

      {submitError && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
          {submitError}
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit" loading={submitting}>
          {isEdit ? "Salvar alterações" : "Cadastrar processo"}
        </Button>
        <Link
          href={isEdit ? `/painel/processos/${processId}` : "/painel/processos"}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}

function Field({
  label,
  error,
  children,
  full,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  const inputId = useId();
  const child = isValidElement<{ id?: string }>(children)
    ? cloneElement(children, { id: children.props.id ?? inputId })
    : children;
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-gray-700 mb-1"
      >
        {label}
      </label>
      {child}
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}
