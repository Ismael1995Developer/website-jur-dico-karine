import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

/** Item 1 — repasse é a BAIXA da parte do parceiro na parcela: só sobre o
 * recebido, nunca acima do devido, nunca duas vezes. */

const tx = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  agreementInstallment: { findUniqueOrThrow: vi.fn(), count: vi.fn() },
  financialEntry: { create: vi.fn(), count: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: vi.fn(async (cb: (client: unknown) => unknown) => cb(tx)),
  },
}));
const recordAudit = vi.hoisted(() => vi.fn());
vi.mock("@/lib/audit", () => ({ recordAudit }));

const {
  assertInstallmentPayoutsWithinDue,
  assertPayoutEditWithinDue,
  createInstallmentPartnerPayout,
  PartnerPayoutError,
} = await import("./partner-payout");

const d = (value: number) => new Prisma.Decimal(value);
const NOW = new Date("2026-10-08T15:00:00.000Z");

function installment(overrides: {
  paidAt?: Date | null;
  paidAmount?: number | null;
  canceledAt?: Date | null;
  payouts?: {
    id?: number;
    partnerLawyerId: number;
    amount: number;
    aboveDue?: boolean;
  }[];
  participationType?: string;
  includeSuccumbency?: boolean;
}) {
  return {
    id: 50,
    installmentNumber: 2,
    feeAmount: d(1000),
    succumbencyFeeAmount: d(500),
    financialEntry: {
      amount: d(1000),
      paidAt:
        overrides.paidAt === undefined
          ? new Date("2026-10-01T15:00:00.000Z")
          : overrides.paidAt,
      paidAmount: overrides.paidAmount == null ? null : d(overrides.paidAmount),
      canceledAt: overrides.canceledAt ?? null,
    },
    partnerPayouts: (overrides.payouts ?? []).map((payout) => ({
      id: payout.id,
      partnerLawyerId: payout.partnerLawyerId,
      amount: d(payout.amount),
      paidAmount: d(payout.amount),
      aboveDue: payout.aboveDue ?? false,
    })),
    agreement: {
      agreementNumber: "ACD-2609-KEDAHU",
      clientId: 7,
      processId: 12,
      process: {
        partnerLawyers: [
          {
            id: 4,
            participationType:
              overrides.participationType ?? "percentual_contratual",
            percentage: d(40),
            includeSuccumbency: overrides.includeSuccumbency ?? true,
            lawyer: { name: "Juliano" },
          },
        ],
      },
    },
  };
}

const run = (input: Record<string, unknown> = {}) =>
  createInstallmentPartnerPayout({
    agreementId: 1,
    installmentId: 50,
    tenantId: "t1",
    actorId: 9,
    now: NOW,
    input: { partnerId: 4, paidAt: "2026-10-05", ...input } as never,
  });

