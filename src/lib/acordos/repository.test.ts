import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const agreement = vi.hoisted(() => ({
  findMany: vi.fn(),
  findFirst: vi.fn(),
  delete: vi.fn(),
}));
const agreementInstallment = vi.hoisted(() => ({
  findMany: vi.fn(),
  deleteMany: vi.fn(),
}));
const financialEntry = vi.hoisted(() => ({ deleteMany: vi.fn() }));
// $transaction real o bastante para os testes: roda o callback passando um
// `tx` com os mesmos mocks (equivalente ao comportamento real do Prisma).
const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (tx: unknown) => unknown) =>
    cb({ agreement, agreementInstallment, financialEntry }),
  ),
);

vi.mock("@/lib/prisma", () => ({
  prisma: { agreement, agreementInstallment, financialEntry, $transaction },
}));
vi.mock("@/lib/audit", () => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));

import { deleteAgreement, listAgreements } from "./repository";
import { agreementFiltersSchema } from "./validation";

const TENANT = "karine";

function filters(overrides: Record<string, unknown> = {}) {
  return agreementFiltersSchema.parse({ page: "1", ...overrides });
}

function installment(
  overrides: {
    id?: number;
    financialEntry?: Record<string, unknown>;
  } = {},
) {
  return {
    id: overrides.id ?? 1,
    financialEntry: {
      amount: 300,
      dueDate: new Date("2026-09-05T12:00:00-03:00"),
      paidAt: null,
      paidAmount: null,
      canceledAt: null,
      ...(overrides.financialEntry ?? {}),
    },
  };
}

function agreementRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    agreementNumber: "2026-000001",
    type: "receita",
    clientId: 1,
    client: { name: "Ana", company: null },
    processId: null,
    process: null,
    responsibleId: null,
    responsible: null,
    createdAt: new Date("2026-01-01T12:00:00-03:00"),
    updatedAt: new Date("2026-01-01T12:00:00-03:00"),
    installments: [installment()],
    ...overrides,
  };
}

describe("listAgreements — período global dos indicadores", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    agreement.findMany.mockResolvedValue([]);
    agreementInstallment.findMany.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("sem período informado, usa o mês corrente (São Paulo)", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-15T12:00:00-03:00"));

    const result = await listAgreements(filters(), TENANT);

    expect(result.period).toEqual({ month: 8, year: 2026 });
    expect(agreementInstallment.findMany.mock.calls[0][0].where).toEqual({
      agreement: { tenantId: TENANT },
      financialEntry: {
        dueDate: {
          gte: new Date("2026-08-01T00:00:00-03:00"),
          lt: new Date("2026-09-01T00:00:00-03:00"),
        },
      },
    });
  });

  it("com periodYear e sem periodMonth, usa o ano inteiro", async () => {
    const result = await listAgreements(
      filters({ periodYear: "2025" }),
      TENANT,
    );

    expect(result.period).toEqual({ month: null, year: 2025 });
    expect(agreementInstallment.findMany.mock.calls[0][0].where).toEqual({
      agreement: { tenantId: TENANT },
      financialEntry: {
        dueDate: {
          gte: new Date("2025-01-01T00:00:00-03:00"),
          lt: new Date("2026-01-01T00:00:00-03:00"),
        },
      },
    });
  });

  it("ignora status/busca/vencimento da tabela ao calcular os indicadores — só clientId/processId escopam", async () => {
    await listAgreements(
      filters({
        status: "atrasado",
        q: "joão",
        from: "2026-01-01",
        to: "2026-01-31",
        clientId: "42",
        periodMonth: "3",
        periodYear: "2026",
      }),
      TENANT,
    );

    expect(agreementInstallment.findMany.mock.calls[0][0].where).toEqual({
      agreement: { tenantId: TENANT, clientId: 42 },
      financialEntry: {
        dueDate: {
          gte: new Date("2026-03-01T00:00:00-03:00"),
          lt: new Date("2026-04-01T00:00:00-03:00"),
        },
      },
    });
  });
});

