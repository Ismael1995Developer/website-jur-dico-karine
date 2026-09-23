import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * BUG-013 — o wizard tinha 4 requisições HTTP sequenciais e independentes;
 * uma falha na última deixava cliente/processo/lançamento órfãos. Estes
 * testes provam a substituição: tudo dentro de UMA `$transaction`, cliente/
 * processo resolvidos no servidor e injetados (nunca confiados ao payload),
 * e qualquer falha aborta tudo.
 */

const clientMock = vi.hoisted(() => ({ findUnique: vi.fn() }));
const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (tx: unknown) => unknown) => cb({ client: clientMock })),
);
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction, client: clientMock },
}));

const createClient = vi.hoisted(() => vi.fn());
vi.mock("@/lib/clientes/client-repository", () => ({ createClient }));

const createProcess = vi.hoisted(() => vi.fn());
vi.mock("@/lib/processos/process-repository", () => ({ createProcess }));

const createEntries = vi.hoisted(() => vi.fn());
vi.mock("@/lib/financeiro/finance-repository", () => ({ createEntries }));

const createAttendance = vi.hoisted(() => vi.fn());
vi.mock("./repository", () => ({ createAttendance }));

const { runAttendanceWizard, AttendanceWizardError } = await import("./wizard");

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    client: {
      mode: "new",
      data: { type: "PF", name: "Cliente Teste" },
    },
    attendance: { area: "trabalhista" },
    ...overrides,
  };
}

describe("runAttendanceWizard — BUG-013", () => {
  beforeEach(() => vi.clearAllMocks());

  it("cliente novo + processo + honorários + atendimento: tudo dentro de UMA $transaction, na ordem certa, com ids injetados", async () => {
    createClient.mockResolvedValue({ id: 100 });
    createProcess.mockResolvedValue({ id: 200 });
    createEntries.mockResolvedValue([{ id: 1 }]);
    createAttendance.mockResolvedValue({ id: 300 });

    const result = await runAttendanceWizard(
      validPayload({
        process: {
          processNumber: "12345678901234567890",
          area: "trabalhista",
        },
        financialEntry: {
          type: "receita",
          description: "Honorários",
          amount: "1000",
          dueDate: "2026-10-10",
        },
      }),
      9,
    );

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      clientId: 100,
      processId: 200,
      attendanceId: 300,
    });

    // Processo recebeu o clientId RESOLVIDO pelo servidor, não algo vindo
    // pronto do payload (nem existia no payload). Fase 1.2: `tenantId` é
    // `null` aqui — wizard ainda não migrado para tenant context (pendência
    // registrada em docs/legispro/FASE_1_2_EXECUCAO.md).
    expect(createProcess).toHaveBeenCalledWith(
      expect.objectContaining({ clientId: 100 }),
      null,
      9,
      expect.anything(),
    );
    // Honorários recebeu clientId E processId injetados. Fase 1.2:
    // `tenantId` é `null` — wizard ainda não migrado para tenant context.
    expect(createEntries).toHaveBeenCalledWith(
      expect.objectContaining({ clientId: 100, processId: 200 }),
      null,
      9,
      expect.anything(),
    );
    // Atendimento recebeu os dois também.
    expect(createAttendance).toHaveBeenCalledWith(
      expect.objectContaining({ clientId: 100, processId: 200 }),
      null,
      9,
      expect.anything(),
    );
  });

  it("cliente EXISTENTE: não chama createClient, só valida que existe", async () => {
    clientMock.findUnique.mockResolvedValue({ id: 55 });
    createAttendance.mockResolvedValue({ id: 1 });

    const result = await runAttendanceWizard(
      validPayload({ client: { mode: "existing", id: 55 } }),
      9,
    );

    expect(createClient).not.toHaveBeenCalled();
    expect(result.clientId).toBe(55);
  });

  it("cliente existente que não existe de verdade no banco: rejeita, nunca cria o atendimento", async () => {
    clientMock.findUnique.mockResolvedValue(null);

    await expect(
      runAttendanceWizard(
        validPayload({ client: { mode: "existing", id: 999 } }),
        9,
      ),
    ).rejects.toThrow(AttendanceWizardError);
    expect(createAttendance).not.toHaveBeenCalled();
  });

  it("falha na criação do PROCESSO aborta tudo — nunca chega a criar honorários/atendimento", async () => {
    createClient.mockResolvedValue({ id: 100 });
    createProcess.mockRejectedValue(new Error("CNJ inválido"));

    await expect(
      runAttendanceWizard(
        validPayload({ process: { processNumber: "invalido" } }),
        9,
      ),
    ).rejects.toThrow();

    expect(createEntries).not.toHaveBeenCalled();
    expect(createAttendance).not.toHaveBeenCalled();
  });

  it("falha na criação do ATENDIMENTO (última etapa) ainda assim é reportada como erro — a transação do mock não desfaz de verdade, mas a função rejeita, provando que o chamador NUNCA recebe sucesso parcial", async () => {
    createClient.mockResolvedValue({ id: 100 });
    createAttendance.mockRejectedValue(new Error("Falha ao registrar"));

    await expect(runAttendanceWizard(validPayload(), 9)).rejects.toThrow();
  });

  it("payload sem 'attendance' é rejeitado antes mesmo de abrir a transação", async () => {
    await expect(
      runAttendanceWizard({ client: { mode: "existing", id: 1 } }, 9),
    ).rejects.toThrow(AttendanceWizardError);
    expect($transaction).not.toHaveBeenCalled();
  });

  it("dados de cliente novo inválidos (schema de clientes) viram AttendanceWizardError com status 400", async () => {
    await expect(
      runAttendanceWizard(
        validPayload({ client: { mode: "new", data: { type: "PF" } } }), // falta 'name'
        9,
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect(createClient).not.toHaveBeenCalled();
  });
});
