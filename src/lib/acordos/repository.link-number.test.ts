import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const client = vi.hoisted(() => ({ findFirst: vi.fn() }));
const agreement = vi.hoisted(() => ({
  create: vi.fn(),
  findFirst: vi.fn(),
  delete: vi.fn(),
}));
const financialEntry = vi.hoisted(() => ({
  findFirst: vi.fn(),
  create: vi.fn(),
}));
const agreementInstallment = vi.hoisted(() => ({
  create: vi.fn(),
  findUniqueOrThrow: vi.fn(),
}));
const clientCaseReceipt = vi.hoisted(() => ({
  deleteMany: vi.fn(),
  upsert: vi.fn(),
}));
const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (tx: unknown) => unknown) =>
    cb({
      agreement,
      agreementInstallment,
      financialEntry,
      clientCaseReceipt,
    }),
  ),
);

vi.mock("@/lib/prisma", () => ({
  prisma: {
    client,
    agreement,
    financialEntry,
    agreementInstallment,
    clientCaseReceipt,
    $transaction,
  },
}));
vi.mock("@/lib/audit", () => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));

import { createAgreement, linkExistingRevenue } from "./repository";

const TENANT = "karine";
const DUE = new Date("2026-10-10T15:00:00.000Z");

function collision() {
  return new Prisma.PrismaClientKnownRequestError("duplicado", {
    code: "P2002",
    clientVersion: "6",
    meta: { target: ["tenantId", "agreementNumber"] },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  client.findFirst.mockResolvedValue({ id: 1 });
});

describe("agreementNumber informado", () => {
  const input = {
    clientId: 1,
    agreementNumber: "ACD-99",
    installments: [
      {
        dueDate: "2026-10-10",
        baseAmount: 100,
        adjustmentAmount: 0,
        discountAmount: 0,
      },
    ],
  };

  it("número já usado no tenant devolve 409 com o número na mensagem", async () => {
    agreement.create.mockRejectedValue(collision());

    await expect(
      createAgreement(input, TENANT, 9, { skipWarnings: true }),
    ).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("ACD-99"),
    });
    expect(agreement.create).toHaveBeenCalledTimes(1);
    expect(agreement.create.mock.calls[0][0].data.agreementNumber).toBe(
      "ACD-99",
    );
  });

  it("número livre é gravado, sem gerar outro", async () => {
    agreement.create.mockResolvedValue({ id: 3, agreementNumber: "ACD-99" });
    financialEntry.create.mockResolvedValue({ id: 10, dueDate: DUE });
    agreementInstallment.create.mockResolvedValue({ id: 20 });
    clientCaseReceipt.deleteMany.mockResolvedValue({ count: 0 });
    agreement.findFirst.mockResolvedValue({
      id: 3,
      agreementNumber: "ACD-99",
      type: "receita",
      notes: null,
      clientId: 1,
      client: { name: "Ana", company: null },
      processId: null,
      process: null,
      responsibleId: null,
      responsible: null,
      createdAt: DUE,
      updatedAt: DUE,
      installments: [],
    });

    const result = await createAgreement(input, TENANT, 9, {
      skipWarnings: true,
    });

    expect(result.agreementNumber).toBe("ACD-99");
    expect(agreement.create).toHaveBeenCalledTimes(1);
  });
});

describe("linkExistingRevenue", () => {
  const entry = {
    id: 90,
    type: "receita",
    canceledAt: null,
    agreementInstallment: null,
    partnerLawyerId: null,
    partnerPayoutInstallmentId: null,
    installmentTotal: 1,
    clientId: 1,
    processId: null,
    amount: 1000,
    dueDate: DUE,
    paidAt: null,
  };

  it("recusa despesa", async () => {
    agreement.findFirst.mockResolvedValue({
      id: 5,
      clientId: 1,
      processId: null,
      installments: [],
    });
    financialEntry.findFirst.mockResolvedValue({ ...entry, type: "despesa" });

    await expect(
      linkExistingRevenue(5, TENANT, { financialEntryId: 90 }, 9),
    ).rejects.toMatchObject({ status: 400 });
    expect(agreementInstallment.create).not.toHaveBeenCalled();
  });

  it("cria a parcela no lançamento existente, sem outro financialEntry", async () => {
    agreement.findFirst.mockResolvedValue({
      id: 5,
      clientId: 1,
      processId: null,
      installments: [{ installmentNumber: 2 }],
    });
    financialEntry.findFirst.mockResolvedValue(entry);
    agreementInstallment.create.mockResolvedValue({ id: 30 });
    clientCaseReceipt.deleteMany.mockResolvedValue({ count: 0 });
    agreementInstallment.findUniqueOrThrow.mockResolvedValue({
      id: 30,
      agreementId: 5,
      financialEntryId: 90,
      installmentNumber: 3,
      baseAmount: 1000,
      adjustmentAmount: 0,
      discountAmount: 0,
      isCustomized: false,
      customNote: null,
      feeAmount: 400,
      succumbencyFeeAmount: 50,
      feeOverrideReason: null,
      createdAt: DUE,
      updatedAt: DUE,
      partnerPayouts: [],
      financialEntry: {
        amount: 1000,
        dueDate: DUE,
        paidAt: null,
        paidAmount: null,
        canceledAt: null,
        canceledPaidAt: null,
        canceledPaidAmount: null,
        installmentTotal: 1,
      },
      agreement: { process: null },
    });

    const result = await linkExistingRevenue(
      5,
      TENANT,
      { financialEntryId: 90, feeAmount: 400, succumbencyFeeAmount: 50 },
      9,
    );

    expect(financialEntry.create).not.toHaveBeenCalled();
    expect(agreementInstallment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        agreementId: 5,
        financialEntryId: 90,
        installmentNumber: 3,
        feeAmount: 400,
        succumbencyFeeAmount: 50,
      }),
    });
    expect(result).toMatchObject({
      financialEntryId: 90,
      feeAmount: 400,
      clientAmount: 600,
    });
  });
});
