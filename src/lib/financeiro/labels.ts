/**
 * Rótulos (PT-BR) e classes de cor para a UI do módulo Financeiro.
 */

import type { EntryStatus } from "./entry-status";

export const ENTRY_TYPE_LABELS: Record<string, string> = {
  receita: "Receita",
  despesa: "Despesa",
};

export const CATEGORY_LABELS: Record<string, string> = {
  // Receita
  honorarios_contratuais: "Honorários contratuais",
  honorarios_sucumbenciais: "Honorários sucumbenciais",
  honorarios_exito: "Honorários de êxito",
  consulta: "Consulta",
  cobranca: "Cobrança",
  acordo: "Acordo",
  // Despesa
  pro_labore: "Pró-labore",
  salarios: "Folha / Salários",
  prestadores: "Prestadores",
  aluguel: "Aluguel",
  condominio: "Condomínio",
  energia: "Energia",
  internet_telefonia: "Internet / Telefonia",
  softwares_sistemas: "Softwares e Sistemas",
  contabilidade: "Contabilidade",
  impostos: "Impostos / Tributos",
  marketing_publicidade: "Marketing / Publicidade",
  tarifas_bancarias: "Tarifas Bancárias",
  materiais: "Materiais de Escritório",
  deslocamento: "Deslocamento",
  custas_processuais: "Custas processuais",
  correspondentes: "Correspondentes",
  reembolsos: "Reembolsos",
  // Legado (dados existentes com chave antiga — mantém rótulo legível)
  despesas_operacionais: "Despesas operacionais",
  // Comum
  outros: "Outros",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  pix: "PIX",
  transferencia: "Transferência",
  dinheiro: "Dinheiro",
  boleto: "Boleto",
  cartao: "Cartão",
  cheque: "Cheque",
};

export const ENTRY_STATUS_META: Record<
  EntryStatus,
  { label: string; badge: string }
> = {
  pago: { label: "Pago", badge: "bg-emerald-100 text-emerald-700" },
  parcial: { label: "Parcial", badge: "bg-sky-100 text-sky-800" },
  vencido: { label: "Vencido", badge: "bg-red-100 text-red-700" },
  pendente: { label: "Pendente", badge: "bg-amber-100 text-amber-700" },
  cancelado: { label: "Cancelado", badge: "bg-gray-100 text-gray-600" },
};

/** Formata um número como moeda BRL. */
export function formatBRL(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
