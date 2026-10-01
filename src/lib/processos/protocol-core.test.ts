import type { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Rodada 4B.1 — NÚCLEO do protocolo (`applyProtocol`) com TransactionClient:
 * trava o Process ANTES de validar, UPDATE condicional e nada no prisma
 * global (Proxy que falha a qualquer acesso). O comportamento contra o
 * PostgreSQL real (trava, concorrência, tenant) está em
 * protocol.integration.test.ts.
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

const { applyProtocol } = await import("./process-repository");

const CNJ = "0001234-56.2026.5.04.0001";
const DIGITS = CNJ.replace(/\D/g, "");

function makeTx(status = "pre_protocolo") {
  return {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 5 }]),
    process: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        id: 5,
        tenantId: "t1",
        status,
        area: "trabalhista",
        contractId: 9,
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue({}),
    },
    adverseParty: { count: vi.fn().mockResolvedValue(1) },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  };
}

const asTx = (tx: ReturnType<typeof makeTx>) =>
  tx as unknown as Prisma.TransactionClient;
const base = { processId: 5, tenantId: "t1", actorId: 7, processNumber: CNJ };

let tx: ReturnType<typeof makeTx>;
beforeEach(() => {
  tx = makeTx();
});

/** SQL do tagged template passado ao $queryRaw (partes literais juntas). */
const lockSql = () =>
  (tx.$queryRaw.mock.calls[0][0] as readonly string[]).join("?");

describe("applyProtocol — núcleo do protocolo", () => {
  it("trava o Process NO TENANT (FOR NO KEY UPDATE) antes de ler o estado, tudo no tx", async () => {
    const result = await applyProtocol(asTx(tx), base);

    expect(lockSql()).toMatch(/FROM "Process"/);
    expect(lockSql()).toMatch(/"tenantId" = \?/);
    expect(lockSql()).toMatch(/FOR NO KEY UPDATE/);
    expect(tx.$queryRaw.mock.calls[0].slice(1)).toEqual([5, "t1"]);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.process.findUniqueOrThrow.mock.invocationCallOrder[0],
    );
    expect(result).toMatchObject({
      id: 5,
      status: "em_andamento",
      processNumber: DIGITS,
      contractId: 9,
    });
  });

  it("UPDATE condicional: WHERE id + status pre_protocolo; grava CNJ em dígitos e em_andamento", async () => {
    await applyProtocol(asTx(tx), base);
    expect(tx.process.updateMany).toHaveBeenCalledWith({
      where: { id: 5, status: "pre_protocolo" },
      data: { processNumber: DIGITS, status: "em_andamento" },
    });
    expect(tx.process.update).not.toHaveBeenCalled();
  });

  it("AuditLog igual ao legado quando só o CNJ vem (NUMBER_ADDED + PROTOCOLLED vazio)", async () => {
    await applyProtocol(asTx(tx), base);
    expect(tx.auditLog.create.mock.calls.map(([arg]) => arg.data)).toEqual([
      expect.objectContaining({
        action: "PROCESS_PROTOCOL_NUMBER_ADDED",
        entityId: "5",
        changes: { processNumber: DIGITS },
      }),
      expect.objectContaining({
        action: "PROCESS_PROTOCOLLED",
        entityId: "5",
        changes: {},
      }),
    ]);
  });

  it("0 linhas no UPDATE condicional (estado mudou) ⇒ 409, sem AuditLog", async () => {
    tx.process.updateMany.mockResolvedValue({ count: 0 });
    await expect(applyProtocol(asTx(tx), base)).rejects.toMatchObject({
      status: 409,
    });
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it("processo já protocolado: 400 depois da trava e antes de qualquer escrita", async () => {
    tx = makeTx("em_andamento");
    await expect(applyProtocol(asTx(tx), base)).rejects.toMatchObject({
      status: 400,
      message: "Este processo não está aguardando protocolo.",
    });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.process.updateMany).not.toHaveBeenCalled();
  });

  it("CNJ inválido: 400 sem nem travar o processo", async () => {
    await expect(
      applyProtocol(asTx(tx), { ...base, processNumber: "123" }),
    ).rejects.toMatchObject({ status: 400 });
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });

  it("processo fora do tenant (trava não acha a linha): 404", async () => {
    tx.$queryRaw.mockResolvedValue([]);
    await expect(applyProtocol(asTx(tx), base)).rejects.toMatchObject({
      status: 404,
    });
    expect(tx.process.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("regra do chamador roda com a linha travada e ANTES do UPDATE; erro dela aborta tudo", async () => {
    const assertAllowed = vi.fn().mockResolvedValue(undefined);
    await applyProtocol(asTx(tx), { ...base, assertAllowed });
    expect(assertAllowed).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ id: 5, status: "pre_protocolo" }),
    );
    expect(assertAllowed.mock.invocationCallOrder[0]).toBeGreaterThan(
      tx.$queryRaw.mock.invocationCallOrder[0],
    );
    expect(assertAllowed.mock.invocationCallOrder[0]).toBeLessThan(
      tx.process.updateMany.mock.invocationCallOrder[0],
    );

    tx = makeTx();
    const refuse = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error("caso"), { status: 409 }));
    await expect(
      applyProtocol(asTx(tx), { ...base, assertAllowed: refuse }),
    ).rejects.toMatchObject({ status: 409 });
    expect(tx.process.updateMany).not.toHaveBeenCalled();
  });

  it("dados judiciais do caso (preparados): só os informados entram no UPDATE e no AuditLog", async () => {
    await applyProtocol(asTx(tx), {
      ...base,
      court: "1ª Vara do Trabalho de Caxias do Sul",
      state: "RS",
      district: "Caxias do Sul",
      rito: "SUMARISSIMO",
      segredoJustica: true,
      claimValue: 35000,
      adversePartyIds: [4, 4],
    });
    expect(tx.process.updateMany.mock.calls[0][0].data).toEqual({
      processNumber: DIGITS,
      status: "em_andamento",
      court: "1ª Vara do Trabalho de Caxias do Sul",
      state: "RS",
      district: "Caxias do Sul",
      rito: "SUMARISSIMO",
      segredoJustica: true,
      claimValue: 35000,
    });
    expect(tx.adverseParty.count).toHaveBeenCalledWith({
      where: { id: { in: [4] }, tenantId: "t1" },
    });
    expect(tx.process.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { adverseParties: { set: [{ id: 4 }] } },
    });
    expect(tx.auditLog.create.mock.calls[1][0].data.changes).toMatchObject({
      rito: "SUMARISSIMO",
      segredoJustica: true,
      adversePartyIds: [4],
    });
  });

  it("rito fora da lista da área: 400 antes do UPDATE", async () => {
    await expect(
      applyProtocol(asTx(tx), { ...base, rito: "COMUM" }),
    ).rejects.toMatchObject({ status: 400 });
    expect(tx.process.updateMany).not.toHaveBeenCalled();
  });
});
