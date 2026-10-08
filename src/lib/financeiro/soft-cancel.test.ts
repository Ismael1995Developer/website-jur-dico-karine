import { describe, expect, it } from "vitest";
import {
  cancelAuditSnapshot,
  reopenPatch,
  softCancelPatch,
  type CancelableEntry,
} from "./soft-cancel";

/** Item 7 — cancelar preserva o pagamento (colunas canceledPaid*) e quem
 * cancelou; reabrir restaura a baixa. */

const NOW = new Date("2026-10-08T15:00:00.000Z");
const PAID_AT = new Date("2026-09-20T15:00:00.000Z");

const paidEntry: CancelableEntry = {
  amount: 1000,
  paidAt: PAID_AT,
  paidAmount: 700,
  canceledAt: null,
  canceledPaidAt: null,
  canceledPaidAmount: null,
};

describe("cancelamento lógico (item 7)", () => {
  it("cancelar lançamento pago move a baixa para canceledPaid* e registra o autor", () => {
    expect(softCancelPatch(paidEntry, "Acordo desfeito", 9, NOW)).toEqual({
      canceledAt: NOW,
      cancelReason: "Acordo desfeito",
      canceledById: 9,
      canceledPaidAt: PAID_AT,
      canceledPaidAmount: 700,
      paidAt: null,
      paidAmount: null,
    });
  });

  it("baixa legada sem valor preserva o valor do lançamento", () => {
    const patch = softCancelPatch(
      { ...paidEntry, paidAmount: null },
      "x",
      9,
      NOW,
    );
    expect(patch.canceledPaidAmount).toBe(1000);
  });

  it("lançamento em aberto cancela sem inventar pagamento", () => {
    const patch = softCancelPatch(
      { ...paidEntry, paidAt: null, paidAmount: null },
      "x",
      9,
      NOW,
    );
    expect(patch.canceledPaidAt).toBeNull();
    expect(patch.canceledPaidAmount).toBeNull();
  });

  it("cancelar de novo só troca o motivo — nunca apaga a baixa preservada", () => {
    const alreadyCanceled: CancelableEntry = {
      ...paidEntry,
      paidAt: null,
      paidAmount: null,
      canceledAt: NOW,
      canceledPaidAt: PAID_AT,
      canceledPaidAmount: 700,
    };
    expect(softCancelPatch(alreadyCanceled, "novo motivo", 3, NOW)).toEqual({
      cancelReason: "novo motivo",
    });
  });

  it("reabrir restaura a baixa original", () => {
    const canceled: CancelableEntry = {
      ...paidEntry,
      paidAt: null,
      paidAmount: null,
      canceledAt: NOW,
      canceledPaidAt: PAID_AT,
      canceledPaidAmount: 700,
    };
    expect(reopenPatch(canceled)).toEqual({
      canceledAt: null,
      cancelReason: null,
      canceledById: null,
      canceledPaidAt: null,
      canceledPaidAmount: null,
      paidAt: PAID_AT,
      paidAmount: 700,
    });
  });

  it("reabrir lançamento que não tinha baixa não cria pagamento", () => {
    const patch = reopenPatch({
      ...paidEntry,
      paidAt: null,
      paidAmount: null,
      canceledAt: NOW,
    });
    expect(patch).not.toHaveProperty("paidAt");
    expect(patch).not.toHaveProperty("paidAmount");
  });

  it("snapshot de auditoria guarda a baixa anterior", () => {
    expect(cancelAuditSnapshot(paidEntry)).toEqual({
      paidAt: PAID_AT.toISOString(),
      paidAmount: 700,
      canceledAt: null,
    });
  });
});
