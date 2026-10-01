/**
 * Regras de consistência do Process — PURAS (sem banco), fonte única usada
 * pelo repositório (create/update/protocolo). Ficam no repositório, não no
 * Zod, porque dependem do valor EFETIVO (um PATCH parcial pode mandar só um
 * dos campos; o salvo completa a combinação).
 */

import { onlyDigits } from "./cnj";

/**
 * Status que pressupõem processo judicial efetivamente PROTOCOLADO — só
 * nestes o CNJ é obrigatório (D1). `pre_protocolo` ainda não tem número;
 * `arquivado`/`finalizado` podem encerrar um pré-processo que nunca chegou a
 * ser protocolado (desistência, acordo antes do protocolo). CNJ nunca é
 * inventado.
 */
export const CNJ_REQUIRED_STATUSES: readonly string[] = [
  "em_andamento",
  "suspenso",
];

/** Mensagem do erro, ou `null` se a combinação status × CNJ é válida. CNJ
 * informado (em qualquer status) precisa ter 20 dígitos. */
export function processNumberRuleViolation(
  status: string,
  processNumber: string | null | undefined,
): string | null {
  const digits = onlyDigits(processNumber);
  if (digits.length === 0) {
    return CNJ_REQUIRED_STATUSES.includes(status)
      ? "Informe o número do processo (CNJ) — só processos ainda não protocolados (pré-processo, arquivado ou finalizado sem protocolo) podem ficar sem número."
      : null;
  }
  return digits.length === 20 ? null : "Número CNJ deve ter 20 dígitos";
}

/**
 * Rito por ÁREA (D4). Cada área tem o próprio vocabulário — nenhum enum
 * global: uma área entra aqui quando tiver a lista validada. Área sem lista
 * não aceita rito (vazio é sempre válido).
 */
export const PROCESS_RITOS_BY_AREA: Readonly<
  Partial<Record<string, readonly string[]>>
> = {
  trabalhista: ["ORDINARIO", "SUMARISSIMO", "SUMARIO"],
};

export const RITO_LABELS: Readonly<Record<string, string>> = {
  ORDINARIO: "Ordinário",
  SUMARISSIMO: "Sumaríssimo",
  SUMARIO: "Sumário",
};

/** Ritos aceitos na área (lista vazia = área sem rito configurado). */
export function ritosForArea(area: string): readonly string[] {
  return PROCESS_RITOS_BY_AREA[area] ?? [];
}

/** Mensagem do erro, ou `null` se o rito é válido para a área. */
export function ritoRuleViolation(
  area: string,
  rito: string | null | undefined,
): string | null {
  if (rito == null || rito === "") return null;
  const allowed = ritosForArea(area);
  if (allowed.length === 0) {
    return `Rito não se aplica à área "${area}" (nenhum rito configurado para ela).`;
  }
  return allowed.includes(rito)
    ? null
    : `Rito inválido para a área "${area}": use ${allowed.join(", ")}.`;
}
