import { describe, expect, it } from "vitest";
import {
  cancelAgreementSchema,
  createAgreementSchema,
  updateAgreementInstallmentSchema,
} from "./validation";

const baseInstallment = {
  dueDate: "2026-09-05",
  baseAmount: "300,00",
};

describe("createAgreementSchema", () => {
  it("aceita um acordo com parcelas válidas e sem tipo/número (gerados no backend)", () => {
    const result = createAgreementSchema.safeParse({
      clientId: 1,
      installments: [
        baseInstallment,
        { ...baseInstallment, dueDate: "2026-10-05" },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("rejeita quando não há nenhuma parcela", () => {
    const result = createAgreementSchema.safeParse({
      clientId: 1,
      installments: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejeita quando o desconto zera ou inverte o valor final da parcela", () => {
    const result = createAgreementSchema.safeParse({
      clientId: 1,
      installments: [
        {
          dueDate: "2026-09-05",
          baseAmount: "300,00",
          discountAmount: "300,00",
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("aceita reforço somado ao valor base (parcela personalizada)", () => {
    const result = createAgreementSchema.safeParse({
      clientId: 1,
      installments: [
        {
          dueDate: "2026-09-05",
          baseAmount: "300,00",
          adjustmentAmount: "200,00",
          customNote: "Parcela com reforço contratual",
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("descarta type e preserva agreementNumber quando ele vem no corpo", () => {
    const result = createAgreementSchema.safeParse({
      clientId: 1,
      type: "despesa",
      agreementNumber: "ACD-99",
      installments: [baseInstallment],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).not.toHaveProperty("type");
      expect(result.data.agreementNumber).toBe("ACD-99");
    }
  });

  it("aceita honorários dentro do valor final da parcela", () => {
    const result = createAgreementSchema.safeParse({
      clientId: 1,
      installments: [
        {
          dueDate: "2026-09-05",
          baseAmount: "30000,00",
          feeAmount: "9000,00",
          succumbencyFeeAmount: "1000,00",
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("rejeita honorário contratual acima do valor final da parcela", () => {
    const result = createAgreementSchema.safeParse({
      clientId: 1,
      installments: [
        {
          dueDate: "2026-09-05",
          baseAmount: "30000,00",
          feeAmount: "35000,00",
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("sucumbência é valor adicional (pago pela parte contrária) — não entra no teto do valor final, mesmo somada ao honorário ultrapassando-o", () => {
    const result = createAgreementSchema.safeParse({
      clientId: 1,
      installments: [
        {
          dueDate: "2026-09-05",
          baseAmount: "30000,00",
          feeAmount: "25000,00",
          succumbencyFeeAmount: "10000,00",
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("sem honorários informados, não força nenhum valor (backend assume 100% honorário)", () => {
    const result = createAgreementSchema.safeParse({
      clientId: 1,
      installments: [baseInstallment],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.installments[0].feeAmount).toBeUndefined();
      expect(result.data.installments[0].succumbencyFeeAmount).toBeUndefined();
    }
  });
});

describe("updateAgreementInstallmentSchema", () => {
  it("exige data efetiva ao marcar como pago", () => {
    const result = updateAgreementInstallmentSchema.safeParse({ paid: true });
    expect(result.success).toBe(false);
  });

  it("não permite pagar e cancelar ao mesmo tempo", () => {
    const result = updateAgreementInstallmentSchema.safeParse({
      paid: true,
      paidAt: "2026-08-06",
      canceled: true,
    });
    expect(result.success).toBe(false);
  });

  it("aceita ajuste de reforço/desconto/observação isolado", () => {
    const result = updateAgreementInstallmentSchema.safeParse({
      adjustmentAmount: "50,00",
      customNote: "Parcela com reforço contratual",
    });
    expect(result.success).toBe(true);
  });

  it("aceita cancelamento com motivo", () => {
    const result = updateAgreementInstallmentSchema.safeParse({
      canceled: true,
      cancelReason: "Cliente desistiu do acordo",
    });
    expect(result.success).toBe(true);
  });
});

describe("cancelAgreementSchema", () => {
  it("exige um motivo com pelo menos 3 caracteres", () => {
    expect(cancelAgreementSchema.safeParse({ reason: "" }).success).toBe(false);
    expect(cancelAgreementSchema.safeParse({ reason: "ok" }).success).toBe(
      false,
    );
    expect(
      cancelAgreementSchema.safeParse({ reason: "Cliente desistiu" }).success,
    ).toBe(true);
  });
});