describe("listAgreements — indicadores separados por natureza (escritório x cliente)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    agreement.findMany.mockResolvedValue([]);
  });

  it("separa o pago em receita do escritório (honorários+sucumbência) e valor do cliente — nunca o bruto", async () => {
    agreementInstallment.findMany.mockResolvedValue([
      {
        feeAmount: 300,
        succumbencyFeeAmount: 100,
        // Processo sem advogado parceiro — escritório fica com 100%.
        agreement: { process: null },
        financialEntry: {
          amount: 1000,
          dueDate: new Date("2026-08-05T12:00:00-03:00"),
          paidAt: new Date("2026-08-05T12:00:00-03:00"),
          paidAmount: 1000,
          canceledAt: null,
        },
      },
    ]);

    const result = await listAgreements(filters(), TENANT);

    expect(result.totals.office.pago).toBe(400);
    expect(result.totals.client.pago).toBe(700);
    expect(result.totals.office.previsto).toBe(400);
    expect(result.totals.client.previsto).toBe(700);
  });

  it("classifica pendente/atrasado usando a mesma separação", async () => {
    agreementInstallment.findMany.mockResolvedValue([
      {
        // Vencida (sem pagamento) — cai em "atrasado".
        feeAmount: 200,
        succumbencyFeeAmount: 0,
        agreement: { process: null },
        financialEntry: {
          amount: 500,
          dueDate: new Date("2020-01-01T12:00:00-03:00"),
          paidAt: null,
          paidAmount: null,
          canceledAt: null,
        },
      },
    ]);

    const result = await listAgreements(filters(), TENANT);

    expect(result.totals.office.atrasado).toBe(200);
    expect(result.totals.client.atrasado).toBe(300);
    expect(result.totals.office.pago).toBe(0);
    expect(result.totals.client.pago).toBe(0);
  });

  it("parcela paga em parte: o recebido vai para pago e o saldo continua a receber", async () => {
    agreementInstallment.findMany.mockResolvedValue([
      {
        feeAmount: 300,
        succumbencyFeeAmount: 100,
        agreement: { process: null },
        financialEntry: {
          amount: 1000,
          dueDate: new Date("2099-08-05T12:00:00-03:00"),
          paidAt: new Date("2026-08-05T12:00:00-03:00"),
          paidAmount: 250,
          canceledAt: null,
        },
      },
    ]);

    const result = await listAgreements(filters(), TENANT);

    // 25% recebido: escritório 400 -> 100 pago / 300 pendente; cliente 700
    // -> 175 / 525.
    expect(result.totals.office.pago).toBeCloseTo(100);
    expect(result.totals.office.pendente).toBeCloseTo(300);
    expect(result.totals.client.pago).toBeCloseTo(175);
    expect(result.totals.client.pendente).toBeCloseTo(525);
    expect(result.totals.office.previsto).toBe(400);
  });

  it("parcela cancelada não entra em nenhum dos dois totais", async () => {
    agreementInstallment.findMany.mockResolvedValue([
      {
        feeAmount: 300,
        succumbencyFeeAmount: 0,
        financialEntry: {
          amount: 1000,
          dueDate: new Date("2026-08-05T12:00:00-03:00"),
          paidAt: null,
          paidAmount: null,
          canceledAt: new Date("2026-08-01T12:00:00-03:00"),
        },
      },
    ]);

    const result = await listAgreements(filters(), TENANT);

    expect(result.totals.office).toEqual({
      previsto: 0,
      pago: 0,
      pendente: 0,
      atrasado: 0,
    });
    expect(result.totals.client).toEqual({
      previsto: 0,
      pago: 0,
      pendente: 0,
      atrasado: 0,
    });
  });
});

