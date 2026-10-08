import { beforeEach, describe, expect, it, vi } from "vitest";

const financialEntry = vi.hoisted(() => ({
  aggregate: vi.fn(),
  findMany: vi.fn(),
  findFirst: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deleteMany: vi.fn(),
  count: vi.fn(),
  // Referência de coluna (pagamento parcial compara paidAmount x amount).
  fields: { amount: "FinancialEntry.amount" },
}));
const client = vi.hoisted(() => ({ findFirst: vi.fn() }));
const process = vi.hoisted(() => ({ findFirst: vi.fn() }));
const lawyer = vi.hoisted(() => ({ findMany: vi.fn().mockResolvedValue([]) }));
const agreementInstallment = vi.hoisted(() => ({ count: vi.fn() }));
const financialRecurrence = vi.hoisted(() => ({ findFirst: vi.fn() }));
// $transaction real o bastante para os testes: roda o callback passando um
// `tx` com os mesmos mocks (equivalente ao comportamento real do Prisma).
const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (tx: unknown) => unknown) =>
    cb({ financialEntry, client, process, lawyer }),
  ),
);

vi.mock("@/lib/prisma", () => ({
  prisma: {
    financialEntry,
    client,
    process,
    lawyer,
    agreementInstallment,
    financialRecurrence,
    $transaction,
  },
}));
vi.mock("@/lib/audit", () => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));

import {
  computeSummary,
  createEntries,
  deleteEntry,
  deleteTitle,
  getEntry,
  listEntries,
  updateEntry,
} from "./finance-repository";
import {
  createEntrySchema,
  listEntriesQuerySchema,
  type EntryCreateInput,
} from "./validation";

const TENANT = "karine";

