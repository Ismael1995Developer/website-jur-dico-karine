import { beforeEach, describe, expect, it, vi } from "vitest";

/** Reabrir/reduzir/cancelar o recebimento de uma parcela passa pela regra
 * dos repasses já baixados, na mesma transação da edição. */

const agreementInstallment = vi.hoisted(() => ({
  findFirst: vi.fn(),
  update: vi.fn(),
  findUniqueOrThrow: vi.fn(),
}));
const financialEntry = vi.hoisted(() => ({ update: vi.fn() }));
const tx = vi.hoisted(() => ({ agreementInstallment, financialEntry }));
const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (client: unknown) => unknown) => cb(tx)),
);
vi.mock("@/lib/prisma", () => ({
  prisma: { agreementInstallment, financialEntry, $transaction },
}));
vi.mock("@/lib/audit", () => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/financeiro/client-case-receipt", () => ({
  CLIENT_CASE_RECEIPT_SOURCE: {
    AGREEMENT_INSTALLMENT: "AGREEMENT_INSTALLMENT",
  },
  syncClientCaseReceipt: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("./process-closure", () => ({
  closeProcessIfAgreementsSettled: vi.fn().mockResolvedValue(false),
}));
const assertInstallmentPayoutsWithinDue = vi.hoisted(() => vi.fn());
vi.mock("./partner-payout", () => ({ assertInstallmentPayoutsWithinDue }));

import { updateAgreementInstallment } from "./repository";

const PAID_AT = new Date("2026-10-01T15:00:00.000Z");

function row() {
  return {
    id: 55,
    agreementId: 1,
    financialEntryId: 900,
    installmentNumber: 1,
    baseAmount: 1000,
    adjustmentAmount: 0,
    discountAmount: 0,
    isCustomized: false,
    customNote: null,
    feeAmount: 300,
    succumbencyFeeAmount: 0,
    feeOverrideReason: null,
    createdAt: PAID_AT,
    updatedAt: PAID_AT,
    financialEntry: {
      amount: 1000,
      installmentTotal: 3,
      dueDate: PAID_AT,
      paidAt: PAID_AT,
      paidAmount: 1000,
      canceledAt: null,
      canceledById: null,
      cancelReason: null,
      canceledPaidAt: null,
      canceledPaidAmount: null,
    },
    partnerPayouts: [],
    agreement: {
      tenantId: "t1",
      clientId: 7,
      processId: 12,
      process: { processNumber: "0001", partnerLawyers: [] },
    },
  };
}

const run = (input: Record<string, unknown>) =>
  updateAgreementInstallment(1, 55, "t1", input as never, 9);

describe("updateAgreementInstallment — repasses já baixados", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    agreementInstallment.findFirst.mockResolvedValue(row());
    agreementInstallment.findUniqueOrThrow.mockResolvedValue(row());
  });

  it.each([
    ["reabrir", { paid: false }],
    [
      "reduzir o valor pago",
      { paid: true, paidAt: "2026-10-01", paidAmount: 400 },
    ],
    ["cancelar", { canceled: true, cancelReason: "erro" }],
    ["mudar o honorário", { feeAmount: 200 }],
  ])(
    "%s: revalida os repasses na transação da edição",
    async (_label, input) => {
      await run(input);
      expect(assertInstallmentPayoutsWithinDue).toHaveBeenCalledWith(
        tx,
        "t1",
        55,
      );
    },
  );

  it("repasse acima do devido: o 409 sobe e a edição não conclui", async () => {
    assertInstallmentPayoutsWithinDue.mockRejectedValueOnce(
      Object.assign(new Error("Estorne (cancele) o repasse"), { status: 409 }),
    );
    await expect(run({ paid: false })).rejects.toMatchObject({ status: 409 });
    expect(agreementInstallment.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("motivo avulso grava a coluna sem cancelar", async () => {
    await run({ cancelReason: "Texto corrigido" });
    expect(financialEntry.update).toHaveBeenCalledWith({
      where: { id: 900 },
      data: { cancelReason: "Texto corrigido" },
    });
    expect(assertInstallmentPayoutsWithinDue).not.toHaveBeenCalled();
  });

  it("paidAt null limpa a baixa e revalida o repasse", async () => {
    await run({ paidAt: null });
    expect(financialEntry.update).toHaveBeenCalledWith({
      where: { id: 900 },
      data: { paidAt: null, paidAmount: null },
    });
    expect(assertInstallmentPayoutsWithinDue).toHaveBeenCalledWith(
      tx,
      "t1",
      55,
    );
  });

  it("só observação da parcela: não passa pela regra", async () => {
    await run({ customNote: "ok" });
    expect(assertInstallmentPayoutsWithinDue).not.toHaveBeenCalled();
  });
});