describe("createInstallmentPartnerPayout (item 1)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tx.$queryRaw.mockResolvedValue([{ id: 50 }]);
    tx.agreementInstallment.count.mockResolvedValue(6);
    tx.financialEntry.create.mockResolvedValue({ id: 900 });
  });

  it("sem valor: repassa todo o devido (40% de honorários + sucumbência) e liga à parcela", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({}),
    );
    await expect(run()).resolves.toEqual({
      entryId: 900,
      amount: 600,
      remainingDue: 0,
      partnerSource: "processo",
    });
    expect(tx.financialEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: "despesa",
        amount: 600,
        paidAmount: 600,
        partnerLawyerId: 4,
        partnerPayoutInstallmentId: 50,
        description: "Repasse — Juliano — Acordo ACD-2609-KEDAHU — parcela 2/6",
      }),
      select: { id: true },
    });
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PARTNER_PAYOUT", tenantId: "t1" }),
      tx,
    );
  });

  it("sem sucumbência: só 40% dos honorários", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({ includeSuccumbency: false }),
    );
    await expect(run()).resolves.toMatchObject({ amount: 400 });
  });

  it("repasse já feito: 409 — não desconta duas vezes", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({ payouts: [{ partnerLawyerId: 4, amount: 600 }] }),
    );
    await expect(run()).rejects.toMatchObject({ status: 409 });
    expect(tx.financialEntry.create).not.toHaveBeenCalled();
  });

  it("acima do devido só com marcação e motivo; pago por fora não é caixa", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({}),
    );
    await expect(run({ amount: 700 })).rejects.toMatchObject({ status: 400 });
    await expect(
      run({
        amount: 700,
        aboveDue: true,
        aboveDueReason: "Acordo verbal com o parceiro",
        paidOutside: true,
        paidOutsideReason: "Pago pelo cliente direto ao parceiro",
      }),
    ).resolves.toMatchObject({
      amount: 700,
      remainingDue: 0,
      partnerSource: "processo",
    });
    expect(tx.financialEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        aboveDue: true,
        aboveDueReason: "Acordo verbal com o parceiro",
        paidOutside: true,
        paidOutsideReason: "Pago pelo cliente direto ao parceiro",
        paidAt: expect.any(Date),
      }),
      select: { id: true },
    });
  });

  it("valor acima do saldo devido é recusado", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({ payouts: [{ partnerLawyerId: 4, amount: 200 }] }),
    );
    await expect(run({ amount: 500 })).rejects.toBeInstanceOf(
      PartnerPayoutError,
    );
    await expect(run({ amount: 400 })).resolves.toMatchObject({
      amount: 400,
      remainingDue: 0,
    });
  });

  it("parcela paga pela metade: devido proporcional (300)", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({ paidAmount: 500 }),
    );
    await expect(run()).resolves.toMatchObject({ amount: 300 });
  });

  it("parcela não recebida ou cancelada: 409", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({ paidAt: null }),
    );
    await expect(run()).rejects.toMatchObject({ status: 409 });
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({ canceledAt: NOW }),
    );
    await expect(run()).rejects.toMatchObject({ status: 409 });
  });

  it("parceiro fora do processo: 404; participação fixa: 409", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({}),
    );
    await expect(run({ partnerId: 99 })).rejects.toMatchObject({
      status: 404,
    });
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({ participationType: "fixo" }),
    );
    await expect(run()).rejects.toMatchObject({ status: 409 });
  });

  it("parcela de outro tenant/acordo (trava não acha a linha): 404", async () => {
    tx.$queryRaw.mockResolvedValue([]);
    await expect(run()).rejects.toMatchObject({ status: 404 });
    expect(tx.agreementInstallment.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("data de pagamento antes de 2015 pede confirmação (409 DATE_RANGE)", async () => {
    await expect(run({ paidAt: "2012-10-05" })).rejects.toMatchObject({
      status: 409,
      payload: { code: "CONFIRMATION_REQUIRED" },
    });
  });
});

describe("assertPayoutEditWithinDue — edição de repasse pelo Financeiro", () => {
  const payout = (overrides: Record<string, unknown> = {}) => ({
    id: 900,
    partnerPayoutInstallmentId: 50,
    partnerLawyerId: 4,
    amount: d(600),
    paidAmount: d(600),
    paidAt: new Date("2026-10-05T15:00:00.000Z"),
    canceledAt: null,
    ...overrides,
  });
  const check = (overrides: Record<string, unknown> = {}) =>
    assertPayoutEditWithinDue(tx as never, "t1", payout(overrides) as never);

  beforeEach(() => {
    vi.clearAllMocks();
    tx.$queryRaw.mockResolvedValue([{ id: 50 }]);
  });

  it("não conta o próprio repasse contra si: manter 600 de 600 devidos passa", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({ payouts: [{ id: 900, partnerLawyerId: 4, amount: 600 }] }),
    );
    await expect(check()).resolves.toBeUndefined();
  });

  it("repasse já marcado acima do devido não volta a barrar a edição", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({}),
    );
    await expect(
      check({ amount: d(900), paidAmount: d(900), aboveDue: true }),
    ).resolves.toBeUndefined();
    expect(tx.agreementInstallment.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("subir o valor acima do devido é recusado (400)", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({ payouts: [{ id: 900, partnerLawyerId: 4, amount: 600 }] }),
    );
    await expect(
      check({ amount: d(700), paidAmount: d(700) }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("desconta os OUTROS repasses do mesmo parceiro", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({
        payouts: [
          { id: 900, partnerLawyerId: 4, amount: 100 },
          { id: 901, partnerLawyerId: 4, amount: 400 },
        ],
      }),
    );
    // Devido 600 - 400 já repassado em outro lançamento = 200.
    await expect(
      check({ amount: d(200), paidAmount: d(200) }),
    ).resolves.toBeUndefined();
    await expect(
      check({ amount: d(250), paidAmount: d(250) }),
    ).rejects.toBeInstanceOf(PartnerPayoutError);
  });

  it("parcela recebida em parte: devido proporcional", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({ paidAmount: 500 }),
    );
    await expect(
      check({ amount: d(300), paidAmount: d(300) }),
    ).resolves.toBeUndefined();
    await expect(
      check({ amount: d(301), paidAmount: d(301) }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("reabrir repasse cancelado sobre parcela não recebida: 409", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({ paidAt: null }),
    );
    await expect(check()).rejects.toMatchObject({ status: 409 });
  });

  it("parceiro desvinculado do processo: 409", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({}),
    );
    await expect(check({ partnerLawyerId: 99 })).rejects.toMatchObject({
      status: 409,
    });
  });

  it("repasse sem baixa ou cancelado não tira nada do devido: nem trava a parcela", async () => {
    await expect(check({ paidAt: null })).resolves.toBeUndefined();
    await expect(check({ canceledAt: NOW })).resolves.toBeUndefined();
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });
});