describe("listAgreements — agrupamento por acordo (uma linha por acordo)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    agreementInstallment.findMany.mockResolvedValue([]);
  });

  it("um acordo com várias parcelas vira UMA linha, com valor total e contagem agregados", async () => {
    agreement.findMany.mockResolvedValue([
      agreementRow({
        installments: [
          installment({
            id: 1,
            financialEntry: {
              amount: 300,
              dueDate: new Date("2026-09-05T12:00:00-03:00"),
              paidAt: null,
              paidAmount: null,
              canceledAt: null,
            },
          }),
          installment({
            id: 2,
            financialEntry: {
              amount: 300,
              dueDate: new Date("2026-10-05T12:00:00-03:00"),
              paidAt: null,
              paidAmount: null,
              canceledAt: null,
            },
          }),
          installment({
            id: 3,
            financialEntry: {
              amount: 300,
              dueDate: new Date("2026-11-05T12:00:00-03:00"),
              paidAt: null,
              paidAmount: null,
              canceledAt: null,
            },
          }),
        ],
      }),
    ]);

    const result = await listAgreements(filters(), TENANT);

    expect(result.rows).toHaveLength(1);
    expect(result.total).toBe(1);
    expect(result.rows[0].installmentCount).toBe(3);
    expect(result.rows[0].totalAmount).toBe(900);
    expect(result.rows[0].paidCount).toBe(0);
  });

  it("a paginação conta acordos, não parcelas — um acordo de 13 parcelas ocupa 1 vaga, não 13", async () => {
    agreement.findMany.mockResolvedValue([
      agreementRow({
        installments: Array.from({ length: 13 }, (_, index) =>
          installment({
            id: index + 1,
            financialEntry: {
              amount: 100,
              dueDate: new Date(2026, 8 + index, 5, 12),
              paidAt: null,
              paidAmount: null,
              canceledAt: null,
            },
          }),
        ),
      }),
    ]);

    const result = await listAgreements(filters(), TENANT);

    expect(result.total).toBe(1);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].installmentCount).toBe(13);
  });

  it("próximo vencimento ignora parcelas pagas e canceladas", async () => {
    agreement.findMany.mockResolvedValue([
      agreementRow({
        installments: [
          installment({
            id: 1,
            financialEntry: {
              amount: 100,
              dueDate: new Date("2026-01-01T12:00:00-03:00"),
              paidAt: new Date("2026-01-01T12:00:00-03:00"),
              paidAmount: 100,
              canceledAt: null,
            },
          }),
          installment({
            id: 2,
            financialEntry: {
              amount: 100,
              dueDate: new Date("2026-02-01T12:00:00-03:00"),
              paidAt: null,
              paidAmount: null,
              canceledAt: new Date("2026-01-15T12:00:00-03:00"),
            },
          }),
          installment({
            id: 3,
            financialEntry: {
              amount: 100,
              dueDate: new Date("2026-03-01T12:00:00-03:00"),
              paidAt: null,
              paidAmount: null,
              canceledAt: null,
            },
          }),
        ],
      }),
    ]);

    const result = await listAgreements(filters(), TENANT);

    expect(result.rows[0].nextDueDate).toBe(
      new Date("2026-03-01T12:00:00-03:00").toISOString(),
    );
  });

  it("filtra pelo status agregado do acordo (não pelo status de uma parcela)", async () => {
    agreement.findMany.mockResolvedValue([
      agreementRow({
        id: 1,
        installments: [
          installment({
            financialEntry: {
              amount: 100,
              dueDate: new Date("2026-01-01T12:00:00-03:00"),
              paidAt: new Date("2026-01-01T12:00:00-03:00"),
              paidAmount: 100,
              canceledAt: null,
            },
          }),
        ],
      }),
      agreementRow({
        id: 2,
        installments: [
          installment({
            financialEntry: {
              amount: 100,
              dueDate: new Date("2099-01-01T12:00:00-03:00"),
              paidAt: null,
              paidAmount: null,
              canceledAt: null,
            },
          }),
        ],
      }),
    ]);

    const result = await listAgreements(filters({ status: "quitado" }), TENANT);

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].id).toBe(1);
  });

  it("parcela paga em parte deixa o acordo 'parcial': soma o recebido, não conta como paga e segue no próximo vencimento", async () => {
    const partialDue = new Date("2026-01-01T12:00:00-03:00");
    agreement.findMany.mockResolvedValue([
      agreementRow({
        installments: [
          installment({
            id: 1,
            financialEntry: {
              amount: 100,
              dueDate: partialDue,
              paidAt: new Date("2026-01-01T12:00:00-03:00"),
              paidAmount: 40,
              canceledAt: null,
            },
          }),
          installment({
            id: 2,
            financialEntry: {
              amount: 100,
              dueDate: new Date("2026-01-15T12:00:00-03:00"),
              paidAt: new Date("2026-01-15T12:00:00-03:00"),
              paidAmount: 100,
              canceledAt: null,
            },
          }),
        ],
      }),
    ]);

    const result = await listAgreements(filters({ status: "parcial" }), TENANT);

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].status).toBe("parcial");
    expect(result.rows[0].paidCount).toBe(1);
    expect(result.rows[0].paidAmount).toBe(140);
    expect(result.rows[0].nextDueDate).toBe(partialDue.toISOString());
  });

  it("ordena por cliente A-Z por padrão", async () => {
    agreement.findMany.mockResolvedValue([
      agreementRow({ id: 1, client: { name: "Zeca", company: null } }),
      agreementRow({ id: 2, client: { name: "Ana", company: null } }),
    ]);

    const result = await listAgreements(filters(), TENANT);

    expect(result.rows.map((row) => row.clientName)).toEqual(["Ana", "Zeca"]);
  });

  it("ordena por número do acordo quando solicitado", async () => {
    agreement.findMany.mockResolvedValue([
      agreementRow({ id: 1, agreementNumber: "2026-000001" }),
      agreementRow({ id: 2, agreementNumber: "2026-000002" }),
    ]);

    const result = await listAgreements(
      filters({ sort: "agreementNumber", direction: "desc" }),
      TENANT,
    );

    expect(result.rows.map((row) => row.agreementNumber)).toEqual([
      "2026-000002",
      "2026-000001",
    ]);
  });
});

