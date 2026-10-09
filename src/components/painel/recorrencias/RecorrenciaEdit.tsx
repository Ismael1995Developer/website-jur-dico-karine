"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { getRecurrence } from "@/lib/financeiro/recurrence/api-client";
import type { RecurrenceDetailDTO } from "@/lib/financeiro/recurrence/types";
import RecorrenciaForm from "./RecorrenciaForm";

/** Carrega a regra e abre o formulário de edição. */
export default function RecorrenciaEdit({
  recurrenceId,
  fromPeriod,
}: {
  recurrenceId: number;
  /** "MM-AAAA": abre já em "esta e as próximas" a partir deste mês. */
  fromPeriod?: string;
}) {
  const [recurrence, setRecurrence] = useState<RecurrenceDetailDTO | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getRecurrence(recurrenceId).then((result) => {
      if (!active) return;
      if (result.ok) setRecurrence(result.data.recurrence);
      else setError(result.message);
    });
    return () => {
      active = false;
    };
  }, [recurrenceId]);

  if (error) {
    return (
      <div className="py-20 text-center">
        <p role="alert" className="text-gray-600">
          {error}
        </p>
        <Link
          href="/painel/financeiro/recorrencias"
          className="text-sm text-primary-dark hover:underline"
        >
          Voltar para despesas recorrentes
        </Link>
      </div>
    );
  }
  if (!recurrence) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center justify-center gap-2 py-20 text-gray-500"
      >
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> Carregando
        despesa recorrente…
      </div>
    );
  }
  return (
    <RecorrenciaForm
      mode="edit"
      recurrence={recurrence}
      initialFromPeriod={fromPeriod}
    />
  );
}