describe("assertInstallmentPayoutsWithinDue — reabrir/reduzir o recebimento da parcela", () => {
  const check = () => assertInstallmentPayoutsWithinDue(tx as never, "t1", 50);

  beforeEach(() => {
    vi.clearAllMocks();
    tx.$queryRaw.mockResolvedValue([{ id: 50 }]);
    tx.financialEntry.count.mockResolvedValue(1);
  });

  it("parcela sem repasse baixado: libera sem travar nem carregar", async () => {
    tx.financialEntry.count.mockResolvedValue(0);
    await expect(check()).resolves.toBeUndefined();
    expect(tx.$queryRaw).not.toHaveBeenCalled();
    expect(tx.agreementInstallment.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("repasse marcado acima do devido não trava a reabertura da parcela", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({
        paidAt: null,
        payouts: [{ id: 900, partnerLawyerId: 4, amount: 600, aboveDue: true }],
      }),
    );
    await expect(check()).resolves.toBeUndefined();
  });

  it("reabrir parcela com repasse de 600: 409 pedindo o estorno", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({
        paidAt: null,
        payouts: [{ id: 900, partnerLawyerId: 4, amount: 600 }],
      }),
    );
    const error = await check().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PartnerPayoutError);
    expect(error).toMatchObject({ status: 409 });
    expect((error as Error).message).toBe(
      "Esta alteração deixa o repasse a Juliano (R$ 600.00) acima do devido na parcela (R$ 0.00). Estorne (cancele) o repasse no Financeiro antes de reabrir ou reduzir o recebimento.",
    );
  });

  it("reduzir o recebido pela metade com repasse cheio: 409; com repasse proporcional: ok", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({
        paidAmount: 500,
        payouts: [{ id: 900, partnerLawyerId: 4, amount: 600 }],
      }),
    );
    await expect(check()).rejects.toMatchObject({ status: 409 });

    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({
        paidAmount: 500,
        payouts: [{ id: 900, partnerLawyerId: 4, amount: 300 }],
      }),
    );
    await expect(check()).resolves.toBeUndefined();
  });

  it("cancelar parcela com repasse baixado: 409", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({
        canceledAt: NOW,
        payouts: [{ id: 900, partnerLawyerId: 4, amount: 100 }],
      }),
    );
    await expect(check()).rejects.toMatchObject({ status: 409 });
  });

  it("parcela de outro tenant (trava não acha a linha): 404", async () => {
    tx.$queryRaw.mockResolvedValue([]);
    await expect(check()).rejects.toMatchObject({ status: 404 });
  });

  it("repasse de parceiro que já saiu do processo não bloqueia a edição", async () => {
    tx.agreementInstallment.findUniqueOrThrow.mockResolvedValue(
      installment({
        paidAt: null,
        payouts: [{ id: 900, partnerLawyerId: 99, amount: 600 }],
      }),
    );
    await expect(check()).resolves.toBeUndefined();
  });
});
