import { describe, expect, it } from "vitest";
import { computeEntryStatus } from "@/lib/financeiro/entry-status";
import {
  buildUniformInstallments,
  computeAgreementAggregateStatus,
  computeAgreementStatus,
  installmentDueDate,
} from "./status";

const NOW = new Date("2026-08-04T15:00:00-03:00");

describe("item 24 — status da parcela (acordo) × financeStatus (Financeiro)", () => {
  // Gravação atual dos acordos: meio-dia de São Paulo (15:00Z).
  const due = (iso: string) => new Date(`${iso}T15:00:00.000Z`);
  const amounts = (amount: number, paidAmount: number | null) => ({
    amount,
    paidAmount,
  });
  it.each([
    [
      "vence amanhã",
      due("2026-08-05"),
      null,
      null,
      null,
      "previsto",
      "pendente",
    ],
    ["vence hoje", due("2026-08-04"), null, null, null, "pendente", "pendente"],
    [
      "venceu ontem",
      due("2026-08-03"),
      null,
      null,
      null,
      "atrasado",
      "vencido",
    ],
    [
      "baixa parcial",
      due("2026-08-03"),
      due("2026-08-03"),
      null,
      400,
      "parcial",
      "parcial",
    ],
    ["paga", due("2026-08-03"), due("2026-08-03"), null, 1000, "pago", "pago"],
    [
      "cancelada",
      due("2026-08-03"),
      null,
      due("2026-08-02"),
      null,
      "cancelado",
      "cancelado",
    ],
  ] as const)(
    "%s: %s → %s",
    (
      _label,
      dueDate,
      paidAt,
      canceledAt,
      paidAmount,
      status,
      financeStatus,
    ) => {
      const money = amounts(1000, paidAmount);
      // Também com o vencimento legado gravado à meia-noite UTC.
      const legacy = new Date(
        `${dueDate.toISOString().slice(0, 10)}T00:00:00.000Z`,
      );
      for (const stored of [dueDate, legacy]) {
        expect(
          computeAgreementStatus(stored, paidAt, canceledAt, NOW, money),
        ).toBe(status);
        expect(computeEntryStatus(stored, paidAt, NOW, canceledAt, money)).toBe(
          financeStatus,
        );
      }
    },
  );
});

describe("computeAgreementStatus", () => {
  it("deriva previsto, pendente e atrasado no fuso de São Paulo", () => {
    expect(
      computeAgreementStatus(
        new Date("2026-08-05T12:00:00-03:00"),
        null,
        null,
        NOW,
      ),
    ).toBe("previsto");
    expect(
      computeAgreementStatus(
        new Date("2026-08-04T12:00:00-03:00"),
        null,
        null,
        NOW,
      ),
    ).toBe("pendente");
    expect(
      computeAgreementStatus(
        new Date("2026-08-03T12:00:00-03:00"),
        null,
        null,
        NOW,
      ),
    ).toBe("atrasado");
  });

  it.each([
    ["legado 00:00Z (meia-noite UTC)", "T00:00:00.000Z"],
    ["03:00Z (meia-noite de SP)", "T03:00:00.000Z"],
    ["15:00Z (meio-dia de SP)", "T15:00:00.000Z"],
  ])("vencimento gravado em %s: lê o dia gravado", (_label, time) => {
    const at = (key: string) => new Date(`${key}${time}`);
    expect(computeAgreementStatus(at("2026-08-05"), null, null, NOW)).toBe(
      "previsto",
    );
    expect(computeAgreementStatus(at("2026-08-04"), null, null, NOW)).toBe(
      "pendente",
    );
    expect(computeAgreementStatus(at("2026-08-03"), null, null, NOW)).toBe(
      "atrasado",
    );
  });

  it("vence hoje às 23:30 de SP (já amanhã em UTC): continua pendente", () => {
    const lateNight = new Date("2026-08-04T23:30:00-03:00");
    expect(
      computeAgreementStatus(
        new Date("2026-08-04T00:00:00.000Z"),
        null,
        null,
        lateNight,
      ),
    ).toBe("pendente");
    expect(
      computeAgreementStatus(
        new Date("2026-08-05T00:00:00.000Z"),
        null,
        null,
        lateNight,
      ),
    ).toBe("previsto");
  });

  it("prioriza cancelamento e pagamento", () => {
    const due = new Date("2026-08-01T12:00:00-03:00");
    expect(computeAgreementStatus(due, NOW, null, NOW)).toBe("pago");
    expect(computeAgreementStatus(due, NOW, NOW, NOW)).toBe("cancelado");
  });

  it("PARCIAL: baixa com valor menor que o da parcela, mesmo vencida", () => {
    const due = new Date("2026-08-01T12:00:00-03:00");
    expect(
      computeAgreementStatus(due, NOW, null, NOW, {
        amount: 1000,
        paidAmount: 400,
      }),
    ).toBe("parcial");
    expect(
      computeAgreementStatus(due, NOW, null, NOW, {
        amount: 1000,
        paidAmount: 1000,
      }),
    ).toBe("pago");
    // Baixa legada sem valor pago informado = quitada.
    expect(
      computeAgreementStatus(due, NOW, null, NOW, {
        amount: 1000,
        paidAmount: null,
      }),
    ).toBe("pago");
    // Sem `amounts`, comportamento antigo.
    expect(computeAgreementStatus(due, NOW, null, NOW)).toBe("pago");
    // Cancelada vence a baixa parcial.
    expect(
      computeAgreementStatus(due, NOW, NOW, NOW, {
        amount: 1000,
        paidAmount: 400,
      }),
    ).toBe("cancelado");
  });
});