describe("deleteAgreement — BUG-006 (nunca apaga acordo com parcela recebida, mesmo sob corrida)", () => {
  beforeEach(() => vi.clearAllMocks());

  function agreementWithInstallments(
    entries: Array<{ financialEntryId: number; paidAt: Date | null }>,
  ) {
    return {
      id: 1,
      installments: entries.map((e) => ({
        financialEntryId: e.financialEntryId,
        financialEntry: {
          id: e.financialEntryId,
          paidAt: e.paidAt,
          canceledPaidAt: null,
        },
        _count: { partnerPayouts: 0 },
      })),
    };
  }

  it("exclui o acordo inteiro quando nenhuma parcela foi paga", async () => {
    agreement.findFirst.mockResolvedValueOnce(
      agreementWithInstallments([
        { financialEntryId: 10, paidAt: null },
        { financialEntryId: 11, paidAt: null },
      ]),
    );
    financialEntry.deleteMany.mockResolvedValueOnce({ count: 2 });

    await expect(deleteAgreement(1, TENANT, 9)).resolves.toBeUndefined();
    expect(agreementInstallment.deleteMany).toHaveBeenCalledWith({
      where: { agreementId: 1 },
    });
    expect(financialEntry.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [10, 11] }, paidAt: null, canceledPaidAt: null },
    });
    expect(agreement.delete).toHaveBeenCalledWith({ where: { id: 1 } });
  });

  it("BUG-006: parcela paga entre o findFirst e o delete condicional aborta a transação inteira — nem o acordo nem os `agreementInstallment` são apagados", async () => {
    // Snapshot lido: nenhuma paga. Mas a baixa concorrente comita antes do
    // DELETE — o WHERE `paidAt: null` do delete condicional só casa 1 das 2.
    agreement.findFirst.mockResolvedValueOnce(
      agreementWithInstallments([
        { financialEntryId: 10, paidAt: null },
        { financialEntryId: 11, paidAt: null },
      ]),
    );
    financialEntry.deleteMany.mockResolvedValueOnce({ count: 1 }); // só 1 de 2

    await expect(deleteAgreement(1, TENANT, 9)).rejects.toThrow(
      /parcelas recebidas/,
    );
    // A transação lança — `agreement.delete` nunca é chamado (e, no Postgres
    // real, o `agreementInstallment.deleteMany` já executado seria desfeito
    // junto pelo rollback da transação).
    expect(agreement.delete).not.toHaveBeenCalled();
  });

  it("acordo com todas as parcelas canceladas é apagado, inclusive o repasse", async () => {
    const canceledAt = new Date("2026-10-20T15:00:00.000Z");
    agreement.findFirst.mockResolvedValueOnce({
      id: 1,
      installments: [
        {
          id: 21,
          financialEntryId: 10,
          financialEntry: {
            id: 10,
            paidAt: null,
            canceledAt,
            canceledPaidAt: new Date("2026-10-01T15:00:00.000Z"),
          },
          _count: { partnerPayouts: 1 },
        },
      ],
    });
    financialEntry.deleteMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 1 });

    await expect(deleteAgreement(1, TENANT, 9)).resolves.toBeUndefined();
    expect(financialEntry.deleteMany).toHaveBeenNthCalledWith(1, {
      where: { partnerPayoutInstallmentId: { in: [21] } },
    });
    expect(financialEntry.deleteMany).toHaveBeenNthCalledWith(2, {
      where: { id: { in: [10] }, canceledAt: { not: null } },
    });
    expect(agreement.delete).toHaveBeenCalledWith({ where: { id: 1 } });
  });

  it("parcela ainda viva no meio de canceladas continua bloqueada", async () => {
    agreement.findFirst.mockResolvedValueOnce({
      id: 1,
      installments: [
        {
          id: 21,
          financialEntryId: 10,
          financialEntry: {
            id: 10,
            paidAt: null,
            canceledAt: new Date("2026-10-20T15:00:00.000Z"),
            canceledPaidAt: null,
          },
          _count: { partnerPayouts: 0 },
        },
        {
          id: 22,
          financialEntryId: 11,
          financialEntry: {
            id: 11,
            paidAt: new Date("2026-10-02T15:00:00.000Z"),
            canceledAt: null,
            canceledPaidAt: null,
          },
          _count: { partnerPayouts: 0 },
        },
      ],
    });

    await expect(deleteAgreement(1, TENANT, 9)).rejects.toThrow(
      /parcelas recebidas/,
    );
    expect(financialEntry.deleteMany).not.toHaveBeenCalled();
  });

  it("Fase 1.2: busca sempre filtrada por tenantId — nunca só por id (anti-IDOR)", async () => {
    agreement.findFirst.mockResolvedValueOnce(null);

    await expect(deleteAgreement(999, TENANT, 9)).rejects.toThrow(
      "Acordo não encontrado",
    );
    expect(agreement.findFirst).toHaveBeenCalledWith({
      where: { id: 999, tenantId: TENANT },
      include: expect.anything(),
    });
  });
});
