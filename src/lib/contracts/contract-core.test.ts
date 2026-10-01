import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Rodada 4B.1 — NÚCLEO da assinatura (`createContractWithPreProcess`) com
 * TransactionClient: tudo na transação recebida. O `prisma` global vira um
 * Proxy que FALHA a qualquer acesso — se o núcleo (ou o recordAudit dentro
 * dele) tocar nele, o teste quebra.
 */
const globalPrisma = vi.hoisted(
  () =>
    new Proxy(
      {},
      {
        get(_target, property) {
          throw new Error(
            `prisma global acessado (${String(property)}) — o núcleo deveria usar só o tx`,
          );
        },
      },
    ),
);
vi.mock("@/lib/prisma", () => ({ prisma: globalPrisma }));

const { ContractError, createContractWithPreProcess } = await import(
  "./repository"
);

function makeTx() {
  return {
    client: {
      findFirst: vi.fn().mockResolvedValue({ id: 10, name: "Maria" }),
    },
    adverseParty: { count: vi.fn().mockResolvedValue(2) },
    contract: { create: vi.fn().mockResolvedValue({ id: 20 }) },
    process: { create: vi.fn().mockResolvedValue({ id: 30 }) },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  };
}

const SIGNED_AT = new Date("2026-10-01T15:00:00.000Z");
const baseInput = {
  tenantId: "t1",
  actorId: 7,
  clientId: 10,
  area: "trabalhista",
  priority: "normal",
  signedAt: SIGNED_AT,
};

let tx: ReturnType<typeof makeTx>;
beforeEach(() => {
  tx = makeTx();
});

describe("createContractWithPreProcess — núcleo componível", () => {
  it("com tx: lê o cliente NO TENANT e escreve tudo na transação recebida (nunca no prisma global)", async () => {
    const result = await createContractWithPreProcess(
      tx as unknown as Prisma.TransactionClient,
      baseInput,
    );

    expect(result).toEqual({
      client: { id: 10, name: "Maria" },
      contractId: 20,
      processId: 30,
    });
    expect(tx.client.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 10, tenantId: "t1" } }),
    );
    expect(tx.contract.create).toHaveBeenCalledTimes(1);
    expect(tx.process.create).toHaveBeenCalledTimes(1);
    expect(
      tx.auditLog.create.mock.calls.map(([arg]) => arg.data.action),
    ).toEqual(["CONTRACT_SIGNED", "PRE_PROCESS_CREATED"]);
  });

  it("pré-processo: pre_protocolo, SEM CNJ, ligado ao contrato; responsáveis vêm separados do chamador", async () => {
    await createContractWithPreProcess(
      tx as unknown as Prisma.TransactionClient,
      { ...baseInput, contractResponsibleId: 3, processResponsibleId: null },
    );
    const contractData = tx.contract.create.mock.calls[0][0].data;
    const processData = tx.process.create.mock.calls[0][0].data;
    expect(contractData.responsibleLawyerId).toBe(3);
    expect(processData).toMatchObject({
      processNumber: null,
      status: "pre_protocolo",
      contractId: 20,
      responsibleLawyerId: null,
      tenantId: "t1",
    });
    expect(processData).not.toHaveProperty("adverseParties");
  });

  it("requestKey informada é gravada no Contract; ausente fica nula", async () => {
    await createContractWithPreProcess(
      tx as unknown as Prisma.TransactionClient,
      { ...baseInput, requestKey: "assinatura:abc-123" },
    );
    expect(tx.contract.create.mock.calls[0][0].data.requestKey).toBe(
      "assinatura:abc-123",
    );

    tx = makeTx();
    await createContractWithPreProcess(
      tx as unknown as Prisma.TransactionClient,
      baseInput,
    );
    expect(tx.contract.create.mock.calls[0][0].data.requestKey).toBeNull();
  });

  it("requestKey repetida (P2002 no UNIQUE) vira 409 — nada além do contrato foi tentado", async () => {
    tx.contract.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("duplicado", {
        code: "P2002",
        clientVersion: "6",
        meta: { target: ["requestKey"] },
      }),
    );
    const error = await createContractWithPreProcess(
      tx as unknown as Prisma.TransactionClient,
      { ...baseInput, requestKey: "assinatura:repetida" },
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ContractError);
    expect((error as InstanceType<typeof ContractError>).status).toBe(409);
    expect(tx.process.create).not.toHaveBeenCalled();
  });

  it("adversePartyIds: confere as partes no tenant e conecta ao Process (sem duplicar ids)", async () => {
    await createContractWithPreProcess(
      tx as unknown as Prisma.TransactionClient,
      { ...baseInput, adversePartyIds: [5, 6, 5] },
    );
    expect(tx.adverseParty.count).toHaveBeenCalledWith({
      where: { id: { in: [5, 6] }, tenantId: "t1" },
    });
    expect(tx.process.create.mock.calls[0][0].data.adverseParties).toEqual({
      connect: [{ id: 5 }, { id: 6 }],
    });
  });

  it("parte contrária fora do tenant: 400 antes de qualquer escrita", async () => {
    tx.adverseParty.count.mockResolvedValue(1);
    await expect(
      createContractWithPreProcess(tx as unknown as Prisma.TransactionClient, {
        ...baseInput,
        adversePartyIds: [5, 6],
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(tx.contract.create).not.toHaveBeenCalled();
  });

  it("cliente fora do tenant: 404 antes de qualquer escrita", async () => {
    tx.client.findFirst.mockResolvedValue(null);
    await expect(
      createContractWithPreProcess(
        tx as unknown as Prisma.TransactionClient,
        baseInput,
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(tx.contract.create).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });
});