describe("computeAgreementAggregateStatus", () => {
  it("PENDENTE: nenhuma parcela paga e nenhuma atrasada", () => {
    expect(computeAgreementAggregateStatus(["previsto", "previsto"])).toBe(
      "pendente",
    );
    expect(computeAgreementAggregateStatus(["pendente"])).toBe("pendente");
  });

  it("EM_ANDAMENTO: pelo menos uma paga e pelo menos uma ainda não", () => {
    expect(
      computeAgreementAggregateStatus(["pago", "previsto", "pendente"]),
    ).toBe("em_andamento");
  });

  it("QUITADO: todas as parcelas ativas pagas", () => {
    expect(computeAgreementAggregateStatus(["pago", "pago"])).toBe("quitado");
  });

  it("ATRASADO: qualquer parcela atrasada tem prioridade sobre as demais", () => {
    expect(
      computeAgreementAggregateStatus(["pago", "previsto", "atrasado"]),
    ).toBe("atrasado");
    expect(computeAgreementAggregateStatus(["atrasado"])).toBe("atrasado");
  });

  it("PARCIAL: alguma parcela com saldo nunca deixa o acordo quitado", () => {
    expect(computeAgreementAggregateStatus(["pago", "parcial"])).toBe(
      "parcial",
    );
    expect(
      computeAgreementAggregateStatus(["parcial", "previsto", "pendente"]),
    ).toBe("parcial");
    // Atraso continua tendo prioridade.
    expect(computeAgreementAggregateStatus(["parcial", "atrasado"])).toBe(
      "atrasado",
    );
  });

  it("ignora parcelas canceladas na agregação", () => {
    expect(
      computeAgreementAggregateStatus(["pago", "cancelado", "cancelado"]),
    ).toBe("quitado");
    expect(computeAgreementAggregateStatus(["previsto", "cancelado"])).toBe(
      "pendente",
    );
  });

  it("CANCELADO: só quando todas as parcelas estão canceladas", () => {
    expect(computeAgreementAggregateStatus(["cancelado", "cancelado"])).toBe(
      "cancelado",
    );
  });
});

describe("installmentDueDate", () => {
  it("mantém o último dia possível nos vencimentos mensais", () => {
    expect(
      installmentDueDate("2026-01-31", 1, "monthly").toISOString(),
    ).toContain("2026-02-28");
  });

  it("gera periodicidade semanal e quinzenal", () => {
    expect(
      installmentDueDate("2026-08-04", 1, "weekly").toISOString(),
    ).toContain("2026-08-11");
    expect(
      installmentDueDate("2026-08-04", 1, "fortnightly").toISOString(),
    ).toContain("2026-08-18");
  });
});

describe("buildUniformInstallments", () => {
  it("gera N parcelas iguais sem reforço/desconto", () => {
    const rows = buildUniformInstallments(6, 300, "2026-09-05", "monthly");
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      expect(row.baseAmount).toBe(300);
      expect(row.adjustmentAmount).toBe(0);
      expect(row.discountAmount).toBe(0);
    }
    expect(rows[0].dueDate).toBe("2026-09-05");
    expect(rows[5].dueDate).toBe("2027-02-05");
  });

  it("retorna lista vazia para quantidade zero", () => {
    expect(buildUniformInstallments(0, 300, "2026-09-05", "monthly")).toEqual(
      [],
    );
  });
});
