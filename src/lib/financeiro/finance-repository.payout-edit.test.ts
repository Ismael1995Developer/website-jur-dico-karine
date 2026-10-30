import { beforeEach, describe, expect, it, vi } from "vitest";

/** Edição de repasse pelo Financeiro revalida contra a parte devida ao
 * parceiro na parcela (mesma regra da criação). */

const financialEntry = vi.hoisted(() => ({
  findFirst: vi.fn(),
  update: vi.fn(),
  fields: { amount: "FinancialEntry.amount" },
}));
const client = vi.hoisted(() => ({ findFirst: vi.fn() }));
const tx = vi.hoisted(() => ({ financialEntry }));
const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (client: unknown) => unknown) => cb(tx)),
);
vi.mock("@/lib/prisma", () => ({
  prisma: { financialEntry, client, $transaction },
}));
vi.mock("@/lib/audit", () => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));
const assertPayoutEditWithinDue = vi.hoisted(() => vi.fn());
const assertInstallmentPayoutsWithinDue = vi.hoisted(() => vi.fn());
vi.mock("@/lib/acordos/partner-payout", () => ({
  assertPayoutEditWithinDue,
  assertInstallmentPayoutsWithinDue,
}));
vi.mock("./client-case-receipt", () => ({
  CLIENT_CASE_RECEIPT_SOURCE: {
    AGREEMENT_INSTALLMENT: "AGREEMENT_INSTALLMENT",
  },
  syncClientCaseReceipt: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/acordos/process-closure", () => ({
  closeProcessIfAgreementsSettled: vi.fn().mockResolvedValue(false),
}));

import { updateEntry } from "./finance-repository";

const TENANT = "karine";
const PAID_AT = new Date("2026-10-05T15:00:00.000Z");

function payoutEntry(overrides: Record<string, unknown> = {}) {
  return {
    id: 900,
    tenantId: TENANT,
    type: "despesa",
    description: "Repasse — Juliano",
    amount: 600,
    paidAmount: 600,
    dueDate: PAID_AT,
    paidAt: PAID_AT,
    canceledAt: null,
    canceledPaidAt: null,
    canceledPaidAmount: null,
    createdAt: PAID_AT,
    updatedAt: PAID_AT,
    clientId: 7,
    processId: null,
    partnerLawyerId: 4,
    partnerPayoutInstallmentId: 50,
    agreementInstallment: null,
    client: null,
    process: null,
    ...overrides,
  };
}

