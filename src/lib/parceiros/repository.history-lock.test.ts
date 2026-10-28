import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PARTNER_HISTORY_LOCKED } from "./history-lock";

/** Auditoria do Financeiro (C3) — o vínculo com o parceiro não tem snapshot
 * por parcela: excluir ou mudar a regra com histórico reescreveria meses já
 * fechados. Excluir é bloqueado; mudar a regra exige motivo (auditado). */

const prismaMock = vi.hoisted(() => ({
  processPartnerLawyer: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  agreementInstallment: { count: vi.fn() },
  financialEntry: { count: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const auditMock = vi.hoisted(() => ({ recordAudit: vi.fn() }));
vi.mock("@/lib/audit", () => auditMock);

vi.mock("@/lib/processos/fee-repository", () => ({
  assertProcessTenant: vi.fn().mockResolvedValue(undefined),
  computeContractualFeeBase: vi.fn().mockResolvedValue(0),
  computeGrossFees: vi.fn().mockResolvedValue(0),
  computeSuccumbencyBase: vi.fn().mockResolvedValue(0),
}));

const { deletePartnerLawyer, updatePartnerLawyer } = await import(
  "./repository"
);

const existing = {
  id: 4,
  processId: 12,
  lawyerId: 3,
  participationType: "percentual_contratual",
  percentage: new Prisma.Decimal(50),
  fixedAmount: null,
  includeSuccumbency: true,
  agreementDate: null,
  notes: null,
};

function withHistory(paidInstallments: number, payouts: number) {
  prismaMock.agreementInstallment.count.mockResolvedValue(paidInstallments);
  prismaMock.financialEntry.count.mockResolvedValue(payouts);
}

describe("trava de histórico do vínculo com o parceiro", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.processPartnerLawyer.findFirst.mockResolvedValue(existing);
    prismaMock.processPartnerLawyer.findMany.mockResolvedValue([]);
    prismaMock.processPartnerLawyer.update.mockResolvedValue({
      ...existing,
      percentage: new Prisma.Decimal(40),
      lawyer: { id: 3, name: "Parceiro", oab: null },
      payouts: [],
      createdAt: new Date("2026-09-01T12:00:00.000Z"),
      updatedAt: new Date("2026-10-28T12:00:00.000Z"),
    });
  });

  it("exclusão com parcela recebida: 409 e nada é apagado", async () => {
    withHistory(2, 0);
    await expect(deletePartnerLawyer(12, 4, "t1", 9)).rejects.toMatchObject({
      status: 409,
      payload: { code: PARTNER_HISTORY_LOCKED, paidInstallments: 2 },
    });
    expect(prismaMock.processPartnerLawyer.delete).not.toHaveBeenCalled();
  });

  it("exclusão sem histórico: apaga e audita o snapshot com tenant", async () => {
    withHistory(0, 0);
    await deletePartnerLawyer(12, 4, "t1", 9);
    expect(prismaMock.processPartnerLawyer.delete).toHaveBeenCalled();
    expect(auditMock.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: "t1",
        action: "DELETE",
        changes: {
          processId: 12,
          before: expect.objectContaining({
            participationType: "percentual_contratual",
            percentage: 50,
          }),
        },
      }),
    );
  });

  it("mudar o percentual com repasse lançado, sem motivo: 409", async () => {
    withHistory(0, 1);
    await expect(
      updatePartnerLawyer(12, 4, "t1", { percentage: 40 }, 9),
    ).rejects.toMatchObject({
      status: 409,
      payload: { code: PARTNER_HISTORY_LOCKED, payouts: 1 },
    });
    expect(prismaMock.processPartnerLawyer.update).not.toHaveBeenCalled();
  });

  it("com motivo: salva e grava o motivo no AuditLog (fora dos dados)", async () => {
    withHistory(3, 1);
    await updatePartnerLawyer(
      12,
      4,
      "t1",
      { percentage: 40, historyRewriteReason: "Percentual cadastrado errado" },
      9,
    );
    const data = prismaMock.processPartnerLawyer.update.mock.calls[0][0].data;
    expect(data).not.toHaveProperty("historyRewriteReason");
    expect(data.percentage).toBe(40);
    expect(auditMock.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        changes: expect.objectContaining({
          historyRewrite: {
            reason: "Percentual cadastrado errado",
            paidInstallments: 3,
            payouts: 1,
          },
        }),
      }),
    );
  });

  it("reenviar o mesmo valor ou mudar só observações não pede motivo", async () => {
    withHistory(3, 1);
    await updatePartnerLawyer(
      12,
      4,
      "t1",
      { includeSuccumbency: true, notes: "Contato atualizado" },
      9,
    );
    expect(prismaMock.agreementInstallment.count).not.toHaveBeenCalled();
    expect(prismaMock.processPartnerLawyer.update).toHaveBeenCalled();
  });
});