describe("computeSummary — receita real do escritório (Financeiro geral e ficha do cliente)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lançamento comum soma o próprio amount, como sempre", async () => {
    financialEntry.findMany
      .mockResolvedValueOnce([
        { amount: 500, paidAmount: null, agreementInstallment: null },
      ]) // receitasPagas
      .mockResolvedValueOnce([{ amount: 200, agreementInstallment: null }]) // receitasAbertas
      .mockResolvedValueOnce([]) // despesasPagas
      .mockResolvedValueOnce([]) // despesasAbertas (a pagar)
      .mockResolvedValueOnce([
        // periodo (carteira inteira, sem from/to): mesmas duas receitas,
        // agora com paidAt/dueDate — é a fonte do bloco "previsto do período".
        {
          amount: 500,
          paidAmount: null,
          paidAt: new Date("2026-08-01T12:00:00-03:00"),
          dueDate: new Date("2026-07-25T12:00:00-03:00"),
          agreementInstallment: null,
        },
        {
          amount: 200,
          paidAmount: null,
          paidAt: null,
          dueDate: new Date("2099-01-01T12:00:00-03:00"),
          agreementInstallment: null,
        },
      ]) // periodo — receitas
      .mockResolvedValueOnce([]); // periodo — despesas

    await expect(computeSummary(TENANT)).resolves.toEqual({
      aReceber: 200,
      recebido: 500,
      aPagar: 0,
      pago: 0,
      saldo: 500,
      periodo: {
        bruto: 700,
        parceiros: 0,
        previsto: 700,
        recebido: 500,
        brutoRecebido: 500,
        parceirosRecebido: 0,
        aReceber: 200,
        atrasado: 0,
        despesas: 0,
        despesasPagas: 0,
        saldo: 500,
        from: null,
        to: null,
      },
    });
  });

  it("parcela de acordo com repasse ao cliente conta só honorários+sucumbência, nunca o valor bruto (Épico 01)", async () => {
    financialEntry.findMany
      .mockResolvedValueOnce([
        // R$30.000 recebidos, mas só R$9.000 são honorários do escritório.
        {
          amount: 30_000,
          paidAmount: 30_000,
          agreementInstallment: { feeAmount: 9_000, succumbencyFeeAmount: 0 },
        },
      ])
      .mockResolvedValueOnce([
        {
          amount: 30_000,
          agreementInstallment: {
            feeAmount: 9_000,
            succumbencyFeeAmount: 1_000,
          },
        },
      ])
      .mockResolvedValueOnce([]) // despesasPagas
      .mockResolvedValueOnce([]) // despesasAbertas (a pagar)
      .mockResolvedValueOnce([
        // periodo: mesma parcela paga (feeAmount 9k) + a mesma parcela em
        // aberto (feeAmount 9k + sucumbência 1k) — nunca o bruto de R$30k.
        {
          amount: 30_000,
          paidAmount: 30_000,
          paidAt: new Date("2026-08-01T12:00:00-03:00"),
          dueDate: new Date("2026-07-20T12:00:00-03:00"),
          agreementInstallment: { feeAmount: 9_000, succumbencyFeeAmount: 0 },
        },
        {
          amount: 30_000,
          paidAmount: null,
          paidAt: null,
          dueDate: new Date("2099-01-01T12:00:00-03:00"),
          agreementInstallment: {
            feeAmount: 9_000,
            succumbencyFeeAmount: 1_000,
          },
        },
      ]) // periodo — receitas
      .mockResolvedValueOnce([]); // periodo — despesas

    await expect(computeSummary(TENANT)).resolves.toEqual({
      aReceber: 10_000,
      recebido: 9_000,
      aPagar: 0,
      pago: 0,
      saldo: 9_000,
      periodo: {
        bruto: 19_000,
        parceiros: 0,
        previsto: 19_000,
        recebido: 9_000,
        brutoRecebido: 9_000,
        parceirosRecebido: 0,
        aReceber: 10_000,
        atrasado: 0,
        despesas: 0,
        despesasPagas: 0,
        saldo: 9_000,
        from: null,
        to: null,
      },
    });
  });

  it("item 12: card Recebido — bruto, parte dos parceiros e líquido, proporcional no parcial", async () => {
    // Parcela de R$ 2.000 (honorários 2.000), parceiro 50%; R$ 500 recebidos.
    const withPartner = {
      amount: 2000,
      paidAmount: 500,
      paidAt: new Date("2026-10-01T12:00:00-03:00"),
      dueDate: new Date("2026-09-25T12:00:00-03:00"),
      agreementInstallment: {
        feeAmount: 2000,
        succumbencyFeeAmount: 0,
        agreement: {
          process: {
            partnerLawyers: [
              {
                participationType: "percentual_contratual",
                percentage: 50,
                includeSuccumbency: true,
              },
            ],
          },
        },
      },
    };
    financialEntry.findMany
      .mockResolvedValueOnce([withPartner]) // receitasPagas
      .mockResolvedValueOnce([withPartner]) // receitasAbertas (saldo do parcial)
      .mockResolvedValueOnce([]) // despesasPagas
      .mockResolvedValueOnce([]) // despesasAbertas
      .mockResolvedValueOnce([withPartner]) // periodo — receitas
      .mockResolvedValueOnce([]); // periodo — despesas

    const summary = await computeSummary(TENANT);
    expect(summary.recebido).toBe(250);
    expect(summary.aReceber).toBe(750);
    expect(summary.periodo).toMatchObject({
      brutoRecebido: 500,
      parceirosRecebido: 250,
      recebido: 250,
    });
  });

  it("filtra por clientId quando informado (ficha do cliente)", async () => {
    financialEntry.findMany.mockResolvedValue([]);
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });

    await computeSummary(TENANT, 42);

    expect(financialEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ clientId: 42 }),
      }),
    );
  });

  it("Fase 1.2: toda query base é filtrada por tenantId (anti-IDOR de agregado)", async () => {
    financialEntry.findMany.mockResolvedValue([]);
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });

    await computeSummary(TENANT);

    expect(financialEntry.findMany.mock.calls.length).toBeGreaterThan(0);
    for (const [args] of financialEntry.findMany.mock.calls) {
      expect(args.where).toMatchObject({ tenantId: TENANT });
    }
  });
});

