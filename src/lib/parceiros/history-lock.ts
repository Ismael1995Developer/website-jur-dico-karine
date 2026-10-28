/**
 * Trava do histórico do vínculo com o parceiro (auditoria do Financeiro,
 * C3) — constante pura, segura no navegador.
 *
 * A participação não tem snapshot por parcela: mudar o tipo, o percentual,
 * o valor fixo ou a sucumbência de um vínculo que já tem parcelas recebidas
 * ou repasses reescreve meses já fechados. A API responde 409 com este
 * código; a tela pede o motivo e reenvia com `historyRewriteReason`.
 */
export const PARTNER_HISTORY_LOCKED = "PARTNER_HISTORY_LOCKED";
