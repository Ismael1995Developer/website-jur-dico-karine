/**
 * Eventos aceitos pelo bundle Trabalhista v1.
 *
 * JudicialEvent (fato judicial, MANUAL hoje e API depois — o mesmo tipo e a
 * mesma transição): o payload do evento chega ao sinal como
 * `$signal.payload.data.<campo>` (ingestJudicialEvent o embrulha em `data`;
 * acima de 8 KB é omitido). DomainEvent (fato de um módulo do sistema,
 * emitido pelo dono do dado na Rodada 4): payload direto em
 * `$signal.payload.<campo>`.
 *
 * Nenhum evento carrega prazo calculado: prazo é sempre confirmado por
 * humano no módulo de Prazos.
 */

/** Tipos que o workflow APLICA (movem fase, criam tarefa ou disparam
 * subfluxo). Campos de payload esperados, quando houver:
 * - AUDIENCIA_DESIGNADA: { dataHora, tipo, local, modalidade, link }
 * - PERICIA_DESIGNADA: { tipo, dataHora, local }
 * - PERICIA_REDESIGNADA: { dataHora, local }
 * - RECURSO_PARTE_CONTRARIA: { tipo } */
export const JUDICIAL_EVENTS = [
  "SENTENCA",
  "DECISAO_RECURSAL",
  "TRANSITO_JULGADO",
  "RECURSO_PARTE_CONTRARIA",
  "HOMOLOGACAO_CALCULOS",
  "INTIMACAO_CALCULOS",
  "PAGAMENTO",
  "ATO_EXECUTIVO",
  "IMPUGNACAO_EXECUCAO",
  "ACORDO_HOMOLOGADO",
  "AUDIENCIA_DESIGNADA",
  "PERICIA_DESIGNADA",
  "PERICIA_REDESIGNADA",
  "LAUDO_JUNTADO",
] as const;
export type JudicialEventType = (typeof JUDICIAL_EVENTS)[number];

/** Tipos conhecidos que NUNCA são aplicados automaticamente: nenhuma
 * transição os aceita, então caem em NEEDS_REVIEW (triagem humana: prazo,
 * tarefa manual, encerramento). */
export const JUDICIAL_EVENTS_FOR_TRIAGE = [
  "INTIMACAO",
  "DESPACHO",
  "JUNTADA",
  "ARQUIVAMENTO",
  "OUTRO",
] as const;

/** Fatos dos módulos. Payload esperado, quando houver:
 * - ACORDO_REGISTRADO: { agreementId }
 * - AUDIENCIA_AGENDADA: { hearingId, tipo, dataHora }
 * - AUDIENCIA_REDESIGNADA: { dataHora } */
export const DOMAIN_EVENTS = [
  "ACORDO_REGISTRADO",
  "ACORDO_QUITADO",
  "ACORDO_DESCUMPRIDO",
  "AUDIENCIA_AGENDADA",
  "AUDIENCIA_REALIZADA",
  "AUDIENCIA_REDESIGNADA",
  "AUDIENCIA_CANCELADA",
  "PERICIA_REALIZADA",
  "PERICIA_DISPENSADA",
  "PERICIA_ENCERRADA",
] as const;
export type DomainEventType = (typeof DOMAIN_EVENTS)[number];
