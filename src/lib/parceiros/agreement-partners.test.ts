import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const { applyAgreementPartners } = await import("./agreement-partners");

const JULIANO = {
  id: 4,
  name: "Juliano",
  defaultPercentage: new Prisma.Decimal(40),
  defaultIncludeSuccumbency: true,
};
const CAMILLA_LAWYER = {
  id: 5,
  name: "Outra Parceira",
  defaultPercentage: new Prisma.Decimal(50),
  defaultIncludeSuccumbency: true,
};
const SEM_PADRAO = {
  id: 6,
  name: "Sem Padrão",
  defaultPercentage: null,
  defaultIncludeSuccumbency: true,
};

function makeTx(
  existing: {
    id: number;
    lawyerId: number;
    participationType: string;
    percentage: Prisma.Decimal | null;
    includeSuccumbency: boolean;
  }[] = [],
) {
  return {
    lawyer: {
      findMany: vi.fn(async ({ where }: { where: { id: { in: number[] } } }) =>
        [JULIANO, CAMILLA_LAWYER, SEM_PADRAO].filter((l) =>
          where.id.in.includes(l.id),
        ),
      ),
    },
    processPartnerLawyer: {
      findMany: vi.fn(async () => existing),
      create: vi.fn(async () => ({ id: 100 })),
      update: vi.fn(async ({ where }: { where: { id: number } }) => ({
        id: where.id,
      })),
    },
    auditLog: { create: vi.fn(async () => ({})) },
  };
}

const base = { processId: 9, tenantId: "t1", agreementId: 3, actorId: 1 };

describe("applyAgreementPartners — item 13", () => {
  beforeEach(() => vi.clearAllMocks());

  it("advogado novo no processo: usa o padrão do cadastro (Juliano 40%, sucumbência incluída)", async () => {
    const tx = makeTx();
    await applyAgreementPartners(tx as never, {
      ...base,
      partners: [{ lawyerId: 4 }],
    });
    expect(tx.processPartnerLawyer.create).toHaveBeenCalledWith({
      data: {
        processId: 9,
        lawyerId: 4,
        participationType: "percentual_contratual",
        percentage: 40,
        includeSuccumbency: true,
      },
      select: { id: true },
    });
    expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it("demais parceiros: 50% por padrão; valor explícito prevalece", async () => {
    const tx = makeTx();
    await applyAgreementPartners(tx as never, {
      ...base,
      partners: [{ lawyerId: 5 }, { lawyerId: 6, percentage: 30 }],
    });
    const calls = tx.processPartnerLawyer.create.mock.calls as unknown as [
      { data: { lawyerId: number; percentage: number } },
    ][];
    expect(
      calls.map(([arg]) => [arg.data.lawyerId, arg.data.percentage]),
    ).toEqual([
      [5, 50],
      [6, 30],
    ]);
  });

  it("lawyer filtrado pelo tenant (anti-IDOR)", async () => {
    const tx = makeTx();
    await applyAgreementPartners(tx as never, {
      ...base,
      partners: [{ lawyerId: 4 }],
    });
    expect(tx.lawyer.findMany.mock.calls[0][0].where).toMatchObject({
      tenantId: "t1",
    });
  });

  it("advogado já vinculado: atualiza só o que veio e mantém o resto", async () => {
    const tx = makeTx([
      {
        id: 20,
        lawyerId: 4,
        participationType: "percentual_contratual",
        percentage: new Prisma.Decimal(30),
        includeSuccumbency: false,
      },
    ]);
    await applyAgreementPartners(tx as never, {
      ...base,
      partners: [{ lawyerId: 4, includeSuccumbency: true }],
    });
    expect(tx.processPartnerLawyer.create).not.toHaveBeenCalled();
    expect(tx.processPartnerLawyer.update).toHaveBeenCalledWith({
      where: { id: 20 },
      data: {
        percentage: 30,
        includeSuccumbency: true,
        participationType: "percentual_contratual",
      },
      select: { id: true },
    });
  });

  it("item 21: participationType enviado troca o tipo do vínculo; omitido mantém", async () => {
    const tx = makeTx([
      {
        id: 20,
        lawyerId: 4,
        participationType: "percentual_contratual",
        percentage: new Prisma.Decimal(50),
        includeSuccumbency: true,
      },
    ]);
    await applyAgreementPartners(tx as never, {
      ...base,
      partners: [{ lawyerId: 4, participationType: "percentual_ambos" }],
    });
    expect(tx.processPartnerLawyer.update).toHaveBeenCalledWith({
      where: { id: 20 },
      data: {
        percentage: 50,
        includeSuccumbency: true,
        participationType: "percentual_ambos",
      },
      select: { id: true },
    });
  });

  it("item 21: advogado novo com participationType grava o tipo informado", async () => {
    const tx = makeTx([]);
    await applyAgreementPartners(tx as never, {
      ...base,
      partners: [{ lawyerId: 4, participationType: "percentual_ambos" }],
    });
    expect(tx.processPartnerLawyer.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lawyerId: 4,
          participationType: "percentual_ambos",
        }),
      }),
    );
  });

  it("vínculo de valor fixo: 409, nada gravado", async () => {
    const tx = makeTx([
      {
        id: 20,
        lawyerId: 4,
        participationType: "fixo",
        percentage: null,
        includeSuccumbency: false,
      },
    ]);
    await expect(
      applyAgreementPartners(tx as never, {
        ...base,
        partners: [{ lawyerId: 4, percentage: 40 }],
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(tx.processPartnerLawyer.update).not.toHaveBeenCalled();
  });

  it("soma dos percentuais acima de 100%: 400, nada gravado", async () => {
    const tx = makeTx([
      {
        id: 21,
        lawyerId: 5,
        participationType: "percentual_contratual",
        percentage: new Prisma.Decimal(70),
        includeSuccumbency: true,
      },
    ]);
    await expect(
      applyAgreementPartners(tx as never, {
        ...base,
        partners: [{ lawyerId: 4 }],
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(tx.processPartnerLawyer.create).not.toHaveBeenCalled();
  });

  it("advogado inexistente (ou de outro tenant): 404", async () => {
    const tx = makeTx();
    await expect(
      applyAgreementPartners(tx as never, {
        ...base,
        partners: [{ lawyerId: 999 }],
      }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("sem percentual padrão e sem percentual informado: 400", async () => {
    const tx = makeTx();
    await expect(
      applyAgreementPartners(tx as never, {
        ...base,
        partners: [{ lawyerId: 6 }],
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
});