describe("createEntries — cliente opcional para despesa (Épico 01)", () => {
  beforeEach(() => vi.clearAllMocks());

  const baseRow = {
    id: 1,
    type: "despesa",
    description: "Pró-labore",
    amount: 3000,
    dueDate: new Date("2026-08-05"),
    paidAt: null,
    paidAmount: null,
    canceledAt: null,
    cancelReason: null,
    category: "pro_labore",
    paymentMethod: null,
    notes: null,
    clientId: null,
    processId: null,
    installmentGroupId: null,
    installmentNumber: 1,
    installmentTotal: 1,
    partnerLawyerId: null,
    createdById: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    client: null,
    process: null,
  };

  it("cria despesa administrativa sem consultar/exigir cliente", async () => {
    financialEntry.create.mockResolvedValueOnce(baseRow);

    const result = await createEntries(
      {
        type: "despesa",
        description: "Pró-labore",
        amount: 3000,
        dueDate: "2026-08-05",
        category: "pro_labore",
      } as EntryCreateInput,
      TENANT,
    );

    expect(client.findFirst).not.toHaveBeenCalled();
    expect(financialEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ clientId: null, tenantId: TENANT }),
      }),
    );
    expect(result[0].clientId).toBeNull();
  });

  it("cria despesa com cliente e processo vinculados (custas processuais)", async () => {
    client.findFirst.mockResolvedValueOnce({ id: 1 });
    process.findFirst.mockResolvedValueOnce({ id: 7 });
    financialEntry.create.mockResolvedValueOnce({
      ...baseRow,
      description: "Custas processuais",
      category: "custas_processuais",
      clientId: 1,
      processId: 7,
      client: { name: "João Silva" },
    });

    const result = await createEntries(
      {
        type: "despesa",
        description: "Custas processuais",
        amount: 450,
        dueDate: "2026-08-05",
        category: "custas_processuais",
        clientId: 1,
        processId: 7,
      } as EntryCreateInput,
      TENANT,
    );

    expect(result[0].clientId).toBe(1);
    expect(result[0].clientName).toBe("João Silva");
  });

  it("rejeita processo vinculado sem cliente informado", async () => {
    await expect(
      createEntries(
        {
          type: "despesa",
          description: "Custas processuais",
          amount: 100,
          dueDate: "2026-08-05",
          processId: 7,
        } as EntryCreateInput,
        TENANT,
      ),
    ).rejects.toThrow("Informe o cliente para vincular o processo");
    expect(financialEntry.create).not.toHaveBeenCalled();
  });

  it("Fase 1.2O: cliente de outro tenant faz o lançamento ser rejeitado (cross-tenant via relação)", async () => {
    client.findFirst.mockResolvedValueOnce(null); // não encontrado NESTE tenant

    await expect(
      createEntries(
        {
          type: "despesa",
          description: "Custas processuais",
          amount: 100,
          dueDate: "2026-08-05",
          clientId: 999,
        } as EntryCreateInput,
        TENANT,
      ),
    ).rejects.toThrow("Cliente não encontrado");
    expect(client.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 999, tenantId: TENANT },
      }),
    );
    expect(financialEntry.create).not.toHaveBeenCalled();
  });
});

describe("createEntries — avisos que pedem confirmação (itens 1, 3 e 5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    lawyer.findMany.mockResolvedValue([]);
  });

  const createdRow = {
    id: 1,
    type: "despesa",
    description: "x",
    amount: 1000,
    dueDate: new Date("2026-10-05T15:00:00.000Z"),
    paidAt: null,
    paidAmount: null,
    canceledAt: null,
    installmentNumber: 1,
    installmentTotal: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    client: null,
    process: null,
  };

  it("item 1: despesa que cita parceiro pede confirmação; confirmada, grava", async () => {
    lawyer.findMany.mockResolvedValue([{ id: 4, name: "Juliano Ferreira" }]);
    const input = {
      type: "despesa",
      description: "Repasse Juliano — acordo Harrisson",
      amount: 1000,
      dueDate: "2026-10-05",
    } as EntryCreateInput;

    await expect(createEntries(input, TENANT)).rejects.toMatchObject({
      status: 409,
      payload: { warnings: [{ code: "PARTNER_NAME" }] },
    });
    expect(financialEntry.create).not.toHaveBeenCalled();

    financialEntry.create.mockResolvedValueOnce(createdRow);
    await createEntries({ ...input, confirm: ["PARTNER_NAME"] }, TENANT);
    expect(financialEntry.create).toHaveBeenCalledTimes(1);
  });

  it("item 3: parcelamento igual do mesmo cliente nos mesmos meses pede confirmação", async () => {
    client.findFirst.mockResolvedValue({ id: 1 });
    financialEntry.findMany.mockResolvedValueOnce(
      ["2025-12", "2026-01", "2026-02"].map((month) => ({
        installmentGroupId: "milena-1",
        description: "Honorários Milena",
        amount: 800,
        dueDate: new Date(`${month}-10T15:00:00.000Z`),
      })),
    );

    await expect(
      createEntries(
        {
          type: "receita",
          clientId: 1,
          description: "Honorários Milena",
          amount: 2400,
          dueDate: "2025-12-10",
          installmentCount: 3,
        } as EntryCreateInput,
        TENANT,
        9,
        undefined,
        { now: new Date("2026-10-08T15:00:00.000Z") },
      ),
    ).rejects.toMatchObject({
      status: 409,
      payload: { warnings: [{ code: "DUPLICATE_PLAN" }] },
    });
    expect(financialEntry.create).not.toHaveBeenCalled();
  });

  it("item 5: vencimento com ano fora da faixa pede confirmação", async () => {
    await expect(
      createEntries(
        {
          type: "despesa",
          description: "Aluguel",
          amount: 1000,
          dueDate: "2062-10-05",
        } as EntryCreateInput,
        TENANT,
        9,
        undefined,
        { now: new Date("2026-10-08T15:00:00.000Z") },
      ),
    ).rejects.toMatchObject({
      status: 409,
      payload: { warnings: [{ code: "DATE_RANGE" }] },
    });
  });

  it("item 10: criar já parcial grava paidAt e paidAmount", async () => {
    financialEntry.create.mockResolvedValueOnce(createdRow);
    await createEntries(
      {
        type: "despesa",
        description: "Aluguel",
        amount: 1000,
        dueDate: "2026-10-05",
        status: "parcial",
        paidAt: "2026-10-05",
        paidAmount: 400,
      } as EntryCreateInput,
      TENANT,
    );
    expect(financialEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          paidAmount: 400,
          paidAt: expect.any(Date),
        }),
      }),
    );
  });
});