describe("updateEntry — repasse a parceiro", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    client.findFirst.mockResolvedValue({ id: 7 });
    financialEntry.findFirst.mockResolvedValue(payoutEntry());
  });

  it("alterar o valor revalida, na transação, com o registro já gravado", async () => {
    const updated = payoutEntry({ amount: 700, paidAmount: 700 });
    financialEntry.update.mockResolvedValue(updated);

    await updateEntry(900, TENANT, { amount: 700 } as never, 1);

    expect(assertPayoutEditWithinDue).toHaveBeenCalledWith(
      tx,
      TENANT,
      expect.objectContaining({
        id: 900,
        partnerPayoutInstallmentId: 50,
        partnerLawyerId: 4,
        amount: 700,
      }),
    );
  });

  it("acima do devido: o erro sobe e a edição não é concluída", async () => {
    financialEntry.update.mockResolvedValue(
      payoutEntry({ amount: 900, paidAmount: 900 }),
    );
    assertPayoutEditWithinDue.mockRejectedValueOnce(
      Object.assign(new Error("passa do devido"), { status: 400 }),
    );

    await expect(
      updateEntry(900, TENANT, { amount: 900, paidAmount: 900 } as never, 1),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("reenviar o valor atual não revalida", async () => {
    financialEntry.update.mockResolvedValue(payoutEntry());
    await updateEntry(900, TENANT, { amount: 600 } as never, 1);
    expect(assertPayoutEditWithinDue).not.toHaveBeenCalled();
  });

  it("subir o valor pago revalida", async () => {
    financialEntry.update.mockResolvedValue(payoutEntry({ paidAmount: 650 }));
    await updateEntry(
      900,
      TENANT,
      { paid: true, paidAt: "2026-10-05", paidAmount: 650 } as never,
      1,
    );
    expect(assertPayoutEditWithinDue).toHaveBeenCalledTimes(1);
  });

  it("reabrir um cancelado restaura a baixa e revalida", async () => {
    financialEntry.findFirst.mockResolvedValue(
      payoutEntry({
        canceledAt: PAID_AT,
        paidAt: null,
        paidAmount: null,
        canceledPaidAt: PAID_AT,
        canceledPaidAmount: 600,
      }),
    );
    financialEntry.update.mockResolvedValue(payoutEntry());
    await updateEntry(900, TENANT, { canceled: false } as never, 1);
    expect(assertPayoutEditWithinDue).toHaveBeenCalledTimes(1);
  });

  it("editar só descrição/observação não revalida (não bloqueia legado)", async () => {
    financialEntry.update.mockResolvedValue(payoutEntry());
    await updateEntry(900, TENANT, { description: "Repasse" } as never, 1);
    expect(assertPayoutEditWithinDue).not.toHaveBeenCalled();
  });

  it("despesa comum (sem parcela de repasse) nunca passa pela regra", async () => {
    financialEntry.findFirst.mockResolvedValue(
      payoutEntry({ partnerPayoutInstallmentId: null, partnerLawyerId: null }),
    );
    financialEntry.update.mockResolvedValue(
      payoutEntry({ partnerPayoutInstallmentId: null, amount: 5_000 }),
    );
    await updateEntry(900, TENANT, { amount: 5_000 } as never, 1);
    expect(assertPayoutEditWithinDue).not.toHaveBeenCalled();
    expect(assertInstallmentPayoutsWithinDue).not.toHaveBeenCalled();
  });
});

describe("updateEntry — parcela de acordo com repasse", () => {
  const installmentEntry = (overrides: Record<string, unknown> = {}) =>
    payoutEntry({
      id: 700,
      type: "receita",
      amount: 1_000,
      paidAmount: 1_000,
      partnerLawyerId: null,
      partnerPayoutInstallmentId: null,
      agreementInstallment: {
        id: 55,
        feeAmount: 300,
        agreement: { clientId: 7, processId: null },
      },
      ...overrides,
    });

  beforeEach(() => {
    vi.clearAllMocks();
    client.findFirst.mockResolvedValue({ id: 7 });
    financialEntry.findFirst.mockResolvedValue(installmentEntry());
  });

  it.each([
    ["reabrir", { paid: false }],
    [
      "reduzir o valor pago",
      { paid: true, paidAt: "2026-10-05", paidAmount: 400 },
    ],
    ["cancelar", { canceled: true, cancelReason: "erro" }],
    ["mudar o valor", { amount: 2_000 }],
  ])(
    "%s pelo Financeiro revalida os repasses da parcela",
    async (_l, input) => {
      financialEntry.update.mockResolvedValue(installmentEntry());
      await updateEntry(700, TENANT, input as never, 1);
      expect(assertInstallmentPayoutsWithinDue).toHaveBeenCalledWith(
        tx,
        TENANT,
        55,
      );
    },
  );

  it("repasse acima do devido: o 409 sobe e a edição não conclui", async () => {
    financialEntry.update.mockResolvedValue(installmentEntry({ paidAt: null }));
    assertInstallmentPayoutsWithinDue.mockRejectedValueOnce(
      Object.assign(new Error("Estorne (cancele) o repasse"), { status: 409 }),
    );
    await expect(
      updateEntry(700, TENANT, { paid: false } as never, 1),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("motivo avulso não muda o cancelamento; paidAt null limpa a baixa", async () => {
    financialEntry.findFirst.mockResolvedValue(
      payoutEntry({
        type: "receita",
        clientId: null,
        partnerLawyerId: null,
        partnerPayoutInstallmentId: null,
        agreementInstallment: null,
      }),
    );
    financialEntry.update.mockResolvedValue(
      payoutEntry({ type: "receita", clientId: null }),
    );

    await updateEntry(
      900,
      TENANT,
      { cancelReason: "Texto corrigido" } as never,
      1,
    );
    expect(financialEntry.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { cancelReason: "Texto corrigido" },
      }),
    );

    await updateEntry(900, TENANT, { paidAt: null } as never, 1);
    expect(financialEntry.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: { paidAt: null, paidAmount: null },
      }),
    );
  });

  it("receita sem cliente é aceita", async () => {
    financialEntry.findFirst.mockResolvedValue(
      payoutEntry({
        type: "receita",
        clientId: null,
        partnerLawyerId: null,
        partnerPayoutInstallmentId: null,
      }),
    );
    financialEntry.update.mockResolvedValue(
      payoutEntry({
        type: "receita",
        clientId: null,
        description: "Correspondente",
      }),
    );
    await expect(
      updateEntry(900, TENANT, { description: "Correspondente" } as never, 1),
    ).resolves.toMatchObject({ description: "Correspondente" });
    expect(client.findFirst).not.toHaveBeenCalled();
  });

  it("só descrição: não passa pela regra", async () => {
    financialEntry.update.mockResolvedValue(installmentEntry());
    await updateEntry(700, TENANT, { description: "x" } as never, 1);
    expect(assertInstallmentPayoutsWithinDue).not.toHaveBeenCalled();
  });
});
