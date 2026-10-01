"use client";

/**
 * Categorias e formas de pagamento do Financeiro — as listas configuráveis
 * de Configurações (`/api/painel/config/opcoes`) quando houver; senão, as
 * listas internas (fallback p/ ambientes sem seed). Fonte única para o
 * formulário de lançamento e o de despesa recorrente.
 */

import { useEffect, useState } from "react";
import {
  CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
} from "@/lib/financeiro/labels";
import {
  DESPESA_CATEGORIES,
  PAYMENT_METHODS,
  RECEITA_CATEGORIES,
  type EntryType,
} from "@/lib/financeiro/types";

export interface FinanceOption {
  value: string;
  label: string;
}

/** A lista do banco é única para receita+despesa: filtra pelas chaves
 * válidas do tipo para não misturar categorias. */
export function buildCategoryOptions(
  type: EntryType,
  dbCategories: FinanceOption[],
): FinanceOption[] {
  const categories: readonly string[] =
    type === "despesa" ? DESPESA_CATEGORIES : RECEITA_CATEGORIES;
  const fromDb = dbCategories.filter((c) => categories.includes(c.value));
  return fromDb.length > 0
    ? fromDb
    : categories.map((c) => ({ value: c, label: CATEGORY_LABELS[c] ?? c }));
}

export function buildPaymentOptions(
  dbPayments: FinanceOption[],
): FinanceOption[] {
  return dbPayments.length > 0
    ? dbPayments
    : PAYMENT_METHODS.map((m) => ({
        value: m,
        label: PAYMENT_METHOD_LABELS[m] ?? m,
      }));
}

export function useFinanceOptions(type: EntryType) {
  const [dbCategories, setDbCategories] = useState<FinanceOption[]>([]);
  const [dbPayments, setDbPayments] = useState<FinanceOption[]>([]);
  useEffect(() => {
    fetch("/api/painel/config/opcoes?kind=financial_category&active=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.options && setDbCategories(d.options))
      .catch(() => {});
    fetch("/api/painel/config/opcoes?kind=payment_method&active=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.options && setDbPayments(d.options))
      .catch(() => {});
  }, []);
  return {
    categoryOptions: buildCategoryOptions(type, dbCategories),
    paymentOptions: buildPaymentOptions(dbPayments),
  };
}