describe("deleteEntry — BUG-006 (nunca apaga lançamento pago, mesmo sob corrida)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("exclui normalmente quando o lançamento não está pago", async () => {
    financialEntry.findFirst.mockResolvedValueOnce({
      id: 1,
      clientId: null,
      amount: 100,
      paidAt: null,
      agreementInstallment: null,
    });
    financialEntry.deleteMany.mockResolvedValueOnce({ count: 1 });

    await expect(deleteEntry(1, TENANT, 9)).resolves.toBeUndefined();
    expect(financialEntry.deleteMany).toHaveBeenCalledWith({
      where: {
        id: 1,
        tenantId: TENANT,
        paidAt: null,
        recurrenceId: null,
        canceledPaidAt: null,
      },
    });
  });

  it("F2: ocorrência de despesa recorrente não é excluída — orienta cancelar", async () => {
    financialEntry.findFirst.mockResolvedValueOnce({
      id: 1,
      clientId: null,
      amount: 100,
      paidAt: null,
      agreementInstallment: null,
      recurrenceId: 7,
      recurrencePeriod: "2026-10",
    });

    await expect(deleteEntry(1, TENANT, 9)).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('Use "Cancelar"'),
    });
    expect(financialEntry.deleteMany).not.toHaveBeenCalled();
  });

  it("rejeita de cara quando já está pago no snapshot lido (caso comum)", async () => {
    financialEntry.findFirst.mockResolvedValueOnce({
      id: 1,
      clientId: null,
      amount: 100,
      paidAt: new Date(),
      agreementInstallment: null,
    });

    await expect(deleteEntry(1, TENANT, 9)).rejects.toThrow(
      /já foi recebido\/pago/,
    );
    expect(financialEntry.deleteMany).not.toHaveBeenCalled();
  });

  it("BUG-006: mesmo com paidAt=null no snapshot, se a baixa concorrente já comitou o delete condicional casa 0 linhas — nunca apaga", async () => {
    // Simula a corrida: o findFirst leu "não pago", mas entre essa leitura
    // e o DELETE outra requisição deu baixa e comitou primeiro. O DELETE
    // condicional (`WHERE id AND paidAt IS NULL`) não casa nenhuma linha —
    // é isso que o mock reproduz.
    financialEntry.findFirst.mockResolvedValueOnce({
      id: 1,
      clientId: null,
      amount: 100,
      paidAt: null, // "não pago" no instante da leitura
      agreementInstallment: null,
    });
    financialEntry.deleteMany.mockResolvedValueOnce({ count: 0 }); // baixa concorrente venceu a corrida

    await expect(deleteEntry(1, TENANT, 9)).rejects.toThrow(
      /já foi recebido\/pago/,
    );
  });

  it("Fase 1.2: busca sempre filtrada por tenantId — nunca só por id (anti-IDOR)", async () => {
    financialEntry.findFirst.mockResolvedValueOnce(null);

    await expect(deleteEntry(999, TENANT, 9)).rejects.toThrow(
      "Lançamento não encontrado",
    );
    expect(financialEntry.findFirst).toHaveBeenCalledWith({
      where: { id: 999, tenantId: TENANT },
      include: expect.anything(),
    });
  });
});

