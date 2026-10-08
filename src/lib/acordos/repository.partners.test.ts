import { beforeEach, describe, expect, it, vi } from "vitest";

const agreement = vi.hoisted(() => ({
  findFirst: vi.fn(),
  update: vi.fn(),
}));
const financialEntry = vi.hoisted(() => ({ updateMany: vi.fn() }));
const client = vi.hoisted(() => ({ findFirst: vi.fn() }));
const processModel = vi.hoisted(() => ({ findFirst: vi.fn() }));
const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (tx: unknown) => unknown) =>
    cb({ agreement, financialEntry }),
  ),
);
const partnersMock = vi.hoisted(() => ({
  applyAgreementPartners: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    agreement,
    financialEntry,
    client,
    process: processModel,
    $transaction,
  },
}));
vi.mock("@/lib/audit", () => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/parceiros/agreement-partners", () => partnersMock);

const { updateAgreement } = await import("./repository");

describe("updateAgreement — parceiros (item 13)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    client.findFirst.mockResolvedValue({ id: 1 });
    processModel.findFirst.mockResolvedValue({ id: 9 });
    agreement.update.mockResolvedValue({});
  });

  it("grava parceiros no processo atual do acordo e não manda `partners` para o Agreement", async () => {
    agreement.findFirst
      .mockResolvedValueOnce({ id: 3, clientId: 1, processId: 9 })
      .mockResolvedValueOnce(null);
    await expect(
      updateAgreement(3, "t1", { notes: "x", partners: [{ lawyerId: 4 }] }, 1),
    ).rejects.toMatchObject({ status: 404 });

    expect(agreement.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { notes: "x" },
    });
    expect(partnersMock.applyAgreementPartners).toHaveBeenCalledWith(
      expect.anything(),
      {
        processId: 9,
        tenantId: "t1",
        agreementId: 3,
        partners: [{ lawyerId: 4 }],
        actorId: 1,
      },
    );
  });

  it("processo trocado no mesmo PATCH: usa o processo novo", async () => {
    agreement.findFirst
      .mockResolvedValueOnce({ id: 3, clientId: 1, processId: 9 })
      .mockResolvedValueOnce(null);
    await updateAgreement(
      3,
      "t1",
      { processId: 12, partners: [{ lawyerId: 4 }] },
      1,
    ).catch(() => {});
    expect(partnersMock.applyAgreementPartners.mock.calls[0][1].processId).toBe(
      12,
    );
  });

  it("acordo sem processo: 400 e nada é gravado", async () => {
    agreement.findFirst.mockResolvedValueOnce({
      id: 3,
      clientId: 1,
      processId: null,
    });
    await expect(
      updateAgreement(3, "t1", { partners: [{ lawyerId: 4 }] }, 1),
    ).rejects.toMatchObject({ status: 400 });
    expect($transaction).not.toHaveBeenCalled();
  });
});