describe("deleteTitle — BUG-006 (título parcelado: tudo ou nada)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("exclui o título inteiro quando nenhuma parcela está paga", async () => {
    financialEntry.findFirst.mockResolvedValueOnce({
      installmentGroupId: "g1",
      clientId: null,
    });
    agreementInstallment.count.mockResolvedValueOnce(0); // não pertence a acordo
    financialEntry.count.mockResolvedValueOnce(0); // pré-checagem: nenhuma paga
    financialEntry.count.mockResolvedValueOnce(3); // totalCount dentro da transação
    financialEntry.deleteMany.mockResolvedValueOnce({ count: 3 }); // deletou as 3

    await expect(deleteTitle(1, TENANT, 9)).resolves.toBeUndefined();
  });

  it("BUG-006: parcela paga entre a checagem e o delete faz abortar a transação inteira (nenhuma parcela é apagada)", async () => {
    financialEntry.findFirst.mockResolvedValueOnce({
      installmentGroupId: "g1",
      clientId: null,
    });
    agreementInstallment.count.mockResolvedValueOnce(0);
    financialEntry.count.mockResolvedValueOnce(0); // pré-checagem: nenhuma paga ainda
    // Dentro da transação: totalCount=3, mas uma foi paga entre a
    // pré-checagem e o delete condicional — só 2 casam `paidAt: null`.
    financialEntry.count.mockResolvedValueOnce(3); // totalCount
    financialEntry.deleteMany.mockResolvedValueOnce({ count: 2 }); // deletedCount < totalCount

    await expect(deleteTitle(1, TENANT, 9)).rejects.toThrow(
      /parcelas recebidas/,
    );
  });
});

describe("getEntry — origem de despesa recorrente (F3, só leitura)", () => {
  beforeEach(() => vi.clearAllMocks());

  const row = (overrides: Record<string, unknown>) => ({
    id: 101,
    tenantId: TENANT,
    type: "despesa",
    description: "OpenAI",
    amount: 100,
    paidAmount: null,
    dueDate: new Date("2026-10-20T15:00:00.000Z"),
    paidAt: null,
    canceledAt: null,
    createdAt: new Date("2026-09-15T15:00:00.000Z"),
    updatedAt: new Date("2026-09-15T15:00:00.000Z"),
    installmentGroupId: null,
    installmentNumber: 1,
    installmentTotal: 1,
    recurrenceId: null,
    recurrencePeriod: null,
    client: null,
    process: null,
    ...overrides,
  });

  it("ocorrência traz a regra (id, descrição, status) do MESMO tenant", async () => {
    financialEntry.findFirst.mockResolvedValueOnce(
      row({ recurrenceId: 7, recurrencePeriod: "2026-10" }),
    );
    financialRecurrence.findFirst.mockResolvedValueOnce({
      id: 7,
      description: "OpenAI",
      status: "ATIVA",
    });
    const result = await getEntry(101, TENANT);
    expect(result?.recurrence).toEqual({
      id: 7,
      description: "OpenAI",
      status: "ATIVA",
    });
    expect(financialRecurrence.findFirst).toHaveBeenCalledWith({
      where: { id: 7, tenantId: TENANT },
      select: { id: true, description: true, status: true },
    });
    expect(result?.entry).toMatchObject({
      recurrenceId: 7,
      recurrencePeriod: "2026-10",
    });
  });

  it("lançamento comum: recurrence nulo e nenhuma consulta extra", async () => {
    financialEntry.findFirst.mockResolvedValueOnce(row({}));
    const result = await getEntry(101, TENANT);
    expect(result?.recurrence).toBeNull();
    expect(financialRecurrence.findFirst).not.toHaveBeenCalled();
  });
});

describe("receita com cliente a vincular (item 14)", () => {
  beforeEach(() => vi.clearAllMocks());

  const pendingRow = {
    id: 290,
    type: "receita",
    description: "Honorários — consulta",
    amount: 800,
    dueDate: new Date("2026-10-05T12:00:00-03:00"),
    paidAt: null,
    paidAmount: null,
    canceledAt: null,
    canceledPaidAt: null,
    canceledPaidAmount: null,
    cancelReason: null,
    category: "honorarios_contratuais",
    paymentMethod: null,
    notes: null,
    clientId: null,
    processId: null,
    installmentGroupId: null,
    installmentNumber: 1,
    installmentTotal: 1,
    partnerLawyerId: null,
    createdById: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    client: null,
    process: null,
  };

  it("schema: receita sem cliente só com clientPending explícito", () => {
    const base = {
      type: "receita",
      description: "Honorários — consulta",
      amount: 800,
      dueDate: "2026-10-05",
    };
    expect(createEntrySchema.safeParse(base).success).toBe(false);
    expect(
      createEntrySchema.safeParse({ ...base, clientPending: true }).success,
    ).toBe(true);
    expect(
      createEntrySchema.safeParse({ ...base, clientPending: true, clientId: 3 })
        .success,
    ).toBe(false);
    expect(
      createEntrySchema.safeParse({
        ...base,
        type: "despesa",
        clientPending: true,
      }).success,
    ).toBe(false);
  });

  it("cria sem cliente, sem gravar clientPending, e o DTO sai marcado", async () => {
    financialEntry.create.mockResolvedValueOnce(pendingRow);
    const parsed = createEntrySchema.parse({
      type: "receita",
      description: "Honorários — consulta",
      amount: 800,
      dueDate: "2026-10-05",
      clientPending: true,
    });
    const [entry] = await createEntries(parsed, TENANT, 1, undefined, {
      skipWarnings: true,
    });
    const data = financialEntry.create.mock.calls[0][0].data;
    expect(data.clientId).toBeNull();
    expect(data).not.toHaveProperty("clientPending");
    expect(entry.clientPending).toBe(true);
  });

  it("filtro clientPending=true lista só receitas sem cliente", async () => {
    financialEntry.count.mockResolvedValue(0);
    financialEntry.findMany.mockResolvedValue([]);
    financialEntry.aggregate.mockResolvedValue({ _sum: {} });
    await listEntries(
      listEntriesQuerySchema.parse({ clientPending: "true" }),
      TENANT,
    );
    expect(financialEntry.count.mock.calls[0][0].where.AND).toContainEqual({
      type: "receita",
      clientId: null,
    });
  });

  it("receita a vincular pode ser baixada sem cliente (antes: 'Vincule um cliente')", async () => {
    financialEntry.findFirst.mockResolvedValueOnce({
      ...pendingRow,
      agreementInstallment: null,
    });
    financialEntry.update.mockResolvedValueOnce({
      ...pendingRow,
      paidAt: new Date("2026-10-06T12:00:00-03:00"),
      paidAmount: 800,
    });
    const entry = await updateEntry(
      290,
      TENANT,
      { paid: true, paidAt: "2026-10-06" },
      1,
    );
    expect(entry.status).toBe("pago");
    expect(entry.clientPending).toBe(true);
  });

  it("vincular depois: PATCH clientId confere o cliente no tenant e grava", async () => {
    financialEntry.findFirst.mockResolvedValueOnce({
      ...pendingRow,
      agreementInstallment: null,
    });
    client.findFirst.mockResolvedValueOnce({ id: 55 });
    financialEntry.update.mockResolvedValueOnce({
      ...pendingRow,
      clientId: 55,
      client: { name: "Eudis" },
    });
    const entry = await updateEntry(290, TENANT, { clientId: 55 }, 1);
    expect(client.findFirst).toHaveBeenCalledWith({
      where: { id: 55, tenantId: TENANT },
      select: { id: true },
    });
    expect(financialEntry.update.mock.calls[0][0].data).toMatchObject({
      clientId: 55,
    });
    expect(entry.clientPending).toBe(false);
  });

  it("vincular a cliente de outro tenant: 404, nada gravado", async () => {
    financialEntry.findFirst.mockResolvedValueOnce({
      ...pendingRow,
      agreementInstallment: null,
    });
    client.findFirst.mockResolvedValueOnce(null);
    await expect(
      updateEntry(290, TENANT, { clientId: 999 }, 1),
    ).rejects.toMatchObject({ status: 404 });
    expect(financialEntry.update).not.toHaveBeenCalled();
  });
});
